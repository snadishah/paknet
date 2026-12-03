// One city as a small model on a board: its landmark, the buildings you can enter, and the fibre under the streets.
import * as THREE from 'three';
import { View } from './view.js';
import { Kit, MAT as m, roundRect } from './kit.js';
import { fat, bend } from './wires.js';
import { landmark, LANDMARKS } from './landmarks.js';
import { building } from './buildings.js';
import { daylight } from './light.js';
import { placesOf } from './places.js';
import { CITIES } from '../net/pakistan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), BW = 8.6, BD = 6.2, STREET = 0.42, Y = 0.035;
const SPOTS = { exchange: [2.35, -1.25], front: [[-2.55, 1.75], [-0.2, 1.75], [2.35, 1.8]] };

export class City extends View {
  constructor(app, id) {
    super('city'); this.id = id; this.fov = 24; this.packet = 0.8; const s = this.scene, net = app.net, places = placesOf(net, id);
    daylight(s, app.renderer, { size: 5.4, shadow: 4096 });
    const k = new Kit(), coast = id === 'khi' || id === 'gwd';
    k.slab(m.base, roundRect(BW, BD, 0.18), 0.16, 0, -0.16 + 0.16, 0, { rx: Math.PI / 2 });
    const road = (x, z, w, d) => k.box(m.road, w, 0.006, d, x, 0, z), seaX = coast ? BW / 2 - 0.02 : 0;
    road(0, STREET, BW - 0.02, 0.44); road(0.95, 0, 0.36, BD - 0.02); road(-4.0 + 0.2, 0, 0.0001, 0.0001); k.box(m.white, BW - 0.5, 0.002, 0.012, 0, 0.006, STREET);
    if (id === 'khi') { k.box(m.water, 1.5, 0.012, BD - 0.02, BW / 2 - 0.76, 0, 0); k.box(m.sand, 0.22, 0.014, BD - 0.02, BW / 2 - 1.6, 0, 0); }
    // the rest of the city, quiet and pale
    let r = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7); const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), taken = [];
    const spots = places.filter(p => p.id !== 'exchange' && p.id !== 'station').map((p, i) => [p, SPOTS.front[i]]); const ex = places.find(p => p.id === 'exchange'); if (ex) spots.push([ex, SPOTS.exchange]); const st = places.find(p => p.id === 'station'); if (st) spots.push([st, [2.45, 1.75]]);
    if (!ex && spots[0]) spots[0][1] = [1.9, 1.75];
    const LM = [-1.45, -1.2]; taken.push([LM[0], LM[1], 1.35, 1.35], ...spots.map(([, [x, z]]) => [x, z, 0.95, 0.75]), [0, STREET, 9, 0.3], [0.95, 0, 0.28, 9]); if (id === 'khi') taken.push([BW / 2 - 0.6, 0, 1.2, 9]);
    const free = (x, z, q) => taken.every(([a, b, w, d]) => Math.abs(x - a) > w + q || Math.abs(z - b) > d + q);
    const village = id === 'khr', low = village || id === 'gil' || id === 'gwd' || id === 'muz'; for (let gx = -4; gx <= 4; gx += 0.46) for (let gz = -2.85; gz <= 2.85; gz += 0.46) { const x = gx + (rnd() - 0.5) * 0.08, z = gz + (rnd() - 0.5) * 0.08; if ((z > 2.15 && Math.abs(x) < 3.6) || !free(x, z, 0.16) || Math.abs(x) > BW / 2 - 0.3 || Math.abs(z) > BD / 2 - 0.3) continue; if (rnd() < (village ? 0.9 : low ? 0.6 : 0.3)) { if (rnd() < 0.5) k.tree(x, z, 0.8 + rnd() * 0.6); continue; } const w = 0.26 + rnd() * 0.1, d = 0.26 + rnd() * 0.1, h = (low ? 0.12 : 0.14) + rnd() ** 2 * (low ? 0.1 : 0.46); k.box(m.block, w, h, d, x, 0, z); k.box(m.white, w * 0.5, 0.03, d * 0.4, x + 0.02, h, z); }
    s.add(k.build());
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.16 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.17; floor.receiveShadow = true; s.add(floor);

    const L = landmark(id); if (L) { L.scale.setScalar(2.35); L.position.set(LM[0], 0.005, LM[1]); L.rotation.y = -0.32; s.add(L); this.label({ id: 'landmark', pos: V(LM[0], id === 'lhe' || id === 'isb' || id === 'fsd' ? 2.45 : id === 'muz' ? 1.36 : 1.75, LM[1]), text: LANDMARKS[id].name, cls: 'note big', side: 'up' }); }
    const gate = new Map(); // where the fibre enters each building
    for (const [p, [x, z]] of spots) {
      const b = building(p.type); b.scale.setScalar(p.id === 'exchange' ? 1.75 : 1.6); b.position.set(x, 0.004, z); b.rotation.y = z < 0 ? 0 : 0; s.add(b);
      const plate = new THREE.Mesh(new THREE.ShapeGeometry(roundRect(1.78, 1.28, 0.1)), new THREE.MeshBasicMaterial({ color: '#ffc400', toneMapped: false, transparent: true, opacity: 0 })); plate.rotation.x = -Math.PI / 2; plate.position.set(x, 0.012, z); s.add(plate);
      const go = () => (p.opens ? app.go(p.opens, null, 'sea') : app.go('room', id, p.id)); const h = p.id === 'exchange' ? 1.45 : p.type === 'office' ? 1.42 : p.type === 'factory' ? 1.0 : 0.75;
      this.pick(p.id, [1.65, h, 1.2], [x, h / 2, z], go, { plate }); this.label({ id: p.id, pos: V(x, h + 0.06, z), text: p.name, cls: 'tag', side: 'up', onClick: go, plate });
      gate.set(p.id, V(x + (p.id === 'exchange' ? -0.55 : 0.5), Y, z + (z < 0 ? 0.72 : -0.66)));
    }
    /* fibre: out of each building, along the street, to the exchange; from there out of the city */
    const home = new Map(); for (const p of places) for (const d of p.machines) home.set(d, p.id); const X = gate.get('exchange') || gate.get(spots[0]?.[0].id), sx = X.x;
    const lay = (key, pts, lane = 0) => { const q = bend(pts, 0.16); return this.wire(key, q, { lane: 0.045, lift: 0.05, line: [fat(q, { color: '#2c4a3e', width: 5, order: 2 }), fat(q, { color: '#ffffff', width: 1.8, order: 3 })] }); };
    let n = 0, edge = 0; const outs = [];
    for (const l of net.links) {
      const a = home.get(l.a.device.id), b = home.get(l.b.device.id); if (!a && !b) continue; if (a && b && a === b) continue;
      if (a && b) { const A = gate.get(a), B = gate.get(b), z = STREET + 0.1 - (n++ % 4) * 0.07; const p = [A, V(A.x, Y, z), V(B.x, Y, z), B]; lay(l.key, p); } else outs.push([l, a ? l.b.device.id : l.a.device.id, !!a]);
    }
    const here = CITIES[id]; outs.sort((u, v) => this.way(here, u[1]) - this.way(here, v[1]));
    for (const [l, far, fromHere] of outs) {
      const f = CITIES[far]; if (!f) continue; let pts, tag; const i = edge++;
      if (l.kind === 'satellite') { const top = V(sx - 1.2, 3.6, 1.6), base = V(...(id === 'khr' ? [X.x + 0.1, 0.5, X.z + 0.9] : [X.x + 0.9, 1.1, X.z - 0.6])); const p = fromHere ? [base, top] : [top, base]; this.wire(l.key, p, { lane: 0.02, line: [fat(p, { color: '#1a7a52', width: 2, dash: [0.1, 0.06], order: 4 })] }); this.label({ id: 'o-' + l.key, pos: top, text: 'PakSat-MM1', cls: 'note', side: 'up' }); continue; }
      if (l.kind === 'sea') { const S = gate.get('station'), k2 = ['aae1', 'imewe', 'seamewe4', 'seamewe5'].indexOf(l.key); pts = [X, V(sx, Y, STREET + 0.14), V(S.x - 0.2 + k2 * 0.06, Y, STREET + 0.14), V(S.x - 0.2 + k2 * 0.06, Y, 2.3), V(3.3, Y, 2.1 + k2 * 0.12), V(BW / 2 - 0.02, Y, 1.5 + k2 * 0.34)]; tag = V(BW / 2, 0.02, 1.5 + k2 * 0.34); }
      else { const dir = this.way(here, far), left = f.lon < here.lon, z = STREET - 0.1 + i * 0.07; if (Math.abs(f.lat - here.lat) > Math.abs(f.lon - here.lon) * 1.2) { const north = f.lat > here.lat, x = 0.85 + (i % 3) * 0.1; pts = [X, V(sx, Y, z), V(x, Y, z), V(x, Y, (north ? -1 : 1) * (BD / 2 - 0.02))]; } else pts = [X, V(sx, Y, z), V((left ? -1 : 1) * (BW / 2 - 0.02), Y, z)]; tag = pts[pts.length - 1].clone(); void dir; }
      if (!fromHere) pts.reverse(); lay(l.key, pts);
      const ends = tag.clone(); const at = outs.filter(o => o[0] !== l && o[3]?.distanceTo(ends) < 0.3); void at; this.label({ id: 'o-' + l.key, pos: ends, text: (l.kind === 'sea' ? l.name : f.name), cls: 'sign small', side: ends.x < -BW / 2 + 0.1 ? 'left' : ends.x > BW / 2 - 0.1 ? 'right' : ends.z < 0 ? 'up' : 'down', onClick: () => (f.abroad ? app.go('world') : app.go('city', far)) });
    }
  }
  way(a, id) { const b = CITIES[id]; return b ? Math.atan2(b.lat - a.lat, b.lon - a.lon) : 0; }
  hover(u) { for (const p of this.picks) if (p.userData.plate) p.userData.plate.material.opacity = u && p.userData.plate === u.plate ? 1 : 0; }
  poses(free) { return { home: { x: 0, y: 0.35, z: 0.1, dist: this.fit(9.6, 6.3, free), el: 36, az: -14 }, top: { x: 0, y: 0, z: 0, dist: this.fit(9, 8, free), el: 70, az: 0 } }; }
}
