// Makes everything needed to build the same network in Cisco Packet Tracer: the commands for each router,
// the steps, and what PAKNET says the routing tables must be. Then it compares them with what the routers
// in Packet Tracer really said (docs/packet-tracer/cisco-output).      node scripts/packet-tracer.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { CITIES } from '../src/net/pakistan.js'; import { runningConfig } from '../src/net/config.js'; import { consoleFor } from '../src/net/cli.js'; import { ipStr, prefixStr } from '../src/net/addr.js';
import { USE, build, compare, ciscoTraces } from './pt-network.mjs';

const out = 'docs/packet-tracer'; mkdirSync(out + '/commands', { recursive: true });
const T = build(), say = (dev, line) => { let s = ''; consoleFor(T.net, dev).run(line, t => { s += t + '\n'; }); return s.trim(); };
const ping = (a, b) => { let r; T.dev[a].ping(T.dev[b].address, { count: 2, every: 200, onDone: x => { r = x; } }); T.sim.runFor(5000); return r.got ? `${r.times[1].toFixed(1)} ms` : 'no answer'; }, trace = (a, b) => { let r; T.dev[a].traceroute(T.dev[b].address, { onDone: x => { r = x; } }); T.sim.runFor(20000); return r.map(h => ipStr(h.from)).join(' → '); };
for (const id of USE) writeFileSync(`${out}/commands/${CITIES[id].name}.txt`, runningConfig(T.dev[id], { forPacketTracer: true }).split('\n').filter(l => !/ip ospf network/.test(l)).join('\n') + '\ncopy running-config startup-config\n\n');
const table = id => ['| Network | Next router | Cost |', '|---|---|---|', ...T.dev[id].table.filter(r => r.from === 'O').sort((a, b) => a.net - b.net).map(r => `| ${prefixStr(r.net, r.len)} | ${ipStr(r.via)} | ${r.metric} |`)].join('\n');
const cables = T.links.filter(l => l.kind === 'fibre').map((l, i) => `| ${i + 1} | ${l.a.device.name} | ${l.a.name.replace('GigabitEthernet', 'Gig')} | ${l.b.device.name} | ${l.b.name.replace('GigabitEthernet', 'Gig')} | ${l.a.cost} |`).join('\n');
const before = [['khi-pc', 'lhe-pc'], ['khi-pc', 'isb-pc'], ['uet-pc', 'lhe-pc']].map(([a, b]) => [a, b, trace(a, b), ping(a, b)]), khi = table('khi'), same1 = compare(T), mulR = say(T.dev.mul, 'show ip route'); T.cut('mul-lhe'); T.sim.runFor(60000); const after = before.map(([a, b]) => [a, b, trace(a, b), ping(a, b)]), khi2 = table('khi'), same2 = compare(T, `${out}/cisco-output/after-the-cut`), sum = (l, k) => l.reduce((n, r) => n + r[k], 0);
const rows = l => l.map(([a, b, t, p]) => `| ${T.dev[a].name} to ${T.dev[b].name} | ${t} | ${p} |`).join('\n');
writeFileSync(`${out}/expected.md`, `# What PAKNET predicts\n\nMade by \`node scripts/packet-tracer.mjs\` with the same routers, cables, addresses and costs. In Packet Tracer the network, the next router and the cost must be the same. The times are not: Packet Tracer does not know how long the cables are. If Cisco shows two lines for one network, both ways cost the same; PAKNET keeps one of them.\n\n## Routes of Karachi (\`show ip route ospf\`)\n\n${khi}\n\n## Multan, as PAKNET's own console prints it\n\n\`\`\`\n${mulR}\n\`\`\`\n\n## Ways and times\n\n| From, to | Routers on the way (\`tracert\`) | PAKNET's ping |\n|---|---|---|\n${rows(before)}\n\n## After the cable Multan to Lahore is cut\n\n| From, to | Routers on the way | PAKNET's ping |\n|---|---|---|\n${rows(after)}\n\nRoutes of Karachi now:\n\n${khi2}\n`);
const ways = ciscoTraces().map(c => { const mine = (c.when === 'before' ? before : after).find(([a, b]) => T.dev[a].name === c.from && T.dev[b].name === c.to); return { ...c, same: mine[2] === c.way }; });
writeFileSync(`${out}/README.md`, `# PAKNET in Cisco Packet Tracer

Nine cities of PAKNET are built in Cisco Packet Tracer 9 with the commands that PAKNET writes: **open \`PAKNET.pkt\`**. It has 9 routers, 9 switches, 9 PCs and 12 cables between the cities, with the same addresses and the same costs.

![The network in Packet Tracer](pictures/network.jpg)

## What came out
Cisco's routers choose the same ways as PAKNET's. We compared every OSPF route: the network, the next router and the cost.

| Router | All cables work | Multan to Lahore is cut |
|---|---|---|
${same1.map((r, i) => `| ${r.name} | ${r.same} of ${r.routes} the same | ${same2[i].same} of ${same2[i].routes} the same |`).join('\n')}
| **Together** | **${sum(same1, 'same')} of ${sum(same1, 'routes')}** | **${sum(same2, 'same')} of ${sum(same2, 'routes')}** |

${ways.filter(w => w.same).length} of ${ways.length} \`tracert\` runs also show the same routers. What the routers answered is in \`cisco-output/\`, what PAKNET predicts is in \`expected.md\`, the pictures are in \`pictures/\`. \`npm run packet-tracer\` compares them again, and so does \`npm test\`.

## Show it (3 minutes)
1. Open \`PAKNET.pkt\` and wait one minute, until all lights are green. (For a tidier picture: Cisco Packet Tracer → Preferences → switch off **Show Device Model Labels**.)
2. Click the router **Karachi** → **CLI** → Return. Type \`enable\`, then \`show ip ospf neighbor\` and \`show ip route ospf\`. Open \`expected.md\` next to it.
3. Click **PC Karachi** → **Desktop** → **Command Prompt**. Type \`ping 198.18.2.10\` (this is PC Lahore) and \`tracert 198.18.2.10\`. The way is Karachi, Hyderabad, Sukkur, Multan, Lahore.
4. Cut the cable: router **Multan** → **CLI** → \`enable\`, \`configure terminal\`, \`interface gigabitEthernet 2/0\`, \`shutdown\`, \`end\`. Two lights turn red.
5. Wait 10 seconds and do the \`tracert\` again. Now it goes through Faisalabad, like in the scenario "A cable breaks in Punjab".
6. Repair it: the same commands with \`no shutdown\`. If Packet Tracer asks whether to save, say No.

## Questions you may get
- **What is \`[110/166]\`?** 110 is how much the router trusts OSPF (a smaller number is trusted more). 166 is the cost: 22 + 39 + 57 + 47 for the four cables, and 1 for the network in Lahore.
- **Why is the first ping lost?** The routers and PCs on the way do not know the MAC addresses yet. They ask with ARP, and the first packet is dropped meanwhile.
- **Why does it say 0 ms?** Packet Tracer does not know how long the cables are. PAKNET does, so there the same ping takes ${before[0][3]}.
- **Why TTL=123?** The answer starts with 128 and every router takes 1 away. There are 5 routers. After the cut there are 6, so it is 122.
- **What is \`FULL/DR\`?** FULL: both routers know the same map. DR: on Ethernet, Cisco's routers choose one "designated router". Our cables have only two ends, so PAKNET leaves this out.
- **Why does Quetta have two lines for 10.0.1.0?** Both ways cost 111. Cisco uses both of them, PAKNET keeps one.

## Build it again by hand
You do not need this. It is here in case you are asked how it was made, or want to practise (about 1½ hours).

**1. One city first.** Network Devices → Routers → **PT-Empty**. In the **Physical** tab switch the power off, put the module **PT-ROUTER-NM-1CGE** (one Gigabit port) into slots 0, 1, 2 and 3, and switch the power on. The ports are then called GigabitEthernet0/0, 1/0, 2/0 and 3/0. Add a **2960** switch and a **PC**. Connect them with **Copper Straight-Through**: router to the switch's GigabitEthernet0/1, and the switch's FastEthernet0/1 to the PC. The router's port for the switch is in the table; it is always the one after its last cable to a city.

| Router | Port to the switch |
|---|---|
${USE.map(id => `| ${CITIES[id].name} | Gig${T.dev[id].ports.length - 1}/0 |`).join('\n')}

**2. Copy it.** Select the router, the switch and the PC, then Cmd+C and Cmd+V. The modules and the two cables are copied too.

**3. Cables between the cities.** **Copper Cross-Over**, in this order. Then the next port is always the first free one.

| # | From | Port | To | Port | Cost |
|---|---|---|---|---|---|
${cables}

**4. Addresses of the PCs.** PC → Desktop → **IP Configuration**. Use this form and not the command \`ipconfig\`: a gateway typed with \`ipconfig\` was lost when the window was closed, and then pings arrive but the answers cannot leave.

| PC | IP address | Mask | Default gateway |
|---|---|---|---|
${USE.map(id => `| ${CITIES[id].name} | 198.18.${CITIES[id].net}.10 | 255.255.255.0 | 198.18.${CITIES[id].net}.1 |`).join('\n')}

**5. The commands.** Router → **CLI**. Answer \`no\` to the first question and press Return. Copy everything from \`commands/<City>.txt\` and press **Paste** at the bottom right. The lights turn green when both ends are done. If you were in the **Config** tab before, type \`end\` first, because that tab leaves the CLI in configuration mode.
`);
for (const r of [...same1, ...same2]) if (r.wrong.length) { console.log(`DIFFERENT in ${r.name}: ${r.wrong.join(', ')}`); process.exitCode = 1; }
console.log(`wrote ${out}/ (README.md, expected.md and ${USE.length} command files). The same as Cisco: ${sum(same1, 'same')} of ${sum(same1, 'routes')} routes, after the cut ${sum(same2, 'same')} of ${sum(same2, 'routes')}, ${ways.filter(w => w.same).length} of ${ways.length} ways.`);
