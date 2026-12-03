// Proof that our packets are real: run the network, write captures of every protocol, and let the real
// Wireshark (its command-line twin, tshark) read them. Fails if it finds a damaged packet, a wrong
// checksum, or does not recognise a protocol.        npm run check:wireshark
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { buildPakistan } from '../src/net/pakistan.js';
import { Capture, writePcap } from '../src/net/pcap.js';
import * as apps from '../src/net/apps.js';
import { Switch } from '../src/net/device.js';
import { Link } from '../src/net/link.js';
import { Host } from '../src/net/host.js';
import { Sim } from '../src/net/sim.js';
import { buildCompanies } from '../src/net/companies.js';

const TSHARK = ['/Applications/Wireshark.app/Contents/MacOS/tshark', '/usr/bin/tshark', '/usr/local/bin/tshark', 'C:\\Program Files\\Wireshark\\tshark.exe'].find(existsSync);
if (!TSHARK) { console.log('Wireshark is not installed here, so there is nothing to check against.'); process.exit(0); }
const dir = '.verify/pcap'; mkdirSync(dir, { recursive: true });
const CHECK = ['ip', 'tcp', 'udp'].flatMap(p => ['-o', `${p}.check_checksum:TRUE`]).concat('-d', 'udp.port==5004,rtp');
const shark = (file, args) => execFileSync(TSHARK, ['-r', file, ...CHECK, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

const runs = {
  'a web page': n => { const c = new Capture(n.sim, n.dev.pc1.card); apps.lookup(n.dev.pc1, 'www.lahore.example', a => apps.webGet(n.dev.pc1, a, 'www.lahore.example', ['/', '/minar.jpg'])); n.sim.runFor(8000); return [c, ['arp', 'dns', 'http', 'tcp']]; },
  'DNS, from the resolver': n => { const c = new Capture(n.sim, n.dev.resolver.card); apps.lookup(n.dev.pc1, 'uni.example', () => {}, 'MX'); n.sim.runFor(3000); return [c, ['dns']]; },
  'a new laptop (DHCP)': n => { const c = new Capture(n.sim, n.dev.laptop.card); apps.dhcpClient(n.dev.laptop, () => n.dev.laptop.ping('198.18.2.80', { count: 1 })); n.sim.runFor(4000); return [c, ['dhcp', 'icmp']]; },
  'an email (SMTP)': n => { const c = new Capture(n.sim, n.dev['lhe-pc'].card); apps.sendMail(n.dev['lhe-pc'], '198.18.3.25', { helo: 'lahore', from: 'ali@lahore.example', to: 'sana@uni.example', subject: 'Salam', text: 'See you on Monday.' }); n.sim.runFor(8000); return [c, ['smtp']]; },
  'a voice call (RTP)': n => { const c = new Capture(n.sim, n.dev['khr-pc'].card); apps.voiceCall(n.dev['lhe-pc'], n.dev['khr-pc'], { seconds: 1 }); n.sim.runFor(4000); return [c, ['rtp']]; },
  'traceroute (ICMP errors)': n => { const c = new Capture(n.sim, n.dev['pew-pc'].card); n.dev['pew-pc'].traceroute('203.0.113.80'); n.sim.runFor(8000); return [c, ['icmp']]; },
  'a packet cut into pieces': n => { const c = new Capture(n.sim, n.dev['lhe-pc'].card); n.dev['lhe-pc'].ping('198.18.3.10', { count: 1, len: 4000 }); n.sim.runFor(3000); return [c, ['icmp']]; },
  'a fibre cut (OSPF)': n => { const c = new Capture(n.sim, n.dev.suk.ports[1]); n.sim.runFor(3000); n.cut('mul-lhe'); n.sim.runFor(15000); return [c, ['ospf']]; },
  'RIP': () => { const n = buildPakistan({ routing: 'rip' }), c = new Capture(n.sim, n.dev.suk.ports[1]); n.cut('mul-lhe'); n.sim.runFor(70000); return [c, ['rip']]; },
  'a lost packet (TCP sends again)': n => { const c = new Capture(n.sim, n.dev['khr-pc'].card); n.link('mul-lhe').loss = 0.03; const h = n.dev['suk-pc'], c2 = new Capture(n.sim, h.card); apps.webGet(h, '198.18.2.80', 'www.lahore.example', ['/big']); n.sim.runFor(4000); c.stop(); return [c2, ['tcp', 'http']]; },
  'Go-Back-N over UDP': n => { const c = new Capture(n.sim, n.dev['pew-pc'].card); n.link('isb-pew').loss = 0.1; apps.reliableSend(n.dev['pew-pc'], n.dev['lhe-pc'], { mode: 'gbn' }); n.sim.runFor(9000); return [c, ['udp']]; },
  'BGP (the 2008 hijack)': () => { const n = buildCompanies(), c = new Capture(n.sim, n.dev.ptcl.ports[0]); n.dev.ptcl.hole('208.65.153.0/24'); n.dev.ptcl.bgp.announce('208.65.153.0/24'); n.sim.runFor(65000); n.dev.ptcl.bgp.withdraw('208.65.153.0/24'); n.sim.runFor(3000); return [c, ['bgp', 'tcp']]; },
  'BGP says hello': () => { const n = buildCompanies({ warmMs: 0 }), c = new Capture(n.sim, n.dev.pccw.ports[0]); n.sim.runFor(5000); return [c, ['bgp', 'tcp']]; },
  'VLAN tags': () => {
    const sim = new Sim(), a = new Switch(sim, 'a', 'A'), b = new Switch(sim, 'b', 'B'), x = new Host(sim, 'x', 'X', { addr: '192.168.10.1' }), y = new Host(sim, 'y', 'Y', { addr: '192.168.10.2' });
    new Link(sim, a.addPort('Fa0/1', { vlan: 10 }), x.card, {}); new Link(sim, b.addPort('Fa0/1', { vlan: 10 }), y.card, {}); const t = a.addPort('Fa0/24', { trunk: true }); new Link(sim, t, b.addPort('Fa0/24', { trunk: true }), {});
    const c = new Capture(sim, t); x.ping('192.168.10.2', { count: 2 }); sim.runFor(3000); return [c, ['vlan', 'arp', 'icmp']];
  }
};

let bad = 0;
for (const [name, run] of Object.entries(runs)) {
  const [cap, want] = run(run.length ? buildPakistan() : null), file = `${dir}/${name.replace(/[^a-z0-9]+/gi, '-')}.pcap`; writeFileSync(file, writePcap(cap.list));
  const wrong = shark(file, ['-Y', '_ws.malformed || ip.checksum.status==0 || tcp.checksum.status==0 || udp.checksum.status==0 || icmp.checksum.status==0 || _ws.expert.severity == "Error"']).trim().split('\n').filter(Boolean);
  const protos = new Set(shark(file, ['-T', 'fields', '-e', 'frame.protocols']).split(/[:\n]/)), missing = want.filter(p => !protos.has(p));
  const ok = !wrong.length && !missing.length && cap.list.length > 0; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${name.padEnd(34)} ${String(cap.list.length).padStart(5)} packets   ${want.join(', ')}`);
  wrong.slice(0, 4).forEach(l => console.log('       ' + l)); if (missing.length) console.log('       Wireshark did not see: ' + missing.join(', '));
}
console.log(bad ? `\n${bad} captures have problems` : '\nWireshark accepts every packet we make.'); process.exit(bad ? 1 : 0);
