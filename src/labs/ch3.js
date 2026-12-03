// Chapter 3: transport. UDP, and everything TCP does so that a file arrives whole and nobody blocks the road.
import { isSyn, isSynAck, isFin, isGet, entry, ms, sec, speedOf } from './tools.js';
import { webGet, voiceCall, reliableSend } from '../net/apps.js';
import { buildPakistan } from '../net/pakistan.js';
import { cwndOf } from '../app/graph.js';
import { FLAG } from '../net/encode.js';

const WEB = '198.18.2.80', SITE = 'www.lahore.example';
// let the web server use a certain TCP, and keep its connections so that we can draw them
function serverTcp(net, opts = {}, list = []) { const l = net.dev.web.listeners.get(80), on = l.onConnection; l.opts = { ...l.opts, ...opts }; l.onConnection = c => { if (opts.startCwnd) c.startCwnd = opts.startCwnd; list.push(c); on(c); }; return list; }
const cwnd = c => cwndOf(c);
// lose one packet of a kind, once
function loseOnce(x, key, test) { const l = x.net.link(key); let done = false; l.lose = f => { if (done || !test(f)) return false; done = true; x.s.lost = f; return true; }; }
const rdt = (mode, window, packets = 8) => x => { x.capture('pew-pc'); loseOnce(x, 'lhe-isb', f => f.ip?.udp?.seq === 2); x.panel('arrows', { hosts: ['pew-pc', 'lhe-pc'], title: 'Packets and their ACKs', small: 'packet 2 gets lost', max: 60 }); x.s.r = reliableSend(x.dev['pew-pc'], x.dev['lhe-pc'], { mode, window, packets, timeout: 60, onDone: r => { x.s.end = r; } }); };
const ackCount = (x, n) => x.app.capture.list.filter(e => e.way === 'in' && e.frame.ip?.udp?.ack != null).length >= n;

