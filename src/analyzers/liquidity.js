/*
 * Draw on Liquidity: the nearest pool above the price (BSL) and the nearest below it (SSL), and the chance which of the two price reaches FIRST. Pure.
 *  - A pool: the price of a swing high (or low) of M15 of the last 5 days, by the app's own rule (src/analyzers/levels.js swingsOf), that price has not been at since. In SMC's words stops wait there;
 *    whether they really do nobody can see.
 *  - The chance that the one above comes first is the distance to the one below as a share of both: the nearer one is the likelier one. Nothing is learnt.
 *  - Looked at once on 1 January to 13 July 2026, at 52,324 M5 closes (mockups/liquidity-draw/README.md), it passed all the conditions written before: it came as often as said, 0.7 points off on the average, 1.5 at most.
 *  - It is no vote for a trade: five minutes begun to its side when it said 70 or more were won 47.6 % of the times, and the pool itself does not draw price (reached before a price as far on the other
 *    side 48.5 % of the times). The first of the two is reached after 71 minutes in the middle.
 */
import { swingsOf, M15_MS } from './levels.js';

/** keep: M15 candles whose swings count (5 days); wing: the lower (higher) candles a swing needs on each side of it. */
export const LIQUIDITY = Object.freeze({ keep: 480, wing: 2 });

/**
 * The pools finished candles have left untouched. m15: finished M15 candles; m5: the finished M5 candles after them (none: []).
 * → { up, down }: their prices, the nearest first, or null: fewer candles than 5 days need.
 */
export function poolsOf(m15, m5 = []) {
  const { keep, wing } = LIQUIDITY;
  if (!(m15?.length >= keep + 2 * wing)) return null;
  const list = m15.slice(-keep - 2 * wing), from = list.at(-1).t + M15_MS - keep * M15_MS, up = [], down = [];
  let hi = Math.max(...m5.map((b) => b.h)), lo = Math.min(...m5.map((b) => b.l)), j = list.length; // (how far price has been since; of no candle: nowhere)
  for (const s of swingsOf(list, wing, M15_MS).reverse()) { // the newest first: what is still untouched farther back lies farther out
    while (j > s.j + 1) { j--; hi = Math.max(hi, list[j].h); lo = Math.min(lo, list[j].l); }
    if (s.t < from) break;
    if (s.high && s.price > hi) up.push(s.price);
    if (!s.high && s.price < lo) down.push(s.price);
  }
  return { up, down };
}

/** pools: poolsOf's; running: the running M5 candle so far { h, l, c }, c the price now. → { side: 1 the one above first, −1 the one below, pct: whole %, 50 … 99, up, down: their prices }, or null: one of the two is not there, or not known. */
export function drawOnLiquidity(pools, running) {
  if (!pools || !(running?.l > 0) || !(running.c >= running.l) || !(running.h >= running.c)) return null;
  const up = pools.up.find((p) => p > running.h), down = pools.down.find((p) => p < running.l);
  if (!up || !down) return null;
  const a = Math.log(up / running.c), b = Math.log(running.c / down), share = (100 * b) / (a + b), side = share >= 50 ? 1 : -1;
  return { side, pct: Math.min(99, Math.round(side > 0 ? share : 100 - share)), up, down };
}
