// The network itself, checked against the rules and formulas of the book.
import { describe, it, expect } from 'vitest';
import { buildPakistan, CITIES, LINKS } from '../src/net/pakistan.js';
import { Sim } from '../src/net/sim.js';
import { Link } from '../src/net/link.js';
import { Host } from '../src/net/host.js';
import { Router } from '../src/net/router.js';
import { Switch, Hub } from '../src/net/device.js';
import { encodeFrame, checksum, frameLength } from '../src/net/encode.js';
import { Capture, writePcap } from '../src/net/pcap.js';
import { ip, ipStr, prefix, inNet } from '../src/net/addr.js';
import * as apps from '../src/net/apps.js';
import { consoleFor } from '../src/net/cli.js';
import { build, compare, ciscoTraces, trace } from '../scripts/pt-network.mjs';

const wait = (n, start, limit = 60000) => { let out; start(x => { out = x ?? true; }); n.sim.runTill(() => out !== undefined, limit); return out; };
// two computers and one long link between two routers, for clean measurements
function pair({ mbps = 10, ms = 25, queue = 64, loss = 0, seed = 1 } = {}) {
  const sim = new Sim(seed), a = new Host(sim, 'a', 'A', { addr: '192.0.2.10', gw: '192.0.2.1' }), b = new Host(sim, 'b', 'B', { addr: '198.51.100.10', gw: '198.51.100.1' }), r = new Router(sim, 'r', 'R'), q = new Router(sim, 'q', 'Q');
  new Link(sim, a.card, r.addPort('g0', { addr: '192.0.2.1', len: 24 }), { mbps: 1000 }); new Link(sim, b.card, q.addPort('g0', { addr: '198.51.100.1', len: 24 }), { mbps: 1000 });
  const wan = new Link(sim, r.addPort('g1', { addr: '10.0.0.1' }), q.addPort('g1', { addr: '10.0.0.2' }), { mbps, ms, queue, loss }); r.route('0.0.0.0/0', '10.0.0.2'); q.route('0.0.0.0/0', '10.0.0.1'); r.rebuild(); q.rebuild();
  return { sim, a, b, r, q, wan };
}

describe('packets are real bytes', () => {
  it('has correct checksums everywhere, and the size we count is the size we make', () => {
    const n = buildPakistan(), cap = new Capture(n.sim, n.dev.pc1.card); wait(n, d => apps.lookup(n.dev.pc1, 'www.lahore.example', a => apps.webGet(n.dev.pc1, a, 'www.lahore.example', ['/', '/minar.jpg'], { onDone: d })));
    expect(cap.list.length).toBeGreaterThan(15);
    for (const { frame } of cap.list) { const { bytes } = encodeFrame(frame); expect(bytes.length).toBe(frameLength(frame)); if (frame.ip) expect(checksum(bytes, 14, 34)).toBe(0); }
    const file = writePcap(cap.list); expect([...file.slice(0, 4)]).toEqual([0xd4, 0xc3, 0xb2, 0xa1]);
  });
  it('marks every field with its place in the bytes', () => {
    const n = buildPakistan(), cap = new Capture(n.sim, n.dev.pc1.card); n.dev.pc1.ping('198.18.2.80', { count: 1 }); n.sim.runFor(500);
    const ping = cap.list.find(e => e.frame.ip), { bytes, layers } = encodeFrame(ping.frame), L = layers.find(l => l.name === 'IP'), src = L.fields.find(f => f.name === 'Source address');
    expect([...bytes.slice(src.start, src.start + 4)].join('.')).toBe('192.168.1.10'); expect(layers.map(l => l.name)).toEqual(['Ethernet', 'IP', 'ICMP']);
  });
});

