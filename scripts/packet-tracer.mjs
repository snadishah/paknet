// Makes everything needed to build the same network in Cisco Packet Tracer: the commands for each router,
// the steps, and what PAKNET says the routing tables must be. Then you compare them.      node scripts/packet-tracer.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { Sim } from '../src/net/sim.js'; import { Link } from '../src/net/link.js'; import { Router } from '../src/net/router.js'; import { Host } from '../src/net/host.js'; import { Switch } from '../src/net/device.js';
import { CITIES, LINKS, distance, MS_PER_KM, ROAD_FACTOR } from '../src/net/pakistan.js'; import { runningConfig } from '../src/net/config.js'; import { consoleFor } from '../src/net/cli.js'; import { ip, ipStr, prefixStr } from '../src/net/addr.js';

const USE = ['khi', 'hyd', 'suk', 'mul', 'fsd', 'lhe', 'isb', 'pew', 'uet'], out = 'docs/packet-tracer'; mkdirSync(out + '/commands', { recursive: true });
export function build() {
  const sim = new Sim(7), dev = {}, links = []; for (const id of USE) dev[id] = new Router(sim, id, CITIES[id].name);
  LINKS.filter(([a, b, name]) => USE.includes(a) && USE.includes(b) && !name).forEach(([a, b], i) => { const A = dev[a], B = dev[b], km = Math.round(distance(CITIES[a], CITIES[b]) * ROAD_FACTOR), cost = Math.max(1, Math.round(km / 10)), n = i + 1; const pa = A.addPort(`GigabitEthernet${A.ports.length}/0`, { addr: `10.0.${n}.1`, len: 30, cost }), pb = B.addPort(`GigabitEthernet${B.ports.length}/0`, { addr: `10.0.${n}.2`, len: 30, cost }); const l = new Link(sim, pa, pb, { name: `${CITIES[a].name} to ${CITIES[b].name}`, mbps: 1000, ms: km * MS_PER_KM, km, kind: 'fibre' }); l.key = `${a}-${b}`; links.push(l); });
  for (const id of USE) { const r = dev[id], n = CITIES[id].net, p = r.addPort(`GigabitEthernet${r.ports.length}/0`, { addr: `198.18.${n}.1`, len: 24, cost: 1 }), sw = new Switch(sim, id + '-sw', CITIES[id].name + ' switch'); links.push(new Link(sim, p, sw.addPort('Gig0/1'), { mbps: 1000, kind: 'lan' })); const h = dev[id + '-pc'] = new Host(sim, id + '-pc', `PC ${CITIES[id].name}`, { addr: `198.18.${n}.10`, gw: `198.18.${n}.1` }); links.push(new Link(sim, h.card, sw.addPort('Fa0/1'), { mbps: 100, kind: 'lan' })); p.lan = true; }
  USE.forEach((id, i) => dev[id].startOspf({ id: ip(`1.1.1.${i + 1}`) })); sim.runFor(40000); return { sim, dev, links, net: { sim, dev, links }, cut: k => links.find(l => l.key === k).set(false) };
}
const T = build(), say = (dev, line) => { let s = ''; consoleFor(T.net, dev).run(line, t => { s += t + '\n'; }); return s.trim(); };
const ping = (a, b) => { let r; T.dev[a].ping(T.dev[b].address, { count: 2, every: 200, onDone: x => { r = x; } }); T.sim.runFor(5000); return r.got ? `${r.times[1].toFixed(1)} ms` : 'no answer'; }, trace = (a, b) => { let r; T.dev[a].traceroute(T.dev[b].address, { onDone: x => { r = x; } }); T.sim.runFor(20000); return r.map(h => ipStr(h.from)).join(' → '); };
for (const id of USE) writeFileSync(`${out}/commands/${CITIES[id].name}.txt`, runningConfig(T.dev[id], { forPacketTracer: true }).split('\n').filter(l => !/ip ospf network/.test(l)).join('\n') + '\ncopy running-config startup-config\n\n');
const table = id => ['| Network | Next router | Cost |', '|---|---|---|', ...T.dev[id].table.filter(r => r.from === 'O').sort((a, b) => a.net - b.net).map(r => `| ${prefixStr(r.net, r.len)} | ${ipStr(r.via)} | ${r.metric} |`)].join('\n');
const cables = T.links.filter(l => l.kind === 'fibre').map((l, i) => `| ${i + 1} | ${l.a.device.name} | ${l.a.name.replace('GigabitEthernet', 'Gig')} | ${l.b.device.name} | ${l.b.name.replace('GigabitEthernet', 'Gig')} | ${l.a.cost} |`).join('\n');
const before = [['khi-pc', 'lhe-pc'], ['khi-pc', 'isb-pc'], ['uet-pc', 'lhe-pc']].map(([a, b]) => [a, b, trace(a, b), ping(a, b)]), khi = table('khi'), mulR = say(T.dev.mul, 'show ip route'); T.cut('mul-lhe'); T.sim.runFor(60000); const after = before.map(([a, b]) => [a, b, trace(a, b), ping(a, b)]), khi2 = table('khi');
const rows = l => l.map(([a, b, t, p]) => `| ${T.dev[a].name} to ${T.dev[b].name} | ${t} | ${p} |`).join('\n');
writeFileSync(`${out}/expected.md`, `# What PAKNET predicts\n\nMade by \`node scripts/packet-tracer.mjs\` with the same routers, cables, addresses and costs. In Packet Tracer the network, the next router and the cost must be the same. The times are not: Packet Tracer does not know how long the cables are. If Cisco shows two lines for one network, both ways cost the same; PAKNET keeps one of them.\n\n## Routes of Karachi (\`show ip route ospf\`)\n\n${khi}\n\n## Multan, as PAKNET's own console prints it\n\n\`\`\`\n${mulR}\n\`\`\`\n\n## Ways and times\n\n| From, to | Routers on the way (\`tracert\`) | PAKNET's ping |\n|---|---|---|\n${rows(before)}\n\n## After the cable Multan to Lahore is cut\n\n| From, to | Routers on the way | PAKNET's ping |\n|---|---|---|\n${rows(after)}\n\nRoutes of Karachi now:\n\n${khi2}\n`);
writeFileSync(`${out}/README.md`, `# Build it in Packet Tracer

You build the same nine cities in Cisco Packet Tracer and check that Cisco's routers choose **the same ways** as PAKNET's. About 1½ to 2 hours. For the viva this is the strongest proof you can have.

You need: 9 routers, 9 switches, 9 PCs. Save often (Cmd+S).

## 1. Put the routers (25 min)
1. Bottom left: **Network Devices → Routers → PT-Empty** (the generic empty router). Drag 9 of them onto the screen, roughly where the cities are.
2. Click a router → **Physical** tab. Switch the **power off** (the switch on the picture).
3. Drag the module **PT-ROUTER-NM-1CGE** (one copper Gigabit port) into the free slots, **from slot 0 upwards** (slot 0 is the one that becomes Gig0/0). How many each router needs is in the table below.
4. Switch the power **on** again. In the **Config** tab change the display name to the city.

| Router | Modules |
|---|---|
${USE.map(id => `| ${CITIES[id].name} | ${T.dev[id].ports.length} |`).join('\n')}

Check one router first: in the Config tab the ports must be called GigabitEthernet0/0, GigabitEthernet1/0, and so on. If yours are called something else, tell me and I will change the commands.

## 2. Cables between the cities (15 min)
Use **Connections → Copper Cross-Over**. The lights stay red until step 4.

| # | From | Port | To | Port | Cost |
|---|---|---|---|---|---|
${cables}

## 3. A switch and a PC in every city (20 min)
1. **Switches → 2960**, 9 times. **End Devices → PC**, 9 times.
2. Router to switch: **Copper Straight-Through**, from the router's **last** Gig port to the switch's **GigabitEthernet0/1**.
3. Switch to PC: straight-through, **FastEthernet0/1** to **FastEthernet0**.
4. PC → **Desktop → IP Configuration**:

| PC | IP address | Mask | Default gateway |
|---|---|---|---|
${USE.map(id => `| ${CITIES[id].name} | 198.18.${CITIES[id].net}.10 | 255.255.255.0 | 198.18.${CITIES[id].net}.1 |`).join('\n')}

## 4. The commands (15 min)
For each router: click it → **CLI** tab. When it asks *"Would you like to enter the initial configuration dialog?"* type \`no\` and press Return twice. Then open \`commands/<City>.txt\`, copy everything, and paste it (right-click → Paste). The green lights come on when both ends are done.

## 5. Check (15 min)
Wait one minute. Then:
1. Karachi → CLI: \`enable\`, then \`show ip ospf neighbor\`. You should see its neighbours with the state FULL.
2. \`show ip route ospf\`. Compare every line with \`expected.md\`: network, next router, and the second number in the brackets, \`[110/…]\`.
3. PC Karachi → Desktop → Command Prompt: \`ping 198.18.2.10\` and \`tracert 198.18.2.10\`. Compare the routers. The first ping may fail once (that is ARP).
4. Take a screenshot of each for the report.

## 6. Cut a cable (10 min)
1. Multan → CLI: \`enable\`, \`configure terminal\`, then the port to Lahore (see the table in step 2): \`interface gigabitEthernet …\`, \`shutdown\`, \`end\`.
2. Wait about 10 seconds. \`tracert\` again from PC Karachi. It must go through Faisalabad now, as in \`expected.md\` and as in the scenario "A cable breaks in Punjab".
3. Screenshot. Then \`no shutdown\` on the same port.

## If something does not work
- **A light stays red:** one end has no commands yet, or the cable is in the wrong port. Hover over the cable to see the ports.
- **No neighbours:** \`show ip interface brief\`. Both ends of the cable must have addresses that begin with the same three numbers.
- **\`% Invalid input\`** while pasting: you were not at the prompt \`Router>\`. Type \`end\` and paste again.
`);
console.log(`wrote ${out}/ (README.md, expected.md and ${USE.length} command files)`);
