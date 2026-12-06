// The stage: one picture on the screen, four views (world, country, city, room), one step at a time.
// It moves the camera, places the labels, and finds out what the mouse is pointing at.
import * as THREE from 'three';
import { Globe } from './globe.js';
import { Country } from './country.js';
import { City } from './city.js';
import { Room } from './room.js';
import { Flow } from './flow.js';
import { lineMaterials } from './wires.js';
import { film } from './light.js';
import { Tags } from './tags.js';

const ease = t => 1 - (1 - t) ** 3, both = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), DEPTH = { world: 0, country: 1, city: 2, room: 3 };
export class Stage {
  constructor(app, box) {
    this.app = app; this.box = box; const r = this.renderer = film(new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })); app.renderer = r; this.sharp = Math.min(devicePixelRatio, 2); r.setPixelRatio(this.sharp); r.shadowMap.autoUpdate = false; r.domElement.className = 'gl'; this.slow = { t: 0, n: 0 }; box.append(r.domElement);
    this.old = document.createElement('canvas'); this.old.className = 'old'; box.append(this.old); this.tags = document.createElement('div'); this.tags.className = 'tags'; box.append(this.tags);
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.02, 200); this.flow = new Flow(); this.ray = new THREE.Raycaster(); this.views = {}; this.inset = { right: 0, bottom: 96, top: 20, left: 0 }; this.marks = new Map(); this.says = []; this.text = new Tags(this); this.want = () => true; this.talk = true; this.drag = { az: 0, el: 0, taz: 0, tel: 0 };
    addEventListener('resize', () => this.size()); this.size(); this.mouse();
  }
  get free() { return { W: this.W, H: this.H, w: this.W - this.inset.right - this.inset.left, h: this.H - this.inset.bottom - this.inset.top }; }
  size() { this.W = innerWidth; this.H = innerHeight; this.renderer.setSize(this.W, this.H); for (const m of lineMaterials) m.resolution.set(this.W, this.H); this.offset(); if (this.view) { this.pose = this.goal = { ...this.poseOf(this.poseName) }; this.move = null; } }
  offset() { this.cam.aspect = this.W / this.H; const x = (this.inset.right - this.inset.left) / 2, y = (this.inset.bottom - this.inset.top) / 2; this.cam.setViewOffset(this.W, this.H, x, y, this.W, this.H); }
  setInset(i, secs = 0.45) { const from = { ...this.inset }; if (Object.keys(i).every(k => i[k] === from[k])) return; this.inset = { ...from, ...i }; this.insetMove = { from, to: { ...this.inset }, t: 0, secs }; this.inset = { ...this.inset }; if (this.view) this.look(this.poseName, secs); }
  poseOf(name) { const p = this.view.poses(this.free); return p[name] || p.home; }

  /* ---------- changing views ---------- */
  make(view, id, sub) { const net = this.app.net; if (view === 'world') return net.map ? (net.globe ||= new Globe(this.app, net.map)) : (this.views.world ||= new Globe(this.app)); if (view === 'country') return (this.views.country ||= new Country(this.app)); return view === 'city' ? new City(this.app, id) : new Room(this.app, id, sub); }
  async show(view, id = null, sub = null, pose = 'home', { instant = false } = {}) {
    const same = this.at && this.at.view === view && this.at.id === id && (!sub || this.at.sub === sub) && (view !== 'world' || this.view === this.make('world')); const key = [view, id, sub].join(); if (this.going?.key === key) return this.going.done; if (same) { this.turn = (this.turn || 0) + 1; this.going = null; this.reveal(); this.look(pose); return; }
    let end0; this.going = { key, done: new Promise(r => { end0 = r; }) }; const mine = this.going; try { await this.travel(view, id, sub, pose, instant); } finally { if (this.going === mine) this.going = null; end0(); }
  }
  async travel(view, id, sub, pose, instant) {
    const before = this.at, deeper = before ? DEPTH[view] - DEPTH[before.view] : 1, n = (this.turn = (this.turn || 0) + 1);
    if (before && !instant) { const g = this.zoomTo(view, id, sub, deeper); if (g) await this.look(g, 0.42, t => t * t); if (n !== this.turn) return; this.snapshot(); }
    const old = this.view, v = this.make(view, id, sub); if (before) await this.prepare(v); else if (v.loading) await v.loading; if (n !== this.turn) return; if (old && old !== v && old !== this.views.world && old !== this.views.country) old.dispose(); if (old) old.scene.remove(this.flow.group);
    this.view = v; this.at = { view, id, sub: sub || v.id }; this.box.className = view; v.scene.add(this.flow.group); this.cam.fov = v.fov; this.cam.near = view === 'world' ? 0.05 : 0.3; this.cam.far = view === 'world' ? 60 : 120; this.cam.updateProjectionMatrix(); this.drag = { az: 0, el: 0, taz: 0, tel: 0 }; this.buildTags(); this.sync(); this.renderer.shadowMap.needsUpdate = true; this.slow.t = this.slow.n = 0; this.held = 2;
    const end = this.poseOf(pose); if (instant || !before) this.pose = { ...end }; else if (view === 'country' && before.view === 'world') this.pose = { ...this.poseOf('top') }; else if (view === 'world') this.pose = { ...this.poseOf('near') }; else this.pose = { ...end, dist: end.dist * (deeper > 0 ? 1.28 : deeper < 0 ? 0.74 : 1.1) };
    this.look(pose, before && !instant ? (view === 'country' && before.view === 'world') || view === 'world' ? 1.5 : 0.95 : 0, ease); this.app.arrived?.(this.at);
  }
  // just before leaving a view, move towards the thing we are going into
  zoomTo(view, id, sub, deeper) { const v = this.view, p = this.pose; if (v.name === 'world') return view === 'country' ? { ...v.poses(this.free).near } : null; if (deeper <= 0) return { ...p, dist: p.dist * 1.18 }; const a = v.name === 'country' ? v.anchors.get(id) : v.picks.find(k => k.userData.id === sub)?.position; return a ? { ...p, x: a.x, y: a.y, z: a.z, dist: p.dist * 0.42 } : null; }
  // the last picture of the old view stays on top until the new view has really been drawn, so the screen is never black
  snapshot() { this.draw(); const c = this.old, g = this.renderer.domElement; c.width = g.width; c.height = g.height; c.getContext('2d').drawImage(g, 0, 0); c.style.transition = 'none'; c.style.opacity = 1; void c.offsetWidth; this.held = 1; clearTimeout(this.unhold); this.unhold = setTimeout(() => this.reveal(), 4000); }
  reveal() { if (!this.held) return; this.held = 0; clearTimeout(this.unhold); const c = this.old; c.style.transition = 'opacity .5s ease-out'; c.style.opacity = 0; }
  // load a view and get it onto the graphics card (its pictures and its shaders) before it is shown
  prepare(v) { return (v.prepared ||= (async () => { if (v.loading) await v.loading; await new Promise(go => requestAnimationFrame(() => setTimeout(go))); const r = this.renderer; v.scene.traverse(o => { for (const m of [o.material].flat()) if (m) for (const t of Object.values(m)) if (t?.isTexture) r.initTexture(t); }); await r.compileAsync(v.scene, this.cam).catch(() => {}); })()); }
  // the next view, made while nobody is waiting for it
  later(view) { const go = () => this.prepare(this.make(view)); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300); }
  look(pose, secs = 0.9, curve = both) { const to = typeof pose === 'string' ? ((this.poseName = pose), this.poseOf(pose)) : pose; if (!secs || !this.pose) { this.pose = { ...to }; this.move = null; return Promise.resolve(); } return new Promise(done => { this.move?.done(); this.move = { from: { ...this.pose }, to, t: 0, secs, curve, done }; }); }

  /* ---------- labels ---------- */
  buildTags() { this.tags.textContent = ''; this.items = []; for (const l of this.view.labels) { const e = document.createElement(l.onClick ? 'button' : 'div'); e.className = `label ${l.cls} ${l.side || 'up'}${l.text === 'Pakistan' ? ' home' : ''}`; const t = document.createElement('b'); t.textContent = l.text; e.append(t); if (l.sub) { l.subEl = document.createElement('small'); e.append(l.subEl); } if (l.onClick) { e.onclick = l.onClick; e.onpointerenter = () => this.view.hover?.({ plate: l.plate }); e.onpointerleave = () => this.view.hover?.(null); e.tabIndex = 0; } e.style.visibility = 'hidden'; this.tags.append(e); this.items.push({ l, e, w: 0, h: 0, on: false }); } for (const s of this.says) this.tags.append(s.e); }
  sync() { const net = this.app.net; if (!net || !this.view) return; for (const l of net.links) this.linkChanged(l); for (const k of this.marks.keys()) this.paint(k); }
  linkChanged(l) { const v = this.view; if (!v) return; const w = v.wires.get(l.key); if (!w) return; if (v.linkChanged) v.linkChanged(l); else this.paint(l.key); }
  mark(keys, color = '#ffc400') { const old = [...this.marks.keys()]; this.marks.clear(); for (const k of keys) this.marks.set(k, color); for (const k of new Set([...old, ...keys])) this.paint(k); }
  paint(key) { const w = this.view?.wires.get(key); if (!w) return; const l = this.app.net?.link(key), c = this.marks.get(key); if (w.tube) { if (!l || l.up) this.view.mark(key, !!c); return; } if (!w.line[0]) return; const top = w.line[w.line.length - 1].material, under = w.line.length > 1 ? w.line[0].material : null; w.rest ||= { c: top.color.getHexString(), w: top.linewidth }; const down = l && !l.up; top.color.set(down ? '#d8321f' : c || '#' + w.rest.c); top.linewidth = down ? w.rest.w * 1.1 : c ? w.rest.w * 1.9 : w.rest.w; if (under) { under.linewidth = c && !down ? 9 : 6; if (this.view.name === 'world') under.linewidth = c ? 7 : 4.6; } top.dashed = down || !!w.dashRest; top.needsUpdate = true; if (down) { top.dashSize = this.view.name === 'world' ? 0.03 : 0.12; top.gapSize = top.dashSize; w.line[w.line.length - 1].computeLineDistances(); w.dashed = true; } }
  // a remark next to something; it stays until it is replaced
  say(id, at, text, { cls = '', tag = '', ttl = 0 } = {}) { this.hush(id); const e = document.createElement('div'); e.className = 'say ' + cls; if (tag) { const b = document.createElement('b'); b.textContent = tag; e.append(b); } const t = document.createElement('span'); const live = typeof text === 'function'; t.textContent = live ? text() : text; e.append(t); const s = { id, at, e, live: live ? { t, text } : null, until: ttl ? performance.now() + ttl : 0 }; this.says.push(s); this.tags.append(e); return s; }
  hush(id = null) { this.says = this.says.filter(s => { if (id == null || s.id === id || (id === 'lost' && s.id.startsWith('lost'))) { s.e.remove(); return false; } return true; }); }
  project(p) { const v = p.clone().project(this.cam); return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H, z: v.z }; }

  /* ---------- the mouse ---------- */
  mouse() {
    const c = this.renderer.domElement; let down = null, wheel = 0, last = 0;
    c.addEventListener('pointermove', e => { this.ptr = { x: e.clientX, y: e.clientY }; if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 5) down.moved = true; if (down.moved) { this.drag.taz = down.az - dx * 0.14; this.drag.tel = down.el + dy * 0.1; } } });
    c.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, az: this.drag.taz, el: this.drag.tel }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointerup', e => { const d = down; down = null; if (d && !d.moved) { const h = this.hit(e.clientX, e.clientY); if (h) h.click(e); else this.app.nothing?.(); } });
    c.addEventListener('pointerleave', () => { this.ptr = null; });
    // one turn of the wheel is one step: in, to what you point at, or out
    c.addEventListener('wheel', e => { e.preventDefault(); const t = performance.now(); if (t - last > 260) wheel = 0; last = t; if (this.locked > t) return; wheel += e.deltaY; if (Math.abs(wheel) < 60) return; const into = wheel < 0; wheel = 0; this.locked = t + 1100; if (into) { const h = this.hit(e.clientX, e.clientY, true); if (h?.into) h.into(); else this.app.inward?.(this.nearest(e.clientX, e.clientY)); } else this.app.outward?.(); }, { passive: false });
  }
  nearest(x, y) { if (this.view.name === 'world') return null; let best = null, d = 1e9; for (const p of this.view.picks) { const q = this.project(p.position), e = Math.hypot(q.x - x, q.y - y); if (e < d) { d = e; best = p.userData; } } return best; }
  hit(x, y, only = false) {
    if (!this.view) return null; if (!only) { let best = null, d = 20; for (const s of this.flow.shown) { const p = this.project(s.pos), e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; best = s; } } if (best) return { what: 'packet', click: () => this.app.openPacket(best.trip) }; }
    this.ray.setFromCamera(new THREE.Vector2(x / this.W * 2 - 1, 1 - y / this.H * 2), this.cam); const h = this.ray.intersectObjects(this.view.picks, false)[0]; if (h) return { what: 'thing', u: h.object.userData, click: h.object.userData.onClick, into: h.object.userData.onClick };
    if (only) return null; let near = null, d = 11; for (const w of this.view.wires.values()) { let q = null; for (let i = 0; i <= 40; i++) { const v = w.path.at(i / 40); if (this.view.name === 'world' && this.view.hidden(v, this.cam)) { q = null; continue; } v.y += this.view.name === 'world' ? 0 : w.lift * 0.5; const p = this.project(v); if (q) { const dx = p.x - q.x, dy = p.y - q.y, t = Math.max(0, Math.min(1, ((x - q.x) * dx + (y - q.y) * dy) / (dx * dx + dy * dy || 1))), e = Math.hypot(q.x + dx * t - x, q.y + dy * t - y); if (e < d) { d = e; near = w; } } q = p; } } const l = near && this.app.net?.link(near.key); return l ? { what: 'cable', link: l, click: () => this.app.cable(l, x, y) } : null;
  }

  /* ---------- one picture ---------- */
  // too slow on this laptop? then draw a little less sharp
  measure(dt) { const s = this.slow; if (document.hidden || dt > 0.25) return; s.t += dt; if (++s.n < 50) return; if (s.t / s.n > 0.026 && this.sharp > 1) { this.sharp = Math.max(1, this.sharp - 0.35); this.renderer.setPixelRatio(this.sharp); this.renderer.setSize(this.W, this.H); } s.t = s.n = 0; }
  frame(dt, now, player) {
    if (!this.view) return; this.measure(dt); const m = this.move; if (m) { m.t = Math.min(1, m.t + dt / m.secs); const k = m.curve(m.t); for (const q of Object.keys(m.to)) this.pose[q] = (m.from[q] ?? m.to[q]) + (m.to[q] - (m.from[q] ?? m.to[q])) * k; if (m.t >= 1) { this.move = null; m.done(); } }
    if (this.insetMove) { const i = this.insetMove; i.t = Math.min(1, i.t + dt / i.secs); const k = both(i.t); const now2 = {}; for (const q of Object.keys(i.to)) now2[q] = i.from[q] + (i.to[q] - i.from[q]) * k; const keep = this.inset; this.inset = now2; this.offset(); this.inset = keep; if (i.t >= 1) { this.insetMove = null; this.offset(); } }
    const d = this.drag, world = this.view.name === 'world'; if (!world) { d.taz = Math.max(-38, Math.min(38, d.taz)); d.tel = Math.max(-18, Math.min(24, d.tel)); } else d.tel = Math.max(-50, Math.min(50, d.tel)); d.az += (d.taz - d.az) * Math.min(1, dt * 9); d.el += (d.tel - d.el) * Math.min(1, dt * 9);
    if (this.view.name === 'world' && this.app.spinning) d.taz = d.az += dt * -2.6; const p = this.pose; this.view.aim(this.cam, world ? { ...p, lat: Math.max(-70, Math.min(84, p.lat + d.el * 0.8)), lon: p.lon + d.az } : { ...p, el: Math.max(16, Math.min(88, p.el + d.el)), az: p.az + d.az }); this.cam.updateMatrixWorld();
    this.flow.update(this.view, this.cam, player.air, player.sim?.now || 0, this.want, this.app.picked);
    if (this.ptr && !this.move) { const h = this.hit(this.ptr.x, this.ptr.y); this.renderer.domElement.style.cursor = h ? 'pointer' : 'grab'; this.view.hover?.(h?.u || null); this.app.hover?.(h, this.ptr); }
    this.text.place(now); this.draw(); if (this.held === 2) this.reveal();
  }
  draw() { this.renderer.render(this.view.scene, this.cam); }
}