describe('links and delays (chapter 1)', () => {
  it('a ping takes exactly transmission + propagation + processing', () => {
    const { sim, a, wan } = pair({ mbps: 2, ms: 30 }); a.ping('198.51.100.10', { count: 1 }); sim.runFor(3000); // first one fills the ARP tables
    let ms; a.ping('198.51.100.10', { count: 1, len: 1000, onReply: r => { ms = r.ms; } }); sim.runFor(3000);
    const bits = (14 + 20 + 8 + 1000 + 24) * 8, lan = bits / 1e6 + 0.005, expected = 2 * (2 * lan + bits / 2000 + 30 + 2 * 0.05 + 0.02); // each way: two LANs, the long link, two routers, the computer
    expect(ms).toBeCloseTo(expected, 3); expect(wan.txMs(1042)).toBeCloseTo(bits / 2000, 6);
  });
  it('a full queue throws packets away', () => {
    const { sim, a, b, wan } = pair({ mbps: 1, queue: 10 }); b.bind(9, () => {}); a.ping('198.51.100.10', { count: 1 }); sim.runFor(2000); let drops = 0; sim.on('drop', d => { if (d.why === 'the queue is full') drops++; });
    for (let i = 0; i < 40; i++) a.sendUdp('198.51.100.10', 9, 9, { len: 1000 }); sim.runFor(5000); expect(drops).toBe(29); expect(wan.dir[0].drops).toBe(29); // 1 being sent + 10 waiting get through
  });
});

describe('routers (chapter 4)', () => {
  it('the longest prefix wins', () => {
    const { r } = pair(); r.statics = []; for (const p of ['0.0.0.0/0', '198.18.0.0/16', '198.18.2.0/24', '198.18.2.64/26']) r.statics.push({ ...prefix(p), via: ip('10.0.0.2') }); r.rebuild();
    expect(r.lookup(ip('198.18.2.80')).len).toBe(26); expect(r.lookup(ip('198.18.2.10')).len).toBe(24); expect(r.lookup(ip('198.18.9.9')).len).toBe(16); expect(r.lookup(ip('8.8.8.8')).len).toBe(0);
  });
  it('a packet in a loop dies when its TTL reaches 0, and the sender hears about it', () => {
    const { sim, a, r, q } = pair(); r.route('203.0.113.0/24', '10.0.0.2'); q.route('203.0.113.0/24', '10.0.0.1'); let x; a.ping('203.0.113.9', { count: 1, ttl: 20, onReply: y => { x = y; } }); sim.runFor(5000); expect(x.ok).toBe(false); expect(x.icmp.type).toBe(11);
  });
  it('traceroute names every router on the way', () => {
    const n = buildPakistan(), hops = wait(n, d => n.dev['khi-sw'] && n.dev['hyd-pc'].traceroute('198.18.3.10', { onDone: d }));
    expect(hops.at(-1).end).toBe(true); expect(hops.length).toBe(6); // Hyderabad, Sukkur, Multan, Faisalabad, Islamabad, the PC
  });
  it('cuts a packet that is too big, and puts it back together at the end', () => {
    const n = buildPakistan(); let r; n.dev['lhe-pc'].ping('198.18.3.10', { count: 1, len: 6000, onReply: x => { r = x; } }); n.sim.runFor(3000); expect(r.ok).toBe(true); expect(r.bytes).toBe(6008);
    let t; n.dev['lhe-pc'].tooBig = () => { t = true; }; n.dev['lhe-pc'].ping('198.18.3.10', { count: 1, len: 6000, df: true }); n.sim.runFor(500); expect(t).toBe(true);
  });
  it('NAT lets two computers share one address', () => {
    const n = buildPakistan(), seen = new Set(); n.sim.on('deliver', e => { if (e.device === n.dev.web && e.packet.proto === 'tcp') seen.add(ipStr(e.packet.src) + ':' + e.packet.tcp.sport); }); let ok = 0;
    for (const h of ['pc1', 'pc2']) apps.webGet(n.dev[h], '198.18.2.80', 'www.lahore.example', ['/'], { tcp: { lport: 50000 }, onDone: () => ok++ }); n.sim.runFor(5000);
    expect(ok).toBe(2); expect(seen.size).toBe(2); expect([...seen].every(s => s.startsWith('198.18.1.2:'))).toBe(true);
  });
  it('DHCP gives a new laptop an address that works', () => { const n = buildPakistan(), d = wait(n, k => apps.dhcpClient(n.dev.laptop, k)); expect(ipStr(d.yiaddr)).toBe('192.168.1.100'); let r; n.dev.laptop.ping('203.0.113.80', { count: 1, onReply: x => { r = x; } }); n.sim.runFor(3000); expect(r.ok).toBe(true); });
  it('a firewall rule stops what it names and nothing else', () => {
    const n = buildPakistan(), out = n.dev.lhe.ports.find(p => p.ip === ip('198.18.2.1')); n.dev.lhe.acls['100'] = [{ allow: false, proto: 'tcp', port: 80 }, { allow: true, proto: 'ip' }]; out.aclOut = '100'; let web = 0, r;
    apps.webGet(n.dev['isb-pc'], '198.18.2.80', 'x', ['/'], { onDone: () => web++ }); n.dev['isb-pc'].ping('198.18.2.80', { count: 1, onReply: x => { r = x; } }); n.sim.runFor(5000); expect(web).toBe(0); expect(r.ok).toBe(true); expect(n.dev.lhe.acls['100'][0].hits).toBeGreaterThan(0);
  });
});

