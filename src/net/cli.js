// The consoles. A router understands the Cisco commands from the labs (short forms too: "sh ip ro");
// a computer understands the Command Prompt commands from Packet Tracer (ping, tracert, ipconfig…).
// run(line) prints through print(text) and calls done() when the prompt should come back.
import { ip, ipStr, maskOf, maskLen, netOf, prefixStr, ciscoMac, wildcard, inNet } from './addr.js';
import { lookup, webGet, dhcpClient } from './apps.js';
import { runningConfig } from './config.js';

const pad = (s, n) => String(s).padEnd(n), num = x => Math.round(x);
const resolve = (net, host, text, cb) => { const a = ip(text); if (a != null) return cb(a); if (host.dns && /[a-z]/i.test(text)) return lookup(host, text, (addr, i) => cb(addr, i?.error)); cb(null, 'bad address'); };

/* ---------- matching short forms: each typed word may be the beginning of the real word ---------- */
function fits(pattern, words) { // 'show ip route' or 'ping <x>'; returns the <…> values, or null
  const p = pattern.split(' '), vals = []; if (p.at(-1) !== '…' && words.length !== p.length) return null;
  for (let i = 0; i < p.length; i++) { if (p[i] === '…') { vals.push(words.slice(i).join(' ')); return vals; } if (words[i] == null) return null; if (p[i].startsWith('<')) vals.push(words[i]); else if (!p[i].startsWith(words[i].toLowerCase())) return null; }
  return vals;
}
const ifName = (dev, words) => { const t = words.join('').toLowerCase(), m = /^([a-z]*)(\d.*)$/.exec(t); if (!m) return null; return dev.ports.find(p => { const q = /^([a-z]*)(\d.*)$/.exec(p.name.toLowerCase()); return q[2] === m[2] && q[1].startsWith(m[1]); }); };

export class RouterConsole {
  constructor(net, dev) { this.net = net; this.dev = dev; this.mode = 'enable'; this.history = []; }
  get prompt() { const h = this.dev.hostname; return { user: `${h}>`, enable: `${h}#`, config: `${h}(config)#`, if: `${h}(config-if)#`, router: `${h}(config-router)#` }[this.mode]; }

  run(line, print, done = () => {}) {
    line = line.trim(); if (line) this.history.push(line); if (!line || line.startsWith('!')) return done();
    const words = line.split(/\s+/); if (words.at(-1) === '?') { print(this.help()); return done(); }
    const list = this.commands(); let hit = null, many = 0;
    for (const [pattern, , fn] of list) { const v = fits(pattern, words); if (v) { many++; hit ||= () => fn(v, print, done); } }
    void many; if (!hit) { const bad = words.findIndex((w, i) => !list.some(([p]) => { const q = p.split(' ')[i]; return q && (q.startsWith('<') || q === '…' || q.startsWith(w.toLowerCase())); })); print(`${' '.repeat(this.prompt.length + (bad < 0 ? line.length : words.slice(0, bad).join(' ').length + (bad ? 1 : 0)))}^\n% Invalid input detected at '^' marker.`); return done(); }
    if (hit() !== 'later') done();
  }
  help() { const seen = new Set(); return this.commands().filter(([p, h]) => h && !seen.has(p) && seen.add(p)).map(([p, h]) => `  ${pad(p, 34)} ${h}`).join('\n'); }

