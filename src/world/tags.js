// Places all text on the map so that nothing covers anything else. Names come first; then what is said about
// a place; then what the packets say. Each one tries its favourite side first and then the others.
import { describe, tagOf } from '../net/describe.js';

const AROUND = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }, hits = (a, b, gap = 2) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const SIDES = [...Object.values(AROUND), [1, -1], [-1, -1], [1, 1], [-1, 1]];
// a box of w × h next to the point p, on side s, at a distance
const beside = (p, s, w, h, g) => ({ x: p.x + (s[0] > 0 ? g : s[0] < 0 ? -w - g : -w / 2), y: p.y + (s[1] > 0 ? g * 0.8 : s[1] < 0 ? -h - g * 0.8 : -h / 2), w, h });
const SAY = [[0, -1], [0, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [1, 1], [-1, 1]];

export class Tags {
  constructor(stage) { this.s = stage; this.chips = []; this.fixed = []; this.next = 0; }
  // the parts of the page that lie over the map
  furniture(now) { if (now < this.next) return; this.next = now + 150; this.fixed = ['#crumbs', '#tip', '#result', '#bar', '#about', '#pop'].map(q => document.querySelector(q)).filter(e => e && !e.hidden && !document.body.classList.contains('starting')).map(e => { const r = e.getBoundingClientRect(); return { x: r.x - 4, y: r.y - 4, w: r.width + 8, h: r.height + 8 }; }).filter(r => r.w > 12); }

  place(now) {
    const S = this.s, R = S.W - S.inset.right - 6, B = S.H - 6; this.furniture(now); const inside = r => r.x >= 6 && r.y >= 6 && r.x + r.w <= R && r.y + r.h <= B, taken = [...this.fixed], free = r => inside(r) && !taken.some(t => hits(r, t));
    /* names */
    for (const it of S.items) {
      const { l, e } = it; if (l.subEl) { const t = (typeof l.sub === 'function' ? l.sub() : l.sub) || ''; if (l.subEl.textContent !== t) { l.subEl.textContent = t; l.subEl.className = /^\d+\.\d+\.\d/.test(t) ? 'ip' : ''; it.w = 0; } }
      const p = S.project(l.pos); let on = !!(!l.when || l.when()) && !(l.globe && S.view.hidden(l.pos, S.cam)) && p.z < 1 && p.x > -20 && p.x < R + 20 && p.y > -20 && p.y < B; let r = null;
      if (on) { if (!it.w) { it.w = e.offsetWidth; it.h = e.offsetHeight; } const g = l.gap || 10, all = this.sides(l.side || 'up'), moving = S.move || S.insetMove, order = moving && it.k != null ? [it.k, ...all.keys()] : [...all.keys()]; for (const k of order) { const q = beside(p, all[k][0], it.w, it.h, g + all[k][1]); if (k < 4) { q.x = Math.max(6, Math.min(R - q.w, q.x)); q.y = Math.max(6, q.y); } if (free(q)) { r = q; it.k = k; break; } } on = !!r; }
      if (on) { it.r = r; taken.push(r); e.style.transform = `translate(${Math.round(r.x)}px,${Math.round(r.y)}px)`; } else it.r = null; if (it.on !== on) { it.on = on; e.style.visibility = on ? 'visible' : 'hidden'; } it.covered = false;
    }
    /* remarks beside a place, then lost packets, then what moving packets say */
    const said = []; for (const s of [...S.says]) { if (s.until && now > s.until) { S.hush(s.id); continue; } const at = typeof s.at === 'function' ? s.at() : s.at, q = at && S.project(at); if (!q || q.z > 1 || (S.view.name === 'world' && S.view.hidden(at, S.cam))) { s.e.style.visibility = 'hidden'; continue; } if (s.live) { const v = s.live.text(); if (v !== s.live.t.textContent) { s.live.t.textContent = v; s.w = 0; } } said.push([s, q, s.id.startsWith('lost') ? 1 : 0]); } said.sort((a, b) => a[2] - b[2]);
    const talk = this.talk().map(c => [c, S.project(c.pos), 2]), names = S.items.filter(i => i.on);
    for (const [c, p] of [...said, ...talk]) {
      if (!c.w) { c.w = c.e.offsetWidth; c.h = c.e.offsetHeight; } let best = null, cost = 1e9; for (let k = 0; k < 24; k++) { const far = Math.floor(k / 8), r = beside(p, SAY[k % 8], c.w, c.h, 18 + far * 26); r.x = Math.max(8, Math.min(R - r.w, r.x)); if (!inside(r)) continue; let v = k * 6 + (c.k != null && c.k !== k ? 30 : 0); for (const t of taken) if (hits(r, t, 3)) v += names.some(n => n.r === t) ? 400 : 9000; if (v < cost) { cost = v; best = r; best.k = k; } }
      if (!best || cost >= 9000) { c.e.style.visibility = 'hidden'; c.k = null; continue; } if (c.k == null) { c.dx = best.x - p.x; c.dy = best.y - p.y; } c.k = best.k; c.dx += (best.x - p.x - c.dx) * 0.3; c.dy += (best.y - p.y - c.dy) * 0.3; let r = { x: p.x + c.dx, y: p.y + c.dy, w: c.w, h: c.h }; if (!inside(r) || taken.some(t => hits(r, t) && !names.some(n => n.r === t))) { r = best; c.dx = r.x - p.x; c.dy = r.y - p.y; }
      taken.push(r); for (const n of names) if (n.r && hits(r, n.r, 0)) n.covered = true; c.e.style.visibility = 'visible'; c.e.style.transform = `translate(${r.x.toFixed(1)}px,${r.y.toFixed(1)}px)`;
    }
    for (const it of S.items) { const v = it.on && it.covered ? '0' : ''; if (it.o !== v) { it.o = v; it.e.style.transition = v ? 'none' : ''; it.e.style.opacity = v; } } // a name steps aside while something is said over it
  }
  // the favourite side first, then the others, then a little further away
  sides(first) { const a = AROUND[first], rest = SIDES.filter(s => s !== a); return [a, ...rest].flatMap(s => [[s, 0]]).concat([a, ...rest].map(s => [s, 20]), [a, ...rest].map(s => [s, 44])); }
  // a small speech bubble for each packet in sight, when there are only a few of them
  talk() {
    const S = this.s, list = S.flow.shown, few = S.talk && list.length <= 4 ? list : []; while (this.chips.length < few.length) { const e = document.createElement('div'); e.className = 'say pk'; e.append(document.createElement('b'), document.createElement('span')); e.onclick = () => S.app.openPacket(e.trip); this.chips.push({ e }); }
    this.chips.forEach((c, i) => { const s = few[i]; if (!s) { if (c.on) { c.e.remove(); c.on = false; c.k = null; } return; } if (c.e.trip !== s.trip) { const same = c.e.trip?.frame.ip?.uid === s.trip.frame.ip?.uid; c.e.trip = s.trip; c.e.firstChild.textContent = tagOf(s.trip.frame); c.e.firstChild.style.background = S.flow.color(s.trip.frame); c.e.lastChild.textContent = describe(s.trip.frame).easy; c.w = 0; if (!same) c.k = null; } if (!c.on || !c.e.isConnected) { S.tags.append(c.e); c.on = true; c.w = 0; } c.pos = s.pos; }); return this.chips.slice(0, few.length);
  }
}
