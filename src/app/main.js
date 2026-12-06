// PAKNET starts here. This file joins the network (src/net), the 3D views (src/world) and the screens (src/app).
import './style.css';
import { buildPakistan, CITIES } from '../net/pakistan.js';
import { ipStr } from '../net/addr.js';
import { dhcpClient } from '../net/apps.js';
import { Capture } from '../net/pcap.js';
import { Stage } from '../world/stage.js';
import { PLACES, placesOf, whereIs } from '../world/places.js';
import { LABS } from '../labs/index.js';
import { fullName } from '../world/machines.js';
import { Player } from './player.js';
import { Bar } from './bar.js';
import { Panel } from './panel.js';
import { Arrows } from './arrows.js';
import { Tips } from './tips.js';
import { Labs } from './labs.js';
import { about } from './about.js';
import { $, h, ms } from './dom.js';
import { PICTURE } from '../net/picture.js';

const ROUTING = new Set(['ospf']);
class App {
  constructor() {
    this.player = new Player(); this.stage = new Stage(this, $('#stage')); this.spinning = true; this.picked = null; this.showRouting = false;
    this.stage.want = t => this.wanted(t); this.panel = new Panel(this); this.bar = new Bar(this); this.tips = new Tips(this); this.labs = new Labs(this);
    this.load(buildPakistan()); this.stage.setInset({ left: Math.round(innerWidth * 0.42), bottom: 20 }, 0.001); this.stage.show('world', null, null, 'start', { instant: true }); this.stage.later('country');
    about(this); const go = $('#go'); go.onclick = () => this.start(); go.disabled = false; go.textContent = 'Start'; addEventListener('keydown', e => this.key(e)); let last = performance.now();
    const loop = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; this.player.tick(dt); this.labs.tick(); this.panel.tick(now); this.stage.frame(dt, now, this.player); this.bar.tick(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  // put a network on the stage (the normal one, or a scenario's own)
  load(net) {
    this.net = net; this.picked = null; this.lastConn = null; this.player.load(net, t => this.wanted(t) && this.stage.view?.wires.has(t.link.key)); this.player.onLost = d => this.lost(d); const s = net.sim;
    s.on('link', e => this.stage.linkChanged(e.link)); s.on('drop', d => { if (!d.trip) this.lost(d); }); this.stage.marks.clear(); this.stage.hush(); Arrows.watch(this); this.captureAt('pc1'); if (this.stage.at) { const a = this.stage.at; if (a.view === 'room' || a.view === 'city') this.stage.at = { ...a, id: '?' }; this.stage.sync(); }
  }
  // routers greet each other all the time; that is only shown when a scenario is about it
  wanted(t) { const f = t.frame; if (this.only && !this.only(f)) return false; return this.showRouting || !(f.ip && (ROUTING.has(f.ip.proto) || f.ip.udp?.rip)); }

  /* ---------- moving around ---------- */
  start() { if (!document.body.classList.contains('starting')) return; document.body.classList.remove('starting'); this.spinning = false; const v = this.stage.views.world, d = this.stage.drag; v.poses(this.stage.free).start.lon; this.stage.pose.lon += d.az; d.az = d.taz = 0; while (this.stage.pose.lon < 69 - 180) this.stage.pose.lon += 360; while (this.stage.pose.lon > 69 + 180) this.stage.pose.lon -= 360; this.stage.setInset({ left: 0, bottom: 96 }, 1.3); this.stage.look({ ...v.poses(this.stage.free).home, lon: 69, lat: 27 }, 1.3).then(() => this.go('country')).then(() => this.tips.begin()); }
  go(view, id = null, sub = null) { this.closePop(); if (view === 'city') { const p = placesOf(this.net, id); if (p.length === 1) { view = 'room'; sub = p[0].id; } } return view === 'world' ? this.stage.show('world', null, null, sub || 'home') : this.stage.show(view, id, sub, 'home'); }
  inward(u) { if (this.stage.at.view === 'world') return this.go('country'); if (u?.onClick && this.stage.at.view !== 'room') u.onClick(); }
  outward() { const a = this.stage.at; if (a.view === 'room') return placesOf(this.net, a.id).length > 1 ? this.go('city', a.id) : this.go(CITIES[a.id]?.abroad ? 'world' : 'country'); if (a.view === 'city') return this.go('country'); if (a.view === 'country') return this.go('world'); }
  arrived(a) {
    const n = $('#crumbs'), c = a.id && CITIES[a.id], steps = [['World', () => this.go('world'), a.view === 'world']]; if (a.view !== 'world' && !(a.view === 'room' && c?.abroad)) steps.push(['Pakistan', () => this.go('country'), a.view === 'country']);
    if (c && placesOf(this.net, a.id).length > 1) steps.push([c.name, () => this.go('city', a.id), a.view === 'city']); if (a.view === 'room') steps.push([this.stage.view.place.name, null, true]);
    n.replaceChildren(...steps.flatMap(([t, f, here], i) => [i ? h('i') : null, here ? h('span', {}, t) : h('button', { type: 'button', onclick: f }, t)]).filter(Boolean)); this.tips.did('moved', a); this.labs.arrived?.(a);
  }

  /* ---------- names ---------- */
  whereText(id) { const w = whereIs(this.net, id); return w ? CITIES[w.city].name : ''; }
  nameOfIp(a) { for (const d of Object.values(this.net.dev)) if (d.ports.some(p => p.ip === a)) return d.name; return ipStr(a); }
  hostOfMac(m) { for (const d of Object.values(this.net.dev)) if (d.ports.some(p => p.mac === m)) return d.name; return ''; }
  hostOfIp(a) { return Object.values(this.net.dev).find(d => d.card && d.card.ip === a); }

  /* ---------- packets ---------- */
  captureAt(id) { const d = this.net.dev[id]; if (!d || this.capture?.port.device === d) return; this.capture?.stop(); this.capture = new Capture(this.net.sim, d.card || d.ports[0], { limit: 5000 }); this.capture.device = d; this.capture.onPacket = () => { this.panel.dirty = true; }; this.panel.dirty = true; }
  openPacket(trip, entry = null) { this.picked = trip.frame.ip?.uid || null; this.player.paused = true; this.panel.open('packet', { frame: trip.frame, trip, entry }); this.tips.did('packet'); }
  lost(d) { const f = d.frame || (d.packet && { ip: d.packet }); if (!f || (f.ip && !this.wanted({ frame: f }))) return; const v = this.stage.view; if (!v) return; let at = null; if (d.trip) at = this.stage.flow.where(v, { ...d.trip }, Math.min(this.net.sim.now, d.trip.start + (d.trip.arrive - d.trip.start) * 0.62)); else if (d.device) at = v.anchors.get(d.device.id); else if (d.link) { const w = v.wires.get(d.link.key); at = w && w.path.at(d.dir === d.link.dir[0] ? 0.04 : 0.96); } if (at) this.stage.say(d.trip ? 'lost' : 'lost-' + (d.device?.id || d.link?.key), at.clone(), d.why, { cls: 'lost', tag: 'Lost', ttl: 2600 }); }
  pageLoaded(host) { const sc = this.stage.view?.screens?.get(host.id); if (!sc) return; const i = new Image(); i.onload = () => sc.image(i, 'Salam from Lahore'); i.src = URL.createObjectURL(new Blob([PICTURE], { type: 'image/jpeg' })); }

  /* ---------- small cards for a machine or a cable ---------- */
  closePop() { const p = $('#pop'); p.hidden = true; this.stage.text.next = 0; p.replaceChildren(); this.popFor?.setAttribute?.('aria-expanded', 'false'); this.popFor = null; }
  pop(node, x, y, above = null) { const p = $('#pop'); this.closePop(); p.replaceChildren(node); p.hidden = false; const w = p.offsetWidth, ht = p.offsetHeight; p.style.left = Math.max(12, Math.min(innerWidth - w - 12 - (this.panel.width || 0), x)) + 'px'; p.style.top = (above != null ? Math.max(12, above - ht - 10) : Math.max(12, Math.min(innerHeight - ht - 110, y))) + 'px'; p.querySelector('button')?.focus({ preventScroll: true }); this.stage.text.next = 0; }
  machine(id) {
    const d = this.net.dev[id], host = !!d.card, q = this.stage.project(this.stage.view.anchors.get(id)), rows = [], add = (k, v, mono) => rows.push(h('dt', {}, k), h('dd', { class: mono ? 'mono' : null }, v)); this.tips.did('machine', id);
    if (host) { add('IP address', d.address, 1); add('MAC address', d.card.mac, 1); if (d.gw) add('Its router', ipStr(d.gw), 1); } else if (d.statics) { add('Ports in use', String(d.ports.filter(p => p.link).length)); add('Routes it knows', String(d.table.length)); } else if (d.table) add('MAC addresses it knows', String(d.table.size)); else add('What it does', 'repeats everything');
    const b = (t, f, c) => h('button', { type: 'button', class: c, onclick: () => { this.closePop(); f(); } }, t), say = d.kind === 'hub' ? null : b('Console', () => this.panel.open('console', { id }), host ? '' : 'main wide');
    this.pop(h('div', { class: 'card' }, h('h3', {}, fullName(d)), h('dl', {}, rows), h('div', { class: 'acts' }, host && d.ip == null && b('Get an address (DHCP)', () => { this.captureAt(id); this.player.paused = false; const j = this.player.job('dhcp'); dhcpClient(d, r => { j.done(); this.bar.result(r ? `${d.name} got the address ${d.address}.` : 'No DHCP server answered.', true); }); }, 'main wide'), host && d.ip != null && b('Send from here', () => this.bar.set({ from: id })), host && d.ip != null && b('Send to here', () => this.bar.set({ to: id })), say, host && b('Packets here', () => { this.captureAt(id); this.panel.open('packets'); }))), q.x + 60, q.y - 60);
  }
  cable(l, x, y) {
    const far = [l.a.device, l.b.device].map(d => d.name).join(' – '), what = { fibre: 'Fibre cable', sea: 'Sea cable', satellite: 'Radio, by satellite', far: 'Cables of other companies', lan: 'Network cable' }[l.kind], rows = [], add = (k, v) => rows.push(h('dt', {}, k), h('dd', {}, v)); if (l.km) add('Length', l.km.toLocaleString('en') + ' km'); add('Delay, one way', ms(l.ms)); add('Speed', l.mbps + ' Mbit/s');
    this.pop(h('div', { class: 'card' }, h('h3', {}, l.name && !l.name.includes('–') ? l.name : far), h('p', {}, l.up ? what : 'This cable is cut'), h('dl', {}, rows), h('div', { class: 'acts' }, h('button', { type: 'button', class: l.up ? 'cut wide' : 'main wide', onclick: () => { this.closePop(); l.set(!l.up); this.bar.result(l.up ? `${l.name || far} works again. The routers will find out with their next Hello.` : `${l.name || far} is cut. The routers tell each other and find another way.`); } }, l.up ? 'Cut this cable' : 'Repair it'))), x + 14, y - 30);
  }
  nothing() { if (!$('#pop').hidden) this.closePop(); }
  key(e) { if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return; } if (e.key === 'Escape') { if (!$('#menu').hidden) this.labs.closeMenu(); else if (!$('#pop').hidden) this.closePop(); else if (this.panel.kind && !this.labs.on) this.panel.close(); else if (!document.body.classList.contains('starting')) this.outward(); } else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); this.bar.pause(); } else if (this.labs.on && e.key === 'ArrowRight') this.labs.next(); else if (this.labs.on && e.key === 'ArrowLeft') this.labs.back(); }
}
// for the checks in scripts/
window.paknet = Object.assign(new App(), { allPlaces: PLACES, allLabs: LABS.map(l => l.id) });
