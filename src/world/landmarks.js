// The landmark of every city, about 1 unit wide, standing on y = 0. Proportions follow the real buildings.
import { Kit, MAT as m, archPath, polygon, wallShape } from './kit.js';
const { PI, sin, cos, sqrt } = Math, ring = (n, fn) => { for (let i = 0; i < n; i++) fn(i / n * PI * 2, i); };

const LANDMARKS = {
  // Mazar-e-Quaid, Karachi: white marble, walls that lean inwards, one great dome (43 m high)
  khi: { name: 'Mazar-e-Quaid', make: k => {
    k.box(m.white, 1.0, 0.025, 1.0); k.box(m.marble, 0.84, 0.03, 0.84, 0, 0.025); k.box(m.marble, 0.68, 0.035, 0.68, 0, 0.055);
    for (let i = 0; i < 4; i++) { ring(1, () => k.at(0, 0, 0, () => { for (let s = 0; s < 4; s++) k.box(m.marble, 0.2, 0.014, 0.03, 0, 0.014 * s, 0.52 - s * 0.028 + 0.02); }, i * PI / 2)); }
    const W = 0.46, T = 0.385, H = 0.36, lean = Math.atan((W - T) / 2 / H);
    for (let i = 0; i < 4; i++) k.at(0, 0.09, 0, () => k.slab(m.marble, wallShape(W, T, H / cos(lean), [archPath(0.2, 0.285)]), 0.05, 0, 0, W / 2 - 0.05, { rx: -lean }), i * PI / 2);
    k.box(m.darkglass, 0.3, 0.3, 0.3, 0, 0.09); k.box(m.marble, T, 0.03, T, 0, 0.09 + H - 0.005); k.cyl(m.marble, 0.172, 0.172, 0.02, 0, 0.475, 0, 48);
    k.dome(m.marble, 0.168, 0.185, 0, 0.495, 0, { bulge: 0.1, tip: 0.04, sides: 48 });
    for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) k.cypress(x, z, 0.5, m.leaf, 0.025);
  } },
  // Minar-e-Pakistan, Lahore (70 m): a flower at the foot, a ribbed shaft, a small dome
  lhe: { name: 'Minar-e-Pakistan', make: k => {
    const star = (r, q) => { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + PI / 2, s = i % 2 ? q : r; p.push([cos(a) * s, sin(a) * s]); } return polygon(p); };
    k.slab(m.stone, star(0.5, 0.34), 0.035, 0, 0.035, 0, { rx: PI / 2 }); k.slab(m.white, star(0.4, 0.28), 0.03, 0, 0.065, 0, { rx: PI / 2 }); k.cyl(m.marble, 0.2, 0.185, 0.05, 0, 0.065, 0, 10);
    const petal = polygon([[-0.05, 0], [0.05, 0], [0.062, 0.1], [0.05, 0.2], [0.022, 0.28], [0, 0.305], [-0.022, 0.28], [-0.05, 0.2], [-0.062, 0.1]]);
    ring(10, (a, i) => k.at(0, 0.1, 0, () => k.slab(m.marble, petal, 0.016, 0, 0, i % 2 ? 0.1 : 0.125, { rx: i % 2 ? 0.12 : 0.3 }), a));
    k.cyl(m.marble, 0.088, 0.05, 0.78, 0, 0.11, 0, 20); ring(10, a => k.rod(m.white, [cos(a) * 0.088, 0.14, sin(a) * 0.088], [cos(a) * 0.053, 0.88, sin(a) * 0.053], 0.0085, 6));
    for (const [y, r] of [[0.42, 0.1], [0.66, 0.088], [0.88, 0.086]]) { k.cyl(m.marble, r * 0.75, r, 0.022, 0, y, 0, 24); k.cyl(m.steel, r, r, 0.018, 0, y + 0.022, 0, 24); }
    k.cyl(m.darkglass, 0.044, 0.042, 0.06, 0, 0.91, 0, 16); k.cyl(m.marble, 0.062, 0.062, 0.012, 0, 0.965); k.dome(m.marble, 0.048, 0.062, 0, 0.977, 0, { bulge: 0.15, tip: 0.05 });
  } },
  // Faisal Mosque, Islamabad: a concrete tent with eight faces and four pencil minarets (79 m)
  isb: { name: 'Faisal Mosque', make: k => {
    k.box(m.white, 1.0, 0.03, 1.0); k.box(m.marble, 0.78, 0.02, 0.78, 0, 0.03);
    const b = 0.05, c = 0.31, top = [0, 0.47, 0], lo = 0.35, hi = 0.235, f = [], g = [], C = [[-c, b, c], [c, b, c], [c, b, -c], [-c, b, -c]], Mi = [[0, hi, lo], [lo, hi, 0], [0, hi, -lo], [-lo, hi, 0]];
    for (let i = 0; i < 4; i++) { const A = C[i], B = C[(i + 1) % 4], E = Mi[i]; f.push([A, E, top], [E, B, top]); const q = 0.9, In = [E[0] * q, E[1] - 0.012, E[2] * q], Ai = [A[0] * 0.93, b, A[2] * 0.93], Bi = [B[0] * 0.93, b, B[2] * 0.93]; g.push([Ai, Bi, In]); f.push([E, A, Ai, In], [B, E, In, Bi]); }
    k.faces(m.marble, f); k.faces(m.darkglass, g); for (const A of C) k.rod(m.marble, A, top, 0.012, 6); for (const E of Mi) k.rod(m.marble, E, top, 0.007, 6);
    k.rod(m.gold, top, [0, 0.54, 0], 0.005); k.ball(m.gold, 0.013, 0, 0.53, 0, 1);
    for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) { k.box(m.marble, 0.042, 0.62, 0.042, x, 0.03, z); k.box(m.steel, 0.05, 0.02, 0.05, x, 0.56, z); k.taper(m.marble, 0.042, 0.004, 0.2, x, 0.65, z); k.rod(m.gold, [x, 0.84, z], [x, 0.89, z], 0.004); }
  } },
  // Bab-e-Khyber, near Peshawar: two round forts and an arch over the road to the pass
  pew: { name: 'Bab-e-Khyber', make: k => {
    const tower = x => { k.cyl(m.sand, 0.15, 0.125, 0.4, x, 0, 0, 24); k.cyl(m.mud, 0.142, 0.142, 0.03, x, 0.3, 0, 24); ring(12, a => k.box(m.sand, 0.036, 0.05, 0.03, x + cos(a) * 0.118, 0.4, sin(a) * 0.118, { ry: -a + PI / 2 })); ring(6, a => k.box(m.dark, 0.018, 0.05, 0.02, x + cos(a) * 0.133, 0.16, sin(a) * 0.133, { ry: -a + PI / 2 })); };
    k.box(m.road, 0.24, 0.012, 1.0); tower(-0.3); tower(0.3);
    k.slab(m.sand, wallShape(0.4, 0.4, 0.42, [archPath(0.22, 0.31)]), 0.13, 0, 0, -0.065); k.box(m.mud, 0.42, 0.025, 0.16, 0, 0.42); for (let i = -3; i <= 3; i++) k.box(m.sand, 0.036, 0.04, 0.15, i * 0.058, 0.445);
    k.box(m.mud, 0.1, 0.24, 0.12, -0.46, 0, 0.0); k.box(m.mud, 0.1, 0.24, 0.12, 0.46, 0, 0.0);
  } },
  // The Quaid-e-Azam Residency in Ziarat, the best-known building near Quetta
  uet: { name: 'Quaid-e-Azam Residency, Ziarat', make: k => {
    k.box(m.stone, 0.92, 0.04, 0.6); k.box(m.white, 0.62, 0.36, 0.34, 0, 0.04); k.box(m.greenwood, 0.86, 0.02, 0.54, 0, 0.2); k.box(m.wood, 0.84, 0.014, 0.52, 0, 0.04);
    for (let y = 0; y < 2; y++) { for (let i = 0; i < 9; i++) for (const z of [-0.255, 0.255]) k.box(m.greenwood, 0.013, 0.16, 0.013, -0.416 + i * 0.104, 0.05 + y * 0.17, z); for (let i = 1; i < 5; i++) for (const x of [-0.416, 0.416]) k.box(m.greenwood, 0.013, 0.16, 0.013, x, 0.05 + y * 0.17, -0.255 + i * 0.102); for (const z of [-0.255, 0.255]) k.box(m.greenwood, 0.83, 0.012, 0.01, 0, 0.1 + y * 0.17, z); for (let i = 0; i < 5; i++) for (const z of [-0.172, 0.172]) k.box(m.dark, 0.05, 0.09, 0.01, -0.24 + i * 0.12, 0.08 + y * 0.17, z); }
    const y = 0.385, e = [[-0.46, y, 0.3], [0.46, y, 0.3], [0.46, y, -0.3], [-0.46, y, -0.3]], r = [[-0.2, 0.54, 0], [0.2, 0.54, 0]]; k.faces(m.greenwood, [[e[0], e[1], r[1], r[0]], [e[1], e[2], r[1]], [e[2], e[3], r[0], r[1]], [e[3], e[0], r[0]], [e[3], e[2], e[1], e[0]]]);
    for (const [x, z] of [[-0.47, 0.42], [0.5, 0.4], [0.48, -0.4], [-0.5, -0.36], [0.1, -0.44]]) k.cypress(x, z, 0.9);
  } },
  // Shah Rukn-e-Alam's tomb, Multan: brick with blue tiles, an octagon on an octagon, a white dome
  mul: { name: 'Tomb of Shah Rukn-e-Alam', make: k => {
    k.box(m.stone, 0.96, 0.03, 0.96); k.taper(m.brick, 0.6, 0.54, 0.3, 0, 0.03, 0, 8); k.taper(m.tile, 0.552, 0.552, 0.02, 0, 0.27, 0, 8); k.taper(m.tile, 0.588, 0.586, 0.014, 0, 0.12, 0, 8);
    ring(8, (a, i) => { const q = PI / 8, r = 0.318; k.cyl(m.brick, 0.048, 0.032, 0.38, cos(a + q) * r, 0.03, sin(a + q) * r, 14); k.dome(m.marble, 0.03, 0.04, cos(a + q) * r, 0.41, sin(a + q) * r, { sides: 14 }); k.at(0, 0.03, 0, () => { k.slab(m.dark, (s => { s.holes = []; return s; })(wallShape(0.09, 0.09, 0.16)), 0.006, 0, 0, 0.288, { rx: -0.1 }); }, a); });
    k.taper(m.brick, 0.42, 0.4, 0.15, 0, 0.33, 0, 8); k.taper(m.tile, 0.412, 0.412, 0.016, 0, 0.45, 0, 8); ring(8, a => k.at(0, 0.355, 0, () => k.box(m.dark, 0.05, 0.07, 0.008, 0, 0, 0.206), a)); k.cyl(m.marble, 0.19, 0.19, 0.012, 0, 0.48); k.dome(m.marble, 0.186, 0.185, 0, 0.49, 0, { tip: 0.045, sides: 48 });
  } },
  // The Clock Tower, Faisalabad: red sandstone in the middle of eight bazaars
  fsd: { name: 'Clock Tower', make: k => {
    k.cyl(m.kerb, 0.46, 0.46, 0.02, 0, 0, 0, 40); ring(8, a => k.box(m.road, 0.12, 0.008, 0.2, sin(a) * 0.44, 0, cos(a) * 0.44, { ry: a })); k.box(m.redstone, 0.34, 0.05, 0.34, 0, 0.02);
    for (let i = 0; i < 4; i++) k.at(0, 0.07, 0, () => { k.slab(m.redstone, wallShape(0.26, 0.26, 0.24, [archPath(0.12, 0.19)]), 0.05, 0, 0, 0.08); k.box(m.sand, 0.28, 0.014, 0.02, 0, 0.24, 0.13); k.slab(m.redstone, wallShape(0.22, 0.21, 0.24, [archPath(0.07, 0.13, -0.05, 0.04), archPath(0.07, 0.13, 0.05, 0.04)]), 0.03, 0, 0.25, 0.078); k.box(m.sand, 0.23, 0.014, 0.02, 0, 0.49, 0.105); k.add(m.marble, circle(0.062, 0.008), 0, 0.6, 0.1, { rx: PI / 2 }); k.box(m.black, 0.006, 0.045, 0.004, 0, 0.6, 0.106); k.box(m.black, 0.032, 0.006, 0.004, 0.014, 0.598, 0.106); }, i * PI / 2);
    k.box(m.darkglass, 0.16, 0.46, 0.16, 0, 0.07); k.box(m.redstone, 0.19, 0.18, 0.19, 0, 0.5); k.box(m.sand, 0.23, 0.018, 0.23, 0, 0.68); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.cyl(m.redstone, 0.014, 0.014, 0.07, x * 0.085, 0.7, z * 0.085, 8); k.dome(m.redstone, 0.022, 0.026, x * 0.085, 0.77, z * 0.085, { sides: 10 }); } k.cyl(m.redstone, 0.06, 0.06, 0.07, 0, 0.7); k.dome(m.redstone, 0.072, 0.08, 0, 0.77, 0, { bulge: 0.12, tip: 0.05 });
  } },
  // Ayub Bridge over the Indus at Sukkur: an arch that carries the railway on wires
  suk: { name: 'Ayub Bridge over the Indus', make: k => {
    k.box(m.water, 0.74, 0.012, 1.0); k.box(m.grass, 0.14, 0.02, 1.0, -0.43); k.box(m.grass, 0.14, 0.02, 1.0, 0.43); k.box(m.stone, 0.06, 0.13, 0.2, -0.37); k.box(m.stone, 0.06, 0.13, 0.2, 0.37);
    k.box(m.steel, 1.0, 0.014, 0.12, 0, 0.13); k.box(m.dark, 1.0, 0.008, 0.05, 0, 0.144); const arch = t => { const x = -0.36 + 0.72 * t; return [x, 0.1 + 0.34 * (1 - (x / 0.36) ** 2)]; };
    for (const z of [-0.07, 0.07]) { for (const dy of [0, 0.035]) k.tube(m.steel, Array.from({ length: 13 }, (_, i) => { const [x, y] = arch(i / 12); return [x, y + dy, z * 0.9]; }), 0.0085, 6, 40); for (let i = 1; i < 16; i++) { const [x, y] = arch(i / 16); if (y > 0.15) k.rod(m.steel, [x, 0.14, z], [x, y, z * 0.9], 0.0028, 5); k.rod(m.steel, [x, y, z * 0.9], [x, y + 0.035, z * 0.9], 0.004, 5); } }
    for (let i = 3; i < 14; i += 2) { const [x, y] = arch(i / 16); k.rod(m.steel, [x, y + 0.03, -0.063], [x, y + 0.03, 0.063], 0.0045, 5); }
  } },
  // The wind catchers of old Hyderabad: chimneys that bring the sea breeze down into the houses
  hyd: { name: 'Wind catchers of old Hyderabad', make: k => {
    for (const [x, z, w, d, h, t] of [[-0.3, 0.2, 0.28, 0.3, 0.24, 0.17], [0.03, 0.22, 0.28, 0.26, 0.32, 0.16], [0.34, 0.2, 0.24, 0.3, 0.2, 0.2], [-0.28, -0.18, 0.3, 0.28, 0.34, 0.15], [0.07, -0.2, 0.3, 0.3, 0.22, 0.22], [0.37, -0.18, 0.22, 0.28, 0.3, 0.15]]) {
      k.box(m.mud, w, h, d, x, 0, z); k.box(m.sand, w + 0.015, 0.016, d + 0.015, x, h - 0.004, z); for (let i = -1; i <= 1; i++) { k.box(m.dark, 0.034, 0.06, 0.01, x + i * w * 0.3, h * 0.55, z + d / 2); } k.box(m.wood, 0.05, 0.09, 0.012, x, 0, z + d / 2);
      const X = x - w * 0.16, Z = z - d * 0.16, a = 0.1; k.box(m.sand, a, t, a, X, h, Z); k.faces(m.mud, [[[X - a / 2, h + t, Z - a / 2], [X - a / 2, h + t, Z + a / 2], [X + a / 2, h + t + 0.09, Z + a / 2], [X + a / 2, h + t + 0.09, Z - a / 2]], [[X + a / 2, h + t, Z - a / 2], [X + a / 2, h + t + 0.09, Z - a / 2], [X + a / 2, h + t + 0.09, Z + a / 2], [X + a / 2, h + t, Z + a / 2]].reverse(), [[X - a / 2, h + t, Z - a / 2], [X + a / 2, h + t + 0.09, Z - a / 2], [X + a / 2, h + t, Z - a / 2]], [[X - a / 2, h + t, Z + a / 2], [X + a / 2, h + t, Z + a / 2], [X + a / 2, h + t + 0.09, Z + a / 2]]]); k.box(m.dark, 0.012, t * 0.5, a * 0.7, X - a / 2, h + t * 0.45, Z);
    }
  } },
  // The deep-sea port of Gwadar
  gwd: { name: 'Gwadar Port', make: k => {
    k.box(m.water, 1.0, 0.012, 0.36, 0, 0, 0.32); k.box(m.concrete, 1.0, 0.04, 0.62, 0, 0, -0.19);
    for (const x of [-0.3, 0.02, 0.34]) { for (const [a, b] of [[-0.05, -0.12], [0.05, -0.12], [-0.05, 0.08], [0.05, 0.08]]) k.box(m.crane, 0.014, 0.32, 0.014, x + a, 0.04, b); k.box(m.crane, 0.114, 0.014, 0.014, x, 0.16, -0.12); k.box(m.crane, 0.114, 0.014, 0.014, x, 0.16, 0.08); for (const a of [-0.05, 0.05]) { k.box(m.crane, 0.012, 0.018, 0.74, x + a * 0.5, 0.35, 0.1); k.box(m.crane, 0.012, 0.014, 0.21, x + a, 0.345, -0.02); k.rod(m.crane, [x + a * 0.4, 0.5, 0.06], [x + a * 0.4, 0.365, 0.44], 0.004); k.rod(m.crane, [x + a * 0.4, 0.5, 0.06], [x + a * 0.4, 0.365, -0.24], 0.004); k.rod(m.crane, [x + a, 0.36, 0.08], [x + a * 0.4, 0.5, 0.06], 0.006); } k.box(m.white, 0.04, 0.03, 0.05, x, 0.31, 0.22); }
    const c = [m.red, m.blue, m.steel, m.yellow, m.greenwood, m.white]; let n = 0; for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) for (let h = 0; h < 1 + ((i * 7 + j * 3) % 3); h++) k.box(c[(n++ * 5 + i) % 6], 0.088, 0.04, 0.036, -0.42 + i * 0.104, 0.04 + h * 0.041, -0.44 + j * 0.06);
    k.slab(m.blue, polygon([[-0.4, 0], [0.34, 0], [0.43, 0.07], [-0.42, 0.07]]), 0.15, 0, 0.005, 0.24); for (let i = 0; i < 6; i++) k.box(c[(i * 2 + 1) % 6], 0.086, 0.05 + (i % 3) * 0.03, 0.11, -0.2 + i * 0.094, 0.075, 0.315); k.box(m.white, 0.07, 0.12, 0.12, -0.33, 0.075, 0.315);
  } },
  // Rakaposhi and a hanging bridge, near Gilgit
  gil: { name: 'Rakaposhi and the hanging bridge', make: k => {
    const peak = (x, z, r, h, seed) => { const N = 14, L = 6, P = []; for (let i = 0; i <= L; i++) { const row = [], t = i / L; for (let j = 0; j < N; j++) { const a = j / N * PI * 2, n = sin(a * 3 + seed) * 0.16 + sin(a * 5 + seed * 2.3) * 0.1 + sin(a * 2 + i * 1.7 + seed) * 0.07; const q = r * (1 - t) ** 1.15 * (1 + n); row.push([x + cos(a) * q, h * t, z + sin(a) * q]); } P.push(row); } const rock = [], snow = []; for (let i = 0; i < L; i++) for (let j = 0; j < N; j++) { const q = (j + 1) % N, f = [P[i][j], P[i + 1][j], P[i + 1][q], P[i][q]]; (i + (j % 2) * 0.8 >= 2.6 ? snow : rock).push(f); } k.faces(m.rock, rock); k.faces(m.snow, snow); };
    peak(-0.12, -0.24, 0.34, 0.66, 1); peak(0.26, -0.28, 0.24, 0.42, 2.4); peak(-0.36, -0.2, 0.18, 0.3, 4); k.box(m.water, 0.2, 0.012, 1.0 - 0.36, 0.04, 0, 0.18);
    for (const x of [-0.16, 0.24]) for (const z of [0.2, 0.28]) k.box(m.wood, 0.02, 0.2, 0.02, x, 0, z); for (const z of [0.2, 0.28]) { k.tube(m.dark, [[-0.4, 0.02, z], [-0.16, 0.2, z], [-0.06, 0.12, z], [0.04, 0.095, z], [0.14, 0.12, z], [0.24, 0.2, z], [0.46, 0.02, z]], 0.004, 5, 60); for (let i = -4; i <= 4; i++) k.rod(m.dark, [0.04 + i * 0.042, 0.06, z], [0.04 + i * 0.042, 0.095 + (i / 4.8) ** 2 * 0.1, z], 0.002, 4); } k.box(m.wood, 0.44, 0.008, 0.08, 0.04, 0.055, 0.24);
    for (const [x, z] of [[-0.3, 0.1], [-0.4, 0.36], [0.4, 0.12], [0.42, 0.4], [-0.24, 0.42]]) k.cypress(x, z, 0.6);
  } },
  // The Red Fort (Chak Fort), Muzaffarabad, 1646: the river Neelum runs round three sides of it
  muz: { name: 'Red Fort on the river Neelum', make: k => {
    const flat = (mat, p, top, t) => k.slab(mat, polygon(p), t, 0, top, 0, { rx: PI / 2 }), C = [[-0.29, -0.34], [0.29, -0.34], [0.33, 0.02], [0.15, 0.27], [-0.15, 0.27], [-0.33, 0.02]], out = q => C.map(([x, z]) => [x * q, (z + 0.02) * q - 0.02]);
    flat(m.water, [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.36], [0.36, 0.5], [-0.36, 0.5], [-0.5, 0.36]], 0.014, 0.014); flat(m.grass, [[-0.5, -0.5], [0.5, -0.5], [0.47, -0.38], [0.41, -0.28], [0.43, 0.04], [0.23, 0.36], [0, 0.4], [-0.23, 0.36], [-0.43, 0.04], [-0.41, -0.28], [-0.47, -0.38]], 0.034, 0.034); flat(m.stone, out(1.14), 0.085, 0.06); flat(m.sand, out(0.96), 0.092, 0.02);
    C.forEach(([x, z], i) => { const [u, w] = C[(i + 1) % 6], L = Math.hypot(u - x, w - z), gate = i === 3; // a wall from every corner to the next one, with small stones on top to hide behind
      k.at((x + u) / 2, 0.08, (z + w) / 2, () => { k.slab(m.redstone, wallShape(L, L, 0.17, gate ? [archPath(0.075, 0.115)] : []), 0.036, 0, 0, -0.018); k.box(m.sand, L, 0.012, 0.044, 0, 0.125); if (gate) { k.box(m.dark, 0.075, 0.1, 0.01, 0, 0, 0); for (const s of [-1, 1]) k.box(m.redstone, 0.03, 0.21, 0.06, s * 0.058, 0, 0); } for (let j = 0, n = Math.round(L / 0.036); j < n; j++) k.box(m.redstone, 0.02, 0.026, 0.03, (j - (n - 1) / 2) * L / n, 0.17); }, Math.atan2(-(w - z), u - x));
      k.cyl(m.redstone, 0.074, 0.06, 0.225, x, 0.06, z, 20); k.cyl(m.sand, 0.066, 0.066, 0.014, x, 0.215, z, 20); ring(9, a => k.box(m.redstone, 0.024, 0.032, 0.018, x + cos(a) * 0.054, 0.283, z + sin(a) * 0.054, { ry: -a + PI / 2 })); });
    for (const [x, z, w, d, h] of [[-0.16, -0.23, 0.2, 0.13, 0.15], [0.14, -0.24, 0.24, 0.12, 0.11], [0.2, -0.02, 0.12, 0.2, 0.1]]) { k.box(m.sand, w, h, d, x, 0.09, z); k.box(m.white, w + 0.012, 0.01, d + 0.012, x, 0.09 + h, z); for (let i = -1; i <= 1; i++) k.box(m.dark, 0.026, 0.05, 0.008, x + i * w * 0.3, 0.1, z + d / 2); } k.tree(-0.14, 0.02, 0.8, m.leaf, 0.09);
    for (let i = 0; i < 5; i++) k.box(m.stone, 0.12, 0.016, 0.026, 0, 0.066 - i * 0.013, 0.315 + i * 0.024); for (const [x, z, s] of [[-0.43, -0.42, 0.95], [-0.36, -0.45, 0.75], [0.44, -0.43, 0.9], [0.37, -0.46, 0.7], [0.0, -0.45, 0.8], [-0.12, -0.46, 0.65]]) k.cypress(x, z, s, m.juniper, 0.03);
  } },
  // A village near Kharan, with the only thing that connects it: a dish
  khr: { name: 'A village near Kharan', make: k => {
    for (const [x, z, w, d, h] of [[-0.3, -0.2, 0.28, 0.22, 0.13], [0.02, -0.3, 0.24, 0.2, 0.11], [-0.34, 0.16, 0.22, 0.24, 0.12], [0.36, -0.24, 0.2, 0.22, 0.12]]) { k.box(m.mud, w, h, d, x, 0, z); k.box(m.sand, w + 0.012, 0.012, d + 0.012, x, h, z); k.box(m.wood, 0.045, 0.085, 0.01, x - 0.03, 0, z + d / 2); k.box(m.dark, 0.035, 0.035, 0.01, x + w * 0.26, h * 0.5, z + d / 2); for (let i = -1; i <= 1; i++) k.box(m.wood, 0.01, 0.01, d + 0.05, x + i * w * 0.3, h - 0.025, z); }
    k.box(m.mud, 0.34, 0.045, 0.012, 0.0, 0, 0.4); k.box(m.mud, 0.012, 0.045, 0.3, 0.17, 0, 0.26); dish(k, 0.16, 0.0, 0.04, 0.23); k.tree(-0.1, 0.0, 0.8); k.tree(0.4, 0.3, 0.7);
  } }
};
import { CylinderGeometry } from 'three';
function circle(r, t) { return new CylinderGeometry(r, r, t, 32); }