  commands() {
    const d = this.dev, always = [['exit', 'go back one step', () => { this.mode = { if: 'config', router: 'config', config: 'enable', enable: 'user', user: 'user' }[this.mode]; }], ['end', '', () => { if (this.mode !== 'user') this.mode = 'enable'; }]];
    const show = [
      ['show ip route', 'the routing table', (_, p) => p(showRoute(d))], ...[['ospf', 'O', 'only the ways OSPF found'], ['connected', 'C', ''], ['static', 'S', ''], ['rip', 'R', '']].map(([w, c, h]) => [`show ip route ${w}`, h, (_, p) => p(showRoute(d, c))]), ['show ip route <address>', '', ([a], p) => { const r = d.lookup(ip(a)); p(r ? `Routing entry for ${prefixStr(r.net, r.len)}\n  Known via "${{ C: 'connected', S: 'static', O: 'ospf 1', R: 'rip' }[r.from]}", distance ${{ C: 0, S: 1, O: 110, R: 120 }[r.from]}, metric ${r.metric}\n  * ${r.via == null ? 'directly connected' : ipStr(r.via)}, via ${r.port.name}` : '% Network not in table'); }],
      ['show ip interface brief', 'all interfaces and their state', (_, p) => p(pad('Interface', 22) + pad('IP-Address', 16) + 'OK? Method Status                Protocol\n' + d.ports.map(q => pad(q.name, 22) + pad(q.ip == null ? 'unassigned' : ipStr(q.ip), 16) + 'YES manual ' + pad(q.up ? (q.link?.up ? 'up' : 'down') : 'administratively down', 22) + (d.isUp(q) ? 'up' : 'down')).join('\n'))],
      ['show interfaces', 'speed, delay and lost packets', (_, p) => p(d.ports.filter(q => q.link).map(q => { const x = q.link.dirFrom(q); return `${q.name} is ${q.up ? (q.link.up ? 'up' : 'down') : 'administratively down'}, line protocol is ${d.isUp(q) ? 'up' : 'down'}\n  Address is ${ciscoMac(q.mac)}\n  Internet address is ${q.ip == null ? 'not set' : `${ipStr(q.ip)}/${q.len}`}\n  MTU ${q.mtu} bytes, BW ${q.link.mbps * 1000} Kbit/sec, one-way delay ${q.link.ms.toFixed(1)} ms${q.link.name ? ` (${q.link.name})` : ''}\n  Output queue ${x.q.length}/${q.link.queueLimit}, output drops ${x.drops}\n  ${x.frames} packets output, ${x.bytes} bytes`; }).join('\n'))],
      ['show arp', 'which IP has which MAC', (_, p) => p(showArp(d))], ['show ip arp', '', (_, p) => p(showArp(d))],
      ['show ip protocols', 'which routing protocol runs', (_, p) => p(d.ospf ? `Routing Protocol is "ospf 1"\n  Router ID ${ipStr(d.ospf.id)}\n  Number of areas in this router is 1\n  Distance: (default is 110)` : d.rip ? `Routing Protocol is "rip"\n  Sending updates every ${d.rip.update / 1000} seconds\n  Split horizon is ${d.rip.splitHorizon}\n  Distance: (default is 120)` : 'No routing protocol is running')],
      ['show ip ospf neighbor', 'the routers next door', (_, p) => p(d.ospf ? pad('Neighbor ID', 16) + pad('State', 10) + pad('Dead Time', 12) + pad('Address', 14) + 'Interface\n' + [...d.ospf.neighbors].map(([q, n]) => pad(ipStr(n.id), 16) + pad(n.full ? 'FULL/ -' : 'INIT/ -', 10) + pad(`00:00:${String(Math.max(0, num(d.ospf.dead - (d.sim.now - n.at) / 1000))).padStart(2, '0')}`, 12) + pad(ipStr(n.ip), 14) + q.name).join('\n') : '% OSPF is not running')],
      ['show ip ospf database', 'the map every router shares', (_, p) => p(d.ospf ? `            OSPF Router with ID (${ipStr(d.ospf.id)}) (Process ID 1)\n\n                Router Link States (Area 0)\n\n` + pad('Link ID', 16) + pad('ADV Router', 16) + pad('Age', 8) + pad('Seq#', 12) + 'Link count\n' + [...d.ospf.news.values()].sort((a, b) => a.router - b.router).map(l => pad(ipStr(l.router), 16) + pad(ipStr(l.router), 16) + pad(d.ospf.ageOf(l), 8) + pad('0x' + l.seq.toString(16), 12) + l.links.length).join('\n') : '% OSPF is not running')],
      ['show ip rip database', 'what RIP heard from neighbours', (_, p) => p(d.rip ? [...d.rip.known.values()].map(r => `${prefixStr(r.net, r.len)}   [${r.metric}${r.metric >= 16 ? ' = cannot be reached' : ''}] via ${ipStr(r.via)}, ${r.port.name}`).join('\n') || 'empty' : '% RIP is not running')],
      ['show ip nat translations', 'who shares the public address', (_, p) => p(d.nat ? pad('Pro', 5) + pad('Inside global', 24) + pad('Inside local', 24) + 'Outside\n' + [...d.nat.out.values()].map(e => pad(e.proto, 5) + pad(`${ipStr(e.outside)}:${e.outsidePort}`, 24) + pad(`${ipStr(e.inside)}:${e.insidePort}`, 24) + ipStr(e.remote)).join('\n') : 'NAT is not used on this router')],
      ['show ip dhcp binding', 'addresses given out', (_, p) => p(d.dhcp ? pad('IP address', 18) + 'Client\n' + [...d.dhcp.given].map(([m, a]) => pad(ipStr(a), 18) + ciscoMac(m)).join('\n') : 'No DHCP server here')],
      ['show access-lists', 'firewall rules', (_, p) => p(Object.entries(d.acls).map(([n, l]) => `Extended IP access list ${n}\n` + l.map((r, i) => `    ${(i + 1) * 10} ${aclText(r)}${r.hits ? ` (${r.hits} matches)` : ''}`).join('\n')).join('\n') || 'No rules')],
      ['show running-config', 'the whole configuration', (_, p) => p(runningConfig(d))], ['show version', '', (_, p) => p('PAKNET router. It understands the Cisco IOS commands used in the labs.')], ['show clock', '', (_, p) => p(`${(d.sim.now / 1000).toFixed(3)} s since the network was switched on`)]
    ];
    const act = [['ping <address>', 'are you there?', ([a], p, done) => { p(`Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${a}, timeout is 2 seconds:`); const t = ip(a); if (t == null) { p('% Unrecognized host or address.'); return done(); } let marks = ''; d.ping(t, { count: 5, len: 72, every: 5, onReply: r => { marks += r.ok ? '!' : r.icmp ? 'U' : '.'; }, onDone: r => { p(`${marks}\nSuccess rate is ${num((r.got / 5) * 100)} percent (${r.got}/5)${r.got ? `, round-trip min/avg/max = ${num(Math.min(...r.times))}/${num(r.times.reduce((x, y) => x + y, 0) / r.got)}/${num(Math.max(...r.times))} ms` : ''}`); done(); } }); return 'later'; }],
      ['traceroute <address>', 'which routers are on the way?', ([a], p, done) => { const t = ip(a); if (t == null) { p('% Unrecognized host or address.'); return done(); } p(`Tracing the route to ${a}`); d.traceroute(t, { onHop: h => p(`  ${pad(h.ttl, 3)} ${h.from == null ? '*' : `${ipStr(h.from)}${named(this.net, h.from)}  ${h.ms.toFixed(0)} msec`}`), onDone: () => done() }); return 'later'; }]];
    if (this.mode === 'user') return [['enable', 'become the administrator', () => { this.mode = 'enable'; }], ...act, ...show.slice(0, 4), ...always];
    if (this.mode === 'enable') return [...show, ...act, ['configure terminal', 'change something', (_, p) => { this.mode = 'config'; p('Enter configuration commands, one per line.  End with CNTL/Z.'); }], ['disable', '', () => { this.mode = 'user'; }], ['clear arp-cache', '', () => { for (const [k, e] of d.arp) if (!e.still) d.arp.delete(k); }], ['clear ip nat translation *', '', () => { if (d.nat) d.useNat(); }], ['copy running-config startup-config', '', (_, p) => p('Building configuration...\n[OK]')], ['write', '', (_, p) => p('Building configuration...\n[OK]')], ...always];
    const here = this.port;
    const config = [['interface …', 'choose an interface', ([n], p) => { const q = ifName(d, n.split(' ')); if (!q) return p('%Invalid interface type and number'); this.port = q; this.mode = 'if'; }], ['hostname <name>', '', ([n]) => { d.hostname = n; }],
      ['ip route <net> <mask> <next>', 'add a route by hand', ([n, m, v]) => { d.statics.push({ net: netOf(ip(n), maskLen(ip(m))), len: maskLen(ip(m)), via: ip(v) }); d.rebuild(); }], ['no ip route <net> <mask> <next>', '', ([n, m, v]) => { d.statics = d.statics.filter(s => !(s.net === netOf(ip(n), maskLen(ip(m))) && s.len === maskLen(ip(m)) && s.via === ip(v))); d.rebuild(); }],
      ['router ospf <number>', 'use OSPF', () => { if (!d.ospf) d.startOspf({ id: ip(`1.1.1.${Math.max(1, this.net.routers.indexOf(d) + 1)}`) }); this.mode = 'router'; }], ['router rip', 'use RIP', () => { if (!d.rip) d.startRip(); this.mode = 'router'; }], ['no router ospf <number>', '', () => { if (d.ospf) d.stopRouting(); }], ['no router rip', '', () => { if (d.rip) d.stopRouting(); }],
      ['access-list <number> …', 'a firewall rule', ([n, rest], p) => { const r = parseAcl(rest); if (!r) return p('% Incomplete or unknown rule. Example: access-list 100 deny tcp any any eq 80'); (d.acls[n] ||= []).push(r); }], ['no access-list <number>', '', ([n]) => { delete d.acls[n]; }]];
    if (this.mode === 'config') return [...config, ...always];
    if (this.mode === 'if') return [['shutdown', 'switch this interface off', (_, p) => { d.setPort(here, false); p(`%LINK-5-CHANGED: Interface ${here.name}, changed state to administratively down`); }], ['no shutdown', 'switch it on', (_, p) => { d.setPort(here, true); p(`%LINK-5-CHANGED: Interface ${here.name}, changed state to up`); }],
      ['ip address <address> <mask>', 'set its address', ([a, m]) => { d.setIp(here, a, maskLen(ip(m))); d.linkChanged(here, true); }], ['ip ospf cost <n>', 'make this way cheaper or dearer', ([c]) => { here.cost = +c; d.ospf?.tell(); }], ['ip mtu <n>', '', ([m]) => { here.mtu = +m; }], ['ip access-group <number> in', 'use a firewall rule here', ([n]) => { here.aclIn = n; }], ['ip access-group <number> out', '', ([n]) => { here.aclOut = n; }], ['no ip access-group <number> <way>', '', ([, w]) => { if (w === 'in') here.aclIn = null; else here.aclOut = null; }], ['description …', '', ([t]) => { here.note = t; }], ...config, ...always];
    return [['network …', '', () => {}], ['version <n>', '', () => {}], ['no auto-summary', '', () => {}], ['router-id <id>', '', () => {}], ...config, ...always];
  }
}

