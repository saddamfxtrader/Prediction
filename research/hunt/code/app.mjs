/* The app's own Micro, Middle, Main of M1, M5, M15 and its card, candle by candle: [t, 9 sides, 9 strengths, card] float64 */
import fs from 'node:fs'; import { trendHistory } from '../../../src/analyzers/trend.js'; import { trendBias } from '../../../src/analyzers/trendBias.js'; import { groupCandles } from '../../../src/analyzers/levels.js';
const [file, A, B, out] = process.argv.slice(2), from = Date.parse(A), to = Date.parse(B), b = fs.readFileSync(file), a = new Float64Array(b.buffer, b.byteOffset, b.byteLength / 8), M1 = []; let last = 0;
for (let i = 0; i < a.length; i += 7) if (a[i] >= from - 25 * 864e5 && a[i] < to && a[i] > last) { last = a[i]; M1.push({ t: a[i], o: a[i + 1], h: a[i + 2], l: a[i + 3], c: a[i + 4], v: a[i + 5] }); }
const L = { M1, M5: groupCandles(M1, 6e4, 3e5), M15: groupCandles(M1, 6e4, 9e5) }, H = Object.fromEntries(Object.entries(L).map(([tf, l]) => [tf, new Map(trendHistory(l, tf).rows.map((r) => [r.t, r]))]));
const P = ['micro', 'middle', 'main'], n = Math.floor((to - from) / 6e4), O = new Float64Array(n * 20).fill(NaN); let card = 0, k5 = -1;
for (let i = 0; i < n; i++) { const T = from + i * 6e4, x = { M1: H.M1.get(T - 6e4), M5: H.M5.get(Math.floor(T / 3e5) * 3e5 - 3e5), M15: H.M15.get(Math.floor(T / 9e5) * 9e5 - 9e5) }; O[i * 20] = T; if (!x.M1 || !x.M5 || !x.M15) continue;
  if (x.M5.t !== k5) { k5 = x.M5.t; card = trendBias({ M5: x.M5, M15: x.M15 }).side; } ['M1', 'M5', 'M15'].forEach((tf, a) => P.forEach((p, q) => { O[i * 20 + 1 + a * 3 + q] = x[tf][p].side; O[i * 20 + 10 + a * 3 + q] = x[tf][p].strength * Math.sign(x[tf][p].v || 0); })); O[i * 20 + 19] = card; }
fs.writeFileSync(out, Buffer.from(O.buffer)); console.log(out, n);
