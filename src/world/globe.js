// The whole Earth: the sea cables as they really lie, and the satellite at its real distance.
import * as THREE from 'three';
import { View } from './view.js';
import { fat } from './wires.js';
import { CITIES } from '../net/pakistan.js';
import CABLES from '../data/cables.json';
import earth from '../../assets/world/earth.jpg';

export const onGlobe = (lat, lon, r = 1) => { const a = THREE.MathUtils.degToRad(lat), b = THREE.MathUtils.degToRad(lon); return new THREE.Vector3(Math.cos(a) * Math.cos(b) * r, Math.sin(a) * r, -Math.cos(a) * Math.sin(b) * r); };
const GEO = 1 + 35786 / 6371; // the satellite's real distance, in Earth radii
export const SAT = onGlobe(0, 38.2, GEO);
const R = 1.004;
// the shortest way over the globe through some points
function over(pts, lift = 0, step = 2) { const out = []; for (let i = 1; i < pts.length; i++) { const a = onGlobe(pts[i - 1][1], pts[i - 1][0]), b = onGlobe(pts[i][1], pts[i][0]), ang = a.angleTo(b), n = Math.max(1, Math.ceil(THREE.MathUtils.radToDeg(ang) / step)); for (let j = i > 1 ? 1 : 0; j <= n; j++) { const t = j / n, v = ang < 1e-6 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang)).addScaledVector(b, Math.sin(t * ang) / Math.sin(ang)); out.push(v.normalize().multiplyScalar(R + lift * Math.sin(Math.PI * ((i - 1 + t) / (pts.length - 1))))); } } return out; }
const pairs = f => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const at = id => [CITIES[id].lon, CITIES[id].lat];

