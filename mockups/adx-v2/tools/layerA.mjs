/*
 * Taking apart what stayed: the present engine's own number with two limits (Layer 1 taken out), ADX's own direction (DI,
 * Wilder) in place of the EMA slope with two limits, and small changes of the chosen setting. node …/layerA.mjs M5 [depths]
 */
import { bench, adder, keep, job, SIZE } from '../lib/research.js';
import { CHOSEN } from '../lib/chosen.js';
import { engineNets } from '../lib/engine.js';
import * as E from '../lib/evidence.js';
import { sides } from '../lib/line.js';
const { tf, ds } = job(), S = bench(tf), buf = new Int8Array(S.k.n), nets = await engineNets(tf);
for (const d of ds) {
  const rows = [], add = adder('A', S, d, rows), c = CHOSEN[d], j = { micro: 0, middle: 1, main: 2 }[d], v = new Float64Array(S.k.n), num = {};
  for (let i = 0; i < v.length; i++) v[i] = nets[3 * i + j] === -128 ? 0 : nets[3 * i + j];
  const w = (n) => (num[n] ??= S.unit((T) => E.ema(T, n)));
  add('two limits', c, sides(w(c.n), c.on, c.off, buf));
  add('present engine', {}, sides(v, 15, 15, buf));
  for (const on of [15, 20, 25, 30, 40, 50, 60]) for (const off of [-30, -20, -10, 0, 5, 10, 15, 20]) if (off < on) add('present number, two limits', { on, off }, sides(v, on, off, buf));
  for (const x of [0.35, 0.5, 0.7]) { const n = Math.max(3, Math.round(SIZE[d] * x)), z = S.unit((T) => E.diSmooth(T, n)); for (const on of [0.4, 0.5, 0.6, 0.8, 1]) for (const off of [-0.4, -0.2, 0, 0.2, 0.4]) if (off < on) add('ADX direction (DI), two limits', { n, on, off }, sides(z, on, off, buf)); }
  const N = [...new Set([Math.min(c.n - 1, Math.round(c.n * 0.85)), Math.max(c.n + 1, Math.round(c.n * 1.15))])];
  for (const n of N) add(`small change: n ${n}`, { ...c, n }, sides(w(n), c.on, c.off, buf));
  for (const q of [-0.1, 0.1]) { add(`small change: on ${q > 0 ? '+' : ''}${q}`, { ...c, on: +(c.on + q).toFixed(1) }, sides(w(c.n), c.on + q, c.off, buf)); add(`small change: off ${q > 0 ? '+' : ''}${q}`, { ...c, off: +(c.off + q).toFixed(1) }, sides(w(c.n), c.on, c.off + q, buf)); }
  keep('A', tf, d, rows);
}
console.log(tf, ds.join(), 'done');
