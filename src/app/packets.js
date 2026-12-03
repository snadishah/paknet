// The list of packets, with Wireshark's colours and words, and one packet opened layer by layer.
import { h, icon } from './dom.js';
import { describe, COLORS, tagOf, DOTS } from '../net/describe.js';
import { encodeFrame } from '../net/encode.js';
import { writePcap } from '../net/pcap.js';
import { Arrows } from './arrows.js';

const SHOW = 400;
export class PacketList {
  constructor(app, panel, { mode } = {}) {
    this.app = app; this.mode = mode || PacketList.mode || 'list'; this.easy = PacketList.easy || false; const c = app.capture; this.cap = c;
    this.tabs = h('div', { class: 'seg', role: 'tablist' }, [['list', 'List'], ['arrows', 'Arrows']].map(([m, t]) => h('button', { type: 'button', role: 'tab', class: m === this.mode ? 'on' : '', onclick: () => { PacketList.mode = m; panel.open('packets', { mode: m }); } }, t)));
    this.body = h('div', { class: 'body' }); const easy = h('button', { type: 'button', class: 'plain' + (this.easy ? ' on' : ''), 'aria-pressed': String(this.easy), onclick: () => { PacketList.easy = !this.easy; panel.open('packets', { mode: this.mode }); } }, 'Easy words');
    panel.e.append(panel.head('Packets', `Seen at ${c.device.name}`), this.tabs, this.body, h('div', { class: 'foot' }, this.mode === 'list' && easy, h('button', { type: 'button', class: 'plain', onclick: () => { c.clear(); this.drawn = -1; panel.dirty = true; } }, 'Clear'), h('button', { type: 'button', class: 'plain right', title: 'Opens in the real Wireshark', onclick: () => save(app) }, 'Save for Wireshark')));
    if (this.mode === 'arrows') this.inner = new Arrows(app, { e: this.body }, { from: c.device.id, list: true }); this.tick(true);
  }
  stop() { this.inner?.stop(); }
  tick() {
    if (this.inner) return this.inner.tick(true); if (this.cap !== this.app.capture) { this.app.panel.open('packets', { mode: this.mode }); return; } const list = this.app.capture.list.filter(e => this.app.wanted({ frame: e.frame })); if (list.length === this.drawn) return; this.drawn = list.length;
    if (!list.length) { this.body.replaceChildren(h('p', { class: 'empty' }, 'No packets yet. Send something, and every packet that enters or leaves this computer is written down here.')); this.tb = null; return; }
    if (!this.tb || this.done > list.length) { this.tb = h('tbody'); this.done = Math.max(0, list.length - SHOW); this.body.replaceChildren(h('table', { class: 'rows' }, h('thead', {}, h('tr', {}, h('th', {}, 'Time'), this.easy ? null : h('th', {}, 'From'), this.easy ? h('th', {}, '') : h('th', {}, 'To'), h('th', {}, 'Protocol'), h('th', {}, this.easy ? 'What it says' : 'Info'))), this.tb)); this.zero = list[0].at; }
    const end = this.body.scrollHeight - this.body.scrollTop - this.body.clientHeight < 60; for (; this.done < list.length; this.done++) this.tb.append(this.row(list[this.done])); while (this.tb.children.length > SHOW) this.tb.firstChild.remove(); if (end) this.body.scrollTop = 1e9;
  }
  row(e) { const d = describe(e.frame), bg = d.bad ? COLORS.BAD : d.syn ? COLORS.SYN : COLORS[d.color || d.proto] || '#fff', who = a => (a === 'Broadcast' ? 'Everyone' : /^..:..:/.test(a) ? 'MAC …' + a.slice(-5) : a); return h('tr', { 'data-n': e.n, class: d.bad ? 'bad' : '', onclick: () => this.app.openPacket({ frame: e.frame }, e) }, [h('td', { class: 'num' }, ((e.at - this.zero) / 1000).toFixed(4)), this.easy ? h('td', {}, e.way === 'out' ? 'sent' : 'received') : h('td', { class: 'ip' }, who(d.src)), this.easy ? null : h('td', { class: 'ip' }, who(d.dst)), h('td', {}, d.proto), h('td', { class: 'info', title: d.info }, this.easy ? d.easy : d.info)].filter(Boolean).map(td => { td.style.background = bg; return td; })); }
}
export function save(app) { const list = app.capture.list; if (!list.length) return; const a = h('a', { href: URL.createObjectURL(new Blob([writePcap(list)], { type: 'application/vnd.tcpdump.pcap' })), download: `paknet-${app.capture.device.id}.pcap` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/* ---------- one packet ---------- */
const LAYER = { 'Ethernet II': 'Link layer', '802.1Q': 'Link layer', ARP: 'Link layer' };
export class PacketView {
  constructor(app, panel, { frame, entry, open, field }) {
    this.app = app; const d = describe(frame), x = (this.x = encodeFrame(frame)); this.panel = panel; const n = x.layers.length, start = open != null ? x.layers.findIndex(l => l.name.toLowerCase().includes(open.toLowerCase())) : n - 1; this.open = start < 0 ? n - 1 : start;
    const back = panel.back; this.box = h('div', { class: 'packet' }); this.why = h('div', { class: 'why' }); this.hex = h('div', { class: 'hex', 'aria-label': 'The bytes of this packet' }); const tag = h('b', {}, tagOf(frame)); tag.style.background = DOTS[d.color || d.proto] || '#4d5b56';
    panel.e.append(panel.head(entry ? `Packet ${entry.n}` : 'One packet', `${x.bytes.length} bytes, ${d.src === 'Broadcast' ? 'everyone' : d.src} to ${d.dst === 'Broadcast' ? 'everyone' : d.dst}`, { back: back ? () => panel.open(back.kind, back.data) : null }), h('div', { class: 'body' }, h('div', { class: 'packet' }, h('p', { class: 'easy' }, tag, d.easy), this.box)), this.why, this.hex); this.box.className = ''; this.draw(); if (field) { const f = x.layers[this.open].fields.find(q => q.name.toLowerCase().includes(field.toLowerCase())); if (f) this.pick(f); }
  }
  // the layers are inside each other, as envelopes are: that is encapsulation
  draw() {
    this.rows = new Map(); const L = this.x.layers; const make = i => { const l = L[i], on = i === this.open; const box = h('div', { class: 'layer' + (on ? ' on' : '') }, h('button', { type: 'button', 'aria-expanded': String(on), onclick: () => { this.open = on ? -1 : i; this.draw(); } }, h('b', {}, l.name), h('span', {}, l.easy || ''), h('em', {}, `${l.len} B`))); if (on) box.append(h('dl', { class: 'fields' }, l.fields.map(f => { const r = h('div', { onpointerenter: () => this.pick(f), onclick: () => this.pick(f) }, h('dt', {}, f.name), h('dd', {}, String(f.value))); this.rows.set(f, r); return r; }))); if (i + 1 < L.length) box.append(h('div', { class: 'inner' }, make(i + 1))); return box; };
    this.box.replaceChildren(make(0)); this.pick(null);
  }
  pick(f) { for (const [k, r] of this.rows) r.classList.toggle('on', k === f); const l = this.x.layers[this.open]; this.why.replaceChildren(...(f ? [h('b', {}, f.name), f.why || 'Filled in by the program.'] : [h('b', {}, l ? l.name : 'Layers'), 'Point at a line to see what it is for. The bytes below light up.'])); this.bytes(f, l); }
  bytes(f, l) {
    const b = this.x.bytes, max = Math.min(b.length, 320), out = [], cls = i => (f && f.len && i >= f.start && i < f.start + f.len ? 'mark' : l && i >= l.start && i < l.start + l.len ? 'u' : null); let first = null;
    for (let o = 0; o < max; o += 16) { out.push(h('i', {}, o.toString(16).padStart(4, '0') + '  ')); let t = ''; let run = '', c = cls(o); const flush = () => { if (run) { const e = c ? h(c, {}, run) : document.createTextNode(run); if (c === 'mark' && !first) first = e; out.push(e); } run = ''; }; for (let i = o; i < o + 16; i++) { const k = i < max ? cls(i) : null; if (k !== c) { flush(); c = k; } run += i < max ? b[i].toString(16).padStart(2, '0') + (i % 16 === 7 ? '  ' : ' ') : i % 16 === 7 ? '    ' : '   '; if (i < max) t += b[i] >= 32 && b[i] < 127 ? String.fromCharCode(b[i]) : '·'; } flush(); out.push(' ' + t + '\n'); }
    if (b.length > max) out.push(h('i', {}, `… and ${b.length - max} more bytes`)); this.hex.replaceChildren(...out); if (first) this.hex.scrollTop = Math.max(0, first.offsetTop - this.hex.offsetTop - 50);
  }
}
void icon; void LAYER;
