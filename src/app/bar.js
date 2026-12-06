// The bar at the bottom. In free play it is one sentence: what, from where, to where, Send.
import { $, h, icon } from './dom.js';
import { KINDS, sites, start } from './send.js';
import { PLACES, whereIs } from '../world/places.js';
import { CITIES } from '../net/pakistan.js';

const SPEEDS = [1, 3, 10, 0.4], LABEL = { 1: '1×', 3: '3×', 10: '10×', 0.4: 'Slow' };
export class Bar {
  constructor(app) { this.app = app; this.e = $('#bar'); this.now = { kind: 'ping', from: 'pc1', to: 'lhe-pc' }; this.free(); addEventListener('pointerdown', e => { if (!$('#pop').hidden && !e.target.closest('#pop, .pickb, #about, canvas')) app.closePop(); }); }
  free() {
    const a = this.app, pick = (k, label) => h('button', { type: 'button', class: 'pickb', 'aria-haspopup': 'listbox', 'aria-label': label, onclick: e => this.open(k, e.currentTarget) }, h('span', {}), icon('down'));
    this.lab = false; this.e.className = ''; this.b = { pause: h('button', { type: 'button', class: 'icon', 'aria-label': 'Pause', onclick: () => this.pause() }, icon('pause')), speed: h('button', { type: 'button', class: 'speed', 'aria-label': 'Speed', onclick: () => this.faster() }, '1×'), kind: pick('kind', 'What to send'), from: pick('from', 'From'), to: pick('to', 'To'), send: h('button', { type: 'button', class: 'main', onclick: () => this.send() }, 'Send'), packets: h('button', { type: 'button', class: 'plain', onclick: () => (a.panel.kind === 'packets' ? a.panel.close() : a.panel.open('packets')) }, 'Packets', h('span', { class: 'count' })), labs: h('button', { type: 'button', class: 'plain', onclick: () => a.labs.openMenu() }, 'Scenarios') };
    this.e.replaceChildren(this.b.pause, this.b.speed, h('i', { class: 'gap' }), h('div', { class: 'sentence' }, this.b.kind, h('span', {}, 'from'), this.b.from, h('span', {}, 'to'), this.b.to, this.b.send), h('i', { class: 'gap' }), this.b.packets, this.b.labs); this.paint();
  }
  paint() { if (this.lab) return; const n = this.now, d = this.app.net?.dev, city = id => CITIES[this.cityOf(id)]?.name; this.b.kind.firstChild.textContent = KINDS[n.kind].name; this.b.from.firstChild.textContent = d?.[n.from]?.name || 'Office PC'; this.b.to.firstChild.textContent = KINDS[n.kind].sites ? sites().find(s => s.id === n.to)?.name || d[n.to].name : d?.[n.to]?.name || 'Lahore PC'; this.b.from.title = city(n.from) || ''; this.b.to.title = city(n.to) || ''; this.b.speed.textContent = LABEL[this.app.player.speed] || '1×'; this.fit(); }
  cityOf(id) { for (const [c, ps] of Object.entries(PLACES)) if (ps.some(p => p.machines.includes(id))) return c; }
  set(o) { Object.assign(this.now, o); this.check(); if (this.lab) return; this.paint(); }
  check() { const n = this.now, k = KINDS[n.kind]; if (k.sites && !sites().some(s => s.id === n.to)) n.to = 'web'; else if (k.only) n.to = k.only; else if (!k.sites && !k.only && n.to === n.from) n.to = n.from === 'lhe-pc' ? 'pc1' : 'lhe-pc'; }
  open(k, btn) {
    const a = this.app, n = this.now, r = btn.getBoundingClientRect(); if (a.popFor === btn) return a.closePop(); let node; const opt = (id, name, small) => h('button', { type: 'button', class: 'opt', role: 'option', 'aria-selected': String(n[k] === id), onclick: () => { a.closePop(); this.set({ [k]: id }); btn.focus(); } }, name, small ? h('small', {}, small) : null);
    if (k === 'kind') node = h('div', { role: 'listbox' }, Object.entries(KINDS).map(([id, x]) => opt(id, x.name, x.small)));
    else if (k === 'to' && KINDS[n.kind].sites) node = h('div', { role: 'listbox' }, sites().map(s => opt(s.id, s.name, s.small)));
    else if (k === 'to' && KINDS[n.kind].only) node = h('div', { role: 'listbox' }, opt('mail', 'sana@uni.example', 'The mail server in Islamabad'));
    else { const groups = Object.entries(PLACES).map(([c, ps]) => [CITIES[c].name, ps.flatMap(p => p.machines).filter(id => a.net.dev[id]?.card && a.net.dev[id].ip != null)]).filter(g => g[1].length); const cols = [[], [], []], len = [0, 0, 0]; for (const g of groups) { const i = len.indexOf(Math.min(...len)); cols[i].push(g); len[i] += g[1].length + 1.1; } node = h('div', { class: 'cols', role: 'listbox', style: 'grid-template-columns: repeat(3, auto)' }, cols.map(c => h('div', {}, c.map(([name, ids]) => [h('h4', {}, name), ids.map(id => opt(id, a.net.dev[id].name))])))); }
    a.pop(node, r.left, 0, r.top); a.popFor = btn; btn.setAttribute('aria-expanded', 'true');
  }
  send() {
    const a = this.app, n = { ...this.now }, w = a.stage.at; a.closePop(); $('#result').hidden = true; a.picked = null; a.captureAt(n.from); a.player.paused = false; a.player.fresh(); a.tips.did('send'); a.stage.hush();
    // first go to the smallest view in which the whole journey can be seen, then send
    const A = whereIs(a.net, n.from), B = whereIs(a.net, n.to), here = A && B && A.city === B.city, v = here && A.place.id === B.place.id ? ['room', A.city, A.place.id] : here ? ['city', A.city] : CITIES[A?.city]?.abroad || CITIES[B?.city]?.abroad ? ['world'] : ['country'], there = w.view === v[0] && (!v[1] || w.id === v[1]) && (!v[2] || w.sub === v[2]);
    const go = () => start(a, n.kind, n.from, n.to, text => this.result(text, true)); if (there) go(); else a.go(...v).then(go);
  }
  result(text, see = false) { const r = $('#result'); if (this.lab) return; r.replaceChildren(h('span', {}, text), ...(see && this.app.panel.kind !== 'packets' ? [h('button', { type: 'button', onclick: () => { r.hidden = true; this.app.panel.open('packets'); } }, 'See the packets')] : [])); r.hidden = false; this.place(); this.app.stage.text.next = 0; clearTimeout(this.t); this.t = setTimeout(() => { r.hidden = true; }, 14000); }
  place() { $('#about').hidden = !!this.app.panel?.kind || innerWidth < 1180 && this.lab; const c = (innerWidth - (this.app.panel?.width ? this.app.panel.width + 16 : 0)) / 2; for (const q of ['#bar', '#result', '#tip']) $(q).style.left = c + 'px'; this.e.style.maxWidth = c * 2 - 40 + 'px'; this.room = c * 2; this.fit(); if (this.app.stage?.text) this.app.stage.text.next = 0; }
  // smaller gaps first, then no speed button, then no arrows, so a name is never cut short
  fit() { const b = this.e, w = this.room ?? innerWidth, cut = () => b.scrollWidth > b.clientWidth + 1 || [...b.querySelectorAll('.pickb span')].some(s => s.scrollWidth > s.clientWidth + 1); b.classList.remove('tight', 'narrow', 'tiny'); b.classList.toggle('tight', w < 860 || cut()); b.classList.toggle('narrow', w < 760 || cut()); b.classList.toggle('tiny', cut()); }
  pause() { const p = this.app.player; p.paused = !p.paused; if (!p.paused) { this.app.picked = null; } }
  faster() { const p = this.app.player; p.speed = SPEEDS[(SPEEDS.indexOf(p.speed) + 1) % SPEEDS.length]; this.paint(); }
  tick() { const p = this.app.player; if (p.paused !== this.was) { this.was = p.paused; for (const b of this.e.querySelectorAll('[data-pause], .icon[aria-label=Pause], .icon[aria-label=Play]')) { b.replaceChildren(icon(p.paused ? 'play' : 'pause')); b.setAttribute('aria-label', p.paused ? 'Play' : 'Pause'); } } if (!this.lab) { const n = this.app.capture?.list.length || 0; if (n !== this.n) { this.n = n; this.b.packets.lastChild.textContent = n ? ' ' + n : ''; this.fit(); } } }
}