export class Globe extends View {
  constructor(app, map = null) {
    // map: other places than the normal ones (for the BGP scenarios)
    super('world'); this.map = map; this.fov = 30; this.packet = 0.55; const s = this.scene;
    const tex = new THREE.TextureLoader().load(earth, () => { this.ready = true; }); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, envMapIntensity: 0 })); s.add(this.ball);
    // a thin bright edge of air, strongest where you look along the surface
    const air = new THREE.Mesh(new THREE.SphereGeometry(1.0, 96, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n; varying vec3 v; void main(){ float f = pow(1. - max(dot(n, v), 0.), 3.2); gl_FragColor = vec4(0.90, 0.97, 1.0, f * 0.85); }' })); air.scale.setScalar(1.002); s.add(air);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 96, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n; varying vec3 v; void main(){ float f = pow(clamp(-dot(n, v) * 2.9, 0., 1.), 2.4); gl_FragColor = vec4(0.62, 0.80, 0.90, f * 0.55); }' })); s.add(halo);
    this.sun = new THREE.DirectionalLight('#fff8ec', 2.5); s.add(this.sun, this.sun.target, new THREE.HemisphereLight('#ffffff', '#c8d6dc', 1.25));

    const cable = (key, pts, o = {}) => this.wire(key, pts, { lane: 0.006, line: [fat(pts, { color: '#17332a', width: 4.6, opacity: 0.55, order: 2 }), fat(pts, { color: '#ffffff', width: 2.4, order: 3, ...o })] });
    if (!map) {
      const sea = (key, id, way, end) => cable(key, over([...pairs(CABLES.cables[id].routes[way]), at(end)], 0, 1.2));
      sea('aae1', 'AAE1', 'W', 'mrs'); sea('imewe', 'IMEWE', 'W', 'mrs'); sea('seamewe4', 'SMW4', 'W', 'mrs'); sea('seamewe5', 'SMW5', 'E', 'sin');
      cable('pakchinafibre', over([at('gil'), [74.85, 36.45], [75.42, 36.85], [75.23, 37.77], at('ksg')]));
      cable('throughchina', over([at('ksg'), [87.6, 43.8], [103.8, 36], [114, 30.5], [114.2, 22.3], [109.5, 12], [104.5, 4], at('sin')]));
      cable('roundbyamerica', over([at('sin'), [109, 8], [118, 20.5], [140, 34.6], [175, 46], [-150, 46], [-122.4, 37.7], [-98, 39], [-74, 40.7], [-35, 47], [-5, 48], [-1.5, 47], at('mrs')]));
    } else for (const l of map.links) { const A = map.nodes.find(n => n.id === l.a), B = map.nodes.find(n => n.id === l.b), p = over([[A.lon, A.lat], [B.lon, B.lat]], 0.07, 1.5); cable(l.key, p); }
    // the satellite, with its two beams
    const khi = onGlobe(24.86, 67.01, R), khr = onGlobe(28.58, 65.42, R); this.beams = fat([khi, SAT, khr], { color: '#1a7a52', width: 2, dash: [0.12, 0.07], order: 3 }); this.wire('paksatmm1', [khi, SAT, khr], { lane: 0, line: [this.beams] });
    const sat = this.sat = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.16), new THREE.MeshStandardMaterial({ color: '#d9b04a', metalness: 0.5, roughness: 0.4 })), wing = new THREE.MeshStandardMaterial({ color: '#33557c', metalness: 0.4, roughness: 0.35, side: THREE.DoubleSide });
    sat.add(box); for (const x of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.006), wing); w.position.x = x * 0.25; sat.add(w); } const d = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.035, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#f2f2ee', side: THREE.DoubleSide })); d.position.z = 0.1; d.rotation.x = -Math.PI / 2; sat.add(d); sat.position.copy(SAT); sat.lookAt(0, 0, 0); s.add(sat);

    const mark = (id, cls, text, onClick, side, at = CITIES[id], sub = null) => { const p = onGlobe(at.lat, at.lon, 1.006); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); dot.position.copy(p); const ring = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 16, 12), new THREE.MeshBasicMaterial({ color: '#17332a', side: THREE.BackSide, toneMapped: false })); ring.position.copy(p); s.add(dot, ring); this.anchors.set(id, p); this.label({ id, pos: p, text, sub, cls, onClick, globe: true, side }); };
    if (map) { const SIDE = { eu: 'right', arelion: 'up', level3: 'up', yt: 'up', fb: 'up', pccw: 'right', jp: 'right', ptcl: 'down' }; for (const n of map.nodes) mark(n.id, 'sign', n.name, () => app.go('room', n.id), SIDE[n.id] || 'up', n, n.sub); return; }
    mark('khi', 'sign', 'Pakistan', () => app.go('country'), 'up'); mark('mrs', 'sign', 'Marseille', () => app.go('room', 'mrs'), 'up'); mark('sin', 'sign', 'Singapore', () => app.go('room', 'sin'), 'up'); mark('ksg', 'note', 'Kashgar', () => app.go('room', 'ksg'), 'right');
    this.label({ id: 'sat', pos: SAT, text: 'PakSat-MM1', sub: '35,786 km up, drawn to scale', cls: 'tag', side: 'up', when: () => this.pose?.dist > 9 });
    for (const [key, name, t] of [['aae1', 'AAE-1', 0.36], ['seamewe5', 'SEA-ME-WE 5', 0.5], ['throughchina', 'through China', 0.45]]) this.label({ id: 'c-' + key, pos: this.wires.get(key).path.at(t), text: name, cls: 'note', globe: true, side: 'right', low: true, when: () => this.named });
  }
  aim(cam, p) { const c = SAT.clone().multiplyScalar(p.shift || 0), dir = onGlobe(p.lat, p.lon, p.dist); cam.position.copy(c).add(dir); cam.up.set(0, 1, 0); cam.lookAt(c); this.sun.position.copy(dir).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.55).add(new THREE.Vector3(0, p.dist * 0.5, 0)); this.sun.target.position.set(0, 0, 0); this.pose = p; this.beams.visible = this.sat.visible = p.dist > 7; }
  poses(free) { const d = this.fit(2.3, 2.3, free); return {
    start: { lat: 18, lon: 69, dist: d * 1.16, shift: 0 }, home: { lat: 22, lon: 58, dist: d * 0.97, shift: 0 }, near: { lat: 30, lon: 69.3, dist: 1.55, shift: 0 }, space: { lat: 12, lon: 118, dist: this.fit(9.4, 4.2, free), shift: 0.44 }, west: { lat: 27, lon: 40, dist: d * 0.8, shift: 0 }, sea: { lat: 20, lon: 47, dist: d * 0.72, shift: 0 }, pole: { lat: 79, lon: 34, dist: d * 1.06, shift: 0 }, east: { lat: 20, lon: 88, dist: d * 0.85, shift: 0 }, all: { lat: 30, lon: 20, dist: d * 1.0, shift: 0 } }; }
  hidden(p, cam) { return p.length() < 1.2 && p.clone().normalize().dot(cam.position.clone().sub(p).normalize()) < 0.06; } // behind the Earth
}
