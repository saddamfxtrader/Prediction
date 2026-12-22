/* The finished state machine (lib/state.js) measured: how often each phase, what follows, which steps are taken. node …/phases.mjs M5 → data/phases-M5.json; the states kept in .data/state-<tf>.i8 (4 a candle and depth: side, level, phase, fast) for tools/card.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { bench, SIZE, DEPTHS } from '../lib/research.js';
import { chosen } from '../lib/chosen.js';
import { ROOT } from '../lib/candles.js';
import { pct } from '../lib/score.js';
import * as F from '../lib/filters.js';
import { next, PHASES } from '../lib/state.js';
const tf = process.argv[2], S = bench(tf), { k, ref } = S, I = F.structures(k, ref).I.dir, V = Object.fromEntries(DEPTHS.map((d) => [d, chosen(S, d)])), out = { tf }, keep = new Int8Array(12 * k.n);
const p = {}, way = new Int8Array(k.n);
for (let i = 1; i < k.n; i++) {
  const move = [0, 0]; for (let j = 1; j <= 3 && i >= j; j++) { const q = (k.c[i] - k.c[i - j]) / ref[i] || 0; move[0] = Math.max(move[0], q); move[1] = Math.max(move[1], -q); }
  let lower = 0; DEPTHS.forEach((d, j) => { const s = next(p[d] ?? null, { v: V[d].v[i], move, lower, inner: I[i] }, d); p[d] = s; lower = s.side; if (s.side !== V[d].side[i]) throw new Error(`${tf} ${d} ${i}: the side is not step 2's`); const o = 12 * i + 4 * j; keep[o] = s.side; keep[o + 1] = s.level; keep[o + 2] = PHASES.indexOf(s.phase) * (s.phase === 'forming' && s.to < 0 ? -1 : 1); keep[o + 3] = s.fast; if (d === 'middle' && s.way === 'other') way[i] = 1; });
}
fs.writeFileSync(path.join(ROOT, `.data/state-${tf}.i8`), keep);
DEPTHS.forEach((d, j) => {
  const t = S.truth[d], w = Math.max(2, Math.round(SIZE[d] / 6)), W = Math.round(SIZE[d] / 2), at = (i, c) => keep[12 * i + 4 * j + c], o = (out[d] = {});
  for (const part of ['train', 'val']) {
    const [a, b] = S.P[part][0], c = PHASES.map(() => ({ n: 0, ends: 0, right: 0, comes: 0, begins: 0 })), step = {}, lev = { changes: 0, one: 0 }, fast = { n: 0, over: 0, opposite: 0 }, W2 = { other: [0, 0], unsaid: [0, 0] };
    for (let i = a; i < b - W; i++) {
      const ph = at(i, 2), f = Math.abs(ph), s = at(i, 0), q = c[f]; q.n++;
      if (s) { if (t[i] === s) q.right++; for (let x = i + 1; x <= i + w; x++) if (at(x, 0) !== s) { q.ends++; break; } }
      if (f === 1) { const to = ph > 0 ? 1 : -1; for (let x = i + 1; x <= i + w; x++) if (at(x, 0) === to) { q.comes++; break; } }
      const g = Math.abs(at(i - 1, 2)); if (g !== f) { q.begins++; const e = `${PHASES[g]}>${PHASES[f]}`; step[e] = (step[e] ?? 0) + 1; }
      const l0 = at(i - 1, 1), l1 = at(i, 1); if (l0 !== l1) { lev.changes++; if (Math.abs(l0 - l1) === 1) lev.one++; }
      const x = at(i, 3); if (x) { fast.n++; if (t[i] !== -x) fast.over++; if (t[i] === x) fast.opposite++; }
      if (d === 'middle' && f === 7 && g !== 7) { let nx = 0; for (let y = i + 1; y < i + W + 1; y++) if (at(y, 0) === -s) { nx = 1; break; } const z = W2[way[i] ? 'other' : 'unsaid']; z[0] += nx; z[1]++; }
    }
    const n = b - W - a;
    o[part] = { phases: Object.fromEntries(PHASES.map((id, f) => [id, { share: pct(c[f].n, n), per100: +((100 * c[f].begins) / n).toFixed(2), ...(f > 2 ? { endsWithin: pct(c[f].ends, c[f].n), trulyInTrend: pct(c[f].right, c[f].n) } : {}), ...(f === 1 ? { comes: pct(c[f].comes, c[f].n) } : {}) }])), levels: { per100: +((100 * lev.changes) / n).toFixed(1), oneStep: pct(lev.one, lev.changes) }, fast: { per100: +((100 * fast.n) / n).toFixed(2), over: pct(fast.over, fast.n), opposite: pct(fast.opposite, fast.n) }, steps: Object.fromEntries(Object.entries(step).sort((x, y) => y[1] - x[1]).map(([e, m]) => [e, +((100 * m) / n).toFixed(2)])), ...(d === 'middle' ? { way: { other: pct(...W2.other), unsaid: pct(...W2.unsaid) } } : {}) };
  }
});
fs.writeFileSync(path.join(ROOT, `data/phases-${tf}.json`), JSON.stringify(out)); console.log(tf, 'done');
