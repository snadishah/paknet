// The table a machine keeps in its memory, live: MAC table, ARP table, routing table, NAT table, DNS cache…
import { h } from './dom.js';
import { ipStr, prefixStr } from '../net/addr.js';

export const TABLES = {
  mac: { title: 'MAC table', small: d => `of the ${d.name}`, cols: ['MAC address', 'Port', 'Who'], rows: (d, app) => [...d.table.values()].map(e => [e.mac, (e.vlan !== 1 ? `${e.port.name} (VLAN ${e.vlan})` : e.port.name), app.hostOfMac(e.mac)]) },
  arp: { title: 'ARP table', small: d => `of ${d.name}`, cols: ['IP address', 'MAC address', 'Really'], rows: (d, app) => [...d.arp.entries()].filter(([, e]) => e.mac && !e.still).map(([a, e]) => [ipStr(a), e.mac, app.hostOfMac(e.mac)]) },
  route: { title: 'Routing table', small: d => `of the router in ${d.name}, without the links between routers`, cols: ['To network', 'Next router', 'Port'], rows: (d, app) => [...d.table].filter(r => r.len !== 30).sort((a, b) => b.len - a.len || a.net - b.net).map(r => [prefixStr(r.net, r.len), r.via ? app.nameOfIp(r.via) : 'directly', r.port.name.replace('GigabitEthernet', 'Gig')]) },
  nat: { title: 'NAT table', small: d => `of the ${d.name}`, cols: ['Inside', 'Outside', 'Talking to'], rows: d => [...d.nat.out.values()].map(e => [`${ipStr(e.inside)} : ${e.insidePort}`, `${ipStr(e.outside)} : ${e.outsidePort}`, ipStr(e.remote)]) },
  dns: { title: 'DNS cache', small: d => `of the ${d.name}`, cols: ['Name', 'Answer', 'Forget in'], rows: (d, app) => [...d.dnsCache.entries()].map(([k, e]) => [e.answers[0].name || k, e.answers[0].data, `${Math.max(0, Math.ceil((e.until - app.net.sim.now) / 1000))} s`]), quietLast: true },
  rip: { title: 'What each router believes', small: d => `the way to ${d}`, cols: ['Router', 'Hops', 'Next router'], rows: () => [] }
};
export class Table {
  // what: a name from TABLES, or { title, small, cols, rows: () => [[…]] } made by a scenario
  constructor(app, panel, { what, id, custom, hit }) { const T = custom || TABLES[what], d = app.net.dev[id]; Object.assign(this, { app, T, d, hit, old: new Map() }); this.note = h('p', { class: 'empty' }, T.empty || 'Empty. It fills up by itself when packets pass.'); this.tb = h('tbody'); this.t = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, T.cols.map(c => h('th', {}, c)))), this.tb); panel.e.append(panel.head(T.title, typeof T.small === 'function' ? T.small(d) : T.small || ''), h('div', { class: 'body' }, this.t, this.note)); this.first = true; this.tick(); }
  tick() { const rows = this.T.rows(this.d, this.app), now = new Map(rows.map(r => [String(r[0]), r])), text = JSON.stringify(rows); if (text === this.text) return; this.text = text; const mono = v => /^\d+\.\d+\.\d|^([0-9a-f]{2}:){5}/i.test(String(v)); this.tb.replaceChildren(...rows.map(r => { const k = String(r[0]), o = this.old.get(k), cmp = a => JSON.stringify(this.T.quietLast ? a.slice(0, -1) : a); const e = h('tr', { class: [!this.first && (!o || cmp(o) !== cmp(r)) ? 'new' : '', this.hit && this.hit(r) ? 'hit' : '', this.T.bad?.(r) ? 'bad' : ''].join(' ') }, r.map(v => h('td', { class: mono(v) ? 'mono' : '' }, String(v ?? '')))); return e; })); this.note.hidden = rows.length > 0; this.t.hidden = !rows.length; this.old = now; this.first = false; }
}
