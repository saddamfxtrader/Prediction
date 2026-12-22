/*
 * For one span of candles (made by base.py): the usual candle, both yardsticks for the three depths, and what the app's own engine says at
 * every candle.  node truth.mjs <dir> <span> <tf>  → <dir>/<span>-<tf>.ref (f64), .truth (i8 × 6: A micro middle main, B …), .state (f32 × 15:
 * per depth v, side, level, phase, 2 when the first CONFIRMED (adx-v2/lib/confirmed.js, in the app until v75) said it), .sure (f32 × 9: up, down, confirmed of the app).   node truth.mjs <dir> yard  → <dir>/yard.json: the sizes, from ADX v2's own Train.
 */
import fs from 'node:fs';
import { atrRef, truthOf } from '../../adx-v2/lib/truth.js';
import { setup, DEPTHS } from '../../adx-v2/lib/setup.js';
import { trendHistory } from '../../../src/analyzers/trend.js';
import { confirm } from '../../adx-v2/lib/confirmed.js';
import { TREND_PHASES } from '../../../src/analyzers/trendLife.js';

const [dir, span, tf] = process.argv.slice(2);
function around(k, ref, L) {
  const n = k.n, half = Math.round(L / 2), s = new Float64Array(n + 1), v = new Float64Array(n);
  for (let i = 0; i < n; i++) s[i + 1] = s[i] + k.c[i] - k.c[0];
  for (let i = L + 1; i < n - L - 1; i++) v[i] = ((s[i + half + 1] - s[i + 1]) - (s[i] - s[i - half])) / (half * ref[i]) || 0;
  return v;
}
if (span === 'yard') {
  const out = {};
  for (const id of ['M1', 'M5', 'M15']) {
    const S = setup(id, { second: false }); out[id] = {};
    for (const d of DEPTHS) { const y = S.yard[d], v = around(S.k, S.ref, y.L), flat = S.truth[d].reduce((q, x) => q + (x ? 0 : 1), 0) / S.k.n, a = Float64Array.from(v, Math.abs).sort(); out[id][d] = { ...y, limit: a[Math.floor(flat * S.k.n)] }; }
  }
  fs.writeFileSync(`${dir}/yard.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
} else {
  const yard = JSON.parse(fs.readFileSync(`${dir}/yard.json`))[tf];
  const read = (id) => { const raw = fs.readFileSync(`${dir}/${span}-${id}.f64`), x = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), n = x.length / 6, col = (q) => Float64Array.from({ length: n }, (_, i) => x[6 * i + q]); return { n, t: col(0), o: col(1), h: col(2), l: col(3), c: col(4) }; };
  const list = (k) => Array.from({ length: k.n }, (_, i) => ({ t: k.t[i], o: k.o[i], h: k.h[i], l: k.l[i], c: k.c[i] })), MS = { M1: 60_000, M5: 300_000, M15: 900_000 };
  const k = read(tf), ref = atrRef(k), T = new Int8Array(6 * k.n);
  DEPTHS.forEach((d, j) => {
    const a = truthOf(k, ref, yard[d]).side, v = around(k, ref, yard[d].L);
    for (let i = 0; i < k.n; i++) { T[6 * i + j] = a[i]; T[6 * i + 3 + j] = v[i] >= yard[d].limit ? 1 : v[i] <= -yard[d].limit ? -1 : 0; }
  });
  const up = { M1: 'M5', M5: 'M15' }[tf], own = list(k), rows = trendHistory(own, tf).rows, X = new Float32Array(15 * k.n), Z = new Float32Array(9 * k.n), from = k.n - rows.length;
  const mains = up && new Map(trendHistory(list(read(up)), up).rows.map((r) => [r.t, r.main.side])), next = (t) => (up ? mains.get(Math.floor((t + MS[tf]) / MS[up]) * MS[up] - MS[up]) ?? 0 : 0), old = confirm(own, rows, tf, next);
  old.forEach((r, q) => DEPTHS.forEach((d, j) => { const s = r[d], o = 15 * (from + q) + 5 * j, z = 9 * (from + q) + 3 * j; X[o] = s.v; X[o + 1] = s.side; X[o + 2] = s.level; X[o + 3] = TREND_PHASES.indexOf(s.phase); X[o + 4] = 2 * s.sure; Z[z] = s.up; Z[z + 1] = s.down; Z[z + 2] = s.confirmed; }));
  fs.writeFileSync(`${dir}/${span}-${tf}.ref`, ref); fs.writeFileSync(`${dir}/${span}-${tf}.truth`, T); fs.writeFileSync(`${dir}/${span}-${tf}.state`, X); fs.writeFileSync(`${dir}/${span}-${tf}.sure`, Z); console.log(span, tf, k.n, 'done');
}
