// Who said what to whom, and when: the arrow pictures of the book, drawn from the real packets.
// Time runs downwards. An arrow that stops in the middle is a packet that was lost.
import { h } from './dom.js';
import { describe, tagOf, DOTS } from '../net/describe.js';
import { BROADCAST } from '../net/addr.js';

const NS = 'http://www.w3.org/2000/svg', s = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
const SHORT = { resolver: 'Resolver', root: 'Root', tld: '.example', 'dns-lhe': 'lahore.example', 'dns-isb': 'uni.example', 'dns-vid': 'video.example' };
export class Arrows {
  // hosts: the computers in the picture, left to right. Without them: the one we listen at, and everyone it talks to.
  constructor(app, panel, { hosts = null, from = null, title = 'Who says what', small = '', list = false, max = 60 }) {
    this.app = app; this.hosts = hosts; this.from = from; this.max = max; this.box = h('div', { class: 'draw' }); if (panel.head) { panel.e.append(panel.head(title, small), (this.body = h('div', { class: 'body' }, this.box))); } else { this.body = panel.e; panel.e.append(this.box); } void list;
    this.items = Arrows.log.get(app.net) || []; this.drawn = -1; this.tick(true);
  }
  // keep a diary of every packet from the moment a network starts
  static watch(app) {
    const net = app.net, items = []; Arrows.log.set(net, items); const by = new Map(), sim = net.sim, find = p => by.get(p?.uid);
    sim.on('send', t => { const f = t.frame, p = f.ip; if (!p || !t.from.device.card || p.frag?.off > 0) return; const d = t.from.device; if (p.src !== d.card.ip && p.src !== 0) return; if (by.has(p.uid)) return; const it = { from: d.id, dst: p.dst, start: t.start, end: null, frame: f, uid: p.uid }; by.set(p.uid, it); items.push(it); if (items.length > 4000) { const o = items.shift(); by.delete(o.uid); } });
    sim.on('deliver', e => { const it = find(e.packet); if (it && it.end == null) { it.end = sim.now; it.to = e.device.id; } }); sim.on('drop', e => { const it = find(e.frame?.ip || e.packet); if (it && it.end == null) { it.end = sim.now; it.lost = e.why; } });
    sim.on('icmp', e => { const it = find(e.packet); if (!it) items.push({ from: null, src: e.packet.src, to: e.device.id, start: e.packet.born ?? sim.now, end: sim.now, frame: { ip: e.packet }, uid: e.packet.uid }); });
  }
  who(it) { const n = this.app.net, to = it.to || n.links && this.app.hostOfIp(it.dst)?.id || (it.dst === BROADCAST ? 'all' : null); return to; }
  tick() {
    const net = this.app.net, focus = this.hosts || null, use = this.items.filter(it => { if (!it.frame.ip || !this.app.wanted({ frame: it.frame })) return false; const a = it.from, b = this.who(it); return focus ? focus.includes(a) && (focus.includes(b) || it.lost) : a === this.from || b === this.from; }).slice(-this.max); const state = use.length + '|' + use.filter(i => i.end != null).length + '|' + (use[use.length - 1]?.uid || ''); if (state === this.drawn) return; this.drawn = state;
    if (!use.length) { this.box.replaceChildren(h('p', { class: 'empty' }, 'No packets yet. Each one will be an arrow from one computer to the other.')); return; }
    const cols = focus ? [...focus] : [this.from, ...new Set(use.flatMap(it => [it.from, this.who(it)]).filter(x => x && x !== this.from && x !== 'all'))].slice(0, 4); const W = 434, L = 46, Rr = 24, step = cols.length > 1 ? (W - L - Rr) / (cols.length - 1) : 0, X = id => { const i = cols.indexOf(id); return i < 0 ? null : L + i * step; };
    // time to height: real order, real order of size, but quiet times are squeezed
    const times = [...new Set(use.flatMap(it => [it.start, it.end ?? it.start + 1]))].sort((a, b) => a - b), Y = new Map(); let y = 58, last = times[0]; for (const t of times) { const d = t - last; y += d === 0 ? 0 : Math.min(66, 23 + 7 * Math.log1p(d)); Y.set(t, y); last = t; } const H = y + 34; const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': 'Arrows between computers' });
    for (const id of cols) { const x = X(id), name = (cols.length > 3 && SHORT[id]) || net.dev[id]?.name || id, words = name.length > 16 && cols.length > 2 ? name.split(' ') : [name]; svg.append(s('line', { x1: x, x2: x, y1: 44, y2: H - 8, stroke: '#9fb0a8', 'stroke-width': 2 })); const anchor = x < 70 ? 'start' : x > W - 70 ? 'end' : 'middle', tx = x < 70 ? Math.max(4, x - 40) : x > W - 70 ? W - 2 : x; const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words; lines.forEach((w, i) => svg.append(s('text', { x: tx, y: (lines.length > 1 ? 15 : 30) + i * 17, 'text-anchor': anchor, 'font-size': 14, 'font-weight': 700, fill: '#12261d' }, w))); }
    const t0 = use[0].start, crosses = [], words = [], texts = []; let stamp = -99;
    for (const it of use) {
      const a = it.from ?? cols.find(c => c !== it.to), b = this.who(it), y1 = Y.get(it.start), y2 = Y.get(it.end ?? it.start + 1), d = describe(it.frame), col = d.bad ? '#b92a19' : DOTS[d.color || d.proto] || '#4d5b56'; let x1 = X(a), x2 = X(b); if (x1 == null) continue; if (x2 == null) x2 = x1 === L ? L + step : L; if (it.lost) { const k = 0.55; x2 = x1 + (x2 - x1) * k; }
      const pending = it.end == null, g = s('g', { style: 'cursor:pointer' }); g.addEventListener('click', () => this.app.openPacket({ frame: it.frame })); g.append(s('line', { x1, y1, x2, y2, stroke: 'transparent', 'stroke-width': 16 }), s('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': 2.2, 'stroke-dasharray': pending ? '4 5' : 'none' }));
      if (it.lost) crosses.push(s('path', { d: `M${x2 - 6} ${y2 - 6}l12 12M${x2 + 6} ${y2 - 6}l-12 12`, stroke: '#b92a19', 'stroke-width': 3, 'stroke-linecap': 'round' })); else if (!pending) { const an = Math.atan2(y2 - y1, x2 - x1), p = (q, r) => `${x2 + Math.cos(an + q) * r} ${y2 + Math.sin(an + q) * r}`; g.append(s('path', { d: `M${x2} ${y2}L${p(Math.PI - 0.42, 10)}L${p(Math.PI + 0.42, 10)}Z`, fill: col })); }
      const tag = tagOf(it.frame), text = d.proto === 'HTTP' || d.proto === 'SMTP' ? d.info.replace(/ HTTP\/1.1$/, '').replace(/^HTTP\/1.1 200 OK \((?:text|image)\/(\w+)\)/, '200 OK ($1)').slice(0, 30) : d.proto === 'DNS' || d.tcp == null ? tag : `${tag}${it.frame.ip.tcp.len ? ` ${it.frame.ip.tcp.relSeq}` : ''}${/ACK$/.test(tag) && tag === 'ACK' ? ` ${it.frame.ip.tcp.relAck}` : ''}`, deg = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, rot = Math.abs(deg) > 90 ? deg - 180 : deg, sin = Math.abs(Math.sin(rot * Math.PI / 180)), cos = Math.cos(rot * Math.PI / 180), fits = Math.max(8, Math.floor(Math.hypot(x2 - x1, y2 - y1) / (it.lost ? 1 : 1.12) / 6.9)), line = text.length > fits ? text.slice(0, fits - 1).trimEnd() + '…' : text, w = line.length * 6.9, bw = w * cos + 13 * sin, bh = w * sin + 13 * cos;
      // find a free place for the words along the arrow
      let spot = null, least = 1e9; for (const k of it.lost ? [0.6, 0.8, 0.4, 0.95, 0.25] : [0.3, 0.5, 0.7, 0.22, 0.4, 0.6, 0.78]) { const mx = x1 + (x2 - x1) * k, my = y1 + (y2 - y1) * k, r = { l: mx - bw / 2, r: mx + bw / 2, t: my - 5 - bh / 2 - 5, b: my - 5 + bh / 2 - 5 }; let v = (r.l < L - 6 ? 60 + L - r.l : 0) + (r.r > W - 3 ? 400 + r.r - W : 0); for (const q of words) { const x = Math.min(r.r, q.r) - Math.max(r.l, q.l), y = Math.min(r.b, q.b) - Math.max(r.t, q.t); if (x > 2 && y > 7) v += Math.min(x, 60) * (y - 7); } if (v < least) { least = v; spot = { mx, my, r }; } if (!v) break; } words.push(spot.r); const { mx, my } = spot;
      const label = s('text', { x: mx, y: my - 5, transform: `rotate(${rot} ${mx} ${my})`, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 600, fill: col, stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke', style: 'cursor:pointer' }, line); label.addEventListener('click', () => this.app.openPacket({ frame: it.frame })); texts.push(label); svg.append(g);
      if (y1 - stamp > 22) { stamp = y1; svg.append(s('text', { x: L - 9, y: y1 + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#4f6159' }, it.start - t0 < 1000 ? `${Math.round(it.start - t0)} ms` : `${((it.start - t0) / 1000).toFixed(1)} s`)); }
    }
    svg.append(...texts, ...crosses); const end = this.body.scrollHeight - this.body.scrollTop - this.body.clientHeight < 80; this.box.replaceChildren(svg); if (end) this.body.scrollTop = 1e9;
  }
  stop() {}
}
Arrows.log = new WeakMap();