// the shortest paths worked out a completely different way (Floyd–Warshall), to check what OSPF found
function cheapest(cut = []) {
  const ids = Object.keys(CITIES), n = buildPakistan(), D = {}; for (const a of ids) for (const b of ids) D[a + b] = a === b ? 0 : Infinity;
  LINKS.forEach((l, i) => { const k = n.links[i]; if (cut.includes(k.key)) return; D[l[0] + l[1]] = D[l[1] + l[0]] = Math.min(D[l[0] + l[1]], k.a.cost); });
  for (const k of ids) for (const a of ids) for (const b of ids) D[a + b] = Math.min(D[a + b], D[a + k] + D[k + b]); return D;
}
describe('routing (chapter 5)', () => {
  const agree = (n, D) => { for (const a of Object.keys(CITIES)) for (const [b, c] of Object.entries(CITIES)) { if (a === b || c.abroad) continue; const r = n.dev[a].lookup(ip(`198.18.${c.net}.10`)); expect(r?.metric, `${a} to ${b}`).toBe(D[a + b] + 1); } };
  it('OSPF finds the cheapest way from everywhere to everywhere', () => agree(buildPakistan(), cheapest()));
  it('and finds the new cheapest ways after a fibre is cut', () => { const n = buildPakistan(); n.cut('mul-lhe'); n.cut('khi-hyd'); n.sim.runFor(1000); agree(n, cheapest(['mul-lhe', 'khi-hyd'])); });
  it('a ping survives a cut: only what was on the glass is lost', () => { const n = buildPakistan(); let r; r = n.dev.pc1.ping('198.18.2.80', { count: 30, every: 50 }); n.sim.in(500, () => n.cut('mul-lhe')); n.sim.runFor(6000); expect(r.got).toBeGreaterThanOrEqual(26); expect(r.got).toBeLessThan(30); });
  const countUp = splitHorizon => {
    const n = buildPakistan({ routing: 'rip', rip: { splitHorizon, triggered: false } }), seen = []; n.sim.on('rip', e => { if (e.device === n.dev.uet && e.net === ip('198.18.20.0')) seen.push(e.metric); });
    return { n, seen };
  };
  it('the router console shows only the OSPF ways, as Cisco does', () => { const n = buildPakistan(), c = consoleFor(n, n.dev.khi); let out = ''; c.run('show ip route ospf', t => { out += t; }); const lines = out.trim().split('\n'); expect(lines.length).toBeGreaterThan(10); for (const l of lines) expect(l).toMatch(/^O +\d+\.\d+\.\d+\.\d+\/\d+ +\[110\/\d+\] via /); expect(out).not.toMatch(/Network not in table/); });
  it('RIP agrees with counting hops', () => { const n = buildPakistan({ routing: 'rip' }); expect(n.dev.khi.lookup(ip('198.18.2.10')).metric).toBe(5); expect(n.dev.khi.lookup(ip('198.18.2.10')).from).toBe('R'); void countUp; });
  it('two RIP routers can count to infinity, and split horizon stops them', () => {
    const line = split => { const sim = new Sim(3), A = new Router(sim, 'a', 'A'), B = new Router(sim, 'b', 'B'), C = new Router(sim, 'c', 'C'); new Link(sim, A.addPort('g0', { addr: '10.0.0.1', cost: 1 }), B.addPort('g0', { addr: '10.0.0.2', cost: 1 }), {}); const bc = new Link(sim, B.addPort('g1', { addr: '10.0.1.1', cost: 1 }), C.addPort('g1', { addr: '10.0.1.2', cost: 1 }), {}); new Link(sim, C.addPort('g2', { addr: '198.18.9.1', len: 24, cost: 1 }), new Host(sim, 'h', 'H', { addr: '198.18.9.10' }).card, {}); for (const r of [A, B, C]) r.startRip({ splitHorizon: split, triggered: false }); sim.runFor(200000); expect(A.lookup(ip('198.18.9.10')).metric).toBe(3); const seen = []; sim.on('rip', e => { if (e.net === ip('198.18.9.0')) seen.push(e.metric); }); bc.set(false); sim.runFor(900000); return { seen, gone: !A.lookup(ip('198.18.9.10')) }; };
    const off = line('off'), on = line('on'); expect(off.gone && on.gone).toBe(true); expect(off.seen.length).toBeGreaterThan(8); expect(on.seen.length).toBeLessThanOrEqual(3); expect(Math.max(...off.seen)).toBe(16);
  });
});

