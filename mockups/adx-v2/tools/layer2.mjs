/* Layer 2: calm. The number of Layer 1 (EMA slope) with a memory; and evidence added up instead of a window. */
import { bench, adder, keep, job, SIZE } from '../lib/research.js';
import * as E from '../lib/evidence.js';
import { sides, sidesWait, sidesGive } from '../lib/line.js';
const { tf, ds } = job(), S = bench(tf), buf = new Int8Array(S.k.n);
const ON = [0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.2], OFF = [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4], BEST = { micro: { n: 5, on: 0.5 }, middle: { n: 18, on: 0.4 }, main: { n: 77, on: 0.3 } };
for (const d of ds) {
  const rows = [], add = adder('2', S, d, rows), L = SIZE[d];
  const b = BEST[d], v0 = S.unit((T) => E.ema(T, b.n));
  add('layer 1', b, sides(v0, b.on, b.on, buf));
  for (const x of [0.5, 0.7, 1]) { const n = Math.round(L * x), v = S.unit((T) => E.ema(T, n)); for (const on of ON) for (const off of OFF) if (off < on) add('two limits', { n, on, off }, sides(v, on, off, buf)); }
  for (const w of [2, 3, Math.max(4, Math.round(L / 8)), Math.round(L / 5) + 3]) for (const on of ON.slice(0, 5)) for (const off of [-0.4, -0.2, 0, 0.2]) add('wait', { n: b.n, on, off, wait: w }, sidesWait(v0, on, off, w, buf));
  { const m = Math.max(2, Math.round(L / 6)), a = 2 / (m + 1), v = S.unit((T) => { const e = E.ema(T, b.n); for (let i = 1; i < e.length; i++) e[i] = e[i - 1] + a * (e[i] - e[i - 1]); return e; }); for (const on of ON.slice(0, 5)) for (const off of OFF) if (off < on) add('smoothed', { n: b.n, on, off, by: m }, sides(v, on, off, buf)); }
  for (const g of [0.35, 0.5, 0.7]) for (const on of ON.slice(0, 5)) for (const off of [-0.8, -0.4, 0]) add('give back', { n: b.n, on, off, give: g }, sidesGive(v0, on, off, g * S.yard[d].m, S.k.c, S.ref, buf));
  const f = E.filterFrom(S.T, S.truth[d], ...S.P.train[0]);
  for (const mu of [0.5, 0.75, 1]) for (const stay of [1, 2, 4]) { const o = { ...f, drift: f.drift * mu, stay: f.stay * stay, flat: f.flat * stay }, v = E.filter(S.T, o); for (const on of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) for (const off of [-0.4, -0.2, 0, 0.2]) if (off < on) add('added up', { mu, stay, on, off }, sides(v, on, off, buf)); }
  keep('2', tf, d, rows); keep('2-filter', tf, d, f);
}
console.log(tf, ds.join(), 'done');
