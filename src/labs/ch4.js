// Chapter 4: the network layer. What a router does with each packet, and the helpers around it.
import { isPing, isReply, isDhcp, isSyn, isSorry, entry, gap, ms, sec, way } from './tools.js';
import { dhcpClient, webGet, voiceCall } from '../net/apps.js';
import { ipStr } from '../net/addr.js';

const farIp = (x, key, city) => { const l = x.net.link(key); return ipStr((l.a.device.id === city ? l.a : l.b).ip); }, short = p => p.name.replace('GigabitEthernet', 'g');
const dh = (x, t) => x.app.capture.list.find(e => isDhcp(e.frame) && e.frame.ip.udp.dhcp.type === t && (t === 1 || t === 3 || e.way === 'in'));

export default [
  {
    id: 'near', title: 'My network or another one?', book: '4.3.2 and 6.4.1', view: ['room', 'khi', 'office'],
    steps: [
      { say: 'The Office PC is **192.168.1.10/24**. The /24 means: every address that begins with 192.168.1 is in my own network.', do: x => { x.capture('pc1'); x.panel('console', { id: 'pc1' }); x.console('pc1', ['ipconfig']); } },
      { say: 'It pings 192.168.1.11. That is **inside**, so the packet goes straight to the Reception PC. No router is needed.', do: x => { x.close(); x.dev.pc1.ping('192.168.1.11', { count: 1 }); x.when(() => x.app.capture.list.filter(e => isReply(e.frame)).length >= 1); } },
      { say: 'Now 198.18.2.80 in Lahore. That is **outside**, so the packet goes to the router, the door to all other networks.', do: x => { x.dev.pc1.ping('198.18.2.80', { count: 1 }); x.when(() => entry(x, f => isPing(f) && ipStr(f.ip.dst) === '198.18.2.80')?.trip.arrive < x.sim.now && x.passed > 0.5); } },
      { say: 'Look inside: the **IP** address is the website’s, but the **MAC** address on the outside is only the router’s. MAC is for the next step, IP for the whole way.', do: x => x.packet(f => isPing(f) && ipStr(f.ip.dst) === '198.18.2.80', { open: 'Ethernet', field: 'Destination' }) }
    ]
  },
  {
    id: 'longest', title: 'The longest match wins', book: '4.2.1', view: ['country', null, null, 'middle'],
    steps: [
      { say: 'This is the **routing table** of Multan. To reach Lahore, 198.18.2.0/24, it uses the direct cable.', do: x => { x.mark(['mul-lhe']); x.panel('table', { what: 'route', id: 'mul', hit: r => r[0] === '198.18.2.0/24' }); } },
      { say: 'We add a second line: the first 16 addresses, **198.18.2.0/28**, should go through Faisalabad.', do: x => { x.console('mul', ['configure terminal', `ip route 198.18.2.0 255.255.255.240 ${farIp(x, 'mul-fsd', 'fsd')}`, 'end', 'show ip route 198.18.2.10']); } },
      { say: 'A packet to 198.18.2.**10** fits both lines. The more exact one, /28, wins. It goes through **Faisalabad**.', do: x => { x.close(); x.capture('mul-pc'); x.mark(way(x, 'mul-pc', 'lhe-pc')); x.dev['mul-pc'].ping('198.18.2.10', { count: 1 }); x.when(() => entry(x, isReply)); } },
      { say: 'A packet to 198.18.2.**80** fits only the /24, so it takes the direct cable. One table, two ways.', do: x => { x.mark(way(x, 'mul-pc', 'web')); x.dev['mul-pc'].ping('198.18.2.80', { count: 1 }); x.when(() => x.app.capture.list.filter(e => isReply(e.frame)).length >= 2); } }
    ]
  },
  {
    id: 'pieces', title: 'A packet that is too big', book: '4.3 (7th edition)', view: ['country', null, null, 'north'],
    steps: [
      { say: 'A cable takes at most **1,500 bytes** at once. We send a ping with 4,000 bytes from Lahore to Islamabad.', do: x => { x.capture('lhe-pc'); x.dev['lhe-pc'].ping(x.dev['isb-pc'].address, { count: 1, len: 4000, wait: 1500, onDone: () => { x.s.first = true; } }); x.when(() => entry(x, f => f.ip?.frag, 'out') && x.passed > 1.2); } },
      { say: 'IP cuts it into **3 pieces**. Every piece is a packet of its own, with the same ID number.', do: x => x.when(() => x.s.first) },
      { say: 'Each piece says where it belongs: the **offset**. The computer at the end puts them together again.', do: x => x.packet(f => f.ip?.frag?.off > 0, { open: 'IP', field: 'offset' }) },
      { say: 'Now we destroy **one** piece. The other two arrive, but they are useless: the whole ping is lost.', do: x => { x.close(); let n = 0; x.net.link('lhe-isb').lose = f => f.ip?.frag && f.ip.frag.off > 0 && n++ === 0; x.dev['lhe-pc'].ping(x.dev['isb-pc'].address, { count: 1, len: 4000, wait: 900, onDone: r => { x.s.r = r; } }); x.when(() => x.s.r); } },
      { say: 'That is why TCP never sends more than 1,460 bytes at once, and why **IPv6** routers do not cut packets at all.' }
    ]
  },
  {
    id: 'dhcp', title: 'A new laptop gets an address', book: '4.3.3', view: ['room', 'khi', 'office'],
    steps: [
      { say: 'A new laptop has no address, and knows nobody. So it shouts to everyone: can anyone give me an address? **DHCP Discover**.', do: x => { x.capture('laptop'); x.net.sim.runFor(0); dhcpClient(x.dev.laptop, () => { x.s.done = true; }); x.when(() => dh(x, 1) && x.passed > 0.25); } },
      { say: 'The router hears it and answers: you can have **192.168.1.100**. This is the Offer.', do: x => x.when(() => dh(x, 2)) },
      { say: 'The laptop says: yes, I will take that one. **Request**. And the router says: done, it is yours. **ACK**.', do: x => x.when(() => dh(x, 5) && x.s.done) },
      { say: 'The router also told it the size of the network, the way out, and the DNS server. Everything it needs.', do: x => x.packet(f => isDhcp(f) && f.ip.udp.dhcp.type === 5, { open: 'DHCP' }) },
      { say: 'Now the laptop can reach the whole world.', do: x => { x.close(); x.s.p = x.send('ping', 'laptop', 'lhe-pc'); x.when(() => entry(x, isReply, 'in')); } }
    ]
  },
  {
    id: 'nat', title: 'One address for a whole office', book: '4.3.4', view: ['room', 'khi', 'office'],
    steps: [
      { say: 'The addresses in this office, 192.168.1.x, are **private**. Millions of offices use the same ones, so they do not work on the internet.', do: x => { x.capture('pc1'); for (const id of ['pc1', 'pc2']) x.dev[id].ping('192.168.1.1', { count: 1 }); x.when(() => x.passed > 1.4); } },
      { say: 'Both PCs open the same website. Watch the **router**.', do: x => { x.panel('table', { what: 'nat', id: 'office' }); for (const id of ['pc1', 'pc2']) webGet(x.dev[id], '198.18.2.80', 'www.lahore.example', ['/'], { onDone: () => { x.s.n = (x.s.n || 0) + 1; } }); x.when(() => x.dev.office.nat.out.size >= 2 && x.passed > 0.6); } },
      { say: 'It replaces each private address by its own public one, **198.18.1.2**, and gives each connection its own port number.', do: x => x.when(() => x.s.n === 2) },
      { say: 'Inside the office the packet says: from **192.168.1.10**.', do: x => { x.close(); x.packet(isSyn, { open: 'IP', field: 'Source' }); } },
      { say: 'The same packet outside says: from **198.18.1.2**. The website never sees the PC. This is NAT.', do: x => { const f = { ...x.seen().find(isSyn) }, e = [...x.dev.office.nat.out.values()].find(q => q.inside === f.ip.src); x.app.panel.open('packet', { frame: { ...f, src: x.dev.office.ports[0].mac, dst: x.dev.khi.ports.find(p => p.len === 24).mac, proto: undefined, ip: { ...f.ip, src: e.outside, ttl: f.ip.ttl - 1, tcp: { ...f.ip.tcp, sport: e.outsidePort } } }, open: 'IP', field: 'Source' }); } }
    ]
  },
  {
    id: 'loop', title: 'A packet that runs in circles', pace: 2, book: '4.3.1', view: ['country', null, null, 'middle'],
    steps: [
      { say: 'Someone made a mistake in Multan: the way to Lahore points **back to Sukkur**. But Sukkur sends Lahore’s packets to Multan.', do: x => { x.console('mul', ['configure terminal', `ip route 198.18.2.0 255.255.255.0 ${farIp(x, 'suk-mul', 'suk')}`, 'end']); x.mark(['suk-mul']); } },
      { say: x => `A ping from Hyderabad is now caught between two routers. Its **TTL** goes down by 1 at each of them${x.s.ttl != null ? `: **${x.s.ttl}**` : ''}.`, do: x => { x.close(); x.capture('hyd-pc'); x.sim.on('route', e => { if (isPing({ ip: e.packet })) { x.s.ttl = e.packet.ttl; x.s.hops = (x.s.hops || 0) + 1; } }); x.shown(() => x.note('mul', () => `TTL ${x.s.ttl ?? 64}`)); x.dev['hyd-pc'].ping('198.18.2.10', { count: 1, wait: 3000, onDone: () => { x.s.end = true; } }); x.when(() => entry(x, isSorry, 'in')); } },
      { say: x => `After **${x.s.hops} routers** the TTL was 0, and the packet was thrown away. Without the TTL it would run forever, and so would all the others.`, do: x => x.hush() },
      { say: 'We delete the wrong line, and the ping arrives.', do: x => { x.console('mul', ['configure terminal', `no ip route 198.18.2.0 255.255.255.0 ${farIp(x, 'suk-mul', 'suk')}`, 'end']); x.mark(way(x, 'hyd-pc', 'lhe-pc')); x.shown(() => x.mark(way(x, 'hyd-pc', 'lhe-pc'))); x.sim.in(5, () => x.dev['hyd-pc'].ping('198.18.2.10', { count: 1 })); x.when(() => x.app.capture.list.some(e => e.at > x.t0 && isReply(e.frame))); } }
    ]
  },
  {
    id: 'firewall', title: 'A firewall rule', pace: 1.9, book: '4.4.3 and 8.9', view: ['country', null, null, 'middle'],
    steps: [
      { say: 'Anyone can ping the computers in Lahore. The company wants to stop that, but the **website must still work**.', do: x => { x.capture('hyd-pc'); x.dev['hyd-pc'].ping('198.18.2.80', { count: 1 }); x.when(() => entry(x, isReply, 'in')); } },
      { say: 'We type an **access list** into the router in Lahore: no ICMP, everything else is fine. Then we hang it on the door to the company.', do: x => { const p = x.dev.lhe.ports.find(q => q.len === 24); x.console('lhe', ['configure terminal', 'access-list 101 deny icmp any any', 'access-list 101 permit ip any any', `interface ${short(p)}`, 'ip access-group 101 out', 'end', 'show access-lists']); } },
      { say: 'The next ping is stopped. The router looks at every packet, **from the first rule to the last**, until one fits.', do: x => { x.close(); x.s.n = x.count('drop', e => e.why === 'a firewall rule says no'); x.dev['hyd-pc'].ping('198.18.2.80', { count: 1 }); x.when(() => x.s.n.n && entry(x, isSorry, 'in')); } },
      { say: x => `But the website opens as always${x.s.w?.done ? `, in ${ms(x.s.w.data.ms)}` : ''}.`, do: x => { x.s.w = x.send('web', 'hyd-pc', 'web'); x.when(() => x.s.w.done); } }
    ]
  },
  {
    id: 'space', title: 'Internet from space', book: '1.2.2 and 1.4', view: ['country', null, null, 'sky'],
    steps: [
      { say: 'No fibre reaches this village near Kharan. Its clinic has a dish and talks to the satellite **PakSat-MM1**.', do: x => { x.capture('khr-pc'); x.dev['khr-pc'].ping(x.dev['lhe-pc'].address, { count: 1, wait: 3000 }); x.when(() => entry(x, isReply, 'in')); } },
      { say: x => `A ping to Lahore takes **${ms(gap(x, isPing, isReply))}**. Over fibre it would be about 20.`, do: x => x.go('world', null, null, 'space') },
      { say: 'This is why. The satellite really is **35,786 km** away, drawn to scale here. Up, down, up and down again: even light needs half a second.' },
      { say: x => `A phone call still works${x.s.v ? `: **${x.s.v.got} of ${x.s.v.sent}** pieces arrived` : ''}. But when you stop talking, you wait half a second for the answer.`, do: x => { x.go('country', null, null, 'sky'); voiceCall(x.dev['khr-pc'], x.dev['lhe-pc'], { seconds: 1, onDone: r => { x.s.v = r; } }); x.fixed(420); x.when(() => x.s.v); } },
      { say: 'Starlink satellites fly 65 times lower, at 550 km. That is why they are so much faster, but thousands of them are needed.' }
    ]
  }
];
void sec;
