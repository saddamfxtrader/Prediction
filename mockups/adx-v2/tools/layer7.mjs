/*
 * Layer 7: everything put together. A logistic regression (rising / nowhere / falling; the mirror of a candle gets the
 * mirrored answer) learned on Train from more and more columns; its P(rising) − P(falling) goes through the same two
 * limits. Also simple weights, and a small neural network's guess (tools/ceiling.py) as "what could be had at all".
 * node …/layer7.mjs M5 [depths] [columns]  (third word: only write the columns for the network)
 */
import fs from 'node:fs';
import path from 'node:path';
import { bench, adder, keep, DEPTHS } from '../lib/research.js';
import { columns, standard } from '../lib/columns.js';
import * as E from '../lib/evidence.js';
import { ROOT } from '../lib/candles.js';
import { sides } from '../lib/line.js';
const [tf, which, only] = process.argv.slice(2), ds = which ? which.split(',') : DEPTHS, S = bench(tf), N = S.k.n, [[a, b]] = S.P.train, buf = new Int8Array(N), DIR = path.join(ROOT, '.data/research');
const NOW = { micro: { n: 4, on: 0.6, off: 0.2 }, middle: { n: 13, on: 0.6, off: 0 }, main: { n: 55, on: 0.6, off: 0 } };
/** The logistic: { w (signed), u (plain), c } by Adam on a spread of Train candles. */
function learn(X, U, y) {
  const p = X.length, q = U.length, step = Math.max(1, Math.floor((b - a) / 60_000)), idx = []; for (let i = a; i < b; i += step) idx.push(i);
  const th = new Float64Array(p + q + 1), m = new Float64Array(th.length), v = new Float64Array(th.length), g = new Float64Array(th.length); let t = 0;
  for (let e = 0; e < 12; e++) for (let s = 0; s < 118; s++) {
    g.fill(0);
    for (let j = s; j < idx.length; j += 118) {
      const i = idx[j]; let x = 0, z = th[p + q]; for (let f = 0; f < p; f++) x += th[f] * X[f][i]; for (let f = 0; f < q; f++) z += th[p + f] * U[f][i];
      const A = Math.exp(z + x), B = Math.exp(z - x), D = 1 + A + B, up = A / D, dn = B / D, gx = up - dn - y[i], gz = up + dn - (y[i] ? 1 : 0);
      for (let f = 0; f < p; f++) g[f] += gx * X[f][i]; for (let f = 0; f < q; f++) g[p + f] += gz * U[f][i]; g[p + q] += gz;
    }
    const n = Math.ceil(idx.length / 118), lr = 0.02 * (1 - e / 13); t++;
    for (let f = 0; f < th.length; f++) { const G = g[f] / n + 1e-4 * th[f]; m[f] = 0.9 * m[f] + 0.1 * G; v[f] = 0.999 * v[f] + 0.001 * G * G; th[f] -= (lr * (m[f] / (1 - 0.9 ** t))) / (Math.sqrt(v[f] / (1 - 0.999 ** t)) + 1e-8); }
  }
  return th;
}
function guess(th, X, U) {
  const p = X.length, q = U.length, out = new Float64Array(N);
  for (let i = 0; i < N; i++) { let x = 0, z = th[p + q]; for (let f = 0; f < p; f++) x += th[f] * X[f][i]; for (let f = 0; f < q; f++) z += th[p + f] * U[f][i]; const A = Math.exp(z + x), B = Math.exp(z - x); out[i] = (A - B) / (1 + A + B); }
  return out;
}
for (const d of ds) {
  const C = columns(S, d), X = C.signed.map((c) => ({ ...c, v: standard(c.v, a, b, false).v })), U = C.plain.map((c) => ({ ...c, v: standard(c.v, a, b, true).v })), y = S.truth[d];
  if (only) {
    const all = [...X, ...U], M = new Float32Array(N * all.length); all.forEach((c, f) => { for (let i = 0; i < N; i++) M[i * all.length + f] = c.v[i]; });
    fs.writeFileSync(path.join(DIR, `X-${tf}-${d}.f32`), M); fs.writeFileSync(path.join(DIR, `y-${tf}-${d}.i8`), y); fs.writeFileSync(path.join(DIR, `X-${tf}-${d}.json`), JSON.stringify({ n: N, signed: X.length, plain: U.length, train: [a, b] })); continue;
  }
  const rows = [], add = adder('7', S, d, rows), n0 = NOW[d];
  add('layer 2', n0, sides(S.unit((T) => E.ema(T, n0.n)), n0.on, n0.off, buf));
  const limits = (id, v) => { for (const on of [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6]) for (const off of [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3]) if (off < on) add(id, { on, off }, sides(v, on, off, buf)); };
  const groups = [['weights: 1 + 2', ['1', '2']], ['+ 4 quality', ['1', '2', '4']], ['+ 3 sideways', ['1', '2', '4', '3']], ['+ 5 structure', ['1', '2', '4', '3', '5']], ['+ 6 timeframes', ['1', '2', '4', '3', '5', '6']], ['+ a live ZigZag', ['1', '2', '4', '3', '5', '6', 'zigzag']], ['live ZigZag alone', ['zigzag']]];
  const told = {};
  for (const [id, use] of groups) { const x = X.filter((c) => use.includes(c.group)), u = U.filter((c) => use.includes(c.group)), th = learn(x.map((c) => c.v), u.map((c) => c.v), y); limits(id, guess(th, x.map((c) => c.v), u.map((c) => c.v))); told[id] = Object.fromEntries([...x, ...u].map((c, f) => [c.name, +th[f].toFixed(2)])); }
  const f = path.join(DIR, `net-${tf}-${d}.f32`); if (fs.existsSync(f)) { const z = fs.readFileSync(f); limits('ceiling (network)', Float64Array.from(new Float32Array(z.buffer, z.byteOffset, N))); }
  keep('7', tf, d, rows); keep('7-weights', tf, d, told);
}
console.log(tf, ds.join(), 'done');
