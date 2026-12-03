// The nine cities that we also built in Cisco Packet Tracer, and the comparison with what Cisco's routers said.
import { readFileSync } from 'node:fs';
import { Sim } from '../src/net/sim.js'; import { Link } from '../src/net/link.js'; import { Router } from '../src/net/router.js'; import { Host } from '../src/net/host.js'; import { Switch } from '../src/net/device.js';
import { CITIES, LINKS, distance, MS_PER_KM, ROAD_FACTOR } from '../src/net/pakistan.js'; import { ip, ipStr } from '../src/net/addr.js';

export const USE = ['khi', 'hyd', 'suk', 'mul', 'fsd', 'lhe', 'isb', 'pew', 'uet'];
export function build() {
  const sim = new Sim(7), dev = {}, links = []; for (const id of USE) dev[id] = new Router(sim, id, CITIES[id].name);
  LINKS.filter(([a, b, name]) => USE.includes(a) && USE.includes(b) && !name).forEach(([a, b], i) => { const A = dev[a], B = dev[b], km = Math.round(distance(CITIES[a], CITIES[b]) * ROAD_FACTOR), cost = Math.max(1, Math.round(km / 10)), n = i + 1; const pa = A.addPort(`GigabitEthernet${A.ports.length}/0`, { addr: `10.0.${n}.1`, len: 30, cost }), pb = B.addPort(`GigabitEthernet${B.ports.length}/0`, { addr: `10.0.${n}.2`, len: 30, cost }); const l = new Link(sim, pa, pb, { name: `${CITIES[a].name} to ${CITIES[b].name}`, mbps: 1000, ms: km * MS_PER_KM, km, kind: 'fibre' }); l.key = `${a}-${b}`; links.push(l); });
  for (const id of USE) { const r = dev[id], n = CITIES[id].net, p = r.addPort(`GigabitEthernet${r.ports.length}/0`, { addr: `198.18.${n}.1`, len: 24, cost: 1 }), sw = new Switch(sim, id + '-sw', CITIES[id].name + ' switch'); links.push(new Link(sim, p, sw.addPort('Gig0/1'), { mbps: 1000, kind: 'lan' })); const h = dev[id + '-pc'] = new Host(sim, id + '-pc', `PC ${CITIES[id].name}`, { addr: `198.18.${n}.10`, gw: `198.18.${n}.1` }); links.push(new Link(sim, h.card, sw.addPort('Fa0/1'), { mbps: 100, kind: 'lan' })); p.lan = true; }
  USE.forEach((id, i) => dev[id].startOspf({ id: ip(`1.1.1.${i + 1}`) })); sim.runFor(40000); return { sim, dev, links, net: { sim, dev, links }, cut: k => links.find(l => l.key === k).set(false) };
}

// Reads the answer of "show ip route ospf". A second line without a network is a second way that costs the same.
export function ciscoRoutes(text) {
  const routes = new Map(); let last;
  for (const line of text.split('\n')) { const m = line.match(/^O\s+([\d.]+)(?:\/\d+)? \[110\/(\d+)\] via ([\d.]+)/), more = line.match(/^\s+\[110\/\d+\] via ([\d.]+)/); if (m) { last = { cost: +m[2], via: [m[3]] }; routes.set(m[1], last); } else if (more) last.via.push(more[1]); }
  return routes;
}
// For every router: how many routes PAKNET has, how many of them Cisco has with the same next router and the same cost, and what is different.
export function compare(T, folder = 'docs/packet-tracer/cisco-output') {
  return USE.map(id => {
    const cisco = ciscoRoutes(readFileSync(`${folder}/${CITIES[id].name}.txt`, 'utf8')), mine = T.dev[id].table.filter(r => r.from === 'O'), wrong = []; let twoWays = 0;
    for (const r of mine) { const c = cisco.get(ipStr(r.net)); cisco.delete(ipStr(r.net)); if (c?.cost !== r.metric || !c.via.includes(ipStr(r.via))) wrong.push(ipStr(r.net)); else if (c.via.length > 1) twoWays++; }
    return { name: CITIES[id].name, routes: mine.length, same: mine.length - wrong.length, wrong: [...wrong, ...cisco.keys()], twoWays };
  });
}
export const ciscoTraces = (file = 'docs/packet-tracer/cisco-output/tracert.txt') => [...readFileSync(file, 'utf8').matchAll(/^(before|after), (PC \w+) to (PC \w+): (.+)$/gm)].map(([, when, from, to, way]) => ({ when, from, to, way }));
export const trace = (T, from, to) => { let r; const pc = n => Object.values(T.dev).find(d => d.name === n); pc(from).traceroute(pc(to).address, { onDone: x => { r = x; } }); T.sim.runFor(20000); return r.map(h => ipStr(h.from)).join(' → '); };
