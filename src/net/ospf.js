// OSPF (RFC 2328), the link-state protocol: every router tells everyone about its own links, so every
// router has the same map, and each one works out the shortest ways by itself with Dijkstra's algorithm.
//
// Left out on purpose: several areas, designated routers (all our links join exactly two routers), and the
// database-description step: new neighbours simply send each other everything they know.
import { ipStr, maskOf, netOf, ALL_OSPF } from './addr.js';

const HELLO = 10, DEAD = 40, SPF_WAIT = 50, RESEND = 5000; // seconds, seconds, ms, ms

export class Ospf {
  constructor(router, { id, hello = HELLO, dead = DEAD } = {}) { Object.assign(this, { router, sim: router.sim, id, hello, dead }); this.neighbors = new Map(); this.news = new Map(); this.routes = []; this.waiting = new Map(); this.seq = 0x80000000; this.steps = []; this.off = false; }
  start() {
    this.tell(); this.sayHello(); this.timers = [this.sim.every(this.hello * 1000, () => this.sayHello()), this.sim.every(1000, () => this.checkDead())];
  }
  stop() { this.off = true; this.timers?.forEach(t => t.stop()); for (const w of this.waiting.values()) this.sim.cancel(w.timer); }
  links() { return this.router.ports.filter(p => this.router.isUp(p) && p.cost != null); }
  talking() { return this.links().filter(p => p.len >= 30); } // links between routers; the city networks only get mentioned

  /* ---------- hello: finding and watching the neighbours ---------- */
  send(port, o) { this.router.out(port, this.router.newPacket({ proto: 'ospf', src: port.ip, dst: ALL_OSPF, ttl: 1, tos: 0xc0, ospf: { router: this.id, ...o } }), ALL_OSPF); }
  sayHello(ports = this.talking()) { for (const p of ports) this.send(p, { type: 1, hello: this.hello, dead: this.dead, neighbors: this.neighbors.has(p) ? [this.neighbors.get(p).id] : [] }); }
  receive(port, p) {
    const o = p.ospf;
    if (o.type === 1) {
      const n = this.neighbors.get(port), sees = o.neighbors.includes(this.id);
      if (!n || n.id !== o.router) { this.neighbors.set(port, { id: o.router, ip: p.src, at: this.sim.now, full: false }); this.sayHello([port]); } else n.at = this.sim.now;
      const m = this.neighbors.get(port);
      if (sees && !m.full) { m.full = true; this.sim.emit('table', { device: this.router, what: 'ospf', text: `${ipStr(o.router)} is now a neighbour` }); this.tell(); if (this.news.size) this.send(port, { type: 4, lsas: [...this.news.values()].map(l => ({ ...l, age: this.ageOf(l) })) }); }
    } else if (o.type === 4) this.hearNews(port, o.lsas);
    else if (o.type === 5) for (const l of o.lsas) { const k = port.name + l.router, w = this.waiting.get(k); if (w && w.lsa.seq <= l.seq) { this.sim.cancel(w.timer); this.waiting.delete(k); } }
  }
  checkDead() { for (const [p, n] of this.neighbors) if (this.sim.now - n.at > this.dead * 1000) this.lose(p, 'no hello for too long'); }
  lose(port, why) { const n = this.neighbors.get(port); if (!n) return; this.neighbors.delete(port); this.sim.emit('table', { device: this.router, what: 'ospf', text: `lost the neighbour ${ipStr(n.id)}: ${why}` }); this.tell(); }
  portChanged(port, up) { if (!up) this.lose(port, 'the light is gone'); else { this.tell(); this.sayHello([port]); } }

