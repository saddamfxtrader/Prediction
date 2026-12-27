import { atrSeries } from './range.js';
import { PATTERN_WEIGHTS } from './patternScoreTable.js';

/*
 * Pattern Score: whether the M5 candle that has just begun is said to close up or down, from the shapes of the last finished candles of M1, M5 and M15. Read once, at the close before it; that answer never changes after.
 *
 *  1. A candle is one of 12 kinds, in its own timeframe's ATR (Wilder's, 14: src/analyzers/range.js): its side, its body (small, middle or big), and whether it has a long wick at the end it was going to.
 *  2. The candle before the last and the last make one of 12 x 12 = 144 patterns a timeframe: exactly one at a time, so nothing is counted twice.
 *  3. Each pattern has a weight of its own (./patternScoreTable.js), learnt from what came after it, not from a book: the sides the books give were right 48.8 % of the times. So have the sizes of the last three candles.
 *  4. The three timeframes' weights together are the log-odds that the next M5 candle closes up. From PATTERN_SCORE.bar on (52.5 %) it speaks, from .strong on (54 %) strongly; under it it is as good as a coin (51.0 % right), and shown so.
 *
 * Measured once on five coins never looked at before (README, mockups/pattern-score/): 53.1 % of the times right, 54.3 % when strong. Not a chance to win.
 */
export const PATTERN_SCORE = Object.freeze({ bar: 0.10, strong: 0.16, small: 0.2, big: 0.7, wick: 0.35, atr: 14, back: 3, body: 3, reach: 3, fewest: 250 });
/** The timeframes read, and how long their candles are. */
export const PATTERN_FRAMES = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000 });

const clip = (x, a, b) => Math.min(b, Math.max(a, x)), top = (b) => Math.max(b.o, b.c), foot = (b) => Math.min(b.o, b.c);

/** A candle's kind, 0 … 11: 6 for one that rose, 2 or 4 for a middle or a big body, 1 for a long wick ahead. a: the ATR at it. */
export function kindOf(b, a) {
  const P = PATTERN_SCORE, up = b.c >= b.o, body = Math.abs(b.c - b.o) / a, wick = (up ? b.h - top(b) : foot(b) - b.l) / a;
  return (up ? 6 : 0) + (body < P.small ? 0 : body < P.big ? 2 : 4) + (wick > P.wick ? 1 : 0);
}

/** What one timeframe says: { pattern: 0 … 143, says: its part of the log-odds }, or null: fewer than PATTERN_SCORE.fewest candles in a row up to the last. candles: finished ones, oldest first; ms: how long one is. */
export function leanOf(candles, frame) {
  const P = PATTERN_SCORE, n = candles?.length ?? 0, ms = PATTERN_FRAMES[frame];
  if (n < P.fewest || candles[n - 1].t - candles[n - P.fewest].t !== (P.fewest - 1) * ms) return null;
  const A = atrSeries(candles, P.atr), a = A[n - 1], sizes = PATTERN_WEIGHTS.sizes[frame];
  if (!(a > 0) || !(A[n - 2] > 0)) return null;
  const pattern = kindOf(candles[n - 2], A[n - 2]) * 12 + kindOf(candles[n - 1], a);
  let says = PATTERN_WEIGHTS.patterns[frame][pattern];
  for (let q = 0; q < P.back; q++) {
    const b = candles[n - 1 - q];
    says += sizes[3 * q] * clip((b.c - b.o) / a, -P.body, P.body) + sizes[3 * q + 1] * clip((b.h - top(b)) / a, 0, P.reach) + sizes[3 * q + 2] * clip((foot(b) - b.l) / a, 0, P.reach);
  }
  return Number.isFinite(says) ? { pattern, says: says / 1e4 } : null;
}

/**
 * candles: { M1, M5, M15 }: the finished candles of each, the last M1 and M5 ones closed at the M5 close, the last M15 one closed by then.
 * → { score: the log-odds of up, side: 1 or −1, pct: whole %, how likely that side by its own count, speaks, strong, parts: { M1, M5, M15 }: each one's part of the log-odds }, or null: not known.
 */
export function patternScore(candles) {
  const parts = {};
  let score = PATTERN_WEIGHTS.base / 1e4;
  for (const frame of Object.keys(PATTERN_FRAMES)) {
    const x = leanOf(candles?.[frame], frame);
    if (!x) return null;
    parts[frame] = x.says; score += x.says;
  }
  const s = Math.abs(score);
  return { score, side: score > 0 ? 1 : -1, pct: Math.round(100 / (1 + Math.exp(-s))), speaks: s >= PATTERN_SCORE.bar, strong: s >= PATTERN_SCORE.strong, parts };
}