describe('TCP (chapter 3)', () => {
  const get = (o, len, tcp = {}, limit = 600000) => { const n = pair(o); apps.webServer(n.b, { '/f': { type: 'x', len } }, { tcp }); let got = 0, done; const t0 = n.sim.now; apps.webGet(n.a, '198.51.100.10', 'x', ['/f'], { onProgress: g => { got = g; }, onDone: d => { done = d; } }); let server; n.sim.on('tcp', e => { if (e.conn.host === n.b) server = e.conn; }); n.sim.runTill(() => done, limit); return { ...n, got, done, server, secs: (n.sim.now - t0) / 1000 }; };
  it('delivers every byte over a link that loses packets', () => { for (const algo of ['tahoe', 'reno', 'cubic']) { const r = get({ loss: 0.02, seed: 5 }, 1e6, { algo }); expect(r.got, algo).toBe(1e6); expect(r.server.stats.resent, algo).toBeGreaterThan(5); } });
  it('fills an empty link', () => { const r = get({ mbps: 10, ms: 10, queue: 60 }, 5e6), mbit = (5e6 * 8) / r.secs / 1e6; expect(mbit).toBeGreaterThan(8.2); expect(mbit).toBeLessThan(10); });
  it('slows down with loss the way the square-root formula says', () => { // rate ≈ 1.22 × MSS ÷ (RTT × √p), Mathis et al. 1997, for Reno with an ACK for every packet
    for (const p of [0.002, 0.005, 0.01]) { const r = get({ mbps: 1000, ms: 25, queue: 1e6, loss: p, seed: 11 }, 12e6, { rcvBuf: 1e7 }); const rate = 12e6 / r.secs, formula = (1.22 * 1460) / (0.0502 * Math.sqrt(p)); expect(rate / formula, `p = ${p}: ${(rate / formula).toFixed(2)}`).toBeGreaterThan(0.6); expect(rate / formula).toBeLessThan(1.4); }
  });
  it('lets a slow reader stop the sender (flow control)', () => { const n = pair({ ms: 5 }); let zero = false, got = 0; n.b.listen(80, c => { c.write({ len: 400000 }); }); const c = n.a.connect('198.51.100.10', 80, { rcvBuf: 20000, readBps: 800000, onRead: d => { got += d.len; } }); n.sim.on('send', t => { if (t.from === n.a.card && t.frame.ip?.tcp?.wnd < 1460) zero = true; }); n.sim.runFor(8000); expect(zero).toBe(true); expect(got).toBe(400000); expect(c.state).toBe('ESTABLISHED'); });
  it('says goodbye properly on both sides', () => { const r = get({}, 5000); r.sim.runFor(10000); expect(r.a.conns.size).toBe(0); expect(r.b.conns.size).toBe(0); });
  it('refuses a port where nobody listens', () => { const n = pair(); let why; n.a.connect('198.51.100.10', 81, { onEnd: (c, w) => { why = w; } }); n.sim.runFor(3000); expect(why).toBe('reset'); });
});

describe('the reliable senders (chapter 3.4)', () => {
  const run = mode => { const n = pair({ ms: 20, loss: 0.08, seed: 4 }); n.a.ping('198.51.100.10', { count: 2 }); n.sim.runFor(4000); return wait(n, d => apps.reliableSend(n.a, n.b, { mode, packets: 60, window: 8, timeout: 120, onDone: d })); };
  it('all deliver; the window helps, and Selective Repeat wastes the least', () => { const w = run('wait'), g = run('gbn'), s = run('sr'); for (const r of [w, g, s]) expect(r.ms).toBeGreaterThan(0); expect(g.ms).toBeLessThan(w.ms / 2); expect(s.ms).toBeLessThan(w.ms / 2); expect(s.again).toBeLessThan(g.again); });
});

