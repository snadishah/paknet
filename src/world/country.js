// Pakistan: a satellite picture with its real mountains, fibre along the motorways, and every city's landmark.
import * as THREE from 'three';
import { View } from './view.js';
import { fat, smooth } from './wires.js';
import { landmark } from './landmarks.js';
import { daylight } from './light.js';
import { CITIES, LINKS } from '../net/pakistan.js';
import picture from '../../assets/world/pakistan.jpg';
import { line as CONTROL } from '../data/kashmir.json';
import heights from '../../assets/world/pakistan-height.png';

const W = 58, E = 80, S = 21.5, N = 40.6, LON0 = 69.2, LAT0 = 30.3, UP = 0.62; // the same box as scripts/bake-ground.py
const merc = lat => THREE.MathUtils.radToDeg(Math.log(Math.tan(Math.PI / 4 + THREE.MathUtils.degToRad(lat) / 2))), M0 = merc(LAT0), TOP = merc(N), BOT = merc(S);

// the fibre follows the roads: M-9, N-5, M-5, M-4, M-3, M-2, M-1, N-25, N-10, N-50, N-65, N-35
const ROAD = {
  'khi-hyd': [[67.6, 25.1]], 'hyd-suk': [[68.25, 26.1], [68.1, 26.9], [68.5, 27.4]], 'suk-mul': [[69.6, 28.15], [70.4, 28.5], [71.2, 29.2], [71.65, 29.45]], 'mul-fsd': [[72.0, 30.55], [72.65, 31.1]], 'mul-lhe': [[72.15, 30.45], [73.0, 30.85], [73.75, 31.2]], 'fsd-lhe': [[73.7, 31.6]], 'fsd-isb': [[73.15, 31.95], [72.75, 32.55], [72.85, 33.2]], 'lhe-isb': [[74.2, 32.15], [73.75, 32.8], [73.35, 33.35]], 'isb-pew': [[72.4, 33.85]],
  'khi-uet': [[66.6, 25.9], [66.5, 27.0], [66.6, 28.2], [66.6, 29.2]], 'suk-uet': [[68.45, 28.3], [67.95, 29.3], [67.4, 29.85]], 'uet-pew': [[68.0, 30.7], [69.4, 31.35], [70.6, 31.95], [71.0, 32.7], [71.4, 33.5]], 'khi-gwd': [[66.4, 25.35], [65.4, 25.5], [64.5, 25.35], [63.3, 25.3]], 'gwd-uet': [[63.0, 25.9], [64.1, 26.9], [65.2, 27.7], [66.2, 28.8]], 'isb-gil': [[72.9, 34.1], [72.8, 34.75], [73.15, 35.3], [74.1, 35.45]], 'isb-muz': [[73.5, 33.95]], 'pakchinafibre': [[74.65, 36.3], [75.2, 36.7], [75.4, 37.4], [75.4, 38.4]]
};
// where the long cables leave the picture
const SEA = { aae1: [[66.5, 24.0], [64.2, 23.2], [61.4, 22.6]], imewe: [[66.65, 23.85], [64.5, 22.75], [61.9, 22.0]], seamewe4: [[66.8, 23.7], [65.0, 22.35], [62.8, 21.6]], seamewe5: [[67.0, 23.6], [67.3, 22.6], [68.2, 21.6]] };

export class Country extends View {
  constructor(app) {
    super('country'); this.app = app; this.fov = 26; this.packet = 1.05; const s = this.scene;
    daylight(s, app.renderer, { size: 13, target: [0, 0, 0], shadow: 4096 });
    this.ready = false; this.loading = this.load();
  }
  xz(lon, lat) { return [lon - LON0, M0 - merc(lat)]; }
  heightAt(lon, lat) { const h = this.h; if (!h) return 0; const u = Math.max(0, Math.min(h.w - 1.001, (lon - W) / (E - W) * h.w - 0.5)), v = Math.max(0, Math.min(h.h - 1.001, (TOP - merc(lat)) / (TOP - BOT) * h.h - 0.5)), x = u | 0, y = v | 0, a = u - x, b = v - y, d = h.d, i = y * h.w + x; return (d[i] * (1 - a) * (1 - b) + d[i + 1] * a * (1 - b) + d[i + h.w] * (1 - a) * b + d[i + h.w + 1] * a * b) * UP; }
  point(lon, lat, up = 0.02) { const [x, z] = this.xz(lon, lat); return new THREE.Vector3(x, this.heightAt(lon, lat) + up, z); }