// a satellite dish that looks up at PakSat (from Pakistan: to the south-west, about 45° high)
export function dish(k, x, y, z, r = 0.2, turn = -0.75) {
  k.cyl(m.concrete, r * 0.35, r * 0.35, 0.02, x, y, z, 16); k.cyl(m.steel, r * 0.09, r * 0.07, r * 0.85, x, y, z, 10);
  k.at(x, y + r * 0.95, z, () => { const N = 24, P = [], rim = []; for (let i = 0; i <= 8; i++) { const q = i / 8 * r; P.push([q, q * q / r * 0.42]); } const s = 0.78, c = cos(s), n = sin(s); // tilt by hand, because at() only turns round y
    const R = p => [p[0], p[1] * c - p[2] * n, p[1] * n + p[2] * c]; const F = [], B = []; for (let i = 0; i < 8; i++) for (let j = 0; j < N; j++) { const a = j / N * PI * 2, b = (j + 1) / N * PI * 2, g = (q, t) => R([cos(t) * P[q][0], P[q][1], sin(t) * P[q][0]]); F.push([g(i, a), g(i, b), g(i + 1, b), g(i + 1, a)]); B.push([g(i + 1, a), g(i + 1, b), g(i, b), g(i, a)]); }
    k.faces(m.marble, F); k.faces(m.white, B); const f = R([0, r * 0.62, 0]); for (const a of [0, 2.1, 4.2]) k.rod(m.steel, R([cos(a) * r * 0.95, r * 0.38, sin(a) * r * 0.95]), f, r * 0.018, 5); k.ball(m.dark, r * 0.07, ...f, 1); }, turn);
  return k;
}
export { LANDMARKS };
export function landmark(id) { const L = LANDMARKS[id]; if (!L) return null; const k = new Kit(); L.make(k); return k.build(); }
