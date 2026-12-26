/*
 * Expected Move: how far price is likely to go in the next 15 minutes, up or down, read at an M5 close from the finished candles alone. Pure.
 *  - `near`: the distance (dollars) that the whole way of the next three candles, every high and low, stays within half of the times; `far`: 8 times of 10.
 *  - The same up as down: it says how far, never which way, and it is not a chance to win.
 *  - How: the usual size of a candle (Parkinson: from its high and low) over the last 5 minutes, 15 minutes, hour, 4 hours and day, each with its weight, and the hour's own part (New York's clock,
 *    a workday or the weekend: the same quiet market moves more at the opening than at night). The logs are added up, so the distance is a share of the price.
 *  - The numbers were learnt once, on BTCUSDT M5 of January to December 2025, and then looked at once on 1 January to 13 July 2026, which they had never seen: price stayed within `near` 51.4 % and within
 *    `far` 79.9 % of the times (55,860 closes; mockups/expected-move/README.md). It knows nothing of news: a calm market's move may be far beyond both.
 */
const M5 = 300_000, H1 = 3_600_000, DAY = 288;
export const MOVE = Object.freeze({
  /** The candles ahead that the distances are for: 15 minutes. */
  ahead: 3,
  /** The newest candles that the usual size is taken over, and what each of them weighs. */
  windows: Object.freeze([1, 3, 12, 48, DAY]),
  weights: Object.freeze([0.059318, 0.16957, 0.3288, 0.2325, 0.10833]),
  /** The hour's part, New York's 0:00 … 23:00 on workdays, then on Saturday and Sunday. */
  clock: Object.freeze([
    -0.084719, -0.05181, -0.016017, 0.019428, -0.0091013, -0.056116, -0.054613, -0.0003008, 0.14103, 0.38476, 0.18406, 0.028942,
    0.015236, -0.0041922, -0.016965, 0.042756, -0.089091, -0.0094869, -0.149, -0.041026, 0.064067, 0.013212, -0.058327, -0.11089,
    -0.14706, -0.13374, -0.091585, -0.026344, -0.0041177, -0.026658, -0.068846, -0.046132, 0.011368, 0.080241, 0.012273, -0.01656,
    0.018237, -0.10559, -0.098904, -0.087075, 0.015156, 0.17534, -0.012505, 0.025016, 0.15392, -0.0070811, -0.013351, -0.11394]),
  /** The whole way stays within this many times the size: half of the times, 8 times of 10. */
  near: 0.97148, far: 1.5179,
  /** Added to every size: a candle that did not move at all has a log too. */
  floor: 1e-5,
});

const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23', weekday: 'short' });
/** Where a time stands in MOVE.clock: New York's hour, 24 more at the weekend (summer time is New York's own). */
export function clockOf(t) {
  const p = Object.fromEntries(NY.formatToParts(Math.floor(t / H1) * H1).map((x) => [x.type, x.value]));
  return Number(p.hour) + (p.weekday === 'Sat' || p.weekday === 'Sun' ? 24 : 0);
}

/**
 * C: the finished M5 candles, the oldest first; T: the close it is read at (the running candle's opening).
 * → { p: the last close, near, far: dollars from it }, or null: fewer than a day of candles, one missing among them, or the last one is not the one that closed at T.
 */
export function expectedMove(C, T) {
  const n = C?.length ?? 0;
  if (n < DAY || C[n - 1].t !== T - M5 || C[n - DAY].t !== T - DAY * M5) return null;
  let sum = 0, k = 0, y = MOVE.clock[clockOf(T)];
  MOVE.windows.forEach((w, i) => {
    for (; k < w; k++) { const b = C[n - 1 - k], x = Math.log(b.h / b.l); sum += (x * x) / (4 * Math.LN2); }
    y += MOVE.weights[i] * Math.log(Math.sqrt(sum / w) + MOVE.floor);
  });
  const p = C[n - 1].c, size = p * Math.exp(y);
  return size > 0 && Number.isFinite(size) ? { p, near: size * MOVE.near, far: size * MOVE.far } : null;
}
