// A cable (or a radio link) between two ports. Each direction has its own queue.
// The four delays of chapter 1: processing (in the devices), then here
//   queueing      waiting for the frames in front
//   transmission  size ÷ speed of the link
//   propagation   distance ÷ speed of light in the glass
// When the queue is full the new frame is thrown away: that is packet loss.
import { frameLength } from './encode.js';

const OVERHEAD = 24; // preamble, frame check and the gap between frames, in bytes

export class Link {
  constructor(sim, a, b, { name = '', mbps = 100, ms = 0.005, queue = 64, loss = 0, errors = 0, kind = 'lan', km = 0, mtu = 1500 } = {}) {
    Object.assign(this, { sim, a, b, name, mbps, ms, queueLimit: queue, loss, errors, kind, km, mtu, up: true });
    this.id = `${a.device.id}:${a.name}-${b.device.id}:${b.name}`;
    this.dir = [this.newDir(a, b), this.newDir(b, a)];
    a.link = b.link = this;
  }
  newDir(from, to) { return { from, to, q: [], busy: false, bytes: 0, frames: 0, drops: 0, busyMs: 0, flying: new Set() }; }
  dirFrom(port) { return port === this.a ? this.dir[0] : this.dir[1]; }
  other(port) { return port === this.a ? this.b : this.a; }
  txMs(bytes) { return ((bytes + OVERHEAD) * 8) / (this.mbps * 1000); }

  send(port, frame) {
    const d = this.dirFrom(port);
    if (!this.up) return this.drop(d, frame, 'the cable is cut');
    if (d.q.length >= this.queueLimit) return this.drop(d, frame, 'the queue is full');
    d.q.push({ frame, at: this.sim.now }); this.sim.emit('queue', { link: this, dir: d });
    if (!d.busy) this.next(d);
  }
  next(d) {
    const item = d.q.shift(); if (!item) { d.busy = false; return; }
    d.busy = true;
    const { frame } = item, sim = this.sim, tx = this.txMs(frameLength(frame)), start = sim.now;
    const trip = { frame, link: this, dir: d, from: d.from, to: d.to, start, sent: start + tx, arrive: start + tx + this.ms, waited: start - item.at, dead: false };
    d.flying.add(trip); d.frames++; d.bytes += frameLength(frame); d.busyMs += tx;
    sim.emit('send', trip);
    sim.in(tx, () => { if (this.up) this.next(d); else d.busy = false; });
    sim.in(tx + this.ms, () => {
      d.flying.delete(trip); if (trip.dead) return;
      if (this.loss && sim.random() < this.loss) { d.drops++; sim.emit('drop', { frame, link: this, dir: d, why: 'it got lost on the way', trip }); return; }
      if (this.lose?.(frame, d)) { d.drops++; sim.emit('drop', { frame, link: this, dir: d, why: 'it got lost on the way', trip }); return; }
      let f = frame;
      if ((this.errors && sim.random() < this.errors) || this.damage?.(frame, d)) f = { ...frame, flip: 8 * 50 + sim.int(0, 60) }; // one bit turns over, inside the contents
      sim.emit('arrive', { ...trip, frame: f }); d.to.device.receive(d.to, f);
    });
  }
  drop(d, frame, why) { d.drops++; this.sim.emit('drop', { frame, link: this, dir: d, why }); }

  // cut or repair. Everything that is on the glass when it breaks is lost.
  set(up) {
    if (this.up === up) return; this.up = up;
    if (!up) for (const d of this.dir) {
      for (const t of d.flying) { t.dead = true; this.sim.emit('drop', { frame: t.frame, link: this, dir: d, why: 'the cable was cut', trip: t }); d.drops++; }
      for (const { frame } of d.q) this.drop(d, frame, 'the cable was cut');
      d.q.length = 0; d.flying.clear(); d.busy = false;
    }
    this.sim.emit('link', { link: this, up });
    for (const p of [this.a, this.b]) p.device.linkChanged?.(p, up);
  }
  // share of the time this direction is sending, since the last call
  resetUse() { for (const d of this.dir) { d.busyMs = 0; d.since = this.sim.now; } }
  use(dir) { const d = this.dir[dir], t = this.sim.now - (d.since || 0); return t > 0 ? Math.min(1, d.busyMs / t) : 0; }
}
