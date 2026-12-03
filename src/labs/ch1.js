// Chapter 1: the internet. What a packet is, which way it goes, what makes it slow, and who can read it.
import { isPing, isReply, isSorry, isGet, entry, gap, ms, stream, way } from './tools.js';
import { webGet } from '../net/apps.js';

const DELAYS = { title: 'Where the time goes', cols: ['Cable', 'Waiting', 'Sending', 'Travelling'] };
// follow one ping and write down its three delays on every cable
function follow(x) { const t = x.s.trips = []; let uid = null; x.s.stopFollow?.(); x.s.stopFollow = x.sim.on('send', e => { if (!isPing(e.frame)) return; uid ??= e.frame.ip.uid; if (e.frame.ip.uid === uid && e.link.kind !== 'lan') t.push(e); }); return { ...DELAYS, small: 'one way, Karachi to Lahore', rows: () => { const r = t.map(e => [e.link.name.replace('–', ' to '), ms(e.waited), ms(e.sent - e.start), ms(e.arrive - e.sent)]); if (r.length) r.push(['All together', ms(t.reduce((n, e) => n + e.waited, 0)), ms(t.reduce((n, e) => n + e.sent - e.start, 0)), ms(t.reduce((n, e) => n + e.arrive - e.sent, 0))]); return r; }, empty: 'The packet is on its way.' }; }

// a visitor opens the page in Lahore (its address is already known)
function visit(x, from) { const v = { done: false }; webGet(x.dev[from], '198.18.2.80', 'www.lahore.example', ['/', '/style.css', '/minar.jpg'], { onDone: r => { v.done = true; v.ms = r.ms; x.labs.paint(); }, onFail: () => { v.done = true; } }); return v; }

