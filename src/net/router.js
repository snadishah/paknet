// A router: it looks at the destination address of every packet, finds the longest matching line in its
// table, takes 1 from the TTL, and passes the packet on. It also runs OSPF or RIP to fill that table.
import { IpDevice } from './stack.js';
import { Host, tcpIn } from './host.js';
import { Bgp } from './bgp.js';
import { Ospf } from './ospf.js';
import { Rip } from './rip.js';
import { ip, ipStr, inNet, netOf, maskOf, BROADCAST, isMulticast, prefixStr } from './addr.js';

const PROCESS_MS = 0.05, NULL = { name: 'Null0', hits: 0 }; // a hole in the ground: what is sent there is thrown away
export const DISTANCE = { C: 0, S: 1, B: 20, O: 110, R: 120 }; // who is believed first when two sources know the same network (Cisco's numbers)

export class Router extends IpDevice {
  constructor(sim, id, name, { kind = 'router' } = {}) {
    super(sim, id, name); this.kind = kind; this.hostname = name.replace(/[^A-Za-z0-9-]/g, ''); this.ttl = 255;
    this.statics = []; this.table = []; this.ospf = null; this.rip = null; this.acls = {}; this.nat = null; this.dhcp = null;
    this.pings = new Map(); this.nextPing = this.num * 256; this.udp = new Map(); this.count = { forwarded: 0, dropped: 0 };
    this.sendUnreachable = true; this.nextPort = 49152 + (this.num * 97) % 8000;
  }
  addPort(name, { addr = null, len = 30, mtu = 1500, cost = null } = {}) { const p = super.addPort(name); if (addr) this.setIp(p, addr, len); return Object.assign(p, { mtu, cost, aclIn: null, aclOut: null, inside: false, outside: false, hits: 0 }); }
  isUp(p) { return p.up && p.link?.up && p.ip != null; }

  /* ---------- the routing table ---------- */
  rebuild() {
    const t = [];
    for (const p of this.ports) if (this.isUp(p)) t.push({ net: netOf(p.ip, p.len), len: p.len, via: null, port: p, from: 'C', metric: 0 });
    for (const s of this.statics) { if (s.null) { t.push({ ...s, port: NULL, from: 'S', metric: 0 }); continue; } const p = s.port || this.ports.find(q => this.isUp(q) && inNet(s.via, q.ip, q.len)); if (p && this.isUp(p)) t.push({ ...s, port: p, from: 'S', metric: 0 }); }
    if (this.ospf) t.push(...this.ospf.routes); if (this.rip) t.push(...this.rip.routes()); if (this.bgp) t.push(...this.bgp.routes());
    // for each network keep only the most trusted source, and from that the cheapest way
    const best = new Map(); for (const r of t) { const k = r.net + '/' + r.len, b = best.get(k); if (!b || DISTANCE[r.from] < DISTANCE[b.from] || (r.from === b.from && r.metric < b.metric)) best.set(k, r); }
    const old = new Map(this.table.map(r => [r.net + '/' + r.len, r])); this.table = [...best.values()].sort((a, b) => b.len - a.len || a.net - b.net);
    const changes = [];
    for (const r of this.table) { const o = old.get(r.net + '/' + r.len); old.delete(r.net + '/' + r.len); if (!o) changes.push({ kind: 'new', r }); else if (o.port !== r.port || o.via !== r.via) changes.push({ kind: 'moved', r, was: o }); }
    for (const r of old.values()) changes.push({ kind: 'gone', r });
    if (changes.length) this.sim.emit('table', { device: this, what: 'route', changes, text: changes.map(c => `${prefixStr(c.r.net, c.r.len)} ${c.kind}`).join(', ') });
  }
  // longest prefix wins: the most exact line that fits
  lookup(dst) { for (const r of this.table) if (inNet(dst, r.net, r.len)) return r; return null; }
  route(prefixText, via) { const [a, l] = prefixText.split('/'); this.statics.push({ net: netOf(ip(a), +l), len: +l, via: ip(via) }); this.rebuild(); }
  hole(prefixText) { const [a, l] = prefixText.split('/'); this.statics.push({ net: netOf(ip(a), +l), len: +l, via: null, null: true }); this.rebuild(); }
  linkChanged(port, up) { for (const [a, e] of this.arp) if (e.port === port && !e.still) this.arp.delete(a); this.ospf?.portChanged(port, up); this.rip?.portChanged(port, up); this.bgp?.portChanged(port, up); this.rebuild(); }
  setPort(port, up) { if (port.up === up) return; port.up = up; const other = port.link?.other(port); this.linkChanged(port, up); other?.device.linkChanged?.(other, up && other.up); this.sim.emit('link', { link: port.link, up }); }

