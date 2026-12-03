// Draws the packets that are on their way, as small parcels of data with a white header in front.
// Their colour is the protocol, the same family of colours as in Wireshark. They keep left, like the traffic here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DOTS, describe } from '../net/describe.js';

const MAX = 500, UP = new THREE.Vector3(0, 1, 0);
export class Flow {
  constructor() {
    const mk = (geo, color, order, side = THREE.FrontSide) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, toneMapped: false, depthTest: false, transparent: true, side }), MAX); m.count = 0; m.renderOrder = order; m.frustumCulled = false; return m; };
    this.edge = mk(new RoundedBoxGeometry(2.0, 1.34, 1.34, 3, 0.42), '#ffffff', 20); this.body = mk(new RoundedBoxGeometry(1.56, 0.94, 0.94, 3, 0.26), '#ffffff', 21); this.head = mk(new THREE.BoxGeometry(0.16, 0.96, 0.96), '#ffffff', 22); this.group = new THREE.Group(); this.group.add(this.edge, this.body, this.head); this.shown = []; this.lost = [];
    this.c = new THREE.Color(); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3();
  }
  color(f) { if (f.proto) return f.proto; const d = describe(f); return (f.proto = DOTS[d.color || d.proto] || '#4d5b56'); }
  update(view, cam, air, now, want, picked) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), list = this.shown; list.length = 0; let n = 0;
    for (const t of air) {
      if (n >= MAX) break; const w = view.wires.get(t.link.key); if (!w || !want(t)) continue; const p = Math.max(0, Math.min(1, (now - t.start) / (t.arrive - t.start))), fwd = t.dir === t.link.dir[0], u = fwd ? p : 1 - p;
      w.path.at(u, a); w.path.at(Math.max(0, Math.min(1, u + (fwd ? 0.01 : -0.01) * (u > 0.985 || u < 0.015 ? -1 : 1))), b); const flip = u > 0.985 || u < 0.015 ? -1 : 1; b.sub(a).multiplyScalar(flip); if (b.lengthSq() < 1e-12) b.set(1, 0, 0); b.normalize();
      if (view.name === 'world') { if (view.hidden(a, cam)) continue; side.copy(a).normalize().cross(b); } else side.copy(UP).cross(b); if (side.lengthSq() > 1e-9) a.addScaledVector(side.normalize(), w.lane); a.y += view.name === 'world' ? 0 : w.lift;
      const r = cam.position.distanceTo(a) * Math.tan(cam.fov * Math.PI / 360) * 0.019 * view.packet * (picked === t.frame.ip?.uid && picked ? 1.5 : 1);
      this.q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b); this.s.setScalar(r); this.m.compose(a, this.q, this.s); this.edge.setMatrixAt(n, this.m); this.body.setMatrixAt(n, this.m); this.edge.setColorAt(n, this.c.set(picked && picked === t.frame.ip?.uid ? '#ffc400' : '#ffffff')); this.body.setColorAt(n, this.c.set(this.color(t.frame)));
      this.head.setMatrixAt(n, this.m.compose(a.clone().addScaledVector(b, r * 0.42), this.q, this.s)); list.push({ trip: t, pos: a.clone() }); n++;
    }
    for (const m of [this.edge, this.body, this.head]) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } return list;
  }
  // where a trip is right now
  where(view, t, now) { const w = view.wires.get(t.link.key); if (!w) return null; const p = Math.max(0, Math.min(1, (now - t.start) / (t.arrive - t.start))); const v = w.path.at(t.dir === t.link.dir[0] ? p : 1 - p); v.y += view.name === 'world' ? 0 : w.lift; return v; }
}
