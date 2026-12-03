// Makes src/data/kashmir.json: the outline of the part of Jammu and Kashmir that is not in Natural Earth's "PAK" shape
// (with the Siachen Glacier), and the Line of Control. Pakistan's official map shows this region as disputed territory.
//   node scripts/fetch-kashmir.mjs     then: python3 scripts/bake-ground.py && python3 scripts/bake-earth.py
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const file = '.cache/natural-earth/disputed.geojson', url = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_disputed_areas.geojson'; // public domain, 0.7 MB
if (!existsSync(file)) { mkdirSync('.cache/natural-earth', { recursive: true }); writeFileSync(file, await (await fetch(url)).text()); }
const all = JSON.parse(readFileSync(file)).features, ring = name => { const g = all.find(f => f.properties.BRK_NAME === name).geometry; return (g.type === 'Polygon' ? g.coordinates : g.coordinates[0])[0]; };
const jk = ring('Jammu and Kashmir'), key = p => p.map(v => v.toFixed(3)).join(), here = new Set([...ring('Azad Kashmir'), ...ring('Gilgit-Baltistan')].map(key)), round = l => l.map(p => p.map(v => Math.round(v * 1000) / 1000));
// the longest run of points that the two sides share is the Line of Control
const n = jk.length - 1, on = i => here.has(key(jk[(i % n + n) % n])); let best = [0, 0];
for (let i = 0; i < n; i++) { if (!on(i) || on(i - 1)) continue; let j = i, gap = 0, last = i; while (j < i + n && gap < 4) { if (on(j)) { last = j; gap = 0; } else gap++; j++; } if (last - i > best[1] - best[0]) best = [i, last]; }
const line = Array.from({ length: best[1] - best[0] + 1 }, (_, k) => jk[(best[0] + k) % n]);
writeFileSync('src/data/kashmir.json', JSON.stringify({ region: [round(jk), round(ring('Siachen Glacier'))], line: round(line) }));
console.log(`region ${jk.length} points; line ${line.length} points, from ${round([line[0], line.at(-1)]).join(' to ')}`);
