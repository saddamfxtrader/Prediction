/*
 * The moments of the CONFIRMED pictures, and a check that lib/confirmed.js (on the app's own 999 candles and engine) says what the research (tools/confirm.mjs) measured.
 *   node …/confirm-moments.mjs → prints, data/confirmed-moments.json (December 2026, candles already seen: pictures only, nothing is measured on them)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, MS, TFS, load, objects, rng } from '../lib/candles.js';
import { atrRef } from '../lib/truth.js';
import { swings } from './confirm.mjs';
import { confirm, grade, SWING, LENGTH, BACK, YOUNG } from '../lib/confirmed.js';
import { trendHistory } from '../../../src/analyzers/trend.js';
import { makeSim } from '../../trendlines/lib/sim.js';
const NEXT = { M1: 'M5', M5: 'M15' }, st = (tf) => { const z = fs.readFileSync(path.join(ROOT, `.data/state-${tf}.i8`)); return new Int8Array(z.buffer, z.byteOffset, z.length); };
const K = Object.fromEntries(TFS.map((t) => [t, load(t)])), X = Object.fromEntries(TFS.map((t) => [t, st(t)])), r = rng(11), same = {};
for (const tf of TFS) {
  const k = K[tf], ref = atrRef(k), S = Object.fromEntries(['micro', 'middle', 'main'].map((d) => [d, swings(k, ref, SWING[tf][d])])), o = K[NEXT[tf]], c = { looked: 0, differ: 0, sure: 0 };
  const over = (t) => { if (!o) return 0; let a = 0, b = o.n; while (a < b) { const m = (a + b) >> 1; if (o.t[m] + MS[NEXT[tf]] <= t + MS[tf]) a = m + 1; else b = m; } return a ? X[NEXT[tf]][12 * (a - 1) + 8] : 0; };
  for (let j = 0; j < 60; j++) {
    const e = 5000 + Math.floor(r() * (k.n - 5001)), list = objects(k, e - 998, e + 1), rows = confirm(list, trendHistory(list, tf).rows, tf, over);
    for (let q = rows.length - 60; q < rows.length; q++) { const i = e - (rows.length - 1 - q); ['micro', 'middle', 'main'].forEach((d, z) => {
      const s = X[tf][12 * i + 4 * z], up = z < 2 ? X[tf][12 * i + 4 * z + 4] : over(k.t[i]), w = S[d], sure = Boolean(s && Math.abs(X[tf][12 * i + 4 * z + 1]) === 3 && Math.abs(X[tf][12 * i + 4 * z + 2]) < 6 && w.dir[i] === s && w.back[i] < BACK && w.age[i] <= YOUNG * LENGTH[d] && up !== -s);
      c.looked++; if (sure) c.sure++; if (sure !== rows[q][d].sure) c.differ++; }); }
  }
  same[tf] = c;
}
console.log('lib/confirmed.js against the research:', JSON.stringify(same));
// December: the card and its grade at every M5 close, as the app would have it
const sim = makeSim(JSON.parse(fs.readFileSync(path.join(ROOT, '../doubles/data/candles.json')))), L = sim.C.M5, H15 = trendHistory(sim.C.M15, 'M15').rows;
const by15 = new Map(H15.map((q) => [q.t, q])), last15 = (t) => by15.get(Math.floor((t + MS.M5) / MS.M15) * MS.M15 - MS.M15), all = confirm(L, trendHistory(L, 'M5').rows, 'M5', (t) => last15(t)?.main.side ?? 0);
const day = (t) => new Date(t).toISOString().slice(0, 16), G = all.map((m) => { const q = last15(m.t); return q ? { t: m.t, ...grade({ M5: m, M15: q }), m } : null; });
const from = Date.parse('2026-12-08'), at = (i) => G[i] && G[i].t >= from && i + 2 < G.length, run = (i, f, n) => { for (let j = 0; j < n; j++) if (!G[i - j] || !f(G[i - j])) return false; return true; };
const bag = { bull: [], bear: [], plain: [], wait: [] };
for (let i = 60; i < G.length; i++) if (at(i)) {
  const g = G[i];
  if (g.sure && run(i, (q) => q.sure && q.side === g.side, 3) && !run(i, (q) => q.sure, 8)) bag[g.side > 0 ? 'bull' : 'bear'].push(i);
  if (g.side && !g.sure && run(i, (q) => q.side === g.side && !q.sure, 6)) bag.plain.push(i);
  if (!g.side && run(i, (q) => !q.side, 10) && !g.m.main.side) bag.wait.push(i);
}
const pick = Object.fromEntries(Object.entries(bag).map(([id, L2]) => { const i = L2[Math.floor(r() * L2.length)]; return [id, { t: G[i].t + MS.M5, at: day(G[i].t + MS.M5), of: L2.length }]; }));
const W = G.filter((g) => g && g.t >= from), share = (f) => +((100 * W.filter(f).length) / W.length).toFixed(1);
const out = { rule: 'drawn by lot (seed 11) among the moments that fit: three to seven candles confirmed (bull, bear), a side unconfirmed for six (plain), WAIT for ten with no Main (wait)', same, december: { candles: W.length, confirmed: share((g) => g.sure), side: share((g) => g.side), wait: share((g) => !g.side) }, pick };
fs.writeFileSync(path.join(ROOT, 'data/confirmed-moments.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out.december), JSON.stringify(pick, null, 1));
