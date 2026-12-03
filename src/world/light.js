// The same daylight in every view: soft light from the whole sky, one sun from the north-west, soft shadows.
import * as THREE from 'three';

export const PAGE = '#e8edec'; // the page colour; the edges of the ground fade into it (also in scripts/bake-ground.py)

let env = null;
export function sky(renderer) { // a plain bright studio, so glass and marble have something to reflect
  if (env) return env;
  const s = new THREE.Scene(), add = (color, power, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color('#c3ced2'); add('#ffffff', 5.5, 12, 12, -7, 12, -2); add('#eaf3ff', 2.2, 16, 8, 10, 6, 8); add('#ffffff', 2, 10, 6, 0, 4, -14); add('#b9c2b6', 0.7, 40, 40, 0, -8, 0);
  const g = new THREE.PMREMGenerator(renderer); env = g.fromScene(s, 0.03).texture; g.dispose(); return env;
}

export function daylight(scene, renderer, { size = 6, target = [0, 0, 0], shadow = 2048, strength = 1 } = {}) {
  scene.environment = sky(renderer);
  const sun = new THREE.DirectionalLight('#fff1da', 3.3 * strength), t = new THREE.Vector3(...target); sun.position.set(-0.62, 1.15, 0.42).multiplyScalar(size * 2).add(t); sun.target.position.copy(t); sun.castShadow = true;
  Object.assign(sun.shadow, { radius: 3.5, blurSamples: 16, bias: -0.0006, normalBias: 0.012 * size / 6 }); sun.shadow.mapSize.set(shadow, shadow); const c = sun.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = size * 0.2; c.far = size * 5;
  scene.add(sun, sun.target); return sun;
}

// how the light becomes colours on the screen: one setting for the whole app
export function film(renderer) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; return renderer; }
