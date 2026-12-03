// The window where you type commands: Cisco's on a router or a switch, the usual ones on a computer.
import { h } from './dom.js';
import { fullName } from '../world/machines.js';
import { consoleFor } from '../net/cli.js';

const CHIPS = { router: ['show ip route', 'show ip interface brief', 'show ip ospf neighbor', 'show running-config', '?'], pc: ['ipconfig', 'ping 198.18.2.10', 'tracert 198.18.2.80', 'nslookup www.lahore.example', 'arp -a', '?'], switch: ['show mac address-table', 'show vlan brief', '?'] };
export class Console {
  constructor(app, panel, { id, type = [], chips = null }) {
    const d = app.net.dev[id]; this.app = app; const all = (Console.open.get(app.net) || Console.open.set(app.net, new Map()).get(app.net)); this.s = all.get(id) || all.set(id, { c: consoleFor(app.net, d), out: [] }).get(id); this.at = -1; const kind = d.card ? 'pc' : d.statics ? 'router' : 'switch';
    this.in = h('input', { type: 'text', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Command' }); this.p = h('span', { class: 'in' }); this.line = h('div', { class: 'typing' }, this.p, this.in); this.out = h('div', { class: 'term', onclick: () => { if (!String(getSelection())) this.in.focus(); } }, this.line); for (const [t, c] of this.s.out) this.add(t, c);
    this.in.onkeydown = e => { if (e.key === 'Enter') { const t = this.in.value; this.in.value = ''; this.run(t); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const H = this.s.c.history || []; this.at = e.key === 'ArrowUp' ? Math.min(H.length - 1, this.at + 1) : Math.max(-1, this.at - 1); this.in.value = this.at < 0 ? '' : H[H.length - 1 - this.at]; } };
    panel.e.append(panel.head(fullName(d), kind === 'router' ? 'Cisco commands' : kind === 'switch' ? 'Cisco commands' : 'Command line'), h('div', { class: 'chips' }, (chips || CHIPS[kind]).map(c => h('button', { type: 'button', onclick: () => this.run(c) }, c === '?' ? 'all commands' : c))), this.out); this.prompt(); if (!app.labs.on) this.in.focus({ preventScroll: true }); if (type.length) this.auto(type);
  }
  prompt() { this.p.textContent = this.s.c.prompt; this.out.scrollTop = 1e9; }
  add(t, c = '') { this.line.before(h('div', { class: c }, t || ' ')); this.out.scrollTop = 1e9; }
  print(t, c) { for (const l of String(t).split('\n')) { this.s.out.push([l, c]); this.add(l, c); } if (this.s.out.length > 600) this.s.out.splice(0, 200); }
  run(text) { if (this.busy) return; this.at = -1; this.print(this.s.c.prompt + text, 'in'); const c = this.s.c; if (['ping', 'trac', 'nslo', 'curl', 'ipco'].some(q => text.startsWith(q))) { this.app.player.paused = false; this.app.player.fresh(); } this.busy = true; this.line.style.visibility = 'hidden'; const job = this.app.player.job('console'); c.run(text, t => this.print(t), () => { job.done(); this.busy = false; this.line.style.visibility = ''; this.prompt(); this.ready?.(); }); }
  // a scenario types for you
  async auto(list) { for (const t of list) { for (let i = 1; i <= t.length; i++) { if (this.gone) return; this.in.value = t.slice(0, i); await new Promise(r => setTimeout(r, 14)); } this.in.value = ''; await new Promise(r => { this.ready = r; this.run(t); if (!this.busy) r(); }); } }
  stop() { this.gone = true; }
}
Console.open = new WeakMap();
