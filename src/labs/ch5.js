// Chapter 5: the control plane. How routers find the way by themselves, inside a company and between companies.
import { isPing, isReply, isSorry, isOspf, isRip, isBgpNews, entry, ms, way } from './tools.js';
import { lookup } from '../net/apps.js';
import { buildPakistan, CITIES } from '../net/pakistan.js';
import { buildCompanies, YT_ROAS } from '../net/companies.js';
import { inNet, ip, ipStr } from '../net/addr.js';

const ping = (x, from, to, then) => x.dev[from].ping(to, { count: 1, wait: 4000, onDone: r => then(r.got ? r.times[0] : null) });
// the cable Sukkur to Multan becomes expensive, at one of its ends
const dear = (x, id) => { const p = x.dev[id].ports.find(q => q.link?.key === 'suk-mul'); x.s.spf = x.count('spf', () => true); x.console(id, ['configure terminal', `interface ${p.name.replace('GigabitEthernet', 'g')}`, 'ip ospf cost 5000', 'end']); x.when(() => x.s.spf.n >= 10); };
const nameOfId = (x, id) => x.net.routers.find(r => r.ospf?.id === id)?.name;
const viaText = (x, from, to) => { const keys = way(x, from, to), names = []; for (const k of keys) { const l = x.net.link(k); names.push(l.kind === 'lan' ? '' : l.name); } return names; };
// BGP: what one company thinks about YouTube's addresses, and where its packets end
const LISTEN = { title: 'The way to 208.65.153.238', small: 'in each company, the longest match', cols: ['Company', 'Best line', 'Companies on the way'], bad: r => r[2].includes('PTCL') };
const ways = (x, addr = '208.65.153.238') => ({ ...LISTEN, rows: () => ['eu', 'jp', 'arelion', 'pccw', 'level3'].map(id => { const r = x.dev[id].lookup(ip(addr)); return [x.net.map.nodes.find(n => n.id === id).name, r?.net != null ? `${ipStr(r.net)}/${r.len}` : 'none', r?.path ? r.path.map(a => x.net.asOf(a).name).join(', ') : r ? 'direct' : 'nobody knows']; }) });
const thief = (x, id) => { const r = x.dev[id].lookup(ip('208.65.153.238')); return r?.path?.includes(17557); };

