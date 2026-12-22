/* Layer 1: what to measure, over how many candles. One limit, no memory. node …/layer1.mjs M5 [micro,middle,main] */
import { bench, adder, keep, job, SIZE } from '../lib/research.js';
import * as E from '../lib/evidence.js';
import { sides } from '../lib/line.js';
const { tf, ds } = job(), S = bench(tf), buf = new Int8Array(S.k.n);
const M = { di: E.di, diSmooth: E.diSmooth, move: E.move, ema: E.ema, regression: (T, n) => E.regression(T, n).slope, kama: E.kama, smoother: E.superSmoother };
for (const d of ds) {
  const rows = [], add = adder('1', S, d, rows);
  for (const [id, f] of Object.entries(M)) for (const x of [0.35, 0.5, 0.7, 1]) {
    const n = Math.max(3, Math.round(SIZE[d] * x)), v = S.unit((T) => f(T, n));
    for (const on of [0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1]) add(id, { n, on }, sides(v, on, on, buf));
  }
  const now = { micro: 0, middle: 1, main: 2 }[d], { engineNets } = await import('../lib/engine.js'), x = await engineNets(tf), v = new Float64Array(S.k.n);
  for (let i = 0; i < v.length; i++) v[i] = x[3 * i + now] === -128 ? 0 : x[3 * i + now];
  add('present engine', {}, sides(v, 15, 15, buf));
  keep('1', tf, d, rows);
}
console.log(tf, ds.join(), 'done');
