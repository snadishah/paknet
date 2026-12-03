// BGP-4 (RFC 4271), the protocol between internet companies. Each company is an "autonomous system" (AS).
// Two neighbours hold a TCP connection on port 179 and tell each other which networks they can reach and
// through which companies (the AS path). Which way wins: customers before peers before providers (they pay
// me, we swap, I pay them), then the shortest AS path. And who is told: my customers hear everything;
// everyone else only hears about me and my customers (Gao and Rexford's rules).
import { ip, ipStr, netOf, inNet } from './addr.js';

const PREF = { customer: 200, peer: 100, provider: 50 }, KEEPALIVE = 60000, THINK = 25, key = r => r.net + '/' + r.len;
export const prefixOf = t => { const [a, l] = t.split('/'); return { net: netOf(ip(a), +l), len: +l }; };

export class Bgp {
  // peers: [{ addr, asn, rel }], own: ['208.65.152.0/22'], roas: [{ net, len, max, asn }] (signed papers that say who may announce what)
  constructor(router, { asn, peers = [], own = [], roas = null }) {
    Object.assign(this, { router, sim: router.sim, asn, roas, own: new Map(), best: new Map() });
    this.peers = peers.map(p => ({ ...p, ip: ip(p.addr), in: new Map(), told: new Map(), up: false })); for (const t of own) { const p = prefixOf(t); this.own.set(key(p), p); }
    router.listeners ||= new Map(); router.conns ||= new Map();
  }
  start() { this.router.listeners.set(179, { onConnection: c => { const p = this.peers.find(q => q.ip === c.raddr); if (!p) return c.abort(); this.talk(p, c); }, opts: {} }); for (const p of this.peers) { const me = this.router.ports.find(q => q.link?.other(q).ip === p.ip); p.port = me; if (me.ip < p.ip) this.sim.in(20 + this.sim.int(0, 40), () => this.call(p)); } this.decide([...this.own.values()]); }
  call(p) { if (p.conn || !this.router.isUp(p.port)) return; this.talk(p, this.router.connect(ipStr(p.ip), 179)); }
  talk(p, c) {
    p.conn = c; p.got = []; const open = () => this.say(p, { type: 1, asn: this.asn, hold: 180, id: this.router.ports[0].ip }, 'OPEN Message', `Hello, I am AS ${this.asn}`); if (c.established) open(); else c.onOpen = open;
    c.onRead = ({ total }) => { for (const piece of c.inp.pieces) if (piece.msg && !piece.read && piece.start + piece.len <= total) { piece.read = true; this.sim.in(THINK, () => this.hear(p, piece.msg)); } };
    c.onEnd = () => { if (p.conn !== c) return; p.conn = null; this.down(p); };
  }
  say(p, msg, label, easy) { p.conn?.write({ bytes: bgpBytes(msg), label, easy, proto: 'BGP', msg }); }
  hear(p, m) {
    if (!p.conn) return; if (m.type === 1) { this.say(p, { type: 4 }, 'KEEPALIVE Message', 'I am still here'); return; }
    if (m.type === 4) { if (!p.up) { p.up = true; this.sim.emit('table', { device: this.router, what: 'bgp', text: `AS ${p.asn} is now a neighbour` }); for (const r of this.best.values()) this.tell(p, r); p.beat = this.sim.every(KEEPALIVE, () => this.say(p, { type: 4 }, 'KEEPALIVE Message', 'I am still here')); } return; }
    if (m.type !== 2) return; const changed = []; for (const w of m.withdrawn) if (p.in.delete(key(w))) changed.push(w);
    for (const n of m.nlri) { if (m.path.includes(this.asn)) continue; const r = { ...n, path: m.path, via: m.nextHop, peer: p, pref: PREF[p.rel], valid: this.check(n, m.path[m.path.length - 1]) }; if (r.valid === 'invalid' && this.roas) { this.sim.emit('table', { device: this.router, what: 'rov', text: `${ipStr(n.net)}/${n.len} from AS ${m.path[m.path.length - 1]} is not allowed: refused` }); if (p.in.delete(key(n))) changed.push(n); continue; } p.in.set(key(n), r); changed.push(n); }
    this.decide(changed);
  }
  down(p) { p.beat?.stop(); p.up = false; p.told.clear(); const lost = [...p.in.values()]; p.in.clear(); this.decide(lost); }
  // is this company allowed to announce this network? (RPKI origin validation, RFC 6811)
  check(n, origin) { if (!this.roas) return 'unknown'; const cover = this.roas.filter(r => r.len <= n.len && inNet(n.net, r.net, r.len)); return !cover.length ? 'unknown' : cover.some(r => r.asn === origin && n.len <= r.max) ? 'valid' : 'invalid'; }