export default [
  {
    id: 'dijkstra', title: 'How a router finds the shortest way', book: '5.2.1',
    steps: [
      { say: 'Every router knows the whole map and the **cost** of each cable: its length divided by 10. Karachi now looks for the shortest way to everyone.', do: x => { x.s.n = 1; x.panel('table', { custom: { title: 'Dijkstra', small: 'in the router of Karachi', cols: ['Step', 'Nearest router', 'Cost', 'Came from'], rows: () => x.dev.khi.ospf.steps.filter(s => !CITIES[x.net.routers.find(r => r.ospf.id === s.router).id]?.abroad).slice(0, x.s.n).map((s, i) => [i + 1, nameOfId(x, s.router), s.cost, s.via ? nameOfId(x, s.via) : 'start']) } }); x.s.show = () => { const ids = x.dev.khi.ospf.steps.filter(s => !CITIES[x.net.routers.find(r => r.ospf.id === s.router).id]?.abroad).slice(0, x.s.n), keys = []; for (const s of ids) if (s.via) { const a = x.net.routers.find(r => r.ospf.id === s.router).id, b = x.net.routers.find(r => r.ospf.id === s.via).id, l = x.net.links.find(q => q.kind !== 'lan' && ((q.from === a && q.to === b) || (q.from === b && q.to === a))); if (l) keys.push(l.key); } x.mark(keys); }; } },
      { say: 'It always takes the **nearest router** that is not done yet. First Hyderabad, cost 22. Then Sukkur: 22 + 39 = 61.', do: x => { x.s.n = 3; x.s.show(); } },
      { say: 'From each new router it looks whether the others can be reached **more cheaply** through it.', do: x => { x.s.n = 6; x.s.show(); } },
      { say: 'At the end there is one shortest way to everyone. The yellow cables are a tree with **Karachi as its root**.', do: x => { x.s.n = 99; x.s.show(); } },
      { say: 'From this tree the router fills its routing table. Each of the other routers does the same, starting from itself.', do: x => x.panel('table', { what: 'route', id: 'khi' }) }
    ]
  },
  {
    id: 'cut', title: 'A cable breaks in Punjab', book: '5.3', showRouting: true, only: f => isOspf(f) || isPing(f) || isReply(f),
    steps: [
      { say: x => `Packets from Karachi to Lahore go through Multan${x.s.a ? `: **${ms(x.s.a)}**` : ''}. The small yellow packets are **Hello**: the routers greet each other all the time.`, do: x => { x.mark(way(x, 'pc1', 'lhe-pc').length ? way(x, 'resolver', 'lhe-pc') : []); ping(x, 'resolver', x.dev['lhe-pc'].address, t => { x.s.a = t; }); x.when(() => x.s.a && x.passed > 60); } },
      { say: 'A digger cuts the fibre between **Multan and Lahore**. Both routers see at once that the light is gone.', do: x => { x.s.news = x.count('news', () => true); x.mark([]); x.cut('mul-lhe'); x.when(() => x.s.news.n >= 2); } },
      { say: 'They tell their neighbours, who tell their neighbours: **my map has changed**. This is called flooding.', do: x => { x.s.spf = x.count('spf', () => true); x.when(() => x.s.news.n >= 10); } },
      { say: 'Every router now finds its shortest ways again, with Dijkstra. Nobody tells them what to do.', do: x => x.when(() => x.s.spf.n >= 12) },
      { say: x => `The packets go through **Faisalabad**${x.s.b ? `: ${ms(x.s.b)}, ${x.s.b - x.s.a < 1 ? 'almost the same' : `${ms(x.s.b - x.s.a)} more`}` : ''}. The users did not notice anything.`, do: x => { x.mark(way(x, 'resolver', 'lhe-pc')); ping(x, 'resolver', x.dev['lhe-pc'].address, t => { x.s.b = t; }); x.when(() => x.s.b); } }
    ]
  },
  {
    id: 'single', title: 'A city with only one cable', book: '5.3 and 5.6', showRouting: true, only: f => (isOspf(f) && f.ip.ospf.type !== 5) || isPing(f) || isReply(f) || isSorry(f), // without the confirmations, which take long over the satellite
    steps: [
      { say: x => `Muzaffarabad has **only one cable**, to Islamabad. A packet from the office in Karachi to the shawl shop and back takes${x.s.a ? ` **${ms(x.s.a)}**` : ' a moment'}.`, do: x => { x.mark(way(x, 'resolver', 'muz-pc')); ping(x, 'pc1', x.dev['muz-pc'].address, t => { x.s.a = t; }); x.when(() => x.s.a); } },
      { say: 'A landslide cuts the cable. The router in Islamabad sees it at once and tells all the others.', do: x => { const net = x.dev['muz-pc'].card.ip, line = id => x.dev[id].lookup(net); x.s.spf = x.count('spf', () => true); x.panel('table', { custom: { title: 'The way to Muzaffarabad', small: '198.18.12.0/24 in four routing tables', cols: ['Router', 'Next router', 'Cost'], bad: r => r[1] === 'no line', rows: () => ['isb', 'lhe', 'suk', 'khi'].map(id => { const r = line(id); return [x.dev[id].name, r ? x.app.nameOfIp(r.via) : 'no line', r ? r.metric ?? '' : '']; }) } }); x.go('country', null, null, 'north'); x.mark([]); x.cut('isb-muz'); x.note('muz', 'cut off'); x.when(() => x.s.spf.n >= 12); } },
      { say: 'Each router looks for **another way**, as in Punjab. But there is none. So they all delete the line for Muzaffarabad.', do: x => x.when(() => x.passed > 300) },
      { say: 'The office tries again. The first router, in Karachi, already says **network unreachable**. The packet does not even leave the city.', do: x => { x.close(); x.hush(); x.go('country'); x.capture('pc1'); x.dev.pc1.ping(x.dev['muz-pc'].address, { count: 1, wait: 2000 }); x.when(() => entry(x, isSorry, 'in')); } },
      { say: x => `The cable is repaired. The two routers say Hello, compare their maps, and the packets flow again${x.s.b ? `: **${ms(x.s.b)}**` : ''}.`, do: x => { x.go('country', null, null, 'north'); x.repair('isb-muz'); x.shown(() => x.mark(way(x, 'resolver', 'muz-pc'))); const again = () => ping(x, 'pc1', x.dev['muz-pc'].address, t => { x.s.b = t; if (!t) x.sim.in(200, again); }); x.sim.in(400, again); x.when(() => x.s.b); } },
      { say: 'Lahore has **three** cables. If one breaks, the packets take another. Routers can only choose between cables that exist, so every city needs at least two.', do: x => x.mark(['mul-lhe', 'fsd-lhe', 'lhe-isb']) }
    ]
  },
  {
    id: 'cost', title: 'Close a road without cutting it', book: '5.3',
    steps: [
      { say: 'The cable Sukkur to Multan needs repair tonight. If we just cut it, the packets that are on it are **lost**.', do: x => x.mark(way(x, 'resolver', 'lhe-pc')) },
      { say: 'So first we make it **expensive**: cost 5000 instead of 57, on the router in Sukkur.', do: x => dear(x, 'suk') },
      { say: 'A cost counts for one direction only. So we type the same in **Multan**, for the way back.', do: x => dear(x, 'mul') },
      { say: 'The routers look for a cheaper way, and all packets move **before** anything is switched off.', do: x => { x.close(); x.mark(way(x, 'resolver', 'lhe-pc')); ping(x, 'resolver', x.dev['lhe-pc'].address, t => { x.s.t = t; }); x.when(() => x.s.t); } },
      { say: x => `A ping now takes **${ms(x.s.t)}**, the way through Quetta and Peshawar. The cable is empty, and the workers can start.` }
    ]
  },
  {
    id: 'aae1', title: 'AAE-1 breaks, January 2025', book: '5.3 and 1.3', view: ['world', null, null, 'west'],
    steps: [
      { say: 'Most packets from Pakistan to Europe go through the sea. The shortest cable here is **AAE-1**.', do: x => { x.mark(['aae1']); ping(x, 'resolver', '203.0.113.80', t => { x.s.a = t; }); x.when(() => x.s.a); } },
      { say: 'On **2 January 2025** AAE-1 broke near Qatar, and the internet in Pakistan became slow.', do: x => { x.s.spf = x.count('spf', e => e.device.id === 'khi'); x.mark([]); x.cut('aae1'); x.when(() => x.s.spf.n >= 1); } },
      { say: x => `The routers move everything to the next cable, **IMEWE**. ${x.s.b ? `A ping still takes ${ms(x.s.b)}, so that is no problem.` : ''}`, do: x => { x.mark(way(x, 'resolver', 'video')); ping(x, 'resolver', '203.0.113.80', t => { x.s.b = t; }); x.when(() => x.s.b); } },
      { say: x => `So why was it slow? IMEWE is **narrower**: 12 instead of 20 Mbit/s here. Now everyone shares it${x.s.f?.done ? ' and the queue is long' : ''}.`, do: x => { x.net.link('imewe').resetUse?.(); for (let i = 0; i < 4; i++) x.send('file', ['resolver', 'lhe-pc', 'isb-pc', 'hyd-pc'][i], 'video'); x.fixed(260); x.when(() => x.net.link('imewe').dir[1].q.length > 40 || x.passed > 3000); } }
    ]
  },
  {
    id: 'redsea', title: 'The Red Sea, September 2025', book: '5.3 and 1.3', view: ['world', null, null, 'west'],
    steps: [
      { say: 'Almost all cables from Asia to Europe lie in the same narrow **Red Sea**. On 6 September 2025 two of them were cut near Jeddah.', do: x => { x.mark(['imewe', 'seamewe4']); x.s.spf = x.count('spf', e => e.device.id === 'khi'); x.when(() => x.passed > 5); } },
      { say: '**IMEWE and SEA-ME-WE 4** are gone. AAE-1 still works, so packets to Europe are still fast, but there is much less room.', do: x => { x.mark([]); x.cut('imewe'); x.cut('seamewe4'); ping(x, 'resolver', '203.0.113.80', t => { x.s.a = t; }); x.when(() => x.s.a && x.s.spf.n); } },
      { say: 'What if AAE-1 broke too? This did not happen. Let us try it.', do: x => { x.s.n0 = x.s.spf.n; x.cut('aae1'); x.when(() => x.s.spf.n > x.s.n0 && x.passed > 400); } },
      { say: x => `The packets go the **other way round the Earth**: Singapore, America, then Europe. ${x.s.b ? `**${ms(x.s.b)}** instead of ${ms(x.s.a)}.` : ''}`, do: x => { x.go('world', null, null, 'east'); x.mark(way(x, 'resolver', 'video')); ping(x, 'resolver', '203.0.113.80', t => { x.s.b = t; }); x.when(() => x.s.b); } },
      { say: 'Two lessons. The internet **heals itself** if there is any other way. And it is dangerous to put all cables into one sea.' }
    ]
  },
  {
    id: 'rip', title: 'Two confused routers', book: '5.2.2', view: ['country', null, null, 'north'], showRouting: true, only: isRip, talk: false, net: () => { const n = buildPakistan({ routing: 'rip', rip: { splitHorizon: 'off' }, warmMs: 100000 }); n.cut('pakchinafibre'); n.sim.runFor(400000); return n; }, // without the way through China, Gilgit hangs on one cable
    steps: [
      { say: 'An older way: **RIP**. A router has no map. It only tells its neighbours: I can reach Gilgit in so many steps.', do: x => { const net = x.dev['gil-pc'].card.ip, m = id => { const r = x.dev[id].rip.known; for (const q of r.values()) if (inNet(net, q.net, q.len) && q.len === 24) return q; return null; }; x.s.m = m; x.panel('table', { custom: { title: 'How far is Gilgit?', small: 'what each router believes', cols: ['Router', 'Steps', 'Next router'], rows: () => ['isb', 'pew', 'lhe', 'fsd'].map(id => { const q = m(id); return [x.dev[id].name, !q ? 'unknown' : q.metric >= 16 ? '16: not reachable' : q.metric, q && q.metric < 16 ? x.app.nameOfIp(q.via) : '']; }) } }); x.sim.runFor(1); } },
      { say: x => `The cable to Gilgit is cut. Islamabad knows at once. But before it can say so, ${x.s.liar ? `**${x.s.liar} says: I can reach Gilgit in ${x.s.lie}**` : 'a neighbour speaks'}.`, do: x => { const c = x.count('send', t => t.from.device.id === 'isb' && isRip(t.frame)); x.dev.isb.rip.triggered = false; x.sim.runTill(() => c.n >= 4, 60000); x.sim.on('rip', e => { if (!x.s.liar && e.device.id === 'isb' && e.len === 24 && inNet(x.dev['gil-pc'].card.ip, e.net, 24) && e.metric < 16) { x.s.liar = x.app.nameOfIp(e.from); x.s.lie = e.metric - 1; } }); x.cut('isb-gil'); x.fixed(6000); x.when(() => { const q = x.s.m('isb'); return q && q.metric < 16 && q.metric > 2; }); }, limit: 200000 },
      { say: 'Islamabad believes it. It does not know that this way goes **through Islamabad itself**.', do: x => { x.fixed(9000); x.when(() => { const q = x.s.m('isb'); return q && q.metric >= 7; }); }, limit: 400000 },
      { say: 'They count up together, step by step, until **16, which means infinity**. All this time the packets run in circles.', do: x => { x.fixed(16000); x.when(() => { const q = x.s.m('isb'); return !q || q.metric >= 16; }); }, limit: 900000 },
      { say: 'The cure is called **split horizon**: never tell a neighbour about a way that you learned from that neighbour. OSPF has no such problem, because it has a map.' }
    ]
  },
  {
    id: 'bgp', title: 'How companies find each other', book: '5.4', view: ['world', null, null, 'pole'], showRouting: true, net: () => buildCompanies({ warmMs: 0 }), only: f => f.ip?.proto === 'tcp' && f.ip.tcp.len > 0,
    steps: [
      { say: 'The internet is many companies, seen here from above the North Pole. Each has a number, its **AS number**. PTCL is AS 17557.', do: x => x.when(() => x.passed > 40) },
      { say: 'Their routers talk **BGP** over TCP. Each company says: these addresses are mine.', do: x => { x.when(() => x.passed > 1500); } },
      { say: 'The news is passed on, and every company **adds its own number**. So everyone can see which companies are on the way.', do: x => { x.panel('table', { custom: ways(x) }); } },
      { say: 'A company does not look for the fastest way. First comes **money**: a customer’s way pays, a provider’s way costs. Then the shortest list of companies wins.' },
      { say: 'Open one: an **UPDATE** has the network, the AS path and the next router. The whole internet is held together by these.', do: x => { const c = x.dev.arelion; void c; x.app.captureAt('eu'); x.dev.yt.bgp.withdraw('208.65.152.0/22'); x.sim.runFor(2500); x.dev.yt.bgp.announce('208.65.152.0/22'); x.sim.runFor(2500); x.packet(f => isBgpNews(f) && f.ip.tcp.stream.startsIn(f.ip.tcp.off, f.ip.tcp.len).msg.nlri.length > 0, { open: 'BGP', field: 'AS path' }); } }
    ]
  },
  {
    id: 'youtube', title: 'Pakistan takes down YouTube, 2008', book: '5.4', view: ['world', null, null, 'pole'], net: () => buildCompanies(),
    steps: [
      { say: 'February 2008. YouTube says: **208.65.152.0/22** is mine. A PC in Prague and a PC in Tokyo can reach it.', do: x => { x.mark([...way(x, 'eu-pc', 'yt-web'), ...way(x, 'jp-pc', 'yt-web')]); for (const id of ['eu-pc', 'jp-pc']) ping(x, id, '208.65.153.238', t => { x.s[id] = t; }); x.when(() => x.s['eu-pc'] && x.s['jp-pc']); } },
      { say: 'PTCL is told to block YouTube in Pakistan. It tells its own routers: **208.65.153.0/24** is here, and throws those packets away.', do: x => { x.mark([]); x.dev.ptcl.hole('208.65.153.0/24'); x.note('ptcl', '208.65.153.0/24 is here'); x.panel('table', { custom: ways(x) }); } },
      { say: 'By mistake this also goes out to its provider PCCW. PCCW does not check it, and **tells the whole world**.', do: x => { x.dev.ptcl.bgp.announce('208.65.153.0/24'); x.when(() => ['eu', 'jp', 'level3', 'arelion'].every(id => thief(x, id))); } },
      { say: 'A /24 is more exact than a /22, and **the longest match wins**. All of YouTube’s visitors are now sent to Pakistan, and lost there.', do: x => { x.close(); x.mark([...way(x, 'eu-pc', '208.65.153.238'), ...way(x, 'jp-pc', '208.65.153.238')]); x.s.d = x.count('drop', e => e.device?.id === 'ptcl'); for (const id of ['eu-pc', 'jp-pc']) ping(x, id, '208.65.153.238', () => {}); x.when(() => x.s.d.n >= 2); } },
      { say: 'After 80 minutes YouTube announces the same /24. Europe is nearer to YouTube and comes back. **Japan is nearer to PTCL** and does not.', do: x => { x.hush(); x.mark([]); x.panel('table', { custom: ways(x) }); x.dev.yt.bgp.announce('208.65.153.0/24'); x.when(() => !thief(x, 'eu') && x.passed > 700); } },
      { say: 'Then YouTube announces two halves, **two /25**. These are even more exact, so everyone comes back. In the end PCCW stopped the wrong message.', do: x => { x.dev.yt.bgp.announce('208.65.153.0/25'); x.dev.yt.bgp.announce('208.65.153.128/25'); x.when(() => !thief(x, 'jp') && x.passed > 700); } }
    ]
  },
  {
    id: 'rpki', title: 'The cure: signed papers', book: '5.4 (RPKI)', view: ['world', null, null, 'pole'], net: () => buildCompanies({ roas: YT_ROAS, guards: ['pccw', 'level3', 'arelion'] }),
    steps: [
      { say: 'Today a company can sign a paper: **only AS 36561 may announce 208.65.152.0/22**. This system is called RPKI.', do: x => { x.panel('table', { custom: { title: 'Signed papers', small: 'everybody can check them', cols: ['Network', 'Who may announce it', 'Not smaller than'], rows: () => [['208.65.152.0/22', 'AS 36561, YouTube', '/24']] } }); } },
      { say: 'PTCL makes the same mistake again: **208.65.153.0/24 is here**.', do: x => { x.s.no = x.count('table', e => e.what === 'rov'); x.dev.ptcl.hole('208.65.153.0/24'); x.note('ptcl', '208.65.153.0/24 is here'); x.dev.ptcl.bgp.announce('208.65.153.0/24'); x.when(() => x.s.no.n >= 1); } },
      { say: 'PCCW looks at the paper. AS 17557 is not allowed to say this, so the message is **invalid** and is thrown away.', do: x => { x.note('pccw', 'Invalid: refused'); x.panel('table', { custom: ways(x) }); } },
      { say: x => `The world does not notice anything. Prague still reaches YouTube${x.s.t ? ` in **${ms(x.s.t)}**` : ''}. It only works if the big companies check.`, do: x => { x.hush('n-ptcl'); x.mark(way(x, 'eu-pc', 'yt-web')); ping(x, 'eu-pc', '208.65.153.238', t => { x.s.t = t; }); x.when(() => x.s.t); } }
    ]
  },
  {
    id: 'facebook', title: 'Facebook disappears, 2021', book: '5.4 and 2.4', view: ['world', null, null, 'pole'], net: () => buildCompanies({ who: 'fb' }),
    steps: [
      { say: x => `A PC in Pakistan opens facebook.com. DNS finds the address${x.s.a ? `: **${x.s.a}**` : ''}.`, do: x => { x.capture('resolver'); lookup(x.dev['pk-pc'], 'facebook.com', a => { x.s.a = a && ipStr(a); }); x.when(() => x.s.a); } },
      { say: 'On 4 October 2021 a wrong command cut Facebook’s own network. Its routers told the world: **forget our addresses**.', do: x => { x.s.n = x.count('bgp', e => !e.best); for (const p of ['129.134.30.0/23', '157.240.0.0/16']) x.dev.fb.bgp.withdraw(p); x.note('fb', 'forget us'); x.when(() => x.s.n.n >= 8); } },
      { say: 'The old answer is forgotten after a minute. The PC asks again, but **nobody can reach Facebook’s name servers**.', limit: 200000, do: x => { x.hush(); x.sim.runFor(61000); x.dev['pk-pc'].names?.clear(); lookup(x.dev['pk-pc'], 'facebook.com', (a, i) => { x.s.fail = i?.error || 'none'; }); x.when(() => x.s.fail); } },
      { say: 'For the world, facebook.com **did not exist**, for about 6 hours. Its own engineers were locked out too, because their tools used the same network.' },
      { say: 'The addresses are announced again, and the name is back.', do: x => { for (const p of ['129.134.30.0/23', '157.240.0.0/16']) x.dev.fb.bgp.announce(p); x.sim.runFor(1500); lookup(x.dev['pk-pc'], 'facebook.com', a => { x.s.b = a; }); x.when(() => x.s.b); } }
    ]
  }
];
void [entry, viaText, isReply];
