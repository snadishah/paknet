// A computer: one network card, an IP address, and programs that use ports.
import { IpDevice } from './stack.js';
import { TcpConnection } from './tcp.js';
import { ip, ipStr, inNet, BROADCAST, MAC_ALL } from './addr.js';
import { FLAG, ipLength } from './encode.js';

export class Host extends IpDevice {
  constructor(sim, id, name, { addr = null, len = 24, gw = null, dns = null, kind = 'pc' } = {}) {
    super(sim, id, name); this.kind = kind; this.card = this.addPort('eth0');
    if (addr) this.setIp(this.card, addr, len);
    this.gw = gw ? ip(gw) : null; this.dns = dns ? ip(dns) : null;
    this.udp = new Map(); this.listeners = new Map(); this.conns = new Map(); this.pings = new Map();
    this.nextPort = 49152 + (this.num * 97) % 8000; this.nextPing = this.num * 256; this.log = [];
  }
  get ip() { return this.card.ip; }
  get address() { return this.card.ip == null ? 'no address' : ipStr(this.card.ip); }
  port16() { return this.nextPort++ > 65000 ? (this.nextPort = 49152) : this.nextPort; }

  /* ---------- sending: is it on my network? if not, give it to my router ---------- */
  send(dst, fields) {
    const packet = this.newPacket({ dst, src: this.card.ip ?? 0, ...fields });
    if (dst === this.card.ip) { this.sim.in(0.02, () => this.local(packet)); return packet; }
    const direct = dst === BROADCAST || (this.card.ip != null && inNet(dst, this.card.ip, this.card.len));
    if (!direct && this.gw == null) { this.sim.emit('drop', { packet, device: this, why: 'this computer has no router set' }); return packet; }
    if (dst === BROADCAST && this.card.ip == null) this.put(this.card, { src: this.card.mac, dst: MAC_ALL, ip: packet });
    else this.out(this.card, packet, direct ? dst : this.gw);
    return packet;
  }
  tooBig() {}

  /* ---------- receiving ---------- */
  onIp(port, packet, frame) {
    if (packet.dst !== this.card.ip && packet.dst !== BROADCAST && !this.promiscuous) return;
    const whole = this.join(packet); if (whole) this.sim.in(0.02, () => this.local(whole, frame));
  }
  local(p) {
    this.sim.emit('deliver', { device: this, packet: p });
    if (p.proto === 'icmp') return this.onIcmp(p);
    if (p.proto === 'udp') {
      const h = this.udp.get(p.udp.dport); if (h) return h(p);
      if (p.dst !== BROADCAST) this.send(p.src, { proto: 'icmp', icmp: { type: 3, code: 3, orig: p } }); return;
    }
    if (p.proto === 'tcp') return tcpIn(this, p, this.card.ip);
  }
  onIcmp(p) {
    const i = p.icmp;
    if (i.type === 8) return void this.send(p.src, { proto: 'icmp', icmp: { type: 0, code: 0, id: i.id, seq: i.seq, len: i.len } });
    if (i.type === 0) return void this.pings.get(i.id)?.reply(p);
    const o = i.orig; // trouble with one of our packets
    if (o.proto === 'icmp') this.pings.get(o.icmp.id)?.trouble(p);
    else if (o.proto === 'udp') this.pings.get('udp' + o.udp.sport)?.trouble(p);
    this.sim.emit('icmp', { device: this, packet: p });
  }

  /* ---------- sockets ---------- */
  bind(port, fn) { this.udp.set(port, fn); return port; }
  sendUdp(dst, sport, dport, body) { return this.send(ip(dst), { proto: 'udp', udp: { sport, dport, ...body } }); }
  listen(port, onConnection, opts = {}, backlog = 0) { this.listeners.set(port, { onConnection, opts, backlog }); }
  connect(dst, port, opts = {}) { const c = new TcpConnection(this, { laddr: this.card ? this.card.ip : this.lookup(ip(dst)).port.ip, lport: opts.lport || this.port16(), raddr: ip(dst), rport: port, ...opts }); this.conns.set(c.key, c); c.startCwnd = opts.startCwnd; c.onOpen = opts.onOpen; c.onRead = opts.onRead; c.onEnd = opts.onEnd; c.onPeerClose = opts.onPeerClose; c.connect(); return c; }

