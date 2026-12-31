import { TREND_LENGTH, TREND_NOISE } from './trend.js';
import { TREND_RULES } from './trendLife.js';
import { percent } from './trendSure.js';

/*
 * What M5's trend says of the next minutes, in percent, read from the trend engine's own states (src/analyzers/trend.js); nothing of the
 * engine changes. src/analyzers/trendSure.js says how sure a trend is NOW; this says what becomes of the LINE:
 *  - soonOf   Main has a side: the chance that it keeps it through the next 30 minutes (six candles). It has none: the chance that within
 *             them it takes the side its number leans to.
 *  - stayOf   the running candle shows another side than the finished one, or none any more: the chance that it still does at its close.
 * Learnt on Binance BTCUSDT 2023 – 2024 alone and checked on 2025 – June 2026 and July – November 2026 (mockups/line-future/README.md:
 * what is said and what happened are 0 – 4 points apart; for a side that has only just appeared in the running candle it says up to 9 too much).
 * Only for M5: the other timeframes' numbers were not learnt. It is not where price goes, and no chance to win a trade.
 */

/** The candles soonOf looks ahead: 30 minutes of M5. */
export const SOON_CANDLES = 6;
/** Of 100 candles on which Main's number, its side's way, is this, how many kept the side for six more (straight between two). */
const HOLD = Object.freeze([[0, 21], [0.075, 35], [0.15, 45], [0.3, 65], [0.45, 77], [0.6, 84], [0.8, 88], [1, 90], [1.25, 94], [1.5, 95], [2, 97]]);
/** The curves 1 / (1 + e^−(a + b·x + c·x²)): a Main being born (x: its number's size), a side come and a side gone in the running candle (x: stayOf's). */
const BORN = [-2.519, 3.871, 2.543], COME = [0.218, 3.335, 0], GONE = [0.227, 4.296, 0];
const curve = ([a, b, c], x) => 1 / (1 + Math.exp(-(a + b * x + c * x * x)));
/** From this far on (stayOf's x) nothing more is learnt. */
const FAR = 2;

/** Main's state ({ side, v }) → { side, p: 1 … 99, birth: it has no side yet }, or null: unknown. */
export function soonOf(q) {
  if (!q || !Number.isFinite(q.v) || ![-1, 0, 1].includes(q.side)) return null;
  if (!q.side) return { side: q.v < 0 ? -1 : 1, p: percent(curve(BORN, Math.abs(q.v))), birth: true };
  const x = Math.min(HOLD.at(-1)[0], Math.max(0, q.side * q.v)), i = HOLD.findIndex(([v], k) => k > 0 && x <= v), [a, p] = HOLD[i - 1], [b, r] = HOLD[i];
  return { side: q.side, p: percent((p + ((r - p) * (x - a)) / (b - a)) / 100), birth: false };
}

/** What a price one usual candle further away adds to a depth's number (M5). */
const PER = Object.freeze(Object.fromEntries(Object.entries(TREND_LENGTH).map(([d, n]) => [d, ((2 / (n + 1)) * Math.sqrt(n)) / TREND_NOISE.M5[d]])));

/**
 * A depth's state at the finished candle (was) and as the running one stands (now); left: the seconds to its close. →
 * { side: the running one's (0: the side is gone), p: 1 … 99 }, or null: it is the same side, or something is unknown.
 * One rule for the three depths: how far past the limit where a side starts (ends) the number is, in usual candles, against
 * the root of the minutes left, as that is how far price still moves in them.
 */
export function stayOf(d, was, now, left) {
  if (!was || !now || !PER[d] || was.side === now.side || !Number.isFinite(now.v) || !Number.isFinite(left)) return null;
  const { on, off } = TREND_RULES[d], past = now.side ? now.side * now.v - on : off - was.side * now.v;
  const x = Math.min(FAR, Math.max(0, past) / PER[d] / Math.sqrt(Math.max(1, left) / 60));
  return { side: now.side, p: percent(curve(now.side ? COME : GONE, x)) };
}
