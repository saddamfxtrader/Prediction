/*
 * What the trend lines can say of the next minutes, in percent. All of it from the engine's own numbers (src/analyzers/trend.js `v`, `side`); nothing of the
 * engine is changed. Learnt on 2023 – 2024 alone, checked on 2025 – June 2026 and on July – November 2026 (../README.md).
 */
const HOLD = [[0, 21], [0.075, 35], [0.15, 45], [0.3, 65], [0.45, 77], [0.6, 84], [0.8, 88], [1, 90], [1.25, 94], [1.5, 95], [2, 97]];
const share = (x) => 100 / (1 + Math.exp(-x)), whole = (p) => Math.min(99, Math.max(1, Math.round(p)));
/** M5 Main has a side: the chance that it keeps it through the next 30 minutes (six candles). */
export function lifeOf(q) {
  if (!q?.side || !Number.isFinite(q.v)) return null;
  const x = Math.min(2, Math.max(0, q.side * q.v)), i = Math.min(HOLD.length - 2, HOLD.findLastIndex(([k]) => k <= x)), [a, p] = HOLD[i], [b, r] = HOLD[i + 1];
  return whole(p + ((r - p) * (x - a)) / (b - a));
}
/** M5 Main has none: the chance that within the next 30 minutes it takes the side its number leans to. */
export function birthOf(q) {
  if (!q || q.side || !Number.isFinite(q.v)) return null;
  const a = Math.abs(q.v); return { side: Math.sign(q.v) || 1, p: whole(share(-2.519 + 3.871 * a + 2.543 * a * a)) };
}
/** What one usual candle's way of the price adds to a depth's number, and the limits where a side starts and ends (src/analyzers/trendLife.js TREND_RULES). */
const PER = { micro: (2 / 5) * Math.sqrt(4) / 1.0118, middle: (2 / 14) * Math.sqrt(13) / 1.0081, main: (2 / 56) * Math.sqrt(55) / 0.9669 }, ON = 0.6, OFF = { micro: 0.2, middle: 0, main: 0 };
/** The running M5 candle shows another side than the closed one, or none: the chance that it still does when it closes. left: seconds to the close. One formula for the three depths: how far past the limit, in usual candles, against the time left. */
export function stayOf(d, was, now, left) {
  if (!was || !now || now.side === was.side || !Number.isFinite(now.v)) return null;
  const m = Math.max(1 / 60, left / 60), x = now.side ? (now.side * now.v - ON) / PER[d] : (OFF[d] - was.side * now.v) / PER[d], z = Math.min(2, Math.max(0, x) / Math.sqrt(m));
  return { side: now.side, gone: !now.side, p: whole(share(now.side ? 0.218 + 3.335 * z : 0.227 + 4.296 * z)) };
}
