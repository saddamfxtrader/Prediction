/* The filters of layers 3 – 6, candle by candle, each only from candles closed by then. signed: + is bullish. */
import { addFractalCandle, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../../../src/analyzers/structure.js';
import { rangeAt, atrSeries } from '../../../src/analyzers/range.js';
import { objects, MS } from './candles.js';

/** Highest high and lowest low of the last n candles. */
export function extremes(k, n) {
  const hi = new Float64Array(k.n), lo = new Float64Array(k.n), H = new Int32Array(k.n), L = new Int32Array(k.n);
  let ha = 0, hb = 0, la = 0, lb = 0;
  for (let i = 0; i < k.n; i++) {
    while (hb > ha && k.h[H[hb - 1]] <= k.h[i]) hb--; H[hb++] = i; if (H[ha] <= i - n) ha++;
    while (lb > la && k.l[L[lb - 1]] >= k.l[i]) lb--; L[lb++] = i; if (L[la] <= i - n) la++;
    hi[i] = k.h[H[ha]]; lo[i] = k.l[L[la]];
  }
  return { hi, lo };
}
/** Choppiness Index of n candles (0 straight … 100 chop). */
export function choppiness(T, n) {
  const { hi, lo } = extremes(T.k, n), v = new Float64Array(T.k.n), q = Math.log10(n);
  for (let i = n; i < v.length; i++) v[i] = (100 * Math.log10((T.sTR[i + 1] - T.sTR[i + 1 - n]) / Math.max(1e-9, hi[i] - lo[i]))) / q;
  return v;
}
/** Variance ratio over n candles: the q-candle moves' variance against q single ones' (over 1: moves go on, under 1: they turn back). */
export function varianceRatio(T, n, q) {
  const c = T.k.c, N = T.k.n, a = new Float64Array(N + 1), b = new Float64Array(N + 1), v = new Float64Array(N);
  for (let i = 0; i < N; i++) { a[i + 1] = a[i] + (i ? (c[i] - c[i - 1]) ** 2 : 0); b[i + 1] = b[i] + (i >= q ? (c[i] - c[i - q]) ** 2 : 0); }
  for (let i = n + q; i < N; i++) v[i] = (b[i + 1] - b[i + 1 - n]) / (q * (a[i + 1] - a[i + 1 - n]) || 1);
  return v;
}
/** The last n candles' mean range against ATRref: under 1 the market draws in. */
export function contraction(T, n) { const v = new Float64Array(T.k.n); for (let i = n; i < v.length; i++) v[i] = (T.sTR[i + 1] - T.sTR[i + 1 - n]) / n / T.ref[i] || 1; return v; }
/** The app's own ranges (src/analyzers/range.js rangeAt): how many candles the range ending here has (0: none). */
export function ranges(k) {
  const list = objects(k), atr = atrSeries(list), v = new Float64Array(k.n);
  for (let i = 30; i < k.n; i++) v[i] = rangeAt(list, atr, i)?.n ?? 0;
  return v;
}
/** The app's own structure (src/analyzers/structure.js), I or E, after every candle: dir, bos (the last break was one), run, age (candles since it), room (the way to the next CHoCH, ATRref; how the engine shows it). */
export function structure(k, ref, strength) {
  const st = { high: null, low: null, trend: 0, bos: 0, choch: 0, chochT: null, bosT: null, chochs: null, run: 0, last: null, chochBreak: null, bosBreak: null, recent: [] }, n = k.n;
  const dir = new Float64Array(n), bos = new Float64Array(n), run = new Float64Array(n), age = new Float64Array(n), room = new Float64Array(n), ms = k.t[1] - k.t[0];
  for (let i = 0; i < n; i++) {
    addFractalCandle(st, { t: k.t[i], h: k.h[i], l: k.l[i], c: k.c[i] }, strength); if (st.chochs?.length > 5) st.chochs.length = 0;
    dir[i] = st.trend; bos[i] = st.last === 'bos' ? 1 : 0; run[i] = st.run; age[i] = (k.t[i] - Math.max(st.chochT ?? 0, st.bosT ?? 0)) / ms;
    const s = st.trend > 0 ? st.low : st.high; room[i] = s && !s.broken ? (st.trend * (k.c[i] - s.price)) / ref[i] || 0 : 0;
  }
  return { dir, bos, run, age, room };
}
export const structures = (k, ref) => ({ I: structure(k, ref, INTERNAL_PIVOT), E: structure(k, ref, EXTERNAL_PIVOT) });

/** A larger (or smaller) timeframe's column at every candle of k: its newest candle closed by then, never the running one. */
export function across(k, other, v) {
  const out = new Float64Array(k.n), a = k.t[1] - k.t[0], b = other.t[1] - other.t[0]; let j = -1;
  for (let i = 0; i < k.n; i++) { while (j + 1 < other.n && other.t[j + 1] + b <= k.t[i] + a) j++; out[i] = j >= 0 ? v[j] : 0; }
  return out;
}
/** Candles joined into larger ones of `ms` (H1 from M15): whole ones only. */
export function joined(k, ms) {
  const q = ms / (k.t[1] - k.t[0]), R = []; let i = k.t.findIndex((t) => t % ms === 0);
  for (; i + q <= k.n; i += q) { let h = -Infinity, l = Infinity; for (let j = i; j < i + q; j++) { h = Math.max(h, k.h[j]); l = Math.min(l, k.l[j]); } R.push([k.t[i], k.o[i], h, l, k.c[i + q - 1], 0]); }
  const col = (c) => Float64Array.from(R, (r) => r[c]);
  return { tf: 'H1', n: R.length, t: col(0), o: col(1), h: col(2), l: col(3), c: col(4), v: col(5) };
}
void MS;
