// The inside of one building: its machines, the cables between them, and the sockets that lead out.
// Read it from left to right: computers, then the switch, then the router, then the way out.
import * as THREE from 'three';
import { View } from './view.js';
import { Kit, MAT as m, roundRect } from './kit.js';
import { bend } from './wires.js';
import { daylight } from './light.js';
import { machine, SHAPE, SOCKET, typeOf, Screen, fullName } from './machines.js';
import { furnish } from './furniture.js';
import { placesOf, whereIs } from './places.js';
import { CITIES } from '../net/pakistan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const CABLE = new THREE.MeshStandardMaterial({ color: '#46616b', roughness: 0.7, envMapIntensity: 0.4 }), BROKEN = new THREE.MeshStandardMaterial({ color: '#c23a2b', roughness: 0.7 }), MARK = new THREE.MeshStandardMaterial({ color: '#ffc400', roughness: 0.6, emissive: '#7a5a00' });

export class Room extends View {
  constructor(app, city, placeId) {
    super('room'); this.city = city; this.fov = 24; this.packet = 1.3; const s = this.scene, net = app.net, places = placesOf(net, city), place = this.place = places.find(p => p.id === placeId) || places[0]; this.id = place.id;
    const devs = place.machines.map(id => net.dev[id]).filter(Boolean), by = t => devs.filter(d => t.includes(typeOf(d))), hosts = by(['pc', 'laptop', 'server']), switches = by(['switch', 'hub']), routers = by(['router', 'smallrouter']);
    const gap = hosts.length > 4 ? 1.12 : 1.3, alone = !routers.length && !net.links.some(l => devs.includes(l.a.device) !== devs.includes(l.b.device)), small = hosts.length > 0 && hosts.length < 3 && !switches.length && !routers.length, W = this.W = alone ? Math.max(5.6, hosts.length * gap + 0.7) : small ? (hosts.length > 1 ? 5.0 : 4.7) : hosts.length === 0 && switches.length === 0 ? 4.4 : Math.max(6.2, hosts.length * gap + 2.2), D = small ? 3.1 : 3.7; this.D = D; daylight(s, app.renderer, { size: W * 0.62, shadow: 2048 });
    const spot = new Map(), big = routers.some(r => typeOf(r) === 'router');
    const z0 = -D / 2 + 0.7, x0 = small && hosts.length === 1 ? 0.75 : alone ? 0 : routers.length || switches.length ? -0.55 : -0.3; hosts.forEach((h, i) => spot.set(h, [(i - (hosts.length - 1) / 2) * gap + x0, z0]));
    if (hosts.length === 0) { switches.forEach((w, i) => spot.set(w, [-1.5 + i * 1.8, 0.55])); routers.forEach((r, i) => spot.set(r, [0.75 + i * 1.6, -0.2])); }
    else { switches.forEach((w, i) => spot.set(w, [(switches.length > 1 ? -1.75 + i * 2.1 : -0.55), 0.75])); routers.forEach((r, i) => spot.set(r, [W / 2 - 1.15 - i * 1.5, big ? -0.55 : 0.75])); }

    const k = new Kit(); k.slab(m.floor, roundRect(W, D, 0.1), 0.12, 0, 0, 0, { rx: Math.PI / 2 }); k.box(m.wall, W, 0.95, 0.07, 0, 0, -D / 2 - 0.035); k.box(m.wall, 0.07, 0.95, D + 0.07, W / 2 + 0.035, 0, -0.035); k.box(m.kerb, W - 0.02, 0.07, 0.012, 0, 0, -D / 2 + 0.006); k.box(m.kerb, 0.012, 0.07, D, W / 2 - 0.006, 0, 0);
    s.add(k.build()); const under = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.16 })); under.rotation.x = -Math.PI / 2; under.position.y = -0.125; under.receiveShadow = true; s.add(under);

    const stuff = furnish(place.type, W, D); if (stuff) s.add(stuff);
    this.screens = new Map(); this.plates = new Map();
    for (const d of devs) {
      const t = typeOf(d), [x, z] = spot.get(d), g = machine(t), [w, h, dd] = SHAPE[t]; g.position.set(x, 0.002, z); s.add(g); this.anchors.set(d.id, V(x, h * 0.6, z));
      const plate = new THREE.Mesh(new THREE.ShapeGeometry(roundRect(w + 0.22, dd + 0.26, 0.08)), new THREE.MeshBasicMaterial({ color: '#ffc400', toneMapped: false, transparent: true, opacity: 0 })); plate.rotation.x = -Math.PI / 2; plate.position.set(x, 0.006, z); s.add(plate); this.plates.set(d.id, plate);
      if (t === 'pc' || t === 'laptop') { const sc = new Screen(d, t === 'pc' ? 0.565 : 0.48, t === 'pc' ? 0.335 : 0.3); if (t === 'pc') sc.mesh.position.set(x - 0.08, 0.747, z - 0.086); else { sc.mesh.position.set(x - 0.02, 0.628, z - 0.15); sc.mesh.rotation.x = -0.2; } s.add(sc.mesh); this.screens.set(d.id, sc); }
      const go = () => app.machine(d.id); this.pick(d.id, [w, h, dd], [x, h / 2, z], go, { plate, device: d.id });
      const front = t === 'switch' || t === 'hub' || t === 'smallrouter'; this.label({ id: d.id, pos: front ? V(x, 0.0, z + dd / 2 + 0.1) : V(x - (t === 'pc' ? 0.08 : 0), h + 0.05, z), text: fullName(d), sub: () => (d.card ? d.address : d.statics ? this.routerSub(d) : ''), cls: 'tag', side: front ? 'down' : 'up', onClick: go, plate });
    }
    /* cables */
    const used = new Map(), port = (d, i) => { const t = typeOf(d), [x, z] = spot.get(d), o = SOCKET[t](i); return V(x + o[0], o[1], z + o[2]); }, next = d => { const n = used.get(d) || 0; used.set(d, n + 1); return n; };
    const inside = l => [devs.includes(l.a.device), devs.includes(l.b.device)], mine = net.links.filter(l => inside(l).some(Boolean)); let lane = 0;
    for (const l of mine) { const [a, b] = inside(l); if (!a || !b) continue; let A = l.a.device, B = l.b.device; const flip = spot.get(A)[1] > spot.get(B)[1]; if (flip) [A, B] = [B, A]; const p = port(A, next(A)), q = port(B, next(B)), zz = -0.42 + (lane++ % 8) * 0.085; const host = !!A.card; const pts = host ? [p, V(p.x, 0.03, p.z + (typeOf(A) === 'server' ? 0.12 : 0.36)), V(p.x, 0.03, zz), V(q.x, 0.03, zz), V(q.x, 0.03, q.z - 0.2), V(q.x, q.y + 0.05, q.z - 0.1), q] : [p, V(p.x, p.y + 0.12, p.z - 0.1), V(p.x, 0.03, p.z - 0.3), V(p.x, 0.03, zz + 0.1), V(q.x, 0.03, zz + 0.1), V(q.x, 0.03, q.z - 0.24), V(q.x, q.y + 0.08, q.z - 0.1), q]; this.cable(l, typeOf(B) === 'router' ? this.toRack(p, q) : typeOf(A) === 'router' ? this.toRack(q, p).reverse() : pts, flip); }
    /* sockets that lead out */
    const outs = mine.filter(l => inside(l).filter(Boolean).length === 1), right = [], back = []; for (const l of outs) ((hosts.length || CITIES[l.b.device.id] || CITIES[l.a.device.id]) && !(hosts.length === 0 && !(CITIES[l.a.device.id] && CITIES[l.b.device.id])) ? right : back).push(l);
    const R = right.length; right.forEach((l, i) => this.outlet(app, net, l, devs, port, next, V(W / 2 - 0.005, 0.62, R > 1 ? -D / 2 + 0.42 + i * ((D - 0.9) / (R - 1)) : 0.35), 'right')); const B = back.length; back.forEach((l, i) => this.outlet(app, net, l, devs, port, next, V(-W / 2 + 0.6 + i * 0.95, 0.62, -D / 2 + 0.005), 'back')); void B;
    this.off.push(net.sim.on('table', e => { if (e.what === 'ip') this.screens.get(e.device?.id)?.text(e.device.address, e.device.name); }));
  }
  routerSub(d) { return d.kind === 'office' ? '192.168.1.1' : ''; }
  toRack(p, q) { const f = V(q.x, 0.03, q.z + 0.42); return [p, V(p.x, p.y + 0.08, p.z - 0.1), V(p.x, 0.03, p.z - 0.3), V(p.x, 0.03, f.z), f, V(q.x, q.y - 0.12, q.z + 0.2), q]; }
  cable(l, pts, reversed = false) { const q = bend(pts, 0.14, 5), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q, false, 'centripetal'), Math.max(60, q.length * 3), 0.016, 8), t = new THREE.Mesh(g, l.up ? CABLE : BROKEN); t.castShadow = true; const path = reversed ? [...q].reverse() : q; const w = this.wire(l.key, path, { lane: 0.05, lift: 0.05 }); this.scene.add(t); w.tube = t; return w; }
  outlet(app, net, l, devs, port, next, at, side) {
    const mine = devs.includes(l.a.device) ? l.a.device : l.b.device, far = mine === l.a.device ? l.b.device : l.a.device, k = new Kit(); if (side === 'right') { k.box(m.steel, 0.02, 0.2, 0.2, at.x - 0.01, at.y - 0.1, at.z); k.box(m.black, 0.006, 0.08, 0.08, at.x - 0.022, at.y - 0.04, at.z); } else { k.box(m.steel, 0.2, 0.2, 0.02, at.x, at.y - 0.1, at.z + 0.01); k.box(m.black, 0.08, 0.08, 0.006, at.x, at.y - 0.04, at.z + 0.022); } this.scene.add(k.build());
    const p = port(mine, next(mine)), rack = typeOf(mine) === 'router', server = typeOf(mine) === 'server', i = this.wires.size, zf = p.z + 0.2 + i * 0.1, pts = server
      ? [p, V(p.x, 0.03, zf), V(at.x - 0.5 + i * 0.08, 0.03, zf), V(at.x - 0.16, 0.03, at.z), V(at.x - 0.08, at.y - 0.1, at.z), at]
      : side === 'right'
      ? [p, rack ? V(p.x, p.y - 0.1, p.z + 0.18) : V(p.x, p.y + 0.1, p.z - 0.08), rack ? V(p.x, 0.03, p.z + 0.3 + (i % 5) * 0.05) : V(p.x, 0.03, p.z - 0.26), rack ? V(at.x - 0.4 + (i % 5) * 0.05, 0.03, p.z + 0.3 + (i % 5) * 0.05) : V(at.x - 0.35, 0.03, p.z - 0.26), V(at.x - 0.16, 0.03, at.z), V(at.x - 0.08, at.y - 0.1, at.z), at]
      : [p, V(p.x, p.y + 0.1, p.z - 0.08), V(p.x, 0.03, p.z - 0.3), V(at.x, 0.03, p.z - 0.5), V(at.x, 0.03, at.z + 0.2), V(at.x, at.y - 0.1, at.z + 0.08), at]; this.cable(l, mine === l.a.device ? pts : pts.reverse());
    const home = whereIs(net, far.id), name = CITIES[far.id] && CITIES[mine.id] ? (l.kind === 'sea' || l.kind === 'satellite' ? l.name : far.name) : home ? (home.city === this.city ? (devs.some(d => d.statics && d.kind !== 'office') || far.card ? far.name : home.place.name) : CITIES[home.city].name) : far.name;
    const go = () => (CITIES[far.id] && CITIES[mine.id] ? app.go(CITIES[far.id].abroad || l.kind === 'sea' ? 'world' : 'city', CITIES[far.id].abroad ? null : far.id) : home && app.go('room', home.city, home.place.id)); this.label({ id: 'o-' + l.key, pos: at.clone().add(V(0, 0.14, 0)), text: name, cls: 'sign small', side: 'up', onClick: go });
  }
  linkChanged(l) { const w = this.wires.get(l.key); if (w?.tube) w.tube.material = l.up ? (w.marked ? MARK : CABLE) : BROKEN; }
  mark(key, on) { const w = this.wires.get(key); if (w?.tube) { w.marked = on; w.tube.material = on ? MARK : CABLE; } }
  hover(u) { for (const [id, p] of this.plates) p.material.opacity = (u && p === u.plate) || this.lit === id ? 1 : 0; }
  light(id) { this.lit = id; this.hover(null); }
  poses(free) { return { home: { x: 0.1, y: 0.3, z: 0.05, dist: this.fit(this.W + 1.3, this.D + 0.65, free), el: 42, az: -14 }, close: { x: 0, y: 0.4, z: 0.3, dist: this.fit(this.W - 0.8, this.D - 0.1, free), el: 44, az: -10 } }; }
}