export const named = (net, a) => { for (const d of Object.values(net.dev)) if (d.ports.some(p => p.ip === a)) return ` (${d.name})`; return ''; };
function showRoute(d, only) {
  const r = [...d.table].filter(x => !only || x.from === only).sort((a, b) => a.net - b.net || a.len - b.len), def = r.find(x => x.len === 0);
  return (only ? '' : `Codes: C - connected, S - static, R - RIP, O - OSPF\n\nGateway of last resort is ${def ? `${ipStr(def.via)} to network 0.0.0.0` : 'not set'}\n\n`) + r.map(x => `${x.from}${x.len === 0 ? '*' : ' '}   ${pad(prefixStr(x.net, x.len), 19)}${x.from === 'C' ? `is directly connected, ${x.port.name}` : `[${{ S: 1, O: 110, R: 120 }[x.from]}/${x.metric}] via ${ipStr(x.via)}, ${x.port.name}`}`).join('\n');
}
const showArp = d => pad('Protocol  Address', 28) + pad('Age (min)', 11) + 'Hardware Addr   Type   Interface\n' + [...d.arp].map(([a, e]) => pad('Internet  ' + ipStr(a), 28) + pad(num((d.sim.now - e.at) / 60000), 11) + ciscoMac(e.mac) + '  ARPA   ' + e.port.name).join('\n');
const aclAddr = a => (!a ? 'any' : a.len === 32 ? `host ${ipStr(a.net)}` : `${ipStr(a.net)} ${wildcard(a.len)}`);
export const aclText = r => `${r.allow ? 'permit' : 'deny'} ${r.proto} ${aclAddr(r.src)} ${aclAddr(r.dst)}${r.port != null ? ` eq ${r.port}` : ''}`;
export function parseAcl(text) {
  const w = text.trim().split(/\s+/), allow = { permit: true, deny: false }[w.shift()], proto = w.shift(); if (allow == null || !['ip', 'tcp', 'udp', 'icmp'].includes(proto)) return null;
  const addr = () => { const x = w.shift(); if (x === 'any') return undefined; if (x === 'host') return { net: ip(w.shift()), len: 32 }; const m = ip(w.shift()); return m == null ? undefined : { net: ip(x), len: maskLen(~m >>> 0) }; };
  const src = addr(), dst = addr(), port = w[0] === 'eq' ? +({ www: 80, domain: 53, smtp: 25 }[w[1]] ?? w[1]) : null; return { allow, proto, src, dst, port };
}

