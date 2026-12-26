/*
 * Draw on Liquidity: the nearest pool above the price (BSL) and below it (SSL), and which one is reached first. Pure; the same rule as tools/measure.py.
 *  - A pool: a swing high (low) of M15 of the last 5 days, by the app's own rule (src/analyzers/levels.js swingsOf), that price has not been at since. Whether orders really wait there nobody can see.
 *  - The chance that the one above comes first: the distance to the one below, as a share of both. Nothing is learnt. Not a direction to enter, not a chance to win.
 */
import { swingsOf } from '../../../src/analyzers/levels.js';
export const DRAW = Object.freeze({ keep: 480 }); // M15 candles: 5 days
/** m15, m5: finished candles; running: the running M5 candle; price: now. → { side: 1 above, -1 below: the likelier one, pct: 50 … 99, up, down: { price, t } } or null: one of them is not there. */
export function drawOnLiquidity({ m15, m5, running, price }) {
  const M = 9e5, list = m15.slice(-DRAW.keep - 4), T = list.at(-1).t + M, from = T - DRAW.keep * M, later = [...m5.filter((b) => b.t >= T), ...(running ? [running] : [])]; let up = null, down = null;
  for (const s of swingsOf(list, 2, M)) {
    if (s.t < from || [...list.slice(s.j + 1), ...later].some((b) => (s.high ? b.h >= s.price : b.l <= s.price))) continue;
    if (s.high ? !up || s.price < up.price : !down || s.price > down.price) { if (s.high) up = { price: s.price, t: s.t }; else down = { price: s.price, t: s.t }; }
  }
  if (!up || !down || !(price < up.price) || !(price > down.price)) return null;
  const a = Math.log(up.price / price), b = Math.log(price / down.price), share = (100 * b) / (a + b), side = share >= 50 ? 1 : -1; return { side, pct: Math.min(99, Math.round(side > 0 ? share : 100 - share)), up, down };
}
