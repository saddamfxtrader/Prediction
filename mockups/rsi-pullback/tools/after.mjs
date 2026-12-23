/*
 * What price did after every M5 close, along the 1-minute candles, in that close's own ATR(14): one row per M5 candle.
 *   up dn       which of close + 1 ATR and close − 1 ATR was touched first within 30 minutes (6 M5): for a BUY `up` is 1 (+1 first),
 *               −1 (−1 first), 0 neither; for a SELL `dn` the same. Both in one minute: counted against the trade (as in the README's old test)
 *   m3 m6 m12   the move of the close after 3, 6, 12 candles;  hi3 .. lo12: the farthest up and down in them (all ÷ ATR, + is up)
 *   far         the same race with 1.5 ATR over 60 minutes (a second look, not the main measure)
 * A window with a missing minute is unknown (NaN).
 *   node after.mjs [work|sealed]
 */
import { load, keep, kept, placeOf, MS } from '../lib/candles.js';

const set = process.argv[2] ?? 'work', s = kept(`${set}-state`), m1 = load('M1', set), n = s.n;
const cols = Object.fromEntries(['up', 'dn', 'fup', 'fdn', 'm3', 'm6', 'm12', 'hi3', 'lo3', 'hi6', 'lo6', 'hi12', 'lo12'].map((k) => [k, new Float64Array(n).fill(NaN)]));
let j = 0;
for (let i = 0; i < n; i++) {
  const T = s.t[i] + MS.M5, A = s.atr[i], c = s.c[i];
  while (j < m1.n && m1.t[j] < T) j++;
  if (!(A > 0) || j + 59 >= m1.n || m1.t[j] !== T || m1.t[j + 59] !== T + 59 * MS.M1) continue;
  let hi = -Infinity, lo = Infinity, u = 0, d = 0, fu = 0, fd = 0;
  for (let q = 0; q < 60; q++) {
    const H = (m1.h[j + q] - c) / A, L = (m1.l[j + q] - c) / A;
    if (H > hi) hi = H; if (L < lo) lo = L;
    if (q < 30) { if (!u) u = L <= -1 ? -1 : H >= 1 ? 1 : 0; if (!d) d = H >= 1 ? -1 : L <= -1 ? 1 : 0; }
    if (!fu) fu = L <= -1.5 ? -1 : H >= 1.5 ? 1 : 0; if (!fd) fd = H >= 1.5 ? -1 : L <= -1.5 ? 1 : 0;
    if (q === 14 || q === 29 || q === 59) { const k = q === 14 ? 3 : q === 29 ? 6 : 12; cols[`m${k}`][i] = (m1.c[j + q] - c) / A; cols[`hi${k}`][i] = Math.max(0, hi); cols[`lo${k}`][i] = Math.min(0, lo); }
  }
  cols.up[i] = u; cols.dn[i] = d; cols.fup[i] = fu; cols.fdn[i] = fd;
}
keep(`${set}-after`, cols);
console.log('rows', n, 'unknown', cols.up.reduce((a, x) => a + (Number.isNaN(x) ? 1 : 0), 0));
