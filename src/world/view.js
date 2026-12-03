// What every view has in common: a scene, cables with paths, labels, things you can click, and camera poses.
import * as THREE from 'three';
import { Path } from './wires.js';

export class View {
  constructor(name) {
    this.name = name; this.scene = new THREE.Scene(); this.wires = new Map(); this.labels = []; this.picks = []; this.anchors = new Map();
    this.fov = 30; this.packet = 1; this.off = [];
  }
  // a cable: the points go from link.a to link.b
  wire(key, points, { line = [], lane = 0.02, lift = 0 } = {}) { const w = { key, path: new Path(points), line, lane, lift }; this.wires.set(key, w); line.forEach(l => this.scene.add(l)); return w; }
  label(l) { this.labels.push(l); return l; }
  // an invisible box that catches the mouse
  pick(id, size, at, onClick, extra = {}) { const m = new THREE.Mesh(View.box, View.none); m.scale.set(...size); m.position.set(...at); m.visible = true; m.userData = { id, onClick, ...extra }; this.scene.add(m); m.updateMatrixWorld(); this.picks.push(m); return m; }
  // the normal pose looks at a target from a distance, with a height angle (el) and a turn (az), in degrees
  aim(cam, p) { const el = THREE.MathUtils.degToRad(p.el), az = THREE.MathUtils.degToRad(p.az); cam.position.set(p.x + Math.sin(az) * Math.cos(el) * p.dist, p.y + Math.sin(el) * p.dist, p.z + Math.cos(az) * Math.cos(el) * p.dist); cam.up.set(0, 1, 0); cam.lookAt(p.x, p.y, p.z); }
  // how far away the camera must be to show a width and a height, on this window with its free space
  fit(w, h, free) { const t = Math.tan(THREE.MathUtils.degToRad(this.fov / 2)); return Math.max(h / 2 / t * (free.H / free.h), w / 2 / (t * free.W / free.H) * (free.W / free.w)); }
  update() {}
  dispose() { this.off.forEach(f => f()); this.scene.traverse(o => { if (o.geometry && o.geometry !== View.box && !o.userData.keep) o.geometry.dispose(); }); }
}
View.box = new THREE.BoxGeometry(1, 1, 1); View.none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