/* ---------- the Command Prompt of a computer ---------- */
export class HostConsole {
  constructor(net, dev) { this.net = net; this.dev = dev; this.history = []; }
  get prompt() { return 'C:\\>'; }
  help() { return ['ping <name or address>', 'tracert <name or address>', 'ipconfig', 'ipconfig /renew', 'arp -a', 'nslookup <name>', 'netstat', 'curl <name>/<page>'].map(x => '  ' + x).join('\n'); }
  run(line, print, done = () => {}) {
    line = line.trim(); if (line) this.history.push(line); const w = line.split(/\s+/), d = this.dev, c = w[0]?.toLowerCase();
    const to = (t, f) => resolve(this.net, d, t, (a, e) => { if (a == null) { print(`Could not find ${t}: ${e || 'check the name'}`); return done(); } f(a); });
    if (!line) return done(); if (c === '?' || c === 'help') { print(this.help()); return done(); }
    if (c === 'ping' && w[1]) return to(w[1], a => { print(`Pinging ${ipStr(a)} with 32 bytes of data:`); d.ping(a, { count: 4, len: 32, every: 300, onReply: r => print(r.ok ? `Reply from ${ipStr(r.from)}: bytes=32 time=${num(r.ms)}ms TTL=${r.ttl}` : r.icmp ? `Reply from ${ipStr(r.from)}: ${['Destination net unreachable', 'Destination host unreachable', '', 'Destination port unreachable'][r.icmp.code] || 'TTL expired in transit'}.` : 'Request timed out.'), onDone: r => { print(`Packets: Sent = 4, Received = ${r.got}, Lost = ${4 - r.got} (${num((1 - r.got / 4) * 100)}% loss)`); done(); } }); });
    if ((c === 'tracert' || c === 'traceroute') && w[1]) return to(w[1], a => { print(`Tracing route to ${ipStr(a)} over a maximum of 16 hops:`); d.traceroute(a, { onHop: h => print(`  ${pad(h.ttl, 3)}${h.from == null ? '  *     Request timed out.' : `${String(num(h.ms)).padStart(4)} ms   ${ipStr(h.from)}${named(this.net, h.from)}`}`), onDone: () => { print('Trace complete.'); done(); } }); });
    if (c === 'ipconfig') { if (w[1] === '/renew') return dhcpClient(d, r => { print(r ? this.config() : 'No DHCP server answered.'); done(); }); print(this.config()); return done(); }
    if (c === 'arp') { print([...d.arp].map(([a, e]) => `  ${pad(ipStr(a), 18)}${e.mac}`).join('\n') || 'No ARP Entries Found'); return done(); }
    if (c === 'nslookup' && w[1]) return to(w[1], a => { print(`Server:  ${ipStr(d.dns)}\nName:    ${w[1]}\nAddress: ${ipStr(a)}`); done(); });
    if (c === 'netstat') { print('  Proto  Local Address          Foreign Address        State\n' + [...d.conns.values()].map(x => `  TCP    ${pad(`${ipStr(x.laddr)}:${x.lport}`, 23)}${pad(`${ipStr(x.raddr)}:${x.rport}`, 23)}${x.state}`).join('\n')); return done(); }
    if (c === 'curl' && w[1]) { const [name, ...path] = w[1].replace(/^https?:\/\//, '').split('/'); return to(name, a => webGet(d, a, name, ['/' + path.join('/')], { onPage: (p, i) => print(`${i.status}\n${i.bytes} bytes in ${num(i.ms)} ms${/<html/.test(i.body) ? '\n' + i.body.slice(0, 300) : ''}`), onDone: () => done(), onFail: y => { print(`The connection failed: ${y}`); done(); } })); }
    print(`'${w[0]}' is not recognized. Type ? to see the commands.`); done();
  }
  config() { const d = this.dev, p = d.card; return `Ethernet adapter:\n   Physical Address. . . . : ${p.mac}\n   IPv4 Address. . . . . . : ${p.ip == null ? 'none' : ipStr(p.ip)}\n   Subnet Mask . . . . . . : ${p.ip == null ? '' : ipStr(maskOf(p.len))}\n   Default Gateway . . . . : ${d.gw ? ipStr(d.gw) : ''}\n   DNS Server. . . . . . . : ${d.dns ? ipStr(d.dns) : ''}`; }
}

/* ---------- the console of a switch ---------- */
export class SwitchConsole {
  constructor(net, dev) { this.net = net; this.dev = dev; this.history = []; }
  get prompt() { return `${this.dev.name.replace(/[^A-Za-z0-9]/g, '')}#`; }
  help() { return ['show mac address-table', 'show vlan brief', 'clear mac address-table'].map(x => '  ' + x).join('\n'); }
  run(line, print, done = () => {}) {
    const w = line.trim().split(/\s+/), d = this.dev; if (line.trim()) this.history.push(line);
    if (fits('show mac address-table', w)) print('Vlan    Mac Address       Type        Ports\n' + [...d.table.values()].map(e => `${pad(e.vlan, 8)}${pad(ciscoMac(e.mac), 18)}DYNAMIC     ${e.port.name}`).join('\n'));
    else if (fits('show vlan brief', w)) { const v = {}; for (const p of d.ports) if (!p.trunk) (v[p.vlan] ||= []).push(p.name); print('VLAN  Ports\n' + Object.entries(v).map(([k, p]) => `${pad(k, 6)}${p.join(', ')}`).join('\n')); }
    else if (fits('clear mac address-table', w)) d.clear(); else if (w[0] === '?') print(this.help()); else if (w[0]) print('% Invalid input. Type ? to see the commands.'); done();
  }
}
export const consoleFor = (net, dev) => (dev.kind === 'switch' ? new SwitchConsole(net, dev) : dev.table && dev.lookup ? new RouterConsole(net, dev) : new HostConsole(net, dev));
export { inNet };