  /* ---------- packets that arrive ---------- */
  onIp(port, packet) {
    if (!this.allowed(port.aclIn, packet)) return this.blocked(port, packet);
    this.sim.in(PROCESS_MS, () => {
      if (this.nat && port.outside && packet.dst === port.ip) { const back = this.natBack(packet); if (back) return this.forward(port, back); }
      if (this.ownsIp(packet.dst) || packet.dst === BROADCAST || isMulticast(packet.dst) || (port.ip != null && packet.dst === (port.ip | ~maskOf(port.len)) >>> 0)) return this.local(port, packet);
      this.forward(port, packet);
    });
  }
  forward(inPort, packet) {
    if (packet.ttl <= 1) { this.count.dropped++; this.sim.emit('drop', { packet, device: this, why: 'the TTL reached 0' }); return this.trouble(inPort, packet, 11, 0); }
    const r = this.lookup(packet.dst);
    if (!r) { this.count.dropped++; this.sim.emit('drop', { packet, device: this, why: 'no route to that network' }); return this.trouble(inPort, packet, 3, 0); }
    if (r.null) { this.count.dropped++; return this.sim.emit('drop', { packet, device: this, why: 'this router throws it away on purpose' }); }
    let p = { ...packet, ttl: packet.ttl - 1 };
    this.sim.emit('route', { device: this, packet: p, route: r, inPort });
    if (!this.allowed(r.port.aclOut, p)) return this.blocked(inPort, packet);
    if (this.nat && inPort?.inside && r.port.outside) p = this.natOut(p, r.port);
    this.count.forwarded++; r.port.hits++; this.out(r.port, p, r.via ?? p.dst);
  }
  // packets this router writes itself
  send(dst, fields, port = null) {
    const r = port ? { port, via: dst } : this.lookup(dst); const packet = this.newPacket({ dst, src: (port || r?.port)?.ip ?? 0, ...fields });
    if (!r) { this.sim.emit('drop', { packet, device: this, why: 'no route to that network' }); return packet; }
    this.out(r.port, packet, r.via ?? dst); return packet;
  }
  trouble(port, packet, type, code, extra = {}) { // tell the sender, but never complain about a complaint
    if (!this.sendUnreachable || (packet.proto === 'icmp' && packet.icmp.type !== 8) || packet.src === 0 || isMulticast(packet.dst)) return;
    this.send(packet.src, { proto: 'icmp', src: port?.ip ?? undefined, icmp: { type, code, orig: packet, ...extra } });
  }
  tooBig(port, packet, mtu) { this.sim.emit('drop', { packet, device: this, why: `too big for this link (${mtu} bytes) and may not be cut up` }); this.trouble(null, packet, 3, 4, { mtu }); }
  unreachable(packet) { super.unreachable(packet); this.trouble(null, packet, 3, 1); }

  local(port, p) {
    this.sim.emit('deliver', { device: this, packet: p });
    if (p.proto === 'tcp' && this.listeners) return tcpIn(this, p, p.dst);
    if (p.proto === 'ospf') return this.ospf?.receive(port, p);
    if (p.proto === 'icmp') return Host.prototype.onIcmp.call(this, p);
    if (p.proto === 'udp') { if (p.udp.rip) return this.rip?.receive(port, p); if (p.udp.dhcp) return this.dhcp && this.dhcpServer(port, p); if (p.dst !== BROADCAST && !isMulticast(p.dst)) this.trouble(port, p, 3, 3); }
  }

  /* ---------- firewall rules (an access list): the first line that fits decides, and the last line is "no" ---------- */
  allowed(name, p) {
    const list = name && this.acls[name]; if (!list) return true;
    for (const r of list) if (matches(r, p)) { r.hits = (r.hits || 0) + 1; return r.allow; }
    return false;
  }
  blocked(port, packet) { this.count.dropped++; this.sim.emit('drop', { packet, device: this, why: 'a firewall rule says no' }); this.trouble(port, packet, 3, 13); }