  /* ---------- news about the map: every router repeats it to the others (flooding) ---------- */
  tell() { // write the news about my own links
    const links = [];
    for (const p of this.links()) { const n = this.neighbors.get(p); if (n?.full) links.push({ type: 1, id: n.id, data: p.ip, cost: p.cost }); links.push({ type: 3, id: netOf(p.ip, p.len), data: maskOf(p.len), cost: p.len >= 30 ? p.cost : 1 }); }
    const l = { router: this.id, seq: ++this.seq, links, at: this.sim.now }; this.news.set(this.id, l); this.flood([l], null); this.soon();
  }
  ageOf(l) { return Math.max(1, Math.round((this.sim.now - l.at) / 1000)); }
  hearNews(port, lsas) {
    const fresh = [], acks = [];
    for (const l of lsas) {
      const old = this.news.get(l.router); acks.push(l);
      if (l.router === this.id && l.seq > this.seq) { this.seq = l.seq; this.tell(); continue; }
      if (!old || l.seq > old.seq) { const mine = { router: l.router, seq: l.seq, links: l.links, at: this.sim.now - (l.age || 0) * 1000 }; this.news.set(l.router, mine); fresh.push(mine); }
    }
    this.send(port, { type: 5, lsas: acks.map(l => ({ router: l.router, seq: l.seq, links: l.links, age: l.age })) });
    if (fresh.length) { this.sim.emit('news', { device: this.router, from: port, about: fresh.map(l => l.router) }); this.flood(fresh, port); this.soon(); }
  }
  flood(list, except) {
    for (const p of this.talking()) {
      if (p === except || !this.neighbors.get(p)?.full) continue;
      this.send(p, { type: 4, lsas: list.map(l => ({ ...l, age: this.ageOf(l) })) });
      for (const l of list) { const k = p.name + l.router, w = this.waiting.get(k); if (w) this.sim.cancel(w.timer); this.watch(p, l, k); }
    }
  }
  watch(port, lsa, k) { this.waiting.set(k, { lsa, timer: this.sim.in(RESEND, () => { this.waiting.delete(k); if (this.off || !this.neighbors.get(port)?.full || this.news.get(lsa.router) !== lsa) return; this.send(port, { type: 4, lsas: [{ ...lsa, age: this.ageOf(lsa) }] }); this.watch(port, lsa, k); }) }); }

  /* ---------- Dijkstra: the shortest way to everyone ---------- */
  soon() { if (this.spf) return; this.spf = this.sim.in(SPF_WAIT, () => { this.spf = null; if (!this.off) this.shortestPaths(); }); }
  shortestPaths() {
    const dist = new Map([[this.id, 0]]), first = new Map(), prev = new Map(), done = new Set(), steps = [];
    for (;;) {
      let u = null, best = Infinity; for (const [v, d] of dist) if (!done.has(v) && (d < best || (d === best && v < u))) { best = d; u = v; }
      if (u == null) break; done.add(u); steps.push({ router: u, cost: best, via: prev.get(u) ?? null });
      for (const l of this.news.get(u)?.links || []) {
        if (l.type !== 1 || done.has(l.id)) continue;
        if (!(this.news.get(l.id)?.links || []).some(b => b.type === 1 && b.id === u)) continue; // both ends must agree the link is there
        const d = best + l.cost;
        if (d < (dist.get(l.id) ?? Infinity)) { dist.set(l.id, d); prev.set(l.id, u); first.set(l.id, u === this.id ? this.portTo(l.id) : first.get(u)); }
      }
    }
    const routes = new Map();
    for (const [r, cost] of dist) { if (r === this.id) continue; const p = first.get(r); if (!p) continue; for (const l of this.news.get(r)?.links || []) { if (l.type !== 3) continue; let len = 0; while (len < 32 && (l.data >>> (31 - len)) & 1) len++; const k = l.id + '/' + len, c = cost + l.cost, o = routes.get(k); if (!o || c < o.metric) routes.set(k, { net: l.id, len, via: this.neighbors.get(p).ip, port: p, from: 'O', metric: c }); } }
    this.routes = [...routes.values()]; this.steps = steps; this.dist = dist; this.prev = prev;
    this.sim.emit('spf', { device: this.router, steps }); this.router.rebuild();
  }
  portTo(id) { let best = null; for (const [p, n] of this.neighbors) if (n.id === id && n.full && (!best || p.cost < best.cost)) best = p; return best; }
}
