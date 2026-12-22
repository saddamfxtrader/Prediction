/*
 * Layers 3, 4, 5 and 6, each on top of the line of Layer 2 and each filter alone, built into the line in the ways asked
 * for (weight, gate, warning). node …/layers.mjs 5 M5 [depths]
 */
import { bench, adder, keep, SIZE, DEPTHS } from '../lib/research.js';
import * as E from '../lib/evidence.js';
import * as F from '../lib/filters.js';
import { load } from '../lib/candles.js';
import { atrRef } from '../lib/truth.js';
import { sides, sidesWith } from '../lib/line.js';
const [layer, tf, which] = process.argv.slice(2), ds = which ? which.split(',') : DEPTHS, S = bench(tf), { T, k } = S, buf = new Int8Array(k.n);
export const NOW = { micro: { n: 4, on: 0.6, off: 0.2 }, middle: { n: 13, on: 0.6, off: 0 }, main: { n: 55, on: 0.6, off: 0 } };
const st = layer === '5' ? F.structures(k, S.ref) : null, rg = layer === '3' ? F.ranges(k) : null, up = {};
if (layer === '5' && tf !== 'M15') { const o = load(tf === 'M1' ? 'M5' : 'M15'), s = F.structures(o, atrRef(o)); st['E above'] = { dir: F.across(k, o, s.E.dir) }; }
if (layer === '5' && tf === 'M15') { const o = F.joined(k, 3_600_000), s = F.structures(o, atrRef(o)); st['E above'] = { dir: F.across(k, o, s.E.dir) }; }
if (layer === '6') {
  const other = (id, o) => { up[id] = { k: o, T: E.tools(o, atrRef(o)) }; };
  if (tf === 'M1') { other('one above', load('M5')); other('two above', load('M15')); }
  if (tf === 'M5') { other('one above', load('M15')); other('two above', F.joined(load('M15'), 3_600_000)); }
  if (tf === 'M15') { const h = F.joined(k, 3_600_000); other('one above', h); other('two above', F.joined(k, 14_400_000)); }
}
for (const d of ds) {
  const { n, on, off } = NOW[d], L = SIZE[d], v = S.unit((t) => E.ema(t, n)), rows = [], r = (x) => Math.max(3, Math.round(L * x));
  const add = adder(layer, S, d, rows);
  add('layer 2', NOW[d], sides(v, on, off, buf));
  const limits = [[on, off], [on * 0.85, off], [on * 1.15, off], [on, off - 0.15], [on, off + 0.15]];
  /** Two numbers put together, back in ordinary noises, with the limits near Layer 2's. */
  const blend = (id, set, g) => { for (const w of [0.25, 0.5, 1]) { const x = S.unit((t) => { const a = E.ema(t, n), b = g(t), sa = 1 / S.spreadOf((q) => E.ema(q, n)), sb = 1 / S.spreadOf(g); for (let i = 0; i < a.length; i++) a[i] = a[i] * sa + w * b[i] * sb; return a; }); for (const [p, q] of limits) add(id, { ...set, w, on: +p.toFixed(2), off: +q.toFixed(2) }, sides(x, p, q, buf)); } };
  if (layer === '3') {
    const gates = [];
    for (const x of [0.5, 1, 2]) { const e = E.er(T, r(x)), q = Math.sqrt(r(x)); for (const z of [0.5, 0.8, 1.1]) gates.push(['Efficiency Ratio', { n: r(x), z }, (i) => e[i] * q >= z]); const c = F.choppiness(T, r(x)); for (const z of [50, 55, 60, 65]) gates.push(['Choppiness', { n: r(x), z }, (i) => c[i] <= z]); }
    for (const x of [0.5, 1]) { const c = F.contraction(T, r(x)); for (const z of [0.7, 0.85, 1]) gates.push(['ATR contraction', { n: r(x), z }, (i) => c[i] >= z]); }
    { const w = F.varianceRatio(T, Math.max(30, 2 * L), Math.max(2, Math.round(L / 5))); for (const z of [0.6, 0.8, 1]) gates.push(['Variance Ratio', { z }, (i) => w[i] >= z]); }
    for (const z of [2, 5, 9]) gates.push(['range.js', { z }, (i) => rg[i] < z]);
    for (const [id, set, ok] of gates) for (const [p, q] of limits) { const o = { on: p, off: q }; add(`${id}: no start`, { ...set, on: +p.toFixed(2), off: +q.toFixed(2) }, sidesWith(v, { ...o, start: ok }, buf)); if (p === on && q === off) add(`${id}: no start, ends`, { ...set, on, off }, sidesWith(v, { ...o, start: ok, hold: ok }, buf)); }
  }
  if (layer === '3') for (const x of [0.5, 1, 2]) { const c = F.contraction(T, r(x)); for (const z of [0.25, 0.5, 1]) { const u = Float64Array.from(v, (a, i) => a / Math.max(0.3, c[i]) ** z); for (const [p, q] of limits) add('ATR contraction: as the ruler', { n: r(x), z, on: +p.toFixed(2), off: +q.toFixed(2) }, sides(u, p, q, buf)); } }
  if (layer === '4') {
    blend('ADX direction (DI) in it', { n: r(0.5) }, (t) => E.diSmooth(t, r(0.5)));
    blend('regression slope in it', { n: r(1) }, (t) => E.regression(t, r(1)).slope);
    blend('KAMA slope in it', { n: r(1) }, (t) => E.kama(t, r(1)));
    blend('a shorter EMA in it', { n: r(0.25) }, (t) => E.ema(t, r(0.25)));
    blend('a longer EMA in it', { n: r(1.5) }, (t) => E.ema(t, r(1.5)));
    blend('place in the range (Donchian) in it', { n: r(1) }, (t) => { const { hi, lo } = F.extremes(t.k, r(1)); return Float64Array.from(t.k.c, (x, i) => (2 * x - hi[i] - lo[i]) / (hi[i] - lo[i] || 1)); });
    const di = S.unit((t) => E.diSmooth(t, r(0.5))), q = E.regression(T, r(1)).r2;
    for (const z of [0, 0.2, 0.4, 0.7]) for (const [p, o] of limits) add('ADX must agree', { n: r(0.5), z, on: +p.toFixed(2), off: +o.toFixed(2) }, sidesWith(v, { on: p, off: o, start: (i, s) => s * di[i] >= z }, buf));
    for (const m of [r(0.15), r(0.3)]) for (const [p, o] of limits) add('ADX must be rising', { n: r(0.5), m, on: +p.toFixed(2), off: +o.toFixed(2) }, sidesWith(v, { on: p, off: o, start: (i, s) => i > m && s * (di[i] - di[i - m]) > 0 }, buf));
    for (const z of [0.1, 0.25, 0.5]) for (const [p, o] of limits) add('R² must be high', { n: r(1), z, on: +p.toFixed(2), off: +o.toFixed(2) }, sidesWith(v, { on: p, off: o, start: (i) => q[i] >= z }, buf));
  }
  if (layer === '5') for (const [w, s] of Object.entries(st)) {
    for (const z of [0.1, 0.2, 0.4]) for (const [p, q] of limits) { const x = Float64Array.from(v, (a, i) => a + z * s.dir[i]); add(`${w} weight`, { z, on: +p.toFixed(2), off: +q.toFixed(2) }, sides(x, p, q, buf)); }
    for (const [p, q] of limits) { add(`${w} gate: no start against it`, { on: +p.toFixed(2), off: +q.toFixed(2) }, sidesWith(v, { on: p, off: q, start: (i, a) => s.dir[i] !== -a }, buf)); }
    for (const z of [1.5, 2]) add(`${w} gate: against it more is needed`, { z }, sidesWith(v, { on, off, onAt: (i, a) => (s.dir[i] === -a ? z * on : on) }, buf));
    for (const z of [0.15, 0.3]) add(`${w} warning: against it the side ends earlier`, { z }, sidesWith(v, { on, off, offAt: (i, a) => (s.dir[i] === -a ? off + z : off) }, buf));
    for (const z of [0.15, 0.3]) add(`${w} support: with it the side holds longer`, { z }, sidesWith(v, { on, off, offAt: (i, a) => (s.dir[i] === a ? off - z : off) }, buf));
    if (s.run) for (const z of [1.25, 1.5]) add(`${w} whipsaw (run ≥ 2): more is needed`, { z }, sidesWith(v, { on, off, onAt: (i) => (s.run[i] >= 2 ? z * on : on) }, buf));
  }
  if (layer === '6') for (const [w, o] of Object.entries(up)) for (const len of [4, 13, 55]) {
    const raw = E.ema(o.T, len), sd = E.spread(raw, 100, raw.length), z = F.across(k, o.k, raw.map((x) => x / sd));
    for (const q of [0.15, 0.3, 0.6]) for (const [p, f] of limits) add(`${w} weight`, { len, q, on: +p.toFixed(2), off: +f.toFixed(2) }, sides(Float64Array.from(v, (a, i) => (a + q * z[i]) / Math.hypot(1, q)), p, f, buf));
    for (const q of [0, 0.4]) add(`${w} gate: no start against it`, { len, q }, sidesWith(v, { on, off, start: (i, a) => a * z[i] > -q - 1e-9 }, buf));
    for (const q of [1.5]) add(`${w} gate: against it more is needed`, { len, q }, sidesWith(v, { on, off, onAt: (i, a) => (a * z[i] < -0.3 ? q * on : on) }, buf));
    for (const q of [0.2]) add(`${w} warning and support`, { len, q }, sidesWith(v, { on, off, offAt: (i, a) => (a * z[i] < -0.3 ? off + q : a * z[i] > 0.3 ? off - q : off) }, buf));
  }
  keep(layer, tf, d, rows);
}
console.log(layer, tf, ds.join(), 'done');
