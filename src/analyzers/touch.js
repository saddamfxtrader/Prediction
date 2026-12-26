/*
 * Touch Probability: the chance that price touches the key level at least once in the next 30 minutes, read at an M1 close from the finished candles alone. Pure.
 *  - z: how far the level is from the last M1 close, in times of the usual size of a candle now, the one the Expected Move engine measures at the last M5 close (src/analyzers/expectedMove.js). The
 *    chance is e^-e^(a cubic of ln z): the farther the level, or the calmer the market, the smaller.
 *  - The last M1 candle touches the level: there is nothing left to say (null).
 *  - The four numbers were learnt once, on every minute of BTCUSDT in 2025 and at any distance from price, and then looked at once at the app's own key levels from 1 February to 13 July 2026, which
 *    they had never seen (170,851 readings; mockups/touch/README.md): price touched as often as it says, within 1.6 points at every chance, 0.7 on the average.
 * It is not a chance to win and it has no side: it does not say whether the level holds or breaks once price is there. It knows nothing of news.
 */
export const TOUCH = Object.freeze({
  /** The minutes ahead that the chance is for. */
  ahead: 30,
  /** The cubic of ln z, from its constant on. */
  curve: Object.freeze([-0.096104, 1.1242, 0.039235, -0.023904]),
  /** z is not read beyond these. */
  least: 0.05, most: 8,
});

/** bar: the last finished M1 candle { h, l, c }; level: a price; size: the usual size of a candle now, a share of the price. → whole %, 1 … 99; or null: the candle touches the level, or it is not known. */
export function touchChance({ bar, level, size } = {}) {
  if (!(bar?.l > 0) || !(bar.h >= bar.l) || !(bar.c > 0) || !(level > 0) || !(size > 0) || (bar.l <= level && bar.h >= level)) return null;
  const x = Math.log(Math.min(TOUCH.most, Math.max(TOUCH.least, Math.abs(Math.log(level / bar.c)) / size))), [a, b, c, d] = TOUCH.curve, p = 100 * Math.exp(-Math.exp(a + x * (b + x * (c + x * d))));
  return Number.isFinite(p) ? Math.min(99, Math.max(1, Math.round(p))) : null;
}
