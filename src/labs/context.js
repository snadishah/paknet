// What a scenario may do. A step gets one of these as x: send things, cut cables, open a window, point at something.
import { start as send } from '../app/send.js';
import { encodeFrame } from '../net/encode.js';

export class Context {
  constructor(app, labs) { this.app = app; this.labs = labs; this.net = app.net; this.s = {}; this.instant = false; }
  get sim() { return this.net.sim; } get dev() { return this.net.dev; } get passed() { return this.sim.now - this.t0; }
  arrive() { const [v, id, sub, pose] = this.place; return this.app.stage.show(v, id || null, sub || null, pose || (v === 'world' ? sub : null) || 'home').then(() => { this.later?.forEach(f => f()); this.later = []; }); }
  go(view, id = null, sub = null, pose = null) { this.place = [view, id, sub, pose]; if (!this.instant) { const p = this.app.player, was = p.paused; void was; this.arrive(); } }
  shown(f) { if (this.instant || this.app.stage.at?.view !== this.place?.[0] || this.app.stage.at?.id !== (this.place[1] || null)) (this.later ||= []).push(f); else f(); } // after the view has changed
  wait(ms) { this.until = () => this.passed >= ms; }
  when(f) { this.until = f; }
  send(kind, from, to, done) { const r = { done: false }; r.job = send(this.app, kind, from, to, (text, data) => { r.done = true; r.text = text; r.data = data; done?.(text, data); }); this.until ||= () => r.done; return r; }
  panel(kind, data) { this.app.capture && kind === 'packets' && data?.at && this.app.captureAt(data.at); return this.app.panel.open(kind, data); }
  close() { this.app.panel.close(); }
  console(id, type = [], chips) { if (this.instant) { const v = this.panel('console', { id, chips }); type.forEach(t => v.run(t)); } else this.panel('console', { id, type, chips }); }
  mark(keys, color) { this.shown(() => this.app.stage.mark(keys, color)); if (this.instant) return; }
  hush(id) { this.app.stage.hush(id); this.later = []; }
  // a remark beside a machine, a city or a cable
  note(id, text, o = {}) { this.shown(() => { const v = () => this.app.stage.view, at = () => v().anchors.get(id) || v().wires.get(id)?.path.at(o.t ?? 0.5); this.app.stage.say('n-' + id, () => { const p = at(); return p ? p.clone() : null; }, text, { cls: 'look', ...o }); }); }
  cut(key) { this.net.cut(key); } repair(key) { this.net.repair(key); }
  capture(id) { this.app.captureAt(id); }
  // open the newest packet that fits, at one of its layers
  packet(test, { open, field, first = false } = {}) { const log = this.seen(), f = (first ? log : [...log].reverse()).find(test); if (f) this.app.panel.open('packet', { frame: f, open, field }); return f; }
  seen() { return this.app.capture.list.map(e => e.frame); }
  size(f) { return encodeFrame(f).bytes.length; }
  // watch for something that happens in the network; counts how often
  count(type, test) { const c = { n: 0, last: null }; this.sim.on(type, e => { if (test(e)) { c.n++; c.last = e; } }); return c; }
  fixed(rate) { this.app.player.fixed = rate; }
}
