// The clock of the network. Nothing moves by itself: everything that happens is an event at an exact
// time (in milliseconds), and the simulator always runs the earliest one next.
// This is a discrete-event simulator, the same idea as ns-3 and Packet Tracer's simulation mode.

export class Sim {
  constructor(seed = 7) { this.now = 0; this.heap = []; this.n = 0; this.listeners = {}; this.seed = seed >>> 0; this.ids = { frame: 0, ip: 0x1000, packet: 0 }; }

  // run fn after ms milliseconds; returns the event, which can be cancelled
  in(ms, fn) { return this.at(this.now + Math.max(0, ms), fn); }
  at(t, fn) {
    const e = { t, n: this.n++, fn, off: false }, h = this.heap; let i = h.length; h.push(e);
    while (i > 0) { const p = (i - 1) >> 1; if (before(h[p], e)) break; h[i] = h[p]; i = p; }
    h[i] = e; return e;
  }
  cancel(e) { if (e) e.off = true; }
  every(ms, fn) { const loop = { off: false }; const go = () => { if (loop.off) return; fn(); loop.e = this.in(ms, go); }; loop.e = this.in(ms, go); return { stop: () => { loop.off = true; this.cancel(loop.e); } }; }

  pop() {
    const h = this.heap; if (!h.length) return null;
    const top = h[0], last = h.pop();
    if (h.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && before(h[c + 1], h[c])) c++; if (before(last, h[c])) break; h[i] = h[c]; i = c; } h[i] = last; }
    return top;
  }
  nextTime() { while (this.heap.length && this.heap[0].off) this.pop(); return this.heap.length ? this.heap[0].t : Infinity; }
  step() { for (;;) { const e = this.pop(); if (!e) return false; if (e.off) continue; this.now = e.t; e.fn(); return true; } }
  runUntil(t) { while (this.nextTime() <= t) this.step(); this.now = Math.max(this.now, t); }
  runFor(ms) { this.runUntil(this.now + ms); }
  // run until something is true (or give up)
  runTill(test, limit = 60000) { const end = this.now + limit; while (!test() && this.now < end) { const t = this.nextTime(); if (t > this.now + 20) this.now = Math.min(end, this.now + 20); else this.step(); } return test(); }

  // repeatable random numbers, so every run of a scenario is the same
  random() { let t = (this.seed += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(a, b) { return a + Math.floor(this.random() * (b - a + 1)); }

  on(type, fn) { (this.listeners[type] ||= new Set()).add(fn); return () => this.listeners[type].delete(fn); }
  emit(type, data) { const l = this.listeners[type]; if (l) for (const fn of l) fn(data); }
}
const before = (a, b) => a.t < b.t || (a.t === b.t && a.n < b.n);
