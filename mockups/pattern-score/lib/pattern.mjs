/*
 * Pattern Score: at an M5 close, whether the next M5 candle is said to close up or down, from the shapes of the last finished candles of M1, M5 and M15.
 * A candle is one of 12 kinds (side, body small / middle / big, a long wick at the end it was going to or not), in its timeframe's own ATR(14); the one before and the last: one of 12 x 12 = 144 patterns a timeframe.
 * Each pattern has a weight of its own, and so have the sizes of the last 3 candles (weights: ../data/weights.json, learnt once on BTC, ETH, SOL and XRP to mid 2026). The sum is the log-odds of up.
 * It speaks at BAR or more (52.5 %), strongly at STRONG (54 %). ATR: atrSeries of src/analyzers/range.js.
 */
import { atrSeries } from '../../../src/analyzers/range.js';
export const BAR = 0.10, STRONG = 0.16, SMALL = 0.2, BIG = 0.7, WICK = 0.35, ATR = 14, BACK = 3, FEWEST = 250;
const clip = (x, a, b) => Math.min(b, Math.max(a, x)), top = (b) => Math.max(b.o, b.c), foot = (b) => Math.min(b.o, b.c);
/** 0 … 11. a: the ATR at the candle. */
export function kindOf(b, a) { const up = b.c >= b.o, body = Math.abs(b.c - b.o) / a, wick = (up ? b.h - top(b) : foot(b) - b.l) / a; return (up ? 6 : 0) + (body < SMALL ? 0 : body < BIG ? 2 : 4) + (wick > WICK ? 1 : 0); }
/** One timeframe: { pattern: 0 … 143, says: its log-odds }, or null. candles: finished ones. */
export function lean(candles, patterns, sizes) {
  const n = candles.length; if (n < FEWEST) return null; const A = atrSeries(candles, ATR), a = A[n - 1]; if (!(a > 0) || !(A[n - 2] > 0)) return null;
  const pattern = kindOf(candles[n - 2], A[n - 2]) * 12 + kindOf(candles[n - 1], a); let says = patterns[pattern];
  for (let q = 0; q < BACK; q++) { const b = candles[n - 1 - q]; says += sizes[3 * q] * clip((b.c - b.o) / a, -3, 3) + sizes[3 * q + 1] * clip((b.h - top(b)) / a, 0, 3) + sizes[3 * q + 2] * clip((foot(b) - b.l) / a, 0, 3); }
  return { pattern, says: says / 1e4 };
}
/** C: { M1, M5, M15 }: finished candles ({ t, o, h, l, c }), the last ones closed at the M5 close (M15: the last one closed by then). → { score, side, pct, strong, speaks, parts } or null. */
export function patternScore(C, W) {
  const parts = {}; let score = W.base / 1e4; for (const t of ['M1', 'M5', 'M15']) { const x = lean(C[t], W.patterns[t], W.sizes[t]); if (!x) return null; parts[t] = x; score += x.says; }
  const s = Math.abs(score); return { score, side: score > 0 ? 1 : -1, pct: 100 / (1 + Math.exp(-s)), speaks: s >= BAR, strong: s >= STRONG, parts };
}
