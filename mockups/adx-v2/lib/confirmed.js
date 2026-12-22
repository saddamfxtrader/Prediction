/*
 * CONFIRMED (a mockup of step 6, chosen by tools/confirm.mjs): the second grade of a side, for every depth of every timeframe.
 * A depth's side is confirmed at a finished candle when
 *   it is Strong (level 3), not weakening and not ending, the swing of the depth's own size goes the same way, price is less than 0.3 of that
 *   size back from the swing's best, the best is no older than a fifth of the depth's length, and the next larger depth (for Main:
 *   Main of the next timeframe) is not against it.
 * Only finished candles up to that one are read: it never changes later. Works in the browser and in node.
 */
import { atrSeries } from '../../../src/analyzers/range.js';
import { trendBias } from '../../../src/analyzers/trendBias.js';
/** How many usual candles (ATRref) turn a swing of each depth: the middle one is as long as the depth (Train, lib/truth.js). */
export const SWING = { M1: { micro: 2.83, middle: 6.85, main: 14.4 }, M5: { micro: 2.81, middle: 6.1, main: 10.97 }, M15: { micro: 2.76, middle: 5.54, main: 11.09 } };
export const LENGTH = { micro: 7, middle: 26, main: 110 }, BACK = 0.3, YOUNG = 0.2, NEXT = { M1: 'M5', M5: 'M15' };

/** ATRref as the engine has it: the median of the last 200 ATR(14), from 50 on. */
function usual(list) {
  const atr = atrSeries(list, 14), w = [], out = new Float64Array(list.length);
  const at = (x) => { let a = 0, b = w.length; while (a < b) { const m = (a + b) >> 1; if (w[m] < x) a = m + 1; else b = m; } return a; };
  for (let i = 0; i < list.length; i++) { if (Number.isFinite(atr[i])) w.splice(at(atr[i]), 0, atr[i]); if (Number.isFinite(atr[i - 200])) w.splice(at(atr[i - 200]), 1); out[i] = w.length ? w[w.length >> 1] : NaN; }
  return out;
}
/** The swing at every candle of a list ({ h, l, c }): { dir, back (from its best, in m), age (of its best) }. */
export function swingOf(list, ref, m) {
  let d = 0, hi = 20, lo = 20; const out = [];
  for (let i = 0; i < list.length; i++) {
    if (i < 21) { out.push({ dir: 0, back: 0, age: 0 }); continue; }
    const q = list[i];
    if (d >= 0 && q.h >= list[hi].h) hi = i; else if (d <= 0 && q.l <= list[lo].l) lo = i;
    else if (d >= 0 && list[hi].h - q.l > m * ref[i]) { d = -1; lo = i; } else if (d <= 0 && q.h - list[lo].l > m * ref[i]) { d = 1; hi = i; }
    if (!d) { if (q.h >= list[hi].h) hi = i; if (q.l <= list[lo].l) lo = i; }
    const b = d > 0 ? hi : lo; out.push({ dir: d, back: (d > 0 ? list[b].h - q.c : q.c - list[b].l) / (m * ref[i]), age: i - b });
  }
  return out;
}
/** The engine's rows with `sure` on each depth. list: the finished candles, rows: trendHistory's, next: (t) => the next timeframe's Main side known when that candle closed. */
export function confirm(list, rows, tf, next = () => 0) {
  const ref = usual(list), W = Object.fromEntries(['micro', 'middle', 'main'].map((d) => [d, swingOf(list, ref, SWING[tf][d])])), from = list.length - rows.length;
  return rows.map((r, j) => {
    const ok = (d, over) => { const s = r[d], w = W[d][from + j]; return Boolean(s.side && Math.abs(s.level) === 3 && s.phase !== 'weakening' && s.phase !== 'ending' && w.dir === s.side && w.back < BACK && w.age <= YOUNG * LENGTH[d] && over !== -s.side); };
    return { ...r, micro: { ...r.micro, sure: ok('micro', r.middle.side) }, middle: { ...r.middle, sure: ok('middle', r.main.side) }, main: { ...r.main, sure: ok('main', next(r.t)) } };
  });
}
/** The card's answer with its grade: CONFIRMED when it has a side and M5's Main is confirmed. */
export function grade({ M5, M15 }) { const b = trendBias({ M5, M15 }); return { ...b, sure: Boolean(b.side && M5.main.sure) }; }
