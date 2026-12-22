/* Every column of layers 1 – 6 side by side, for Layer 7 (put together): signed ones (+ bullish) and unsigned ones. */
import * as E from './evidence.js';
import * as F from './filters.js';
import { load } from './candles.js';
import { atrRef } from './truth.js';
import { SIZE, kept } from './research.js';

const memo = {};
/** Structure and larger timeframes of one timeframe, once. */
function shared(S) {
  if (memo[S.tf]) return memo[S.tf];
  const { k, tf } = S, st = F.structures(k, S.ref), up = [];
  const other = (o) => up.push({ k: o, T: E.tools(o, atrRef(o)), st: F.structures(o, atrRef(o)) });
  if (tf === 'M1') { other(load('M5')); other(load('M15')); } else if (tf === 'M5') { other(load('M15')); other(F.joined(load('M15'), 3_600_000)); } else { other(F.joined(k, 3_600_000)); other(F.joined(k, 14_400_000)); }
  return (memo[tf] = { st, up, rg: F.ranges(k) });
}
/** A ZigZag seen live: the side of the leg it is in, × how much of the turn (m ATRref) is still missing for the other side (1 … 0). It knows how the yardstick turns, so it is shown apart. */
export function liveZigzag(S, d) {
  const { k, ref } = S, m = S.yard[d].m, v = new Float64Array(k.n); let s = 1, x = k.h[0];
  for (let i = 0; i < k.n; i++) { const g = m * ref[i]; if (s > 0) { if (k.h[i] > x) x = k.h[i]; if (x - k.l[i] >= g) { s = -1; x = k.l[i]; } } else { if (k.l[i] < x) x = k.l[i]; if (k.h[i] - x >= g) { s = 1; x = k.h[i]; } } v[i] = s * Math.max(0, 1 - Math.abs(k.c[i] - x) / g); }
  return v;
}
/** { names, signed: [columns], plain: [columns] } of a depth. kind: 'price' (layers 1, 2, 4) or 'all'. */
export function columns(S, d) {
  const L = SIZE[d], T = S.T, r = (x) => Math.max(3, Math.round(L * x)), { st, up, rg } = shared(S), signed = [], plain = [];
  const s = (group, name, v) => signed.push({ group, name, v }), p = (group, name, v) => plain.push({ group, name, v });
  for (const x of [0.2, 0.35, 0.5, 1, 2, 4]) s('1', `EMA ${r(x)}`, E.ema(T, r(x)));
  s('1', `DI ${r(0.5)}`, E.diSmooth(T, r(0.5))); s('1', `DI ${r(1)}`, E.diSmooth(T, r(1)));
  const f = kept('2-filter', S.tf, d), calm = new Float64Array(S.k.n); s('2', 'added up', E.filter(T, f, calm)); p('2', 'calm', calm);
  s('4', `regression ${r(1)}`, E.regression(T, r(1)).slope); s('4', `KAMA ${r(1)}`, E.kama(T, r(1)));
  for (const x of [0.5, 1, 2]) { const { hi, lo } = F.extremes(S.k, r(x)); s('4', `Donchian ${r(x)}`, Float64Array.from(S.k.c, (c, i) => (2 * c - hi[i] - lo[i]) / (hi[i] - lo[i] || 1))); }
  for (const x of [0.5, 1]) { p('3', `ER ${r(x)}`, E.er(T, r(x))); p('3', `Choppiness ${r(x)}`, F.choppiness(T, r(x))); p('3', `contraction ${r(x)}`, F.contraction(T, r(x))); }
  p('3', 'Variance Ratio', F.varianceRatio(T, Math.max(30, 2 * L), Math.max(2, Math.round(L / 5)))); p('3', 'range.js', rg.map((x) => Math.min(x, 20)));
  p('1', '|EMA|', E.ema(T, r(0.5)).map(Math.abs));
  for (const w of ['I', 'E']) { s('5', `${w} direction`, st[w].dir); s('5', `${w} way to the CHoCH`, st[w].dir.map((x, i) => x * Math.min(20, st[w].room[i]))); s('5', `${w} BOS`, st[w].dir.map((x, i) => x * st[w].bos[i])); p('5', `${w} run ≥ 2`, st[w].run.map((x) => (x >= 2 ? 1 : 0))); }
  up.forEach((o, j) => { for (const len of [4, 13, 55]) s('6', `above ${j + 1} EMA ${len}`, F.across(S.k, o.k, E.ema(o.T, len))); s('6', `above ${j + 1} E`, F.across(S.k, o.k, o.st.E.dir)); });
  s('zigzag', 'live ZigZag', liveZigzag(S, d));
  return { signed, plain };
}
/** Every column divided by (plain: after taking off) its size on Train; clipped at ±5. */
export function standard(col, a, b, plain) {
  let m = 0, q = 0, n = 0; for (let i = a; i < b; i += 3) { m += col[i]; q += col[i] ** 2; n++; }
  m = plain ? m / n : 0; const sd = Math.sqrt(q / n - m * m) || 1;
  return { m, sd, v: Float32Array.from(col, (x) => Math.max(-5, Math.min(5, (x - m) / sd)) || 0) };
}