export default [
  {
    id: 'ping', title: 'One packet to Lahore', book: '1.1 and 5.6',
    steps: [
      { say: 'A computer in Karachi asks a computer in Lahore: **are you there?** This is a ping.', do: x => { x.capture('pc1'); x.send('ping', 'pc1', 'lhe-pc'); x.when(() => entry(x, isReply, 'in')); } },
      { say: x => `The answer came back after **${ms(gap(x, isPing, isReply))}**. Almost all of that time is light travelling through glass.`, do: x => x.mark(way(x, 'resolver', 'lhe-pc')) },
      { say: 'Open the packet. It is like **letters inside letters**: the ping is inside IP, and IP is inside Ethernet. This is called encapsulation.', do: x => x.packet(isPing, { open: 'ICMP' }) },
      { say: 'The **IP** layer has the address of the sender and of the receiver. It is the only layer that a router needs.', do: x => x.packet(isPing, { open: 'IP', field: 'Destination' }) }
    ]
  },
  {
    id: 'trace', title: 'Which way did it go?', book: '1.4.3 and 5.6', pace: 2.2,
    steps: [
      { say: 'A school in Hyderabad wants to see the way to a website in Lahore. **Traceroute** sends a packet that may pass only 1 router.', do: x => { x.capture('hyd-pc'); let n = 0; x.sim.on('icmp', e => { if (e.device.id !== 'hyd-pc') return; const d = Object.values(x.dev).find(q => q.ports.some(p => p.ip === e.packet.src)); n++; x.note(d.id, `router ${n}`); }); x.s.r = x.send('trace', 'hyd-pc', 'web'); x.when(() => entry(x, isSorry, 'in')); } },
      { say: 'That router threw it away and wrote back: **time exceeded**. The next packet may pass 2 routers, then 3, then 4.', do: x => x.when(() => x.s.r.done) },
      { say: x => `Now we know all of them: **${x.s.r.data.filter(h => !h.end).map(h => x.app.nameOfIp(h.from)).join(', ')}**.`, do: x => x.mark(way(x, 'hyd-pc', 'web')) },
      { say: 'The trick is one small number, the **TTL**. Every router takes 1 away, and at 0 the packet is thrown away.', do: x => x.packet(isPing, { open: 'IP', field: 'Time to live', first: true }) }
    ]
  },
  {
    id: 'delays', title: 'Where does the time go?', book: '1.4',
    steps: [
      { say: 'One small ping to Lahore again, but now we write down the time on **every cable**.', do: x => { const T = follow(x); x.panel('table', { custom: T }); x.mark(way(x, 'resolver', 'lhe-pc')); x.send('ping', 'pc1', 'lhe-pc'); x.when(() => x.s.trips.length >= 4 && x.sim.now > x.s.trips[3].arrive); } },
      { say: '**Travelling** (propagation): light needs 5 ms for 1,000 km of glass. Only a shorter cable can help.' },
      { say: '**Sending** (transmission): the router needs time to push out every bit. This packet is 1,400 bytes, so it takes much longer.', do: x => { x.panel('table', { custom: follow(x) }); x.dev.pc1.ping(x.dev['lhe-pc'].address, { count: 1, len: 1372 }); x.when(() => x.s.trips.length >= 4 && x.sim.now > x.s.trips[3].arrive); } },
      { say: '**Waiting** (queuing) is zero here because the cables are empty. The next scenario fills one.' }
    ]
  },
  {
    id: 'queue', title: 'A queue overflows', book: '1.4.2', view: ['country', null, null, 'south'], talk: false,
    steps: [
      { say: 'Karachi sends a video to Quetta, **8 Mbit/s**. The cable can carry 10. No queue, no problem.', do: x => { const l = x.net.link('khi-uet'), d = l.dir[0]; x.s.in = 8; x.mark(['khi-uet']); x.panel('bars', { title: 'Cable Karachi to Quetta', small: 'it can carry 10 Mbit/s', rows: () => [{ name: 'Coming in', value: x.s.in, max: 20, text: x.s.in + ' Mbit/s' }, { name: 'Waiting in the queue', value: d.q.length, max: 64, text: `${d.q.length} of 64 packets`, color: d.q.length > 55 ? '#b92a19' : '#c4620a' }, { name: 'Thrown away', value: d.drops, max: 400, text: `${d.drops} packets`, color: '#b92a19' }] }); x.dev.cdn.ping(x.dev['uet-pc'].address, { count: 1, onReply: r => { x.s.base = r.ms; } }); x.s.a = stream(x, 'cdn', 'uet-pc', 8); x.fixed(60); x.wait(250); } },
      { say: 'Now **14 Mbit/s**. Packets come in faster than they can leave, so they must **wait in a queue** inside the router.', do: x => { x.s.in = 14; x.s.b = stream(x, 'cdn', 'uet-pc', 6, { port: 4001 }); x.fixed(60); x.when(() => x.net.link('khi-uet').dir[0].q.length >= 62); } },
      { say: 'The queue has 64 places and it is full. New packets are thrown away. This is **packet loss**.', do: x => { x.fixed(60); x.wait(250); } },
      { say: x => `The packets that do get through are late: a ping to Quetta takes **${x.s.p ? ms(x.s.p) : 'much longer'}** instead of ${ms(x.s.base)}.`, do: x => { x.fixed(40); x.dev.cdn.ping(x.dev['uet-pc'].address, { count: 80, every: 7.3, wait: 1500, onReply: r => { if (r.ok && !x.s.p) { x.s.p = r.ms; x.labs.paint(); } } }); x.when(() => x.s.p); } }
    ]
  },
  {
    id: 'flood', title: 'An attack on a website', book: '1.6', talk: false,
    steps: [
      { say: x => `A visitor in Karachi opens a website in Lahore. ${x.s.w?.done ? `It takes **${ms(x.s.w.ms)}**.` : ''}`, do: x => { x.s.w = visit(x, 'resolver'); x.fixed(13); x.when(() => x.s.w.done); } },
      { say: 'An attacker controls five computers in other cities. All of them send rubbish to the website: a **denial of service** attack.', do: x => { x.s.bots = ['hyd-pc', 'suk-pc', 'uet-pc', 'gwd-pc', 'mul-pc'].map(id => { x.note(id.slice(0, 3), 'attacks', {}); return stream(x, id, 'web', 7); }); x.mark(['mul-lhe']); x.fixed(40); x.wait(260); } },
      { say: x => `The cable into Lahore is full, so the visitor has to wait. ${x.s.v?.done ? (x.s.v.ms ? `The page took **${(x.s.v.ms / 1000).toFixed(1)} seconds**.` : 'The page **never came**.') : x.passed > 10000 ? 'After 10 seconds the page is **still not there**.' : ''}`, limit: 12000, do: x => { x.s.v = visit(x, 'resolver'); x.fixed(1100); x.when(() => x.s.v.done || x.passed > 10500); } },
      { say: 'The cure is a **firewall rule** in every city: UDP to this website is thrown away at the first router.', do: x => { for (const id of ['hyd', 'suk', 'uet', 'gwd', 'mul']) { const r = x.dev[id], p = r.ports.find(q => q.len === 24); r.acls['110'] = [{ allow: false, proto: 'udp', src: { net: 0, len: 0 }, dst: { net: x.dev.web.card.ip, len: 32 }, port: null }, { allow: true, proto: 'ip', src: { net: 0, len: 0 }, dst: { net: 0, len: 0 }, port: null }]; p.aclIn = '110'; } x.mark([]); x.hush(); x.fixed(200); x.wait(1500); } },
      { say: x => `The rubbish stops at the door, and the visitor gets the page in **${x.s.z?.done ? ms(x.s.z.ms) : 'a moment'}**.`, do: x => { x.s.z = visit(x, 'resolver'); x.fixed(13); x.when(() => x.s.z.done); } }
    ]
  },
  {
    id: 'sniff', title: 'Someone reads your password', book: '1.6 and 6.4', view: ['room', 'khi', 'office'], options: { officeHub: true },
    steps: [
      { say: 'This office still has an old **hub**. A hub is stupid: it repeats everything to every computer.', do: x => { x.capture('pc2'); x.dev.pc1.ping('192.168.1.1', { count: 1 }); x.when(() => entry(x, isReply)); } },
      { say: 'The Office PC logs in to a website that does not use encryption. Watch the Reception PC.', do: x => { webGet(x.dev.pc1, x.dev.web.address, 'www.lahore.example', ['/login?name=ali&password=cricket92']); x.when(() => entry(x, isGet)); } },
      { say: 'The Reception PC got a copy of every packet. In Wireshark the **password** is there in plain letters.', do: x => x.packet(isGet, { open: 'HTTP', field: 'First line' }) },
      { say: 'Two cures. A **switch** sends packets only to the right computer. And **HTTPS** scrambles the words, so a copy is worth nothing.', do: x => x.close() }
    ]
  }
];
