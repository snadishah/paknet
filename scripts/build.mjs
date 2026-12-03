// Builds the site into dist/: index.html, app.js, app.css. Everything is inside these three files
// (pictures and fonts too), so the site opens with a double click and needs no internet.
//   npm run build   once            npm run dev   again after every save, on http://localhost:5173
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, rmSync, statSync } from 'node:fs';

const watch = process.argv.includes('--watch'); rmSync('dist', { recursive: true, force: true }); mkdirSync('dist', { recursive: true });
const page = { name: 'page', setup(b) { b.onEnd(r => { if (r.errors.length) return; copyFileSync('src/app/index.html', 'dist/index.html'); const mb = ['index.html', 'app.js', 'app.css'].reduce((n, f) => n + statSync('dist/' + f).size, 0) / 1e6; console.log(`dist/ is ready (${mb.toFixed(1)} MB)`); }); } };
const opts = { entryPoints: { app: 'src/app/main.js' }, outdir: 'dist', bundle: true, format: 'iife', target: 'es2022', minify: !watch, loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl', '.json': 'json' }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning', plugins: [page] };
if (watch) { const c = await esbuild.context(opts); await c.watch(); const { serve } = await import('./serve.mjs'); await serve(5173); } else await esbuild.build(opts);
