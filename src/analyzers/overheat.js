/*
 * Overheat: price has run one way on M1 until it is hot, and is said to go back in the next five minutes. Pure.
 *  - Every finished M1 candle's move (close to close) warms its own side; the warmth halves every 3 minutes. It is counted in the usual minute's move of the last 960 minutes: at 1 or more of it one side
 *    is hotter than the other than it usually gets, and the other side is said. Nothing is learnt but these numbers.
 *  - Looked at once on BNB, DOGE and ADA, 14 August to 20 December 2026, coins and days never opened before, it passed all five conditions written before (mockups/overheat/README.md): price went back in the
 *    next five minutes 54.9 % of the times (53.4 to 56.4), 24,431 times. BTC, looked at while the rule was made: 53.4 % in 2025, 54.9 and 56.1 % from January to 13 July 2026. Later days of BTC are not measured.
 *  - A hotter one was not a surer one, so the picture does not say how hot. It is hot about one minute in twenty, half of the times for one minute only, and the first seconds are the best.
 *  - One mark among many, not a chance to win: five minutes paid less than double need more than that.
 */
import { M1_MS } from './levels.js';

/** half: minutes in which the warmth halves; warm: the moves that warm (older ones are nothing any more); usual: the minutes of the usual move; bar: hot from here on; run, back: the run that heated it goes back while the heat was this much, at most so many minutes. */
export const HEAT = Object.freeze({ half: 3, warm: 60, usual: 960, bar: 1, run: 0.35, back: 35 });

/** m1: finished M1 candles, the oldest first; end: read at the close of the one before this index. → how much hotter the up side is (below 0: the down side), or null: too few candles, or one missing among them. */
export function heatAt(m1, end = m1?.length ?? 0) {
  const { half, warm, usual } = HEAT, from = end - usual - 1, k = 0.5 ** (1 / half);
  if (!(from >= 0) || m1[end - 1].t !== m1[from].t + usual * M1_MS) return null;
  let all = 0, heat = 0;
  for (let i = from + 1; i < end; i++) {
    const r = Math.log(m1[i].c / m1[i - 1].c);
    all += Math.abs(r);
    if (i >= end - warm) heat = heat * k + (1 - k) * r;
  }
  return all > 0 && Number.isFinite(heat) ? heat / (all / usual) : null;
}

/** → { side: 1 up, −1 down: where it is said to go, against the run; heat: 1 or more; from: when the run that heated it began; t: the close it is read at }, or null: not hot, or not known. */
export function overheat(m1) {
  const n = m1?.length ?? 0, h = heatAt(m1, n);
  if (h === null || Math.abs(h) < HEAT.bar) return null;
  const run = Math.sign(h);
  let i = 1; // (minutes back: the first one that was as warm to that side already)
  for (; i < HEAT.back; i++) { const was = heatAt(m1, n - i); if (was === null || was * run < HEAT.run) break; }
  return { side: -run, heat: Math.abs(h), from: m1[n - i].t - M1_MS, t: m1[n - 1].t + M1_MS };
}
