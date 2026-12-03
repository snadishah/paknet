// Plays a scenario: one sentence at a time, on a real network made fresh for it.
// Next always works: if the network is still busy, it finishes the step at once and goes on.
import { $, h, icon, memory } from './dom.js';
import { CHAPTERS, LABS } from '../labs/index.js';
import { buildPakistan } from '../net/pakistan.js';
import { Context } from '../labs/context.js';

const rich = t => t.split('**').map((s, i) => (i % 2 ? h('b', {}, s) : s)); // **bold**
export class Labs {
  constructor(app) { this.app = app; this.on = null; this.seen = new Set(memory.get('labs') || []); }

  /* ---------- the list of all scenarios ---------- */
  openMenu() {
    const a = this.app, m = $('#menu'); a.closePop(); const was = a.player.paused; a.player.paused = true; this.wasPaused = was; let first;
    m.replaceChildren(h('div', { class: 'in' }, h('div', { class: 'top' }, h('h2', {}, 'Scenarios'), h('button', { type: 'button', class: 'icon', 'aria-label': 'Close', onclick: () => this.closeMenu() }, icon('close'))), h('div', { class: 'chapters' }, [0, 2, 4].map(k => h('div', {}, CHAPTERS.slice(k, k + 2).map(c => h('section', {}, h('h3', {}, c.name, h('small', {}, `Chapter ${c.n}`)), h('ul', {}, LABS.filter(l => l.ch === c.n).map(l => { const b = h('button', { type: 'button', onclick: () => this.start(l.id) }, l.title, this.seen.has(l.id) ? icon('check') : null); if (!first && !this.seen.has(l.id)) first = b; return h('li', {}, b); })))))))));
    m.hidden = false; m.scrollTop = 0; first?.focus({ preventScroll: true });
  }
  closeMenu() { $('#menu').hidden = true; this.app.player.paused = this.wasPaused; }

  /* ---------- running one ---------- */
  async start(id, to = 0) {
    const a = this.app, lab = LABS.find(l => l.id === id); if (document.body.classList.contains('starting')) { document.body.classList.remove('starting'); a.spinning = false; a.stage.setInset({ left: 0 }, 0.01); } $('#menu').hidden = true; $('#result').hidden = true; a.tips.show(); a.closePop(); a.panel.close(); this.on = lab; this.ready = true; this.until = null; this.i = -1; a.tips.show();
    a.only = lab.only || null; a.showRouting = !!lab.showRouting; a.player.paused = true; a.player.speed = lab.pace || 1.3; const net = lab.net ? lab.net() : buildPakistan(lab.options); a.load(net); a.player.paused = true; a.stage.talk = lab.talk !== false;
    this.x = new Context(a, this); this.i = -1; this.bar(); const v = lab.view || ['country']; this.x.instant = to > 0; this.x.place = v; if (!to) await this.x.arrive();
    for (let i = 0; i < to; i++) { this.enter(i); this.finish(); } this.x.instant = false; if (to) await this.x.arrive(); if (this.on === lab) this.enter(to);
  }
  enter(i) {
    const a = this.app, st = this.on.steps[i]; this.i = i; this.ready = false; this.x.t0 = a.net.sim.now; this.x.until = null; a.player.fixed = null; a.player.fresh(); a.picked = null; this.job?.done(); this.job = a.player.job('lab'); this.paint();
    st.do?.(this.x); const until = this.x.until || st.until; this.until = until ? () => until(this.x) : () => true; if (!this.x.instant) { a.player.hold = this.until; a.player.paused = !until; } if (!until) this.ready = true;
  }
  // run the rest of the step without showing it
  finish() { const a = this.app; if (this.i < 0) return; if (!this.ready) { a.net.sim.runTill(this.until, this.on.steps[this.i].limit || 120000); this.ready = true; a.stage.hush('lost'); } this.job?.done(); this.on.steps[this.i].after?.(this.x); }
  next() { if (!this.on || this.i < 0) return; const a = this.app; this.finish(); a.player.hold = null; if (this.i + 1 < this.on.steps.length) this.enter(this.i + 1); else this.end(); }
  back() { if (this.on && this.i > 0) this.start(this.on.id, this.i - 1); else if (this.on) this.start(this.on.id); }
  end() { const n = LABS[(LABS.indexOf(this.on) + 1) % LABS.length]; this.start(n.id); }
  // keep the network as it is and let the person play with it
  free(fresh = false) { const a = this.app; this.job?.done(); this.on = null; a.player.hold = null; a.player.fixed = null; a.player.speed = 1; a.player.paused = false; a.only = null; a.showRouting = false; a.stage.talk = true; a.stage.hush(); a.stage.mark([]); a.panel.close(); if (fresh) { a.load(buildPakistan()); if (a.stage.at.view !== 'country') a.go('country'); } a.bar.free(); a.bar.place(); a.stage.setInset({ bottom: 96 }, 0.3); a.tips.show(); }
  tick() { if (!this.on || this.ready) return; if (this.until()) { this.ready = true; this.job?.done(); this.app.player.hold = null; this.app.player.paused = true; this.paint(); } }

  /* ---------- its bar ---------- */
  bar() { const b = this.app.bar; b.lab = true; b.e.className = 'lab'; this.b = { name: h('div', { class: 'name' }), p: h('p', { 'aria-live': 'polite' }), next: h('button', { type: 'button', class: 'main', onclick: () => this.next() }, 'Next'), back: h('button', { type: 'button', class: 'icon', 'aria-label': 'Back one step', title: 'Back', onclick: () => this.back() }, icon('back')), more: h('span', {}) }; b.e.replaceChildren(h('div', { class: 'words' }, this.b.name, this.b.p), h('div', { class: 'buttons' }, this.b.more, this.b.back, this.b.next, h('button', { type: 'button', class: 'icon', 'aria-label': 'Leave this scenario', title: 'Leave', onclick: () => this.free(true) }, icon('close')))); b.place(); this.app.stage.setInset({ bottom: 142 }, 0.3); }
  paint() {
    const L = this.on, st = L.steps[this.i], last = this.i === L.steps.length - 1; this.b.name.replaceChildren(h('b', {}, L.title), h('span', { class: 'dots', role: 'img', 'aria-label': `Step ${this.i + 1} of ${L.steps.length}` }, L.steps.map((_, i) => h('i', { class: i <= this.i ? 'on' : '' }))), h('span', { class: 'book' }, `Book ${L.book}`));
    this.b.p.replaceChildren(...rich(typeof st.say === 'function' ? st.say(this.x) : st.say)); if (last) { this.seen.add(L.id); memory.set('labs', [...this.seen]); } this.b.next.textContent = last ? 'Next scenario' : 'Next'; this.b.more.replaceChildren(...(last ? [h('button', { type: 'button', class: 'plain', onclick: () => this.free() }, 'Play freely')] : [])); this.b.back.style.visibility = this.i ? '' : 'hidden';
  }
}
