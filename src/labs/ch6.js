// Chapter 6: the link layer. Inside one building: MAC addresses, switches, and the tricks played on them.
import { isArp, isPing, isReply, isDhcp, isQuery, isAnswer, isSyn, isOk, entry, ms } from './tools.js';
import { webGet, dhcpClient, lookup } from '../net/apps.js';
import { buildPakistan } from '../net/pakistan.js';
import { Switch } from '../net/device.js';
import { Host } from '../net/host.js';
import { Link } from '../net/link.js';

const office = ['room', 'khi', 'office'];
// an office with two floors: two switches, four computers, two groups
function twoFloors() {
  const net = buildPakistan(), { sim, dev, links } = net, a = dev.sw1 = new Switch(sim, 'sw1', 'Switch, floor 1'), b = dev.sw2 = new Switch(sim, 'sw2', 'Switch, floor 2'), join = (sw, h, vlan) => { const l = new Link(sim, h.card, sw.addPort(`Fa0/${sw.ports.length + 1}`, { vlan }), { mbps: 100, ms: 0.005, kind: 'lan' }); l.key = `${h.id}-${sw.id}`; links.push(l); };
  const pc = (id, name, addr, sw) => { const h = dev[id] = new Host(sim, id, name, { addr, gw: '192.168.5.1' }); join(sw, h, 1); return h; }; pc('acc1', 'Accounts 1', '192.168.5.11', a); pc('sal1', 'Sales 1', '192.168.5.21', a); pc('acc2', 'Accounts 2', '192.168.5.12', b); pc('sal2', 'Sales 2', '192.168.5.22', b);
  const t = new Link(sim, a.addPort('Fa0/24', { trunk: true }), b.addPort('Fa0/24', { trunk: true }), { mbps: 100, ms: 0.005, kind: 'lan' }); t.key = 'trunk'; links.push(t); net.places = { khi: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['khi', 'khi-sw'] }, { id: 'office', type: 'office', name: 'An office with two floors', machines: ['sw1', 'sw2', 'acc1', 'sal1', 'acc2', 'sal2'] }] }; return net;
}
const group = (x, on) => { for (const [id, v] of [['acc1', 10], ['acc2', 10], ['sal1', 20], ['sal2', 20]]) x.dev[id].card.link.b.vlan = on ? v : 1; x.dev.sw1.clear(); x.dev.sw2.clear(); };