describe('inside one network (chapter 6)', () => {
  const lab = Kind => { const sim = new Sim(), sw = new Kind(sim, 's', 'S'), h = [1, 2, 3].map(i => { const x = new Host(sim, 'h' + i, 'H' + i, { addr: `192.168.5.${i}` }); new Link(sim, x.card, sw.addPort('Fa0/' + i), {}); return x; }); let third = 0; sim.on('arrive', t => { if (t.to === h[2].card) third++; }); return { sim, sw, h, third: () => third }; };
  it('a switch learns, so the third computer stops hearing the others; a hub never does', () => { for (const [K, n] of [[Switch, 1], [Hub, 12]]) { const l = lab(K); l.h[0].ping('192.168.5.2', { count: 5 }); l.sim.runFor(8000); expect(l.third(), K.name).toBe(n); } });
  it('VLANs keep groups apart on the same switch', () => { const l = lab(Switch); l.sw.ports[1].vlan = 20; let r; l.h[0].ping('192.168.5.2', { count: 1, wait: 4000, onReply: x => { r = x; } }); l.sim.runFor(6000); expect(r.ok).toBe(false); });
  it('a flipped bit is noticed and the frame is thrown away', () => { const l = lab(Switch); l.h[0].card.link.errors = 1; const why = []; l.sim.on('drop', d => why.push(d.why)); l.h[0].ping('192.168.5.2', { count: 1 }); l.sim.runFor(500); expect(why[0]).toMatch(/damaged/); });
});

describe('names (chapter 2)', () => {
  it('asks the root, then .example, then the owner, and remembers', () => {
    const n = buildPakistan(), asked = []; n.sim.on('send', t => { if (t.from === n.dev.resolver.card && t.frame.ip?.udp?.dns && !t.frame.ip.udp.dns.qr) asked.push(ipStr(t.frame.ip.dst)); });
    wait(n, d => apps.lookup(n.dev.pc1, 'www.lahore.example', d)); expect(asked).toEqual(['198.51.100.53', '203.0.113.53', '198.18.2.53']); wait(n, d => apps.lookup(n.dev.pc2, 'www.lahore.example', d)); expect(asked.length).toBe(3);
    let e; apps.lookup(n.dev.pc1, 'nobody.lahore.example', (a, i) => { e = i.error; }); n.sim.runFor(3000); expect(e).toBe('there is no such name');
  });
  it('an email arrives in the mailbox', () => { const n = buildPakistan(); wait(n, d => apps.sendMail(n.dev['lhe-pc'], '198.18.3.25', { helo: 'a', from: 'ali@lahore.example', to: 'sana@uni.example', subject: 'Salam', text: 'Hello', onDone: d })); expect(n.dev.mail.inbox[0]).toContain('Subject: Salam'); });
  it('the satellite village is reachable, with more than half a second of delay', () => { const n = buildPakistan(); let r; n.dev['khr-pc'].ping('198.18.2.80', { count: 1, onReply: x => { r = x; } }); n.sim.runFor(3000); expect(r.ok).toBe(true); expect(r.ms).toBeGreaterThan(500); expect(inNet(r.from, ip('198.18.2.0'), 24)).toBe(true); });
});

describe('the same nine cities in Cisco Packet Tracer', () => {
  const T = build(), traces = ciscoTraces(), ways = when => { for (const c of traces.filter(c => c.when === when)) expect(trace(T, c.from, c.to), `${c.from} to ${c.to}`).toBe(c.way); };
  it('Cisco has the same network, next router and cost for every OSPF route', () => { const r = compare(T); expect(r.flatMap(x => x.wrong)).toEqual([]); expect(r.reduce((n, x) => n + x.same, 0)).toBe(156); ways('before'); });
  it('and again after the cable from Multan to Lahore is cut', () => { T.cut('mul-lhe'); T.sim.runFor(60000); const r = compare(T, 'docs/packet-tracer/cisco-output/after-the-cut'); expect(r.flatMap(x => x.wrong)).toEqual([]); expect(r.reduce((n, x) => n + x.same, 0)).toBe(149); ways('after'); });
});
