// The white panel on the right. Only one thing is in it at a time, and it opens when you ask for it.
import { $, h, icon } from './dom.js';
import { PacketList, PacketView } from './packets.js';
import { Arrows } from './arrows.js';
import { Graph, Bars } from './graph.js';
import { Console } from './console.js';
import { Table } from './table.js';

const KINDS = { packets: [PacketList, 540], packet: [PacketView, 524], arrows: [Arrows, 470], graph: [Graph, 540], bars: [Bars, 400], console: [Console, 600], table: [Table, 430] };
export class Panel {
  constructor(app) { this.app = app; this.e = $('#panel'); this.kind = null; this.width = 0; this.view = null; }
  open(kind, data = {}) {
    const [Make, w] = KINDS[kind], back = kind === 'packet' && this.kind && this.kind !== 'packet' ? { kind: this.kind, data: this.data } : kind === 'packet' ? this.back : null; this.view?.stop?.(); const fresh = !this.kind; this.kind = kind; this.data = data; this.back = back; this.width = Math.min(w, Math.round(innerWidth * 0.46)); this.e.style.setProperty('--pw', this.width + 'px');
    if (fresh) { this.e.hidden = false; this.e.style.animation = 'none'; void this.e.offsetWidth; this.e.style.animation = ''; } this.e.replaceChildren(); this.view = new Make(this.app, this, data); this.e.setAttribute('aria-label', this.title || kind); this.app.stage.setInset({ right: this.width + 16 }); this.app.bar.place(); return this.view;
  }
  close() { if (!this.kind) return; this.view?.stop?.(); this.view = null; this.kind = null; this.back = null; this.width = 0; this.e.hidden = true; this.app.picked = null; this.app.stage.setInset({ right: 0 }); this.app.bar.place(); if (!this.app.labs.on) this.app.player.paused = false; }
  // title row: name, a small second line, and the close cross (scenarios open and close panels themselves)
  head(title, small = '', { back = null, extra = [] } = {}) { this.title = title; return h('header', {}, back && h('button', { type: 'button', class: 'icon', 'aria-label': 'Back', onclick: back }, icon('back')), h('h2', {}, title, small && h('small', {}, small)), ...extra, h('button', { type: 'button', class: 'icon', 'aria-label': 'Close', onclick: () => this.close() }, icon('close'))); }
  tick(now) { if (this.view?.tick && (this.dirty || !this.next || now > this.next)) { this.next = now + 120; const d = this.dirty; this.dirty = false; this.view.tick(d, now); } }
}
