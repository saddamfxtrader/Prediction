/*
 * Regular divergence of a timeframe's own candles, draft (nothing in src/ reads it). Price makes a lower low while the indicators make a higher one: bullish; a higher high and they a lower one: bearish. No hidden divergence.
 * By PLAN.md: the swings are the app's own (RSI_PIVOT, RSI_DIV), which indicators and what of them counts as clear come from tools/select.mjs, none of it from what the price did afterwards.
 */
import { MIDLINE as S } from '../../../src/analyzers/midline.js'; import { atrSeries } from '../../../src/analyzers/range.js'; import { rsiSeries, RSI_PIVOT as K, RSI_DIV as R } from '../../../src/analyzers/rsi.js';
/** keep: candles after its second swing that a divergence is told for; least: indicators that must agree. [least, full]: how far apart an indicator's two swings must be to agree, and from where on it is as clear as can be (2025: the 20th and the 80th of a hundred of its steps from swing to swing). */
export const DIV = Object.freeze({ keep: 20, least: 2, M1: Object.freeze({ RSI: [1.72, 11.3], CVD: [6.29, 33.7], VOL: [2.51, 15.1] }), M5: Object.freeze({ RSI: [1.81, 11.3], CVD: [3.91, 20.8], ADX: [3.46, 22.1] }) });
/** The indicators at each candle of C ({ t, o, h, l, c, v, bv }, oldest first), as the Midline has them; CVD: what was bought less what was sold, added up. atr, and sum: all the volume up to there. */
export function seriesOf(C) {
  const n = C.length, out = { RSI: rsiSeries(C.map((b) => b.c), S.rsi).values, ADX: new Array(n).fill(0), VOL: new Array(n).fill(50), CVD: new Array(n).fill(0), atr: atrSeries(C), sum: new Array(n).fill(0) }; let up = 0, dn = 0, tr = 0, rose = 0, all = 0, cvd = 0, sum = 0;
  C.forEach((b, i) => {
    if (i) { const a = C[i - 1], u = b.h - a.h, d = a.l - b.l, q = S.dmi; up += (u > d && u > 0 ? u : 0) - up / q; dn += (d > u && d > 0 ? d : 0) - dn / q; tr += Math.max(b.h, a.c) - Math.min(b.l, a.c) - tr / q; out.ADX[i] = tr > 0 ? (100 * (up - dn)) / tr : 0; }
    rose += ((b.c > b.o ? b.v : b.c === b.o ? b.v / 2 : 0) - rose) / S.volume; all += (b.v - all) / S.volume; out.VOL[i] = all > 0 ? (100 * rose) / all : 50; out.CVD[i] = cvd += 2 * b.bv - b.v; out.sum[i] = sum += b.v;
  });
  return out;
}
/** All the divergences there are to tell at the end of C: { d, j, i (their newer and older swing), sure, k (closed candles since), pct, agree: { name: 0 … 1, how clear }, of }, the newest first. running: C's last candle is not closed. */
export function divergences(C, A, tf, running = false) {
  const n = C.length, end = n - 1, closed = running ? end - 1 : end, names = Object.keys(DIV[tf]), out = [];
  for (const s of [1, -1]) {
    const x = (i) => (s > 0 ? C[i].l : -C[i].h), y = (i) => (s > 0 ? C[i].h : -C[i].l), swing = (i, right) => { for (let k = 1; k <= K; k++) if (x(i - k) < x(i) || (i + k <= right && x(i + k) < x(i))) return false; return true; }; let low = Infinity; // (the farthest price of the candles after j)
    for (let j = end; j >= Math.max(60, closed - DIV.keep); j--) {
      const was = low; low = Math.min(low, x(j)); if (x(j) > was || !swing(j, end)) continue; const right = closed - j, sure = right >= K; let i = -1;
      for (let q = j - R.minSep; q >= j - R.maxSep; q--) if (swing(q, end) && (i < 0 || x(q) < x(i))) i = q;
      const a = A.atr[j]; if (i < 0 || !(x(j) <= x(i) - R.eps * a)) continue; let far = -Infinity, deep = Infinity; for (let q = i + 1; q < j; q++) { far = Math.max(far, y(q)); deep = Math.min(deep, x(q)); } if (far - x(i) < R.swing * a || deep < x(j)) continue;
      const at = (X, q) => { const L = [q - 1, q, q + 1].filter((m) => m <= end).map((m) => s * X[m]); return Math.min(...L); }, agree = {}; let points = 0;
      for (const name of names) { const [least, full] = DIV[tf][name], unit = name === 'CVD' ? (A.sum[j] - A.sum[i]) / 100 : 1, z = (at(A[name], j) - at(A[name], i)) / unit; if (z >= least) { const clear = Math.min(1, (z - least) / (full - least)); agree[name] = clear; points += 0.5 + 0.5 * clear; } }
      if (Object.keys(agree).length >= DIV.least) { out.push({ d: s, i, j, sure, k: Math.max(0, right), pct: Math.round((100 * points) / names.length), agree, of: names.length }); break; }
    }
  }
  return out.sort((a, b) => b.j - a.j || b.pct - a.pct);
}