  /* ---------- ping and traceroute ---------- */
  ping(dst, { count = 4, len = 56, every = 1000, wait = 2000, ttl = 64, df = false, onReply, onDone } = {}) {
    const id = this.nextPing++ & 0xffff, target = ip(dst), res = { sent: 0, got: 0, times: [], lines: [] }, open = new Map(); let done = 0;
    const finish = () => { if (++done === count) { this.pings.delete(id); onDone?.(res); } };
    const settle = (seq, r) => { const o = open.get(seq); if (!o) return; open.delete(seq); this.sim.cancel(o.timer); const x = { seq, ms: this.sim.now - o.at, ...r }; if (r.ok) { res.got++; res.times.push(x.ms); } res.lines.push(x); onReply?.(x); finish(); };
    this.pings.set(id, { reply: p => settle(p.icmp.seq, { ok: true, from: p.src, ttl: p.ttl, bytes: p.icmp.len + 8 }), trouble: p => settle(p.icmp.orig.icmp.seq, { ok: false, from: p.src, icmp: p.icmp }) });
    for (let i = 0; i < count; i++) this.sim.in(i * every, () => { const seq = i + 1; res.sent++; open.set(seq, { at: this.sim.now, timer: this.sim.in(wait, () => settle(seq, { ok: false, timeout: true })) }); this.send(target, { proto: 'icmp', ttl, df, icmp: { type: 8, code: 0, id, seq, len } }); });
    return res;
  }
  // Send a packet that may only live for 1 router, then 2, then 3… Each router that kills it says so, and that names it.
  traceroute(dst, { max = 16, wait = 2000, onHop, onDone } = {}) {
    const target = ip(dst), hops = [];
    const probe = ttl => this.ping(target, { count: 1, ttl, wait, onDone: r => {
      const x = r.lines[0], hop = { ttl, from: x.from ?? null, ms: x.from != null ? x.ms : null, end: x.ok }; hops.push(hop); onHop?.(hop);
      if (x.ok || ttl >= max || (x.icmp && x.icmp.type === 3)) onDone?.(hops); else this.sim.in(20, () => probe(ttl + 1));
    } });
    probe(1); return hops;
  }
}
// a TCP segment has arrived: find its connection, or open one if a program listens on that port
export function tcpIn(d, p, me) {
  const t = p.tcp, c = d.conns.get(`${t.dport}|${p.src}|${t.sport}`); if (c) return c.segment(t);
  const l = d.listeners.get(t.dport);
  if (l && t.flags & FLAG.SYN && !(t.flags & FLAG.ACK)) {
    if (l.backlog && [...d.conns.values()].filter(x => x.lport === t.dport && x.state === 'SYN_RCVD').length >= l.backlog) { d.sim.emit('drop', { packet: p, device: d, why: 'too many half-open connections' }); return; }
    const conn = new TcpConnection(d, { laddr: me, lport: t.dport, raddr: p.src, rport: t.sport, ...l.opts }); d.conns.set(conn.key, conn); l.onConnection(conn); conn.accept(t); return;
  }
  if (!(t.flags & FLAG.RST)) d.send(p.src, { proto: 'tcp', src: me, tcp: { sport: t.dport, dport: t.sport, seq: t.ack, ack: (t.seq + t.len + 1) >>> 0, relSeq: 0, relAck: 1, flags: FLAG.RST | FLAG.ACK, wnd: 0, mss: 1460, len: 0, off: 0, stream: null } });
}
export { ipLength };