  /* ---------- NAT: many computers share one public address; the port number tells them apart ---------- */
  natOut(p, outPort) {
    const id = p.proto === 'icmp' ? p.icmp.id : p.proto === 'tcp' ? p.tcp.sport : p.udp?.sport; if (id == null) return p;
    const key = `${p.proto}|${p.src}|${id}`; let e = this.nat.out.get(key);
    if (!e) { let pub = id; while (this.nat.in.has(`${p.proto}|${pub}`)) pub = 1024 + ((pub + 1) % 64000); e = { proto: p.proto, inside: p.src, insidePort: id, outside: outPort.ip, outsidePort: pub, remote: p.dst, at: this.sim.now }; this.nat.out.set(key, e); this.nat.in.set(`${p.proto}|${pub}`, e); this.sim.emit('table', { device: this, what: 'nat', text: `${ipStr(p.src)}:${id} becomes ${ipStr(outPort.ip)}:${pub}` }); }
    return rewrite(p, { src: e.outside, sport: e.outsidePort });
  }
  natBack(p) {
    if (p.proto === 'icmp' && p.icmp.orig) { const o = p.icmp.orig, id = o.proto === 'icmp' ? o.icmp.id : o.proto === 'tcp' ? o.tcp.sport : o.udp?.sport, e = this.nat.in.get(`${o.proto}|${id}`); return e && { ...p, dst: e.inside, _len: undefined, icmp: { ...p.icmp, orig: rewrite(o, { src: e.inside, sport: e.insidePort }) } }; }
    const id = p.proto === 'icmp' ? p.icmp.id : p.proto === 'tcp' ? p.tcp.dport : p.udp?.dport, e = this.nat.in.get(`${p.proto}|${id}`);
    return e ? rewrite(p, { dst: e.inside, dport: e.insidePort }) : null;
  }
  useNat() { this.nat = { out: new Map(), in: new Map() }; }

  /* ---------- DHCP: giving out addresses ---------- */
  useDhcp(port, { from, to, dns, lease = 86400 }) { this.dhcp = { port, from: ip(from), to: ip(to), dns: ip(dns), lease, given: new Map() }; }
  dhcpServer(port, p) {
    const d = p.udp.dhcp, S = this.dhcp; if (port !== S.port || (d.type !== 1 && d.type !== 3)) return;
    let a = S.given.get(d.chaddr); if (a == null) { const used = new Set(S.given.values()); for (a = S.from; used.has(a) && a <= S.to; a++); if (a > S.to) return; S.given.set(d.chaddr, a); }
    if (d.type === 3 && d.server !== port.ip) return;
    this.frameOut(port, this.newPacket({ proto: 'udp', src: port.ip, dst: BROADCAST, udp: { sport: 67, dport: 68, dhcp: { type: d.type === 1 ? 2 : 5, xid: d.xid, chaddr: d.chaddr, yiaddr: a, server: port.ip, lease: S.lease, masklen: port.len, gw: port.ip, dns: S.dns } } }), 'ff:ff:ff:ff:ff:ff');
  }

  /* ---------- routing protocols ---------- */
  startBgp(opts) { this.bgp = new Bgp(this, opts); this.bgp.start(); }
  startOspf(opts) { this.stopRouting(); this.ospf = new Ospf(this, opts); this.ospf.start(); }
  startRip(opts) { this.stopRouting(); this.rip = new Rip(this, opts); this.rip.start(); }
  stopRouting() { this.ospf?.stop(); this.rip?.stop(); this.ospf = this.rip = null; this.rebuild(); }
}
Router.prototype.connect = Host.prototype.connect; Router.prototype.port16 = Host.prototype.port16; Router.prototype.ping = Host.prototype.ping; Router.prototype.traceroute = Host.prototype.traceroute;

function rewrite(p, { src, dst, sport, dport }) {
  const q = { ...p, _len: undefined }; if (src != null) q.src = src; if (dst != null) q.dst = dst;
  if (p.proto === 'icmp') { if (p.icmp.id != null) q.icmp = { ...p.icmp, id: sport ?? dport }; }
  else if (p[p.proto]) q[p.proto] = { ...p[p.proto], ...(sport != null ? { sport } : {}), ...(dport != null ? { dport } : {}) };
  return q;
}
// rule: { allow, proto: 'ip' | 'tcp' | 'udp' | 'icmp', src: { net, len }, dst: { net, len }, port }
function matches(r, p) {
  if (r.proto !== 'ip' && r.proto !== p.proto) return false;
  if (r.src && !inNet(p.src, r.src.net, r.src.len)) return false; if (r.dst && !inNet(p.dst, r.dst.net, r.dst.len)) return false;
  if (r.port != null && (p.tcp?.dport ?? p.udp?.dport) !== r.port) return false; return true;
}
