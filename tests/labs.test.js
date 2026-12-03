// Every scenario is played from beginning to end without a screen: each step must really happen on the network.
import { describe, it, expect } from 'vitest';
import { LABS } from '../src/labs/index.js';
import { Context } from '../src/labs/context.js';
import { buildPakistan } from '../src/net/pakistan.js';
import { Capture } from '../src/net/pcap.js';
import { ipStr } from '../src/net/addr.js';
import { consoleFor } from '../src/net/cli.js';

const quiet = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : quiet()), apply: () => quiet(), set: () => true });
export function play(lab, log = () => {}) {
  const consoles = {}, net = lab.net ? lab.net() : buildPakistan(lab.options), app = { net, player: { job: () => ({ done() {} }), fresh() {}, fixed: null }, stage: { ...{ view: null, at: null }, say() {}, hush() {}, mark() {}, show: () => Promise.resolve() }, opened: [], whereText: () => '', nameOfIp: a => Object.values(net.dev).find(d => d.ports.some(p => p.ip === a))?.name || ipStr(a), hostOfIp: a => Object.values(net.dev).find(d => d.card && d.card.ip === a), hostOfMac: m => Object.values(net.dev).find(d => d.ports.some(p => p.mac === m))?.name || '' };
  app.captureAt = id => { const d = net.dev[id]; if (!d) throw new Error('no machine ' + id); if (app.capture?.port.device === d) return; app.capture?.stop(); app.capture = new Capture(net.sim, d.card || d.ports[0], { limit: 50000 }); app.capture.device = d; }; app.captureAt(net.dev.pc1 ? 'pc1' : Object.keys(net.dev)[0]);
  app.panel = { open: (kind, data) => { app.opened.push([kind, data]); if (kind === 'packet' && !data.frame) throw new Error('no such packet'); if (kind === 'console') { const c = (consoles[data.id] ||= consoleFor(net, net.dev[data.id])); return { run: t => { let out = ''; c.run(t, q => { out += q + '\n'; }, () => {}); if (/% |\^/.test(out)) throw new Error(`the console did not understand: ${t}\n${out}`); } }; } if (kind === 'table' && data.custom) data.custom.rows(); if (kind === 'bars') data.rows(); if (kind === 'graph') data.lines.forEach(l => l.points()); return quiet(); }, close() {} };
  const labs = { paint() {}, on: lab }, x = new Context(app, labs); x.instant = true; const out = [];
  lab.steps.forEach((st, i) => { x.t0 = net.sim.now; x.until = null; st.do?.(x); const until = x.until || st.until; let ok = true; if (until) ok = net.sim.runTill(() => until(x), st.limit || 120000); st.after?.(x); const text = typeof st.say === 'function' ? st.say(x) : st.say; out.push({ i, ok, text, ms: net.sim.now - x.t0 }); log(`  ${i + 1}. ${ok ? '' : '!! NEVER HAPPENED '}${text}  [${Math.round(net.sim.now - x.t0)} ms]`); });
  return out;
}
describe('every scenario really happens', () => {
  for (const lab of LABS) it(`${lab.ch}. ${lab.title}`, () => {
    const out = play(lab); expect(lab.steps.length).toBeGreaterThanOrEqual(3); expect(lab.steps.length).toBeLessThanOrEqual(6); expect(lab.book).toBeTruthy();
    for (const s of out) { expect(!!s.ok, `step ${s.i + 1}: ${s.text}`).toBe(true); expect(s.text, 'no holes in the text').not.toMatch(/undefined|NaN|null|…\*\*/); const words = s.text.replace(/\*\*/g, '').split(/\s+/).length; expect(words, s.text).toBeLessThanOrEqual(34); }
  }, 30000);
});
