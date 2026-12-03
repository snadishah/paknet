// Plays the network at a speed the eye can follow.
// A packet crosses Pakistan in about 9 ms and a room in 0.01 ms, and a satellite needs 249 ms. So the clock
// slows down whenever a packet is in sight and hurries when nothing is, and it speeds up by itself during a
// long download. The network always runs at its own exact times: only our view of it is slowed.
const SECONDS = ms => Math.min(2.2, Math.max(0.55, 0.88 + 0.28 * Math.log10(ms)));

export class Player {
  constructor() { this.air = new Set(); this.paused = false; this.speed = 1; this.rate = 0; this.seen = 0; this.jobs = new Set(); this.fixed = null; this.off = []; }
  load(net, inView) { this.off.forEach(f => f()); this.net = net; this.sim = net.sim; this.inView = inView; this.air.clear(); this.jobs.clear(); this.seen = 0; this.fixed = null; this.skip = 0; const s = this.sim; this.off = [s.on('send', t => this.air.add(t)), s.on('drop', d => { if (d.trip) { this.air.delete(d.trip); this.onLost?.(d); } })]; }
  // something the user is waiting for; the clock hurries through quiet times until it is done
  job(what) { const j = { what, done: () => this.jobs.delete(j) }; this.jobs.add(j); this.seen = 0; this.skip = 0; return j; }
  fresh() { this.seen = 0; this.skip = 0; }
  // a journey starts slowly; after 10 steps we have got the idea, and after 60 it may run
  hurry() { return (1 + Math.max(0, this.seen - 10) ** 1.35 / 8) * Math.exp(Math.min(9, Math.max(0, this.seen - 60) / 45)); }
  tick(dt) {
    const s = this.sim; if (!s) return; for (const t of this.air) if (t.dead || t.arrive <= s.now) this.air.delete(t);
    if (this.paused) return; dt = Math.min(dt, 0.1);
    if (this.fixed) { this.go(s.now + this.fixed * this.speed * dt); return; }
    // how fast may we go so that everything in sight can be followed?
    let rate = Infinity; for (const t of this.air) if (this.inView(t)) { const d = t.arrive - t.start; rate = Math.min(rate, d / SECONDS(d)); if (!t.counted) { t.counted = true; this.seen++; } }
    if (rate === Infinity) { // nothing to see: look ahead, a little faster all the time
      this.skip = Math.min(1, this.skip + dt * 1.6); const step = (this.jobs.size ? Math.min(900, 30 * this.hurry()) + 2600 * this.skip ** 2 : 400) * dt * this.speed, end = s.now + step; let n = 0;
      while (s.nextTime() <= end && n++ < 4000) { s.step(); if (this.hold?.()) { this.hold = null; this.paused = true; return; } if ([...this.air].some(this.inView)) { this.skip = 0; break; } } if (![...this.air].some(this.inView)) s.now = Math.max(s.now, Math.min(end, s.nextTime())); return;
    }
    // never so fast that the stream cannot be seen
    this.skip = 0; const hurry = this.hurry(); this.rate = Math.min(rate * hurry, Math.max(rate, 400)) * this.speed; this.go(s.now + this.rate * dt);
  }
  go(t) { const s = this.sim, limit = performance.now() + 12; while (s.nextTime() <= t) { s.step(); if (performance.now() > limit) return; if (this.hold?.()) { this.hold = null; this.paused = true; return; } } s.now = Math.max(s.now, t); }
}
