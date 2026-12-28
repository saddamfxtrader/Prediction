import { MIDLINE } from './midline.js';
import { atrSeries } from './range.js';
import { rsiSeries, RSI_PIVOT, RSI_DIV } from './rsi.js';

/*
 * Regular divergence, from a timeframe's own candles (M1's, M5's or M15's; the rows: src/ui/divergenceRow.js).
 *  - Bullish: price makes a lower low while the indicators make a higher one. Bearish, the same turned over: a higher high, and they a
 *    lower one. Only that: a hidden divergence (price holds, the indicator does not) is never looked for.
 *  - Price's two swings: the RSI engine's own rules (RSI_PIVOT, RSI_DIV): two candles on each side of a swing, 4 to 40 candles between
 *    the two, the newer at least 0.1 ATR beyond the older, price 0.8 ATR back in between and nowhere beyond the newer one. The older is
 *    the farthest swing of those 40 candles, so that the newer one truly is the lowest (highest) of them.
 *  - Three indicators of the Midline's 26 on each timeframe, with the Midline's own periods: those that swing with price, diverge
 *    seldom, are no line drawn at price, and do not repeat one another (chosen on 2025 by rules written before, never by what price did
 *    afterwards: mockups/divergence-rows). An indicator's value at a swing is its farthest one of that candle and its two neighbours.
 *  - Two of the three must agree, or nothing is said.
 *  - pct: how clear it is, not a chance. An indicator that does not agree counts 0, one that does 50 (it is just clear enough) to 100
 *    (as clear as can be); the mean of the three, 99 at the most.
 *  - sure: two candles have closed after the newer swing; then nothing about it changes any more. Until then it may still fail.
 *  - It ends `keep` candles after its swing, or the moment price goes beyond that swing.
 */
export const DIV = Object.freeze({
  keep: 20, least: 2,
  warm: 60, // (candles before the first one that is looked at: the averages need them)
  hold: 0.5, // (what the running candle still moves: an indicator that agreed goes on agreeing down to half of its least)
  // [least, full] per indicator: how far apart its two swings must be to agree, and from where on that is as clear as can be: the 20th
  // and the 80th of a hundred of its steps from one swing to the next in 2025. CVD's: what was bought more, in % of all the volume between them
  M1: Object.freeze({ RSI: Object.freeze([1.72, 11.3]), CVD: Object.freeze([6.29, 33.7]), VOL: Object.freeze([2.51, 15.1]) }),
  M5: Object.freeze({ RSI: Object.freeze([1.81, 11.3]), CVD: Object.freeze([3.91, 20.8]), ADX: Object.freeze([3.46, 22.1]) }),
  M15: Object.freeze({ RSI: Object.freeze([1.93, 12]), CVD: Object.freeze([2.67, 14.7]), ADX: Object.freeze([3.46, 20.9]) }),
});
/** Fewer finished candles than this say nothing. */
export const DIV_MIN = 120;

/**
 * The indicators at each candle of C ({ t, o, h, l, c, v, bv }, oldest first), by the Midline's formulas: RSI, ADX (+DI − −DI), VOL (the
 * rising candles' share of the volume, %), CVD (what was bought less what was sold, added up); sum: all the volume so far; atr.
 */
export function divSeries(C) {
  const n = C.length, out = { RSI: rsiSeries(C.map((b) => b.c), MIDLINE.rsi).values, ADX: new Array(n).fill(0), VOL: new Array(n).fill(50), CVD: new Array(n).fill(0), sum: new Array(n).fill(0), atr: atrSeries(C) };
  let up = 0, down = 0, tr = 0, rose = 0, all = 0, bought = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const b = C[i], a = C[i - 1];
    if (a) {
      const u = b.h - a.h, d = a.l - b.l, q = MIDLINE.dmi;
      up += (u > d && u > 0 ? u : 0) - up / q;
      down += (d > u && d > 0 ? d : 0) - down / q;
      tr += Math.max(b.h, a.c) - Math.min(b.l, a.c) - tr / q;
      if (tr > 0) out.ADX[i] = (100 * (up - down)) / tr;
    }
    rose += ((b.c > b.o ? b.v : b.c === b.o ? b.v / 2 : 0) - rose) / MIDLINE.volume;
    all += (b.v - all) / MIDLINE.volume;
    if (all > 0) out.VOL[i] = (100 * rose) / all;
    out.CVD[i] = bought += 2 * b.bv - b.v;
    out.sum[i] = sum += b.v;
  }
  return out;
}

/**
 * Every divergence there is to tell at the end of C, the newest first (one of each way at the most): { d (+1 bullish, −1 bearish), i, j
 * (the older and the newer swing in C), t (the newer one's open time), k (candles closed since), sure, pct, n (how many agree) of `of`,
 * names }. A: divSeries(C); tf: 'M1', 'M5' or 'M15'; running: C's last candle is not closed yet; held: the one shown before (see DIV.hold).
 */
export function divergences(C, A, tf, { running = false, held = null } = {}) {
  const end = C.length - 1, closed = running ? end - 1 : end, rules = Object.entries(DIV[tf]), out = [];
  for (const d of [1, -1]) {
    const x = (i) => (d > 0 ? C[i].l : -C[i].h), y = (i) => (d > 0 ? C[i].h : -C[i].l); // (turned over for the highs, so that both ways are one rule)
    const swing = (i) => { for (let k = 1; k <= RSI_PIVOT; k++) if (x(i - k) < x(i) || (i + k <= end && x(i + k) < x(i))) return false; return true; };
    let beyond = Infinity; // the farthest price after j
    for (let j = end; j >= Math.max(DIV.warm, closed - DIV.keep); j--) {
      const after = beyond;
      beyond = Math.min(beyond, x(j));
      if (x(j) > after || !swing(j)) continue;
      let i = -1;
      for (let q = j - RSI_DIV.minSep; q >= j - RSI_DIV.maxSep; q--) if (swing(q) && (i < 0 || x(q) < x(i))) i = q;
      if (i < 0 || !(x(j) <= x(i) - RSI_DIV.eps * A.atr[j])) continue;
      let back = -Infinity, deep = Infinity;
      for (let q = i + 1; q < j; q++) { back = Math.max(back, y(q)); deep = Math.min(deep, x(q)); }
      if (back - x(i) < RSI_DIV.swing * A.atr[j] || deep < x(j)) continue;
      const at = (X, q) => Math.min(d * X[q - 1], d * X[q], q < end ? d * X[q + 1] : Infinity), names = [];
      const same = running && j >= end - 1 && held?.d === d && held.t === C[j].t ? held.names : [];
      let points = 0;
      for (const [name, [least, full]] of rules) {
        const z = (at(A[name], j) - at(A[name], i)) / (name === 'CVD' ? (A.sum[j] - A.sum[i]) / 100 : 1);
        if (!(z >= (same.includes(name) ? DIV.hold : 1) * least)) continue;
        names.push(name);
        points += 0.5 + 0.5 * Math.min(1, Math.max(0, (z - least) / (full - least)));
      }
      if (names.length < DIV.least) continue;
      const k = Math.max(0, closed - j);
      out.push({ d, i, j, t: C[j].t, k, sure: closed - j >= RSI_PIVOT, pct: Math.min(99, Math.round((100 * points) / rules.length)), n: names.length, of: rules.length, names });
      break;
    }
  }
  return out.sort((a, b) => b.j - a.j || b.pct - a.pct);
}
