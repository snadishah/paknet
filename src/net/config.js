// Writes the configuration of a router in Cisco's own words, ready to paste into Packet Tracer.
import { ip, ipStr, maskOf, netOf, wildcard } from './addr.js';
import { aclText } from './cli.js';

export function runningConfig(d, { forPacketTracer = false } = {}) {
  const L = []; const add = (...x) => L.push(...x);
  if (forPacketTracer) add('enable', 'configure terminal'); else add('!');
  add(`hostname ${d.hostname}`, 'no ip domain-lookup', '!');
  for (const p of d.ports) {
    if (p.ip == null) continue; const far = p.link?.other(p);
    add(`interface ${p.name}`, ` description to ${p.link?.name || far?.device.name || 'nothing'}`, ` ip address ${ipStr(p.ip)} ${ipStr(maskOf(p.len))}`);
    if (d.ospf && p.cost != null) { add(` ip ospf cost ${p.cost}`); if (p.len >= 30) add(' ip ospf network point-to-point'); }
    if (p.inside) add(' ip nat inside'); if (p.outside) add(' ip nat outside'); if (p.aclIn) add(` ip access-group ${p.aclIn} in`); if (p.aclOut) add(` ip access-group ${p.aclOut} out`);
    add(p.up ? ' no shutdown' : ' shutdown', '!');
  }
  if (d.ospf) { add('router ospf 1', ` router-id ${ipStr(d.ospf.id)}`, ...d.ports.filter(p => p.ip != null && p.cost != null).map(p => ` network ${ipStr(netOf(p.ip, p.len))} ${wildcard(p.len)} area 0`), '!'); }
  if (d.rip) { const nets = [...new Set(d.ports.filter(p => p.ip != null && p.cost != null).map(p => classful(p.ip)))]; add('router rip', ' version 2', ' no auto-summary', ...nets.map(n => ` network ${ipStr(n)}`), '!'); }
  for (const s of d.statics) add(`ip route ${ipStr(s.net)} ${ipStr(maskOf(s.len))} ${ipStr(s.via)}`);
  for (const [n, list] of Object.entries(d.acls)) for (const r of list) add(`access-list ${n} ${aclText(r)}`);
  if (d.nat) { const i = d.ports.find(p => p.inside), o = d.ports.find(p => p.outside); add(`access-list 1 permit ${ipStr(netOf(i.ip, i.len))} ${wildcard(i.len)}`, `ip nat inside source list 1 interface ${o.name} overload`); }
  if (d.dhcp) { const p = d.dhcp.port; add(`ip dhcp excluded-address ${ipStr(p.ip)} ${ipStr(d.dhcp.from - 1)}`, 'ip dhcp pool OFFICE', ` network ${ipStr(netOf(p.ip, p.len))} ${ipStr(maskOf(p.len))}`, ` default-router ${ipStr(p.ip)}`, ` dns-server ${ipStr(d.dhcp.dns)}`, '!'); }
  add('end'); return L.join('\n');
}
const classful = a => { const n = a >>> 24; return netOf(a, n < 128 ? 8 : n < 192 ? 16 : 24); };
export { ip };
