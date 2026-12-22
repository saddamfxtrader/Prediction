/*
 * Does a filter say anything the main number does not? (data/plan-step2.json "new information"): node …/info.mjs M5 [depths]
 * The true trend's mean in every cell of (number × filter), learned on Train, against Validation: how much of the true
 * trend it explains (R², %), with the filter and without. Up and down are folded together.
 */
import { bench, keep, job, SIZE } from '../lib/research.js';
import * as E from '../lib/evidence.js';
import * as F from '../lib/filters.js';
import { load } from '../lib/candles.js';
import { atrRef } from '../lib/truth.js';
const { tf, ds } = job(), S = bench(tf), { T, k } = S, [[a, b]] = S.P.train, [[c, e]] = [S.P.all[1]];
export const NOW = { micro: { n: 4, on: 0.6, off: 0.2 }, middle: { n: 13, on: 0.6, off: 0 }, main: { n: 55, on: 0.6, off: 0 } };
const st = F.structures(k, S.ref), rg = F.ranges(k), up = {};
const other = (id, o) => { const r = atrRef(o); up[id] = { k: o, T: E.tools(o, r), st: F.structures(o, r) }; };
if (tf === 'M1') { other('M5', load('M5')); other('M15', load('M15')); }
if (tf === 'M5') { other('M15', load('M15')); other('H1', F.joined(load('M15'), 3_600_000)); other('M1', load('M1')); }
if (tf === 'M15') { other('H1', F.joined(k, 3_600_000)); other('M5', load('M5')); }
const edges = (v, q, abs = false) => { const x = []; for (let i = a; i < b; i += 7) x.push(abs ? Math.abs(v[i]) : v[i]); x.sort((p, r) => p - r); return [...new Set(Array.from({ length: q - 1 }, (_, j) => x[Math.floor(((j + 1) * x.length) / q)]))]; };
const bin = (E_, x) => { let j = 0; while (j < E_.length && x > E_[j]) j++; return j; };
/** R² on Validation (and Train) of the cell means. */
function explain(v, truth, f, signed, L) {
  const ev = edges(v, 16, true), sgn = (i) => (v[i] < 0 ? -1 : 1), g = f && (signed ? (i) => sgn(i) * f[i] : (i) => f[i]);
  let ef = null; if (f) { const x = []; for (let i = a; i < b; i += 7) x.push(g(i)); x.sort((p, r) => p - r); ef = [...new Set(Array.from({ length: 9 }, (_, j) => x[Math.floor(((j + 1) * x.length) / 10)]))]; }
  const w = 11, sum = new Float64Array(16 * w), num = new Float64Array(16 * w), s1 = new Float64Array(16), n1 = new Float64Array(16), cell = (i) => bin(ev, Math.abs(v[i])) * w + (f ? bin(ef, g(i)) : 0);
  for (let i = a; i < b; i++) { const q = cell(i), t = sgn(i) * truth[i]; sum[q] += t; num[q]++; s1[(q / w) | 0] += t; n1[(q / w) | 0]++; }
  const hold = 10 * L, m = sum.map((x, q) => { const p = (q / w) | 0; return (x + hold * (s1[p] / (n1[p] || 1))) / (num[q] + hold); });
  let xx = 0, yy = 0, xy = 0, X = 0, Y = 0, n = 0;
  for (let i = c; i < e; i++) { const x = sgn(i) * m[cell(i)], y = truth[i]; xx += x * x; yy += y * y; xy += x * y; X += x; Y += y; n++; }
  return (100 * (xy - (X * Y) / n) ** 2) / ((xx - (X * X) / n) * (yy - (Y * Y) / n));
}
const corr = (x, y) => { let xx = 0, yy = 0, xy = 0; for (let i = a; i < b; i += 3) { xx += x[i] * x[i]; yy += y[i] * y[i]; xy += x[i] * y[i]; } return xy / Math.sqrt(xx * yy || 1); };
const ago = (v, m) => { const o = new Float64Array(v.length); for (let i = m; i < v.length; i++) o[i] = v[i] - v[i - m]; return o; };
for (const d of ds) {
  const L = SIZE[d], n = NOW[d].n, v = S.unit((t) => E.ema(t, n)), r = (x) => Math.max(3, Math.round(L * x)), ema = (t, x) => E.ema(t, x), list = [];
  const add = (layer, id, f, signed) => list.push([layer, id, f, signed]);
  // for comparison: only another length of the same thing
  for (const x of [0.25, 1, 2, 4]) add('same', `EMA slope ${r(x)}`, ema(T, r(x)), true);
  // 3. sideways
  for (const x of [0.5, 1, 2]) { add('3', `Efficiency Ratio ${r(x)}`, E.er(T, r(x)), false); add('3', `Choppiness ${r(x)}`, F.choppiness(T, r(x)), false); }
  add('3', 'Variance Ratio', F.varianceRatio(T, Math.max(30, 2 * L), Math.max(2, Math.round(L / 5))), false);
  for (const x of [0.5, 1]) add('3', `ATR contraction ${r(x)}`, F.contraction(T, r(x)), false);
  add('3', 'range.js (a range ends here)', rg, false);
  // 4. quality
  add('4', `ADX direction (DI, Wilder) ${r(0.5)}`, E.diSmooth(T, r(0.5)), true); add('4', `ADX direction (DI, Wilder) ${r(1)}`, E.diSmooth(T, r(1)), true);
  { const x = E.diSmooth(T, r(0.7)), w = Float64Array.from(x, Math.abs); add('4', 'ADX strength', w, false); add('4', 'ADX rising or falling', ago(w, r(0.25)), false); }
  { const q = E.regression(T, r(1)); add('4', `regression slope ${r(1)}`, q.slope, true); add('4', `R² ${r(1)}`, q.r2, false); }
  add('4', `KAMA slope ${r(1)}`, E.kama(T, r(1)), true); add('4', 'the number’s own change', ago(v, r(0.2)), true);
  { const { hi, lo } = F.extremes(k, r(1)); add('4', `place in the last ${r(1)} candles (Donchian)`, Float64Array.from(k.c, (x, i) => (2 * x - hi[i] - lo[i]) / (hi[i] - lo[i] || 1)), true); }
  // 5. structure
  for (const [w, s] of Object.entries(st)) { add('5', `${w} direction`, s.dir, true); add('5', `${w} direction, BOS or only CHoCH`, s.dir.map((x, i) => x * (1 + s.bos[i])), true); add('5', `${w} way to the next CHoCH`, s.dir.map((x, i) => x * s.room[i]), true); add('5', `${w} whipsaw (run ≥ 2)`, s.run.map((x) => (x >= 2 ? 1 : 0)), false); }
  add('5', 'I and E together', st.I.dir.map((x, i) => x + 3 * st.E.dir[i]), true);
  // 6. other timeframes
  for (const [id, o] of Object.entries(up)) {
    for (const len of [4, 13, 55]) add('6', `${id} EMA slope ${len}`, F.across(k, o.k, ema(o.T, len)), true);
    add('6', `${id} E direction`, F.across(k, o.k, o.st.E.dir), true); add('6', `${id} I direction`, F.across(k, o.k, o.st.I.dir), true);
  }
  const base = [explain(v, S.truth[d], null, false, L), explain(v, S.truthB[d], null, false, L)];
  keep('info', tf, d, { base, rows: list.map(([layer, id, f, signed]) => ({ layer, id, gain: +(explain(v, S.truth[d], f, signed, L) - base[0]).toFixed(2), second: +(explain(v, S.truthB[d], f, signed, L) - base[1]).toFixed(2), corr: +corr(signed ? v : Float64Array.from(v, Math.abs), f).toFixed(2) })) });
}
console.log(tf, ds.join(), 'done');