export default [
  {
    id: 'arp', title: 'Who has this address?', book: '6.4.1', view: office,
    steps: [
      { say: 'The Office PC wants to send to **192.168.1.11**. But a network card only understands **MAC addresses**, and it does not know the right one.', do: x => { x.capture('pc1'); x.panel('table', { what: 'arp', id: 'pc1' }); } },
      { say: 'So it asks everyone in the office: **who has 192.168.1.11?** This is an ARP request, and it goes to all.', do: x => { x.dev.pc1.ping('192.168.1.11', { count: 1 }); x.when(() => x.dev.pc2.arp.size > 0); } },
      { say: 'Only one computer answers: **I do, and this is my MAC address**.', do: x => x.when(() => entry(x, f => f.arp?.op === 2, 'in')) },
      { say: 'The PC writes it in its **ARP table**, so that it does not have to ask again. Now the ping can go.', do: x => x.when(() => entry(x, isReply, 'in')) }
    ]
  },
  {
    id: 'switch', title: 'A switch learns', book: '6.4.3', view: office,
    steps: [
      { say: 'This switch was just switched on. Its **MAC table is empty**: it does not know who is behind which port.', do: x => { x.dev['office-sw'].clear(); for (const id of ['pc1', 'pc2']) x.dev[id].arp.clear(); x.panel('table', { what: 'mac', id: 'office-sw' }); } },
      { say: 'A frame comes from the Office PC. The switch reads the **sender** and writes down: this one is behind port 2.', do: x => { x.dev.pc1.ping('192.168.1.11', { count: 1 }); x.when(() => x.dev['office-sw'].table.size >= 1 && x.passed > 0.03); } },
      { say: 'It does not know the receiver yet, so the frame goes to **every other port**. This is called flooding.', do: x => x.when(() => x.dev['office-sw'].table.size >= 2) },
      { say: 'The Reception PC answered, so now the switch knows both. From here on only the right port gets the frames.', do: x => { x.dev.pc1.ping('192.168.1.11', { count: 2, every: 1, onDone: () => { x.s.end = true; } }); x.when(() => x.s.end); } }
    ]
  },
  {
    id: 'hub', title: 'Hub or switch?', book: '6.4.3', view: office, options: { officeHub: true },
    steps: [
      { say: 'The same office with an old **hub**. The Office PC pings the Reception PC. Look who gets the packets.', do: x => { for (const a of ['192.168.1.1', '192.168.1.11']) x.dev.pc1.ping(a, { count: 1 }); x.sim.runFor(5); x.s.hear = x.count('arrive', e => e.to.device.id === 'laptop' || e.to.device.id === 'office'); x.s.all = x.count('arrive', e => e.to.device.card || e.to.device.id === 'office'); x.dev.pc1.ping('192.168.1.11', { count: 3, every: 1, onDone: () => { x.s.end = true; } }); x.when(() => x.s.end); } },
      { say: x => `The router and the laptop received **${x.s.hear.n} packets that were not for them**. They throw them away, but they can also read them.` },
      { say: 'A switch sends each packet to one port only. So it is **safer**, and everyone can talk at the same time. That is why nobody sells hubs any more.' }
    ]
  },
  {
    id: 'vlan', title: 'Two offices in one switch', book: '6.4.4', view: office, net: twoFloors,
    steps: [
      { say: 'Accounts and Sales share two switches. A question to everyone, like ARP, **reaches both groups**.', do: x => { group(x, false); x.capture('acc1'); x.s.got = x.count('arrive', e => isArp(e.frame) && e.frame.arp.op === 1 && e.to.device.card); x.dev.acc1.ping('192.168.5.12', { count: 1, onDone: () => { x.s.a = true; } }); x.when(() => x.s.a); } },
      { say: 'We split them into two **VLANs**: ports of Accounts are VLAN 10, ports of Sales are VLAN 20. No new cables.', do: x => { group(x, true); for (const id of ['acc1', 'acc2', 'sal1', 'sal2']) x.dev[id].arp.clear(); for (const id of ['acc1', 'acc2']) x.note(id, 'VLAN 10'); for (const id of ['sal1', 'sal2']) x.note(id, 'VLAN 20'); } },
      { say: 'The same ping again. Now the question reaches **only Accounts**, also on the other floor.', do: x => { x.dev.acc1.ping('192.168.5.12', { count: 1, onDone: () => { x.s.b = true; } }); x.s.t = null; x.sim.on('send', e => { if (e.link.key === 'trunk' && e.frame.vlan) x.s.t = e.frame; }); x.when(() => x.s.b); } },
      { say: 'How does the second switch know the group? On the cable between the switches, every frame carries a **tag: VLAN 10**.', do: x => { x.hush(); x.app.panel.open('packet', { frame: x.s.t, open: 'Ethernet', field: 'VLAN number' }); } },
      { say: 'Accounts tries to ping Sales. Nobody answers. They are in the same switch, but in **different networks**.', do: x => { x.close(); x.dev.acc1.ping('192.168.5.21', { count: 1, wait: 400, onDone: r => { x.s.c = r; } }); x.when(() => x.s.c); } }
    ]
  },
  {
    id: 'bit', title: 'One bit turns over', book: '6.2 and 3.3.2', view: ['country', null, null, 'middle'],
    steps: [
      { say: 'Cables are not perfect. On the way from Multan to Lahore **one single bit** of this web request turns over.', do: x => { x.capture('web'); let done = false; x.net.link('mul-lhe').damage = f => { if (done || !(f.ip?.tcp?.len > 0)) return false; done = true; return true; }; x.s.d = x.count('drop', e => e.why?.startsWith('damaged')); x.s.w = webGet(x.dev['hyd-pc'], '198.18.2.80', 'www.lahore.example', ['/'], { onDone: () => { x.s.end = true; } }); x.when(() => x.s.d.n); } },
      { say: 'Every frame carries a check number, the **CRC**, made from all its bits. Lahore calculates it again, it does not fit, and the frame is thrown away.' },
      { say: 'Ethernet says nothing to the sender. But **TCP** notices that no ACK comes, and sends the bytes again.', do: x => x.when(() => x.s.end) },
      { say: 'So each layer does its own job: the link layer **finds** the error, and the transport layer **repairs** it.' }
    ]
  },
  {
    id: 'spoof', title: 'The liar in the office', book: '6.4.1 and 8', view: office,
    steps: [
      { say: 'The Office PC talks to the internet through the router. Its ARP table says: **192.168.1.1 is the router’s MAC**.', do: x => { x.capture('pc1'); x.dev.pc1.ping('198.18.2.80', { count: 1 }); x.dev.pc2.ping('192.168.1.1', { count: 1 }); x.panel('table', { what: 'arp', id: 'pc1' }); x.when(() => entry(x, isReply, 'in')); } },
      { say: 'The Reception PC is an attacker. It sends an answer that nobody asked for: **192.168.1.1, that is me**.', do: x => { const bad = x.dev.pc2, r = x.dev.office.ports[1], a = x.dev.pc1.card; x.note('pc2', 'the liar'); const lie = (to, ipAddr) => bad.put(bad.card, { src: bad.card.mac, dst: to.mac, arp: { op: 2, sha: bad.card.mac, spa: ipAddr, tha: to.mac, tpa: to.ip } }); lie(a, r.ip); lie(r, a.ip); x.when(() => x.dev.pc1.arp.get(r.ip)?.mac === bad.card.mac); } },
      { say: 'ARP has no password and no proof. The PC simply **believes it** and changes its table.', do: x => x.panel('table', { what: 'arp', id: 'pc1' }) },
      { say: 'Now every packet to the internet goes to the liar first. He reads it, and passes it on, so **nobody notices**.', do: x => { const bad = x.dev.pc2, r = x.dev.office.ports[1], a = x.dev.pc1.card; bad.promiscuous = false; const on = bad.onIp.bind(bad); bad.onIp = (p, pk, f) => { if (pk.dst === bad.card.ip) return on(p, pk, f); x.s.read = (x.s.read || 0) + 1; const to = pk.dst === a.ip ? a.mac : r.mac; x.sim.in(0.1, () => bad.put(bad.card, { src: bad.card.mac, dst: to, ip: pk })); }; x.app.capture.clear(); x.dev.pc1.ping('198.18.2.80', { count: 1 }); x.when(() => entry(x, isReply, 'in')); } },
      { say: 'This is a **man in the middle**. Good switches check ARP answers against the DHCP list, and HTTPS makes the stolen packets useless.' }
    ]
  },
  {
    id: 'day', title: 'A day in the life of a web request', book: '6.7', view: office,
    steps: [
      { say: 'Everything together. A new laptop is plugged in and opens www.lahore.example. First it needs an address: **DHCP**.', do: x => { x.capture('laptop'); dhcpClient(x.dev.laptop, () => { x.s.ip = true; }); x.when(() => x.s.ip); } },
      { say: 'It wants to ask the DNS server, which is outside. So it needs the MAC address of the router: **ARP**.', do: x => { lookup(x.dev.laptop, 'www.lahore.example', a => { x.s.a = a; }); x.when(() => entry(x, f => f.arp?.op === 2, 'in')); } },
      { say: '**DNS**: the question travels through the switch, the router and its NAT. The resolver asks around the world.', do: x => x.when(() => x.s.a) },
      { say: 'Now the address is known. **TCP** shakes hands with the server in Lahore.', do: x => { x.go('country'); webGet(x.dev.laptop, x.s.a, 'www.lahore.example', ['/', '/style.css', '/minar.jpg'], { onPage: p => { if (p === '/minar.jpg') x.s.pic = true; }, onDone: r => { x.s.end = r; } }); x.when(() => entry(x, isOk, 'in')); } },
      { say: '**HTTP**: the page, the style and the picture arrive, packet by packet.', do: x => { x.go(...office); x.when(() => x.s.end); } },
      { say: x => `One click, **${x.app.capture.list.length} packets**, and ${new Set(['DHCP', 'ARP', 'DNS', 'TCP', 'HTTP']).size} protocols on top of IP and Ethernet. You now know all of them.`, do: x => { x.shown(() => x.app.pageLoaded?.(x.dev.laptop)); x.panel('packets', { mode: 'list' }); } }
    ]
  }
];
void [isPing, isDhcp, isQuery, isAnswer, isSyn, ms];