export default [
  {
    id: 'hello', title: 'Hello and goodbye', book: '3.5.6', view: ['country', null, null, 'middle'],
    steps: [
      { say: 'Before two programs can talk over **TCP**, they shake hands. The PC in Hyderabad sends a **SYN**: hello, can we talk?', do: x => { x.capture('hyd-pc'); x.panel('arrows', { hosts: ['hyd-pc', 'web'], title: 'One TCP connection' }); x.s.c = x.dev['hyd-pc'].connect(WEB, 80, {}); x.when(() => entry(x, isSyn, 'out') && x.sim.now > x.t0 + 7.4); } },
      { say: 'The server in Lahore answers **SYN ACK**: yes, and can you hear me too?', do: x => x.when(() => entry(x, isSynAck, 'in')) },
      { say: 'The PC sends an **ACK**: I hear you. After these three packets the connection is open on both sides.', do: x => x.when(() => x.dev.web.conns.size && [...x.dev.web.conns.values()][0].established) },
      { say: 'Both sides also agreed on a first **sequence number**. From now on every byte has a number, so nothing can get lost unseen.', do: x => x.packet(isSyn, { open: 'TCP', field: 'Sequence' }) },
      { say: 'At the end each side says goodbye with a **FIN**, and each goodbye gets an ACK.', do: x => { x.panel('arrows', { hosts: ['hyd-pc', 'web'], title: 'One TCP connection' }); [...x.dev.web.conns.values()][0].onPeerClose = c => c.close(); x.s.c.close(); x.when(() => x.app.capture.list.filter(e => isFin(e.frame)).length >= 2 && x.passed > 40); } }
    ]
  },
  {
    id: 'ports', title: 'Two tabs, one computer', book: '3.2', view: ['country', null, null, 'middle'],
    steps: [
      { say: 'Two tabs in the same browser open the same website. Both packets go to the **same address** and to port 80.', do: x => { x.capture('hyd-pc'); serverTcp(x.net, {}, (x.s.list = [])); for (let i = 0; i < 2; i++) x.sim.in(i * 4, () => webGet(x.dev['hyd-pc'], WEB, SITE, ['/'], {})); x.when(() => x.s.list.length === 2 && x.s.list.every(c => c.established)); } },
      { say: 'How does the PC know which answer is for which tab? Each tab has its own **source port**. Look at the second column.', do: x => x.panel('table', { custom: { title: 'Connections', small: 'of the web server in Lahore', cols: ['From', 'Their port', 'To my port'], rows: () => x.s.list.map(c => [x.app.nameOfIp(c.raddr), c.rport, c.lport]) } }) },
      { say: 'The port numbers are the first thing in the **TCP** layer. Port 80 always means web, 53 means DNS, 25 means email.', do: x => x.packet(isSyn, { open: 'TCP', field: 'Source port' }) }
    ]
  },
  {
    id: 'udp', title: 'A phone call does not wait', book: '3.3 and 3.5.4', talk: false, view: ['country', null, null, 'north'],
    steps: [
      { say: 'The cable between Lahore and Islamabad is damaged: it **loses 1 packet in 10**. First a phone call, over **UDP**.', do: x => { x.net.link('lhe-isb').loss = 0.1; x.mark(['lhe-isb']); voiceCall(x.dev['lhe-pc'], x.dev['isb-pc'], { seconds: 2, onDone: r => { x.s.v = r; } }); x.fixed(240); x.when(() => x.s.v); } },
      { say: x => `**${x.s.v.got} of ${x.s.v.sent}** pieces of voice arrived. The lost ones are gone: you hear a small click, but the call never stops.` },
      { say: 'Now a file of 300 KB over the same bad cable, with **TCP**.', do: x => { x.dev.web.pages['/file'] = { type: 'application/zip', len: 3e5 }; serverTcp(x.net, {}, (x.s.list = [])); webGet(x.dev['isb-pc'], WEB, SITE, ['/file'], { onPage: (p, i) => { x.s.f = i; } }); x.fixed(300); x.when(() => x.s.f); } },
      { say: x => `Every byte arrived. TCP noticed each hole and sent **${x.s.list[0].stats.resent} packets again**. It took ${sec(x.s.f.ms)}: a file can wait, a voice cannot.` }
    ]
  },
  {
    id: 'lost', title: 'A lost packet comes back', book: '3.5.4', view: ['country', null, null, 'middle'],
    steps: [
      { say: 'A picture comes from Lahore in 6 packets. We destroy **the second one** on the way.', do: x => { x.capture('hyd-pc'); loseOnce(x, 'suk-mul', f => f.ip?.tcp?.len > 900 && f.ip.tcp.relSeq > 1300); x.panel('arrows', { hosts: ['hyd-pc', 'web'], title: 'A hole in the data' }); serverTcp(x.net, {}, (x.s.list = [])); webGet(x.dev['hyd-pc'], WEB, SITE, ['/minar.jpg'], { onDone: r => { x.s.end = r; } }); x.when(() => x.s.lost); } },
      { say: 'The PC sees the hole. For every packet after it, it repeats the same ACK: **I am still waiting for this byte**.', do: x => x.when(() => x.s.list[0].stats.fast) },
      { say: 'Three repeated ACKs are a clear sign. The server sends the missing packet again at once: a **fast retransmit**.', do: x => x.when(() => x.s.end) },
      { say: 'The picture is whole. In Wireshark the repeated packet is black: **TCP Retransmission**.', do: x => x.panel('packets', { mode: 'list' }) }
    ]
  },
  {
    id: 'wait', title: 'Stop and wait', book: '3.4.1', view: ['country', null, null, 'north'],
    steps: [
      { say: 'How can you send safely over a cable that loses packets? The simplest idea: send **one packet, wait for its ACK**, then send the next.', do: x => { rdt('wait', 1, 6)(x); x.when(() => ackCount(x, 2)); } },
      { say: 'Packet 2 is lost. No ACK comes, so a **timer** runs out and the packet is sent again.', do: x => x.when(() => ackCount(x, 3)) },
      { say: 'It works, but look at the gaps. Nearly all the time the cable is **empty**, because the sender is waiting.', do: x => x.when(() => x.s.end) },
      { say: x => `6 packets took **${ms(x.s.end.ms)}**. The next two scenarios do better: they send several packets before the first ACK.` }
    ]
  },
  {
    id: 'gbn', title: 'Go-Back-N', book: '3.4.3', view: ['country', null, null, 'north'],
    steps: [
      { say: 'Now the sender may have **4 packets** on the way at the same time. That is its window.', do: x => { rdt('gbn', 4)(x); x.when(() => x.s.lost); } },
      { say: 'Packet 2 is lost. Packet 3 arrives, but the receiver only wants them in order, so it **throws 3 away**, and 4 and 5 too.', do: x => x.when(() => x.s.r.again > 0) },
      { say: 'The timer runs out. The sender **goes back** to packet 2 and sends everything after it again.', do: x => x.when(() => x.s.end) },
      { say: x => `Simple for the receiver, but **${x.s.end.again} packets** had to be sent again because of one loss. Time: ${ms(x.s.end.ms)}.` }
    ]
  },
  {
    id: 'sr', title: 'Selective Repeat', book: '3.4.4', view: ['country', null, null, 'north'],
    steps: [
      { say: 'The same window of 4, the same lost packet. But this receiver **keeps** packets that come too early.', do: x => { rdt('sr', 4)(x); x.when(() => x.s.lost); } },
      { say: 'Packets 3, 4 and 5 are kept, and each gets its own ACK. Only number 2 is missing.', do: x => x.when(() => x.s.r.again > 0) },
      { say: 'Each packet has its own timer, so **only packet 2** is sent again.', do: x => x.when(() => x.s.end) },
      { say: x => `**${x.s.end.again} packet** sent again, ${ms(x.s.end.ms)}. Real TCP is a mix of these two ideas.` }
    ]
  },
  {
    id: 'slow', title: 'Slow start', book: '3.7.1', talk: false, view: ['country', null, null, 'middle'],
    steps: [
      { say: 'A big download from Lahore to Quetta. TCP does not know how fast the way is, so it starts with **1 packet**.', do: x => { x.net.link('uet-pew').queueLimit = 22; serverTcp(x.net, { startCwnd: 1, algo: 'reno' }, (x.s.list = [])); x.s.g = webGet(x.dev['uet-pc'], WEB, SITE, ['/big'], { onDone: () => { x.s.end = true; } }); x.panel('graph', { title: 'How many packets on the way', small: 'the congestion window of the server', unit: 'packets', lines: [{ name: 'window', points: () => cwnd(x.s.list[0])() }], note: 'A circle marks a lost packet.' }); x.fixed(22); x.when(() => x.s.list[0]?.cwnd > 5 * 1460); } },
      { say: 'For every ACK it sends one more. So it doubles on every trip: **1, 2, 4, 8, 16**. This is called slow start, but it is very fast.', do: x => { x.fixed(28); x.when(() => x.s.list[0].log.some(e => e.event === 'fast' || e.event === 'timeout')); } },
      { say: 'Too much! A router’s queue is full and a packet is lost. TCP cuts its window **in half**.', do: x => { x.fixed(60); x.wait(250); } },
      { say: 'Now it is careful and adds only **1 packet per trip**, until the next loss. This saw is how TCP looks for the right speed, all the time.', do: x => { x.fixed(900); x.when(() => x.passed > 2200 || x.s.end); } }
    ]
  },
  {
    id: 'fair', title: 'Two people, one cable', book: '3.7.2', talk: false, view: ['country', null, null, 'middle'],
    steps: [
      { say: 'Ali in the hospital in Quetta starts a download. The cable to Quetta carries 10 Mbit/s, and he gets **all of it**.', do: x => { x.dev.web.pages['/film'] = { type: 'video/mp4', len: 3e7 }; x.net.link('uet-pew').queueLimit = 22; serverTcp(x.net, {}, (x.s.list = [])); x.s.v = speedOf(x, [() => x.s.list[0], () => x.s.list[1]]); webGet(x.dev['uet-pc'], WEB, SITE, ['/film'], {}); x.mark(['uet-pew']); x.panel('graph', { title: 'Speed of each download', unit: 'Mbit/s', limit: 10, limitName: 'the cable', lines: [{ name: 'Ali', points: x.s.v.points(0) }, { name: 'Sana', points: x.s.v.points(1) }] }); x.fixed(900); x.wait(2500); } },
      { say: 'Sana starts too. Nobody tells Ali’s computer to slow down. It only sees that **more packets get lost**.', do: x => { webGet(x.dev['uet-pc'], WEB, SITE, ['/film'], {}); x.fixed(1200); x.wait(4000); } },
      { say: 'After a few seconds both have **about half**. No boss and no rules on the cable: TCP shares by itself.', do: x => { x.fixed(2600); x.wait(9000); } },
      { say: 'This is why the internet is slow for everyone at 9 pm, but does not break down.' }
    ]
  },
  {
    id: 'algos', title: 'Tahoe, Reno, CUBIC', book: '3.7.1', talk: false, view: ['country', null, null, 'middle'],
    steps: [
      { say: 'Three versions of TCP, the same download to Quetta. First **Tahoe** (1988): after a loss it starts again from 1 packet.', do: x => { const run = algo => { const n = buildPakistan(); n.link('uet-pew').queueLimit = 12; const list = serverTcp(n, { algo, startCwnd: 1 }, []); n.dev.web.pages['/film'] = { type: 'video/mp4', len: 3e7 }; webGet(n.dev['uet-pc'], WEB, SITE, ['/film'], {}); n.sim.runFor(9000); const c = list[0], t0 = c.log[0].t; return { points: cwndOf(c)().map(([t, v, e]) => [t - t0, v, e]).filter(q => q[0] < 2500), mbit: c.una * 8 / 9000 / 1000 }; }; x.s.all = Object.fromEntries(['tahoe', 'reno', 'cubic'].map(a => [a, run(a)])); graph(x, ['tahoe']); } },
      { say: '**Reno** (1990) trusts the three repeated ACKs. The way still works, so it only halves its window.', do: x => graph(x, ['tahoe', 'reno']) },
      { say: '**CUBIC** (2008) climbs back fast, waits near the old top, then tries more. Windows, Linux and Android use it today.', do: x => graph(x, ['tahoe', 'reno', 'cubic']) },
      { say: x => `In 9 seconds: Tahoe **${x.s.all.tahoe.mbit.toFixed(1)}**, Reno **${x.s.all.reno.mbit.toFixed(1)}**, CUBIC **${x.s.all.cubic.mbit.toFixed(1)} Mbit/s**. The cable could carry 10.` }
    ]
  },
  {
    id: 'flow', title: 'A slow receiver', book: '3.5.5', talk: false, view: ['country', null, null, 'middle'],
    steps: [
      { say: 'The server in Lahore is fast, but the old PC in Hyderabad reads slowly. Its memory for this connection is only **20 KB**.', do: x => { x.capture('hyd-pc'); const c = webGet(x.dev['hyd-pc'], WEB, SITE, ['/big'], { tcp: { rcvBuf: 20000, readBps: 1.2e6 } }); x.s.c = c; x.panel('bars', { title: 'Memory of the old PC', small: 'for this one connection', rows: () => [{ name: 'Waiting to be read', value: c.buffered, max: 20000, text: `${(c.buffered / 1000).toFixed(0)} KB`, color: '#c4620a' }, { name: 'Still free: the window', value: Math.max(0, 20000 - c.buffered), max: 20000, text: `${(Math.max(0, 20000 - c.buffered) / 1000).toFixed(0)} KB` }] }); x.fixed(14); x.when(() => c.buffered > 17000); } },
      { say: 'In every ACK the PC writes **how much room is left**. This number is the window. It is getting smaller.', do: x => x.packet(f => f.ip?.tcp?.flags === FLAG.ACK && !f.ip.tcp.len && f.ip.tcp.sport !== 80, { open: 'TCP', field: 'Window' }) },
      { say: 'The server obeys. It sends only as much as fits, so the fast server slows down to the speed of the slow PC.', do: x => { const c = x.s.c, t = []; x.sim.every(50, () => t.push([x.sim.now, c.rcvNxt])); x.panel('graph', { title: 'What arrives at the old PC', unit: 'Mbit/s', limit: 1.2, limitName: 'how fast it reads', lines: [{ name: 'speed', points: () => t.slice(6).map(([a, b], i) => [a, (b - t[i][1]) * 8 / 300 / 1000]) }] }); x.fixed(500); x.wait(3000); } },
      { say: 'This is **flow control**: do not drown the receiver. Congestion control is the other one: do not drown the network.' }
    ]
  },
  {
    id: 'synflood', title: 'A thousand hellos', pace: 2.4, book: '3.5.6', talk: false, view: ['country', null, null, 'north'],
    steps: [
      { say: 'A server keeps a note for each SYN that it answers. This one has room for **8 notes**.', do: x => { const w = x.dev.web; w.listeners.get(80).backlog = 8; x.capture('web'); x.panel('table', { custom: { title: 'Half-open connections', small: 'of the web server, room for 8', cols: ['Who said hello', 'Port', 'State'], rows: () => [...w.conns.values()].map(c => [x.app.nameOfIp(c.raddr), c.rport, c.state === 'SYN_RCVD' ? 'waiting for ACK' : c.state.toLowerCase()]), empty: 'Nobody yet.' } }); x.s.ok = x.send('web', 'isb-pc', 'web'); x.when(() => x.s.ok.done); } },
      { say: 'An attacker in Peshawar sends many SYNs with **false addresses**. The server answers people who never asked, and waits.', do: x => { let i = 0; const a = x.dev['pew-pc'], t = x.sim.every(6, () => { if (++i > 60) return t.stop(); a.send(x.dev.web.card.ip, { proto: 'tcp', src: ((192 << 24) | (2 << 8) | (10 + i)) >>> 0, tcp: { sport: 20000 + i, dport: 80, seq: i * 1000, ack: 0, relSeq: 0, relAck: 0, flags: FLAG.SYN, wnd: 65535, mss: 1460, len: 0, off: 0, stream: null } }); }); x.fixed(40); x.when(() => [...x.dev.web.conns.values()].filter(c => c.state === 'SYN_RCVD').length >= 8); } },
      { say: 'A real visitor comes. There is no room for a ninth note, so the visitor’s SYN is **thrown away**.', do: x => { const n = x.count('drop', e => e.why === 'too many half-open connections' && e.packet.src === x.dev['isb-pc'].card.ip); x.dev['isb-pc'].connect(WEB, 80, {}); x.when(() => n.n); } },
      { say: 'The cure is a **SYN cookie**: the server writes its note into its own sequence number, and keeps nothing until the ACK comes back.' }
    ]
  }
];
function graph(x, list) { const n = { tahoe: 'Tahoe', reno: 'Reno', cubic: 'CUBIC' }, c = { tahoe: '#c4620a', reno: '#2f5fb3', cubic: '#01411c' }; x.panel('graph', { title: 'The same download three times', small: 'the congestion window in the first 2.5 seconds', unit: 'packets', lines: list.map(a => ({ name: n[a], color: c[a], points: () => x.s.all[a].points })) }); }
void isGet;