  async load() {
    const img = new Image(); img.src = heights; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const px = g.getImageData(0, 0, c.width, c.height).data;
    this.h = { w: c.width, h: c.height, d: new Float32Array(c.width * c.height) }; for (let i = 0; i < this.h.d.length; i++) this.h.d[i] = (px[i * 4] / 255) ** 2; // stored as a square root, for more detail in the plains
    const tex = await this.picture(); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    const w = E - W, d = TOP - BOT, nx = 360, nz = 360, geo = new THREE.PlaneGeometry(w, d, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate((W + E) / 2 - LON0, 0, M0 - (TOP + BOT) / 2);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const ix = i % (nx + 1), iz = Math.floor(i / (nx + 1)), lon = W + ix / nx * w, my = TOP - iz / nz * d, lat = THREE.MathUtils.radToDeg(2 * Math.atan(Math.exp(THREE.MathUtils.degToRad(my))) - Math.PI / 2); p.setY(i, this.heightAt(lon, lat)); }
    const ground = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); this.scene.add(ground);
    const shade = new THREE.Mesh(geo, new THREE.ShadowMaterial({ opacity: 0.34, color: '#12241c', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); shade.receiveShadow = true; this.scene.add(shade);
    this.build(); this.ready = true;
  }
  // decoded away from the main thread, so sending it to the graphics card later is quick
  async picture() {
    try { const bmp = await new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' }).loadAsync(picture); const t = new THREE.Texture(bmp); t.flipY = false; t.needsUpdate = true; return t; } catch { return new THREE.TextureLoader().loadAsync(picture); }
  }
  build() {
    const s = this.scene, A = this.app;
    for (const [id, c] of Object.entries(CITIES)) {
      if (c.abroad && id !== 'ksg') continue; const at = this.point(c.lon, c.lat, 0); for (let i = 0; i < 12; i++) at.y = Math.max(at.y, this.low(at.x + Math.cos(i * Math.PI / 6) * 0.15, at.z + Math.sin(i * Math.PI / 6) * 0.15)); this.anchors.set(id, at);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.03, 40), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, envMapIntensity: 0.6 })); plate.position.copy(at).y += 0.02; plate.receiveShadow = true; s.add(plate);
      const m = landmark(id), o = OFFSET[id] || [0, -0.42]; if (m) { m.scale.setScalar(SIZE[id] || 0.8); m.position.set(at.x + o[0], this.low(at.x + o[0], at.z + o[1]), at.z + o[1]); m.rotation.y = -0.4; s.add(m); this.pick(id, [0.95, 0.8, 0.95], [at.x + o[0], at.y + 0.35, at.z + o[1]], () => A.go('city', id), { city: id }); }
      this.pick(id, [0.5, 0.3, 0.5], [at.x, at.y + 0.1, at.z], () => A.go(c.abroad ? 'room' : 'city', id), { city: id });
      this.label({ id, pos: at.clone().add(new THREE.Vector3(0, 0.06, id === 'isb' ? 0.2 : id === 'muz' ? -0.12 : 0)), text: c.name, cls: 'sign', side: SIDE[id] || 'right', gap: 14, onClick: () => A.go(c.abroad ? 'room' : 'city', id) });
    }
    const lay = (key, pts, o = {}) => this.wire(key, pts, { lane: 0.05, lift: 0.03, line: [fat(pts, { color: '#0c2a1e', width: 6, opacity: 0.62, order: 2 }), fat(pts, { color: '#ffffff', width: 2.8, order: 3, ...o })] });
    const along = list => { const flat = smooth(list.map(([lon, lat]) => { const [x, z] = this.xz(lon, lat); return new THREE.Vector3(x, 0, z); }), 60); return flat.map(v => v.setY(this.low(v.x, v.z) + 0.035)); };
    for (const [a, b, name, , , kind] of LINKS) {
      const key = name ? name.toLowerCase().replace(/[^a-z0-9]/g, '') : `${a}-${b}`, A1 = CITIES[a], B1 = CITIES[b];
      if (ROAD[key]) lay(key, along([[A1.lon, A1.lat], ...ROAD[key], [B1.lon, B1.lat]]));
      else if (SEA[key]) lay(key, along([[A1.lon, A1.lat], ...SEA[key]]));
      else if (kind === 'satellite') { const sat = new THREE.Vector3(-7.6, 4.9, 0.8), p = this.anchors.get('khi').clone().add(new THREE.Vector3(0, 0.1, 0)), q = this.anchors.get('khr').clone().add(new THREE.Vector3(0.0, 0.2, 0)); this.wire(key, [p, sat, q], { lane: 0.02, line: [fat([p, sat, q], { color: '#1a7a52', width: 2, dash: [0.16, 0.1], order: 4 })] }); this.satellite(sat); }
    }
    const border = CONTROL.map(([lon, lat]) => this.point(lon, lat, 0.045)); s.add(fat(border, { color: '#0c2a1e', width: 4.5, opacity: 0.6, order: 1, dash: [0.1, 0.075] }), fat(border, { color: '#ffffff', width: 2, order: 1, dash: [0.1, 0.075] }));
    this.label({ id: 'kashmir', pos: this.point(76.3, 33.25, 0.05), text: 'Jammu and Kashmir', sub: '(disputed)', cls: 'land', side: 'up', gap: 1 });
    const [mx, mz] = this.xz(62.6, 23.35), [sx, sz] = this.xz(67.25, 23.3); this.label({ id: 'to-mrs', pos: new THREE.Vector3(mx, 0.05, mz), text: '← Marseille', cls: 'sign road', side: 'up', onClick: () => A.go('world') }); this.label({ id: 'to-sin', pos: new THREE.Vector3(sx, 0.05, sz), text: 'Singapore →', cls: 'sign road', side: 'right', onClick: () => A.go('world') });
  }
  low(x, z) { const lon = x + LON0, lat = THREE.MathUtils.radToDeg(2 * Math.atan(Math.exp(THREE.MathUtils.degToRad(M0 - z))) - Math.PI / 2); return this.heightAt(lon, lat); }
  satellite(at) {
    const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: '#d9b04a', metalness: 0.5, roughness: 0.4 }), blue = new THREE.MeshStandardMaterial({ color: '#2f5483', metalness: 0.4, roughness: 0.3 }), white = new THREE.MeshStandardMaterial({ color: '#f4f4f0', side: THREE.DoubleSide });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.26), gold)); for (const x of [-1, 1]) { for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.012), blue); w.position.x = x * (0.3 + i * 0.275); g.add(w); } const rod = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.015), white); rod.position.x = x * 0.2; g.add(rod); }
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 10, 0, Math.PI * 2, 0, 0.9), white); dish.position.set(0.04, -0.12, 0.06); dish.rotation.x = 0.4; g.add(dish); g.position.copy(at); g.rotation.set(0.35, 0.5, -0.1); g.traverse(o => { o.castShadow = false; }); this.scene.add(g);
    this.label({ id: 'sat', pos: at.clone().add(new THREE.Vector3(0, 0.3, 0)), text: 'PakSat-MM1', sub: 'really 35,786 km up', cls: 'tag', side: 'up', onClick: () => this.app.go('world', null, 'space') });
  }
  poses(free) { const dist = this.fit(19, 14.6, free); return { home: { x: -0.35, y: 0, z: 0.1, dist, el: 54, az: 0 }, top: { x: -0.2, y: 0, z: 0, dist: dist * 1.25, el: 88, az: 0 }, south: { x: -1.6, y: 0, z: 3.6, dist: dist * 0.66, el: 48, az: 0 }, north: { x: 3.0, y: 0, z: -2.8, dist: dist * 0.66, el: 48, az: 0 }, middle: { x: 2.2, y: 0, z: 0.2, dist: dist * 0.72, el: 50, az: 0 }, sky: { x: -4.4, y: 1.6, z: 2.2, dist: dist * 0.82, el: 30, az: 8 } }; }
}
const OFFSET = { khi: [0.25, -0.75], hyd: [0.75, -0.15], suk: [0.85, 0.05], mul: [-0.8, -0.15], fsd: [-1.15, 0.02], lhe: [0.55, -0.85], isb: [-0.95, 0.86], pew: [-0.8, -0.15], uet: [-0.85, -0.2], gwd: [0.1, -0.75], gil: [-0.85, -0.15], khr: [-0.75, -0.1], muz: [1.5, -0.74] };
const SIZE = { khi: 1.05, lhe: 1.25, isb: 0.95, fsd: 0.95, gil: 1.1, suk: 1.05, hyd: 0.8, mul: 1.0, pew: 1.0, uet: 1.0, gwd: 1.05, khr: 0.95, muz: 0.95 };
const SIDE = { khi: 'left', hyd: 'down', gwd: 'down', uet: 'right', pew: 'up', isb: 'right', lhe: 'right', mul: 'right', fsd: 'up', suk: 'left', gil: 'right', khr: 'down', ksg: 'right', muz: 'right' };
