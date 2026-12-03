// The picture of TCP looking for its speed: the size of its window over time.
import { h } from './dom.js';
const NS = 'http://www.w3.org/2000/svg', s = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
export const LINES = ['#01411c', '#c4620a', '#2f5fb3', '#8a3fa0'];
const nice = v => { const p = 10 ** Math.floor(Math.log10(v || 1)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

const tall = v => { const p = 10 ** Math.floor(Math.log10(v || 1)); return [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 5, 6, 8, 10].find(m => m * p >= v * 0.999) * p; };

export class Graph {
  // lines: [{ name, points: () => [[ms, value, event], …], color }]; unit: what the height means
  constructor(app, panel, { title, small = '', lines, unit, note = '', limit = null, limitName = '', threshold = null }) {
    Object.assign(this, { app, lines, unit, limit, limitName, threshold }); this.svgBox = h('div'); panel.e.append(panel.head(title, small), h('div', { class: 'body' }, h('div', { class: 'draw' }, lines.length > 1 && h('div', { class: 'key' }, lines.map((l, i) => { const k = h('i'); k.style.background = l.color || LINES[i]; return h('span', {}, k, l.name); })), this.svgBox, note && h('p', {}, note)))); this.tick();
  }
  tick() {
    const W = 500, H = 340, L = 44, R = 14, T = 30, B = 40, data = this.lines.map(l => l.points()), all = data.flat(); if (all.length < 2) { this.svgBox.replaceChildren(h('p', { class: 'empty' }, 'The line starts with the first packet.')); return; } const key = all.length + '|' + all[all.length - 1][0]; if (key === this.k) return; this.k = key;
    const t0 = Math.min(...data.filter(d => d.length).map(d => d[0][0])), t1 = Math.max(...all.map(p => p[0])), span = Math.max(60, t1 - t0), top = tall(Math.max(this.limit || 0, ...all.map(p => p[1])) * 1.06), x = t => L + (t - t0) / span * (W - L - R), y = v => H - B - v / top * (H - T - B); const g = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': this.unit });
    for (let i = 0; i <= 4; i++) { const v = top * i / 4; g.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: i ? '#e3e9e6' : '#9fb0a8', 'stroke-width': 1 }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 12.5, fill: '#4f6159' }, +v.toFixed(v < 10 ? 1 : 0))); } g.append(s('text', { x: 2, y: 14, 'font-size': 13.5, fill: '#4f6159' }, this.unit));
    const sec = nice(span / 5); for (let t = 0; t <= span + 1; t += sec) { g.append(s('text', { x: x(t0 + t), y: H - B + 18, 'text-anchor': 'middle', 'font-size': 12.5, fill: '#4f6159' }, span < 1500 ? Math.round(t) : +(t / 1000).toFixed(1))); } g.append(s('text', { x: W - R, y: H - 5, 'text-anchor': 'end', 'font-size': 13, fill: '#4f6159' }, span < 1500 ? 'milliseconds' : 'seconds'));
    if (this.limit) { g.append(s('line', { x1: L, x2: W - R, y1: y(this.limit), y2: y(this.limit), stroke: '#b92a19', 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }), s('text', { x: W - R, y: y(this.limit) - 6, 'text-anchor': 'end', 'font-size': 13, fill: '#b92a19' }, this.limitName)); }
    data.forEach((pts, i) => { if (!pts.length) return; const c = this.lines[i].color || LINES[i]; const step = Math.max(1, Math.floor(pts.length / 900)), keep = pts.filter((p, j) => j % step === 0 || p[2] || j === pts.length - 1); g.append(s('path', { d: keep.map((p, j) => (j ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(''), fill: 'none', stroke: c, 'stroke-width': 2.4, 'stroke-linejoin': 'round' })); let lastX = -99; for (const p of keep) if (p[2] && x(p[0]) - lastX > 9) { lastX = x(p[0]); g.append(s('circle', { cx: x(p[0]), cy: y(p[1]), r: 4.5, fill: '#fff', stroke: p[2] === 'timeout' ? '#b92a19' : c, 'stroke-width': 2.4 })); } }); this.svgBox.replaceChildren(g);
  }
}
// cwnd of a TCP connection, in packets
export const cwndOf = conn => () => (typeof conn === 'function' ? conn() : conn)?.log.map(e => [e.t, e.cwnd / 1460, e.event === 'timeout' ? 'timeout' : e.event === 'fast' ? 'loss' : null]) || [];

// a few amounts next to each other, live
export class Bars {
  // rows: () => [{ name, value, max, text, color }]
  constructor(app, panel, { title, small = '', rows, note = '' }) { this.rows = rows; this.box = h('div', { class: 'bars' }); panel.e.append(panel.head(title, small), h('div', { class: 'body' }, this.box, note && h('p', { class: 'draw' }, note))); this.tick(); }
  tick() { const r = this.rows(); if (this.box.children.length !== r.length) this.box.replaceChildren(...r.map(() => h('div', { class: 'one' }, h('div', {}, h('span'), h('b')), h('div', { class: 'track' }, h('i'))))); r.forEach((q, i) => { const e = this.box.children[i], f = e.querySelector('i'); e.querySelector('span').textContent = q.name; e.querySelector('b').textContent = q.text ?? q.value; f.style.transform = `scaleX(${Math.max(0, Math.min(1, q.value / (q.max || 1)))})`; if (q.color) f.style.background = q.color; }); }
}
