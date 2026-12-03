// RIP version 2 (RFC 2453), the distance-vector protocol: a router only tells its neighbours how far away
// each network is, in hops. Nobody has a map. That is simple, but bad news travels slowly: two routers can
// keep believing each other and count up to 16, which means "cannot be reached" (count to infinity).
import { netOf, inNet, ALL_RIP } from './addr.js';

export const INFINITY = 16;

export class Rip {
  // splitHorizon: 'off' (tell everyone everything) | 'on' (never tell a neighbour what it told you) | 'poison' (tell it 16)
  constructor(router, { update = 30000, invalid = 180000, flush = 240000, splitHorizon = 'on', triggered = true } = {}) { Object.assign(this, { router, sim: router.sim, update, invalid, flush, splitHorizon, triggered }); this.known = new Map(); this.off = false; }
  start() {
    for (const p of this.ports()) this.sendTo(p, { command: 1, routes: [] });
    const loop = () => { if (this.off) return; this.tellAll(); this.timer = this.sim.in(this.update * (0.9 + 0.2 * this.sim.random()), loop); }; // a little random, so routers do not all talk at once
    this.timer = this.sim.in(this.update * (0.1 + 0.3 * this.sim.random()), loop); this.sweeper = this.sim.every(1000, () => this.sweep());
  }
  stop() { this.off = true; this.sim.cancel(this.timer); this.sim.cancel(this.hurry); this.sweeper?.stop(); }
  ports() { return this.router.ports.filter(p => this.router.isUp(p) && p.cost != null && p.len >= 30); }
  own() { return this.router.ports.filter(p => this.router.isUp(p) && p.cost != null).map(p => ({ net: netOf(p.ip, p.len), len: p.len, metric: 1, port: p })); }
  routes() { return [...this.known.values()].filter(r => r.metric < INFINITY).map(r => ({ net: r.net, len: r.len, via: r.via, port: r.port, from: 'R', metric: r.metric })); }

  sendTo(port, rip) { this.router.out(port, this.router.newPacket({ proto: 'udp', src: port.ip, dst: ALL_RIP, ttl: 1, udp: { sport: 520, dport: 520, rip } }), ALL_RIP); }
  tableFor(port) {
    const out = []; for (const r of [...this.own(), ...this.known.values()]) {
      if (r.port === port && !this.known.has(r.net + '/' + r.len)) continue;
      if (r.port === port && this.splitHorizon === 'on') continue;
      out.push({ net: r.net, len: r.len, metric: r.port === port && this.splitHorizon === 'poison' ? INFINITY : Math.min(INFINITY, r.metric) });
    }
    return out;
  }
  tellAll() { for (const p of this.ports()) { const routes = this.tableFor(p); if (routes.length) this.sendTo(p, { command: 2, routes: routes.slice(0, 25) }); } }
  changed() { this.router.rebuild(); if (!this.triggered || this.hurry) return; this.hurry = this.sim.in(1000 + 1000 * this.sim.random(), () => { this.hurry = null; if (!this.off) this.tellAll(); }); } // news goes out early, but not at once (RFC 2453 §3.10.1)

  receive(port, p) {
    const m = p.udp.rip; if (m.command === 1) return this.sendTo(port, { command: 2, routes: this.tableFor(port).slice(0, 25) });
    let news = false;
    for (const x of m.routes) {
      if (this.router.ports.some(q => this.router.isUp(q) && netOf(q.ip, q.len) === x.net && q.len === x.len)) continue;
      const k = x.net + '/' + x.len, old = this.known.get(k), metric = Math.min(INFINITY, x.metric + 1);
      if (old && old.via === p.src) { // the neighbour I use says something new: I must believe it, good or bad
        if (metric < INFINITY) old.at = this.sim.now; if (metric === old.metric) continue;
        old.metric = metric; if (metric >= INFINITY) old.dying = this.sim.now; else old.dying = null; news = true; this.say(old, p.src);
      } else if (metric < (old ? old.metric : INFINITY)) { const r = { net: x.net, len: x.len, metric, via: p.src, port, at: this.sim.now, dying: null }; this.known.set(k, r); news = true; this.say(r, p.src); }
    }
    if (news) this.changed();
  }
  say(r, from) { this.sim.emit('rip', { device: this.router, net: r.net, len: r.len, metric: r.metric, from }); }
  portChanged(port, up) {
    if (up) return this.changed(); let n = false;
    for (const r of this.known.values()) if (r.port === port && r.metric < INFINITY) { r.metric = INFINITY; r.dying = this.sim.now; n = true; this.say(r, null); }
    void inNet; this.changed(); return n;
  }
  sweep() { let n = false; for (const [k, r] of this.known) { if (r.metric < INFINITY && this.sim.now - r.at > this.invalid) { r.metric = INFINITY; r.dying = this.sim.now; n = true; this.say(r, null); } if (r.dying != null && this.sim.now - r.dying > this.flush - this.invalid) this.known.delete(k); } if (n) this.changed(); }
}