  /* ---------- choosing, and telling the others ---------- */
  decide(list) {
    let moved = false; for (const n of list) {
      const k = key(n), old = this.best.get(k); let b = this.own.has(k) ? { ...this.own.get(k), path: [], own: true, pref: 1000 } : null;
      for (const p of this.peers) { const r = p.in.get(k); if (r && (!b || r.pref > b.pref || (r.pref === b.pref && (r.path.length < b.path.length || (r.path.length === b.path.length && r.peer.ip < b.peer?.ip))))) b = r; }
      if (b === old || (b && old && b.own && old.own)) continue; moved = true; if (b) this.best.set(k, b); else this.best.delete(k);
      this.sim.emit('bgp', { device: this.router, net: n.net, len: n.len, best: b, old }); for (const p of this.peers) if (p.up) { if (b) this.tell(p, b); else this.untell(p, n); }
    }
    if (moved) this.router.rebuild();
  }
  may(p, r) { return r.peer !== p && (r.own || r.peer.rel === 'customer' || p.rel === 'customer') && !r.path.includes(p.asn); }
  tell(p, r) { if (!this.may(p, r)) return this.untell(p, r); p.told.set(key(r), r); const path = [this.asn, ...r.path]; this.say(p, { type: 2, withdrawn: [], path, nextHop: p.port.ip, nlri: [{ net: r.net, len: r.len }] }, 'UPDATE Message', `${ipStr(r.net)}/${r.len} is this way: ${path.map(a => 'AS ' + a).join(', ')}`); }
  untell(p, r) { if (!p.told.delete(key(r))) return; this.say(p, { type: 2, withdrawn: [{ net: r.net, len: r.len }], path: [], nlri: [] }, 'UPDATE Message', `Forget ${ipStr(r.net)}/${r.len}, I cannot reach it any more`); }
  announce(text) { const p = prefixOf(text); this.own.set(key(p), p); this.decide([p]); }
  withdraw(text) { const p = prefixOf(text); this.own.delete(key(p)); this.decide([p]); }
  routes() { return [...this.best.values()].filter(r => !r.own && this.router.isUp(r.peer.port)).map(r => ({ net: r.net, len: r.len, via: r.via, port: r.peer.port, from: 'B', metric: r.path.length, path: r.path })); }
  portChanged(port, up) { const p = this.peers.find(q => q.port === port); if (!p) return; if (!up) { const c = p.conn; p.conn = null; if (c) { c.onEnd = null; c.end('cable cut'); } this.down(p); } else if (port.ip < p.ip) this.sim.in(500, () => this.call(p)); }
}

/* ---------- the bytes ---------- */
const pfx = n => [n.len, ...[24, 16, 8, 0].map(s => (n.net >>> s) & 255).slice(0, Math.ceil(n.len / 8))], u16 = v => [v >> 8 & 255, v & 255], u32 = v => [24, 16, 8, 0].map(s => (v >>> s) & 255);
export function bgpBytes(m) {
  let b = []; if (m.type === 1) b = [4, ...u16(m.asn), ...u16(m.hold), ...u32(m.id), 0];
  if (m.type === 2) { const w = m.withdrawn.flatMap(pfx), a = m.nlri.length ? [0x40, 1, 1, 0, 0x40, 2, 2 + m.path.length * 2, 2, m.path.length, ...m.path.flatMap(u16), 0x40, 3, 4, ...u32(m.nextHop)] : []; b = [...u16(w.length), ...w, ...u16(a.length), ...a, ...m.nlri.flatMap(pfx)]; }
  return Uint8Array.from([...new Array(16).fill(255), ...u16(19 + b.length), m.type, ...b]);
}
// for the packet window: what each part of the message means
export function bgpFields(m) {
  const f = [['Marker', '16 bytes of ones', 'The beginning of every BGP message.', 0, 16], ['Length', `${bgpBytes(m).length} bytes`, '', 16, 2], ['Type', { 1: '1 (OPEN)', 2: '2 (UPDATE)', 3: '3 (NOTIFICATION)', 4: '4 (KEEPALIVE)' }[m.type], 'What kind of message this is.', 18, 1]];
  if (m.type === 1) f.push(['Version', '4', '', 19, 1], ['My AS', m.asn, 'The number of my company.', 20, 2], ['Hold time', `${m.hold} s`, 'If you hear nothing for this long, I am gone.', 22, 2], ['Router ID', ipStr(m.id), '', 24, 4]);
  if (m.type === 2) { const w = m.withdrawn.flatMap(pfx).length; if (w) f.push(['Withdrawn', m.withdrawn.map(n => `${ipStr(n.net)}/${n.len}`).join(', '), 'Networks I can no longer reach.', 21, w]); if (m.nlri.length) { const a = 21 + w + 2; f.push(['Origin', 'IGP', 'Where this news began.', a, 4], ['AS path', m.path.join(' '), 'The companies on the way. The last one says the network is its own.', a + 4, 5 + m.path.length * 2], ['Next hop', ipStr(m.nextHop), 'Send the packets to this router.', a + 9 + m.path.length * 2, 7], ['Network', m.nlri.map(n => `${ipStr(n.net)}/${n.len}`).join(', '), 'The addresses that this is about.', a + 16 + m.path.length * 2, m.nlri.flatMap(pfx).length]); } }
  return f;
}
