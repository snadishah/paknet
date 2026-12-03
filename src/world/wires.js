// Lines for cables, and the path a packet follows along them.
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

export const lineMaterials = new Set(); // they must know the size of the window
export function fat(points, { color = '#ffffff', width = 3, opacity = 1, dash = null, order = 1, depth = true } = {}) {
  const g = new LineGeometry(); g.setPositions(points.flatMap(p => [p.x, p.y, p.z]));
  const m = new LineMaterial({ color, linewidth: width, transparent: true, depthWrite: false, opacity, dashed: !!dash, dashSize: dash?.[0] || 1, gapSize: dash?.[1] || 1, depthTest: depth, toneMapped: false }); lineMaterials.add(m);
  m.resolution.set(innerWidth, innerHeight); const l = new Line2(g, m); if (dash) l.computeLineDistances(); l.renderOrder = order; l.frustumCulled = false; return l;
}

// a path through points, measured along its length, so a packet moves at a steady speed
export class Path {
  constructor(points) { this.p = points; this.s = [0]; for (let i = 1; i < points.length; i++) this.s.push(this.s[i - 1] + points[i].distanceTo(points[i - 1])); this.length = this.s[this.s.length - 1] || 1e-6; }
  at(t, out = new THREE.Vector3()) { const d = Math.max(0, Math.min(1, t)) * this.length, s = this.s; let a = 0, b = s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= d) a = m; else b = m; } return out.lerpVectors(this.p[a], this.p[b], (d - s[a]) / (s[b] - s[a] || 1)); }
  middle() { return this.at(0.5); }
}
export const smooth = (points, n = 40) => new THREE.CatmullRomCurve3(points, false, 'centripetal').getSpacedPoints(n);
// corners made round, for cables that follow streets or the floor
export function bend(all, r = 0.15, n = 6) { const points = all.filter((p, i) => !i || p.distanceTo(all[i - 1]) > 1e-4); const out = [points[0]]; for (let i = 1; i < points.length - 1; i++) { const a = points[i - 1], b = points[i], c = points[i + 1], q = Math.min(r, a.distanceTo(b) / 2, b.distanceTo(c) / 2), p0 = b.clone().lerp(a, q / a.distanceTo(b)), p1 = b.clone().lerp(c, q / b.distanceTo(c)); for (let j = 0; j <= n; j++) { const t = j / n; out.push(p0.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(p1, t * t)); } } out.push(points[points.length - 1]); return out.filter((p, i) => !i || p.distanceTo(out[i - 1]) > 1e-4); }
