// The network layer that both computers and routers have: ARP, sending and receiving IP packets,
// cutting up packets that are too big, and the ICMP messages that report trouble.
import { Device } from './device.js';
import { ip, ipStr, inNet, netOf, MAC_ALL, BROADCAST, isMulticast, multicastMac } from './addr.js';
import { ipLength, encodeFrame } from './encode.js';

const ARP_TRIES = 3, ARP_WAIT = 1000, ARP_AGE = 240000;

export class IpDevice extends Device {
  constructor(sim, id, name) {
    super(sim, id, name);
    this.arp = new Map();      // IP → { mac, at, port }
    this.waiting = new Map();  // IP → packets that wait for an ARP answer
    this.parts = new Map();    // pieces of cut-up packets that are being put back together
    this.ttl = 64;
    this.trustArp = true;      // believe every ARP reply, as real computers do (see the ARP spoofing scenario)
  }
  setIp(port, addr, len) { port.ip = addr == null ? null : ip(addr); port.len = len; }
  ownsIp(a) { return this.ports.some(p => p.ip === a); }
  portFor(addr) { return this.ports.find(p => p.ip != null && p.up && inNet(addr, p.ip, p.len)); }

  /* ---------- frames coming in ---------- */
  receive(port, frame) {
    if (!port.up) return;
    if (frame.flip != null && !this.acceptDamaged) { this.sim.emit('drop', { frame, device: this, why: 'damaged: the frame check does not match' }); return; }
    const mine = frame.dst === port.mac || frame.dst === MAC_ALL || frame.dst.startsWith('01:00:5e');
    if (!mine) { this.overheard?.(port, frame); return; }
    if (frame.arp) return this.onArp(port, frame.arp);
    this.onIp(port, frame.ip, frame);
  }

  /* ---------- ARP: from an IP address to a MAC address ---------- */
  onArp(port, a) {
    if (port.ip == null) return;
    const known = this.arp.has(a.spa), forMe = a.tpa === port.ip;
    if (inNet(a.spa, port.ip, port.len) && (forMe || (known && this.trustArp))) this.learnArp(port, a.spa, a.sha);
    if (a.op === 1 && forMe) this.put(port, { src: port.mac, dst: a.sha, arp: { op: 2, sha: port.mac, spa: port.ip, tha: a.sha, tpa: a.spa } });
  }
  learnArp(port, addr, mac) {
    const old = this.arp.get(addr); this.arp.set(addr, { mac, at: this.sim.now, port });
    if (!old || old.mac !== mac) this.sim.emit('table', { device: this, what: 'arp', text: `${ipStr(addr)} is at ${mac}` });
    const w = this.waiting.get(addr); if (!w) return;
    this.sim.cancel(w.timer); this.waiting.delete(addr); for (const p of w.packets) this.frameOut(port, p, mac);
  }
  askArp(port, addr, packet) {
    let w = this.waiting.get(addr);
    if (w) { if (packet) w.packets.push(packet); return; }
    w = { packets: packet ? [packet] : [], tries: 0 }; this.waiting.set(addr, w);
    const ask = () => {
      if (w.tries++ >= ARP_TRIES) { this.waiting.delete(addr); for (const p of w.packets) this.unreachable(p, port); return; }
      this.put(port, { src: port.mac, dst: MAC_ALL, arp: { op: 1, sha: port.mac, spa: port.ip, tha: '00:00:00:00:00:00', tpa: addr } });
      w.timer = this.sim.in(ARP_WAIT, ask);
    };
    ask();
  }
  unreachable(packet) { this.sim.emit('drop', { packet, device: this, why: 'nobody answered: who has this address?' }); }

  /* ---------- packets going out ---------- */
  // send a packet out of one port, to the next device on the way
  out(port, packet, nextHop) {
    if (!port?.link || !port.up) return this.sim.emit('drop', { packet, device: this, why: 'the port is switched off' });
    const mtu = Math.min(port.mtu || 1500, port.link.mtu || 1500);
    if (ipLength(packet) > mtu) return this.cutUp(port, packet, nextHop, mtu);
    if (packet.dst === BROADCAST || packet.dst === (port.ip | ~(-1 << (32 - port.len))) >>> 0) return this.frameOut(port, packet, MAC_ALL);
    if (isMulticast(packet.dst)) return this.frameOut(port, packet, multicastMac(packet.dst));
    const e = this.arp.get(nextHop);
    if (e && (e.still || this.sim.now - e.at < ARP_AGE)) return this.frameOut(port, packet, e.mac);
    this.askArp(port, nextHop, packet);
  }
  frameOut(port, packet, mac) { this.put(port, { src: port.mac, dst: mac, ip: packet }); }

  // Too big for the next link: cut it into pieces whose sizes are multiples of 8 (RFC 791)
  cutUp(port, packet, nextHop, mtu) {
    if (packet.df) return this.tooBig?.(port, packet, mtu);
    const base = packet.frag?.off || 0, total = ipLength(packet) - 20, size = (mtu - 20) & ~7, pieces = [];
    for (let off = 0; off < total; off += size) pieces.push({ off: base + off, len: Math.min(size, total - off), more: off + size < total || !!packet.frag?.more });
    this.sim.emit('table', { device: this, what: 'frag', text: `${total + 20} bytes do not fit in ${mtu}: cut into ${pieces.length} pieces` });
    for (const frag of pieces) this.out(port, { ...packet, frag, _len: undefined }, nextHop);
  }
  // Put the pieces back together; only the last computer does this
  join(packet) {
    if (!packet.frag) return packet;
    const key = `${packet.src}|${packet.dst}|${packet.id}`; let s = this.parts.get(key);
    if (!s) { s = { got: new Map(), total: null }; this.parts.set(key, s); s.timer = this.sim.in(30000, () => { this.parts.delete(key); this.sim.emit('drop', { packet, device: this, why: 'a piece never came, so the rest is useless' }); }); }
    s.got.set(packet.frag.off, packet.frag.len); if (!packet.frag.more) s.total = packet.frag.off + packet.frag.len;
    if (s.total == null) return null;
    let at = 0; while (s.got.has(at)) at += s.got.get(at); if (at < s.total) return null;
    this.sim.cancel(s.timer); this.parts.delete(key); return { ...packet, frag: null, _len: undefined };
  }

  newPacket(fields) { return { id: (this.sim.ids.ip++) & 0xffff, uid: ++this.sim.ids.packet, ttl: this.ttl, born: this.sim.now, ...fields }; }
  // a damaged packet is noticed by whoever checks it; used by the checksum scenario
  damaged(frame) { return frame.flip != null; }
}

export { encodeFrame, netOf };
