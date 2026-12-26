import { M5_MS } from './levels.js';

/*
 * The Break Watch: what became of the breaks of the key level (src/analyzers/levels.js), read from finished M5 candles alone. Pure. It foretells nothing.
 *  - A break: an M5 candle closes beyond the key level that stood on the chart when it opened, on the side that level guarded, and the candle before it had not.
 *  - The next `ahead` closes are watched. One of them back on the level's old side: FAKE, at once. All of them beyond: HELD. The word stands for `shown` candles more, then the break is gone.
 *  - The close that brings price back judges its break; it is not itself a break of the same level (which may guard the other side by then).
 * Why no forecast: in 2024 and 2025 (14,870 breaks) 63 of 100 came back within 30 minutes, and nothing known at the break's close told which better than its distance from the level, which the label's chance already
 * says (mockups/fake-breakout/README.md). It is not a chance to win.
 */
export const BREAKS = Object.freeze({
  /** The closes a break is watched for. */
  ahead: 6,
  /** The candles its word stands afterwards. */
  shown: 6,
  /** So many breaks at the most, the newest. */
  most: 2,
  /** Two prices so near (× ATR) are the same level (as levels.js holds one: a computed level moves a little with every candle). */
  same: 0.1,
});
/** The candles whose level has to be known: a break may still be shown so long after its candle opened, and the one it may have judged came up to `ahead` candles before. */
export const BREAK_HOLDS = 2 * BREAKS.ahead + BREAKS.shown;

/** What became of the break b until the candle opened at `now`: { …b, n, word, end }: n closes looked at (FAKE: the n-th came back), word null while it is watched, end: when it was judged; or null: a candle is missing. */
export function followBreak(b, closeOf, now) {
  for (let n = 1; n <= BREAKS.ahead; n++) {
    const t = b.t + n * M5_MS; if (t >= now) return { ...b, n: n - 1, word: null, end: now };
    const c = closeOf(t); if (!Number.isFinite(c)) return null;
    if (b.side * (c - b.price) <= 0) return { ...b, n, word: 'FAKE', end: t + M5_MS };
  }
  return { ...b, n: BREAKS.ahead, word: 'HELD', end: b.t + (BREAKS.ahead + 1) * M5_MS };
}

/**
 * holds: the key level at the opening of each of the last BREAK_HOLDS finished M5 candles, oldest first: { T: the candle's opening, price, side (1: it guards from below, a close above breaks it; -1: the other way),
 * atr }, price null: none; closeOf(t): the close of the M5 candle opened at t; now: the running candle's opening.
 * → the breaks to show, the newest first: [{ t: the breaking candle's opening, price, side, n, word }], or null: none.
 */
export function breakWatch({ holds, closeOf, now } = {}) {
  const all = [];
  for (const { T, price, side, atr } of holds ?? []) {
    if (!Number.isFinite(price) || !(T < now) || !(side * (closeOf(T) - price) > 0) || !(side * (closeOf(T - M5_MS) - price) <= 0)) continue;
    if (all.some((w) => T < w.end && Math.abs(w.price - price) <= BREAKS.same * atr)) continue;
    const w = followBreak({ t: T, price, side }, closeOf, now); if (w) all.push(w);
  }
  const out = all.filter((w) => w.word === null || now - w.end < BREAKS.shown * M5_MS).reverse().slice(0, BREAKS.most);
  return out.length ? out.map(({ t, price, side, n, word }) => ({ t, price: Math.round(price * 100) / 100, side, n, word })) : null;
}
