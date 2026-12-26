/*
 * What the designs show, out of the running M15 candle's 1-second bars alone, which the app has already (the Footprint's: src/data/footFeed.js). A whale second: 250,000 dollars or more were traded in it.
 * Measured (README.md): whose side such seconds were on is that of the real orders of 250,000 dollars or more in 91 to 94 of 100. Pure; it says what has happened and nothing of what comes.
 */
import { spreadOver, ROWS } from '../../../src/analyzers/footprint.js';
export const WHALE_USD = 250_000;
/** bars: { l, h, c, v, bv }. → { buy, sell: dollars in whale seconds, all: { buy, sell }, n: how many such seconds, side: 1, −1, 0 (less than a tenth apart), share: the leading side's %, part: their part of all the dollars, price: the leading side's average, cells: who and how much in each of the Footprint's steps } or null: no whale. */
export function whales(bars, foot) {
  const all = { buy: 0, sell: 0 }, big = { buy: 0, sell: 0 }, at = { buy: [0, 0], sell: [0, 0] }, cells = { buy: new Array(ROWS).fill(0), sell: new Array(ROWS).fill(0) }; let n = 0;
  for (const b of bars) {
    const buy = b.bv * b.c, sell = (b.v - b.bv) * b.c; all.buy += buy; all.sell += sell; if (buy + sell < WHALE_USD) continue;
    n++; big.buy += buy; big.sell += sell; at.buy[0] += b.bv * b.c * b.c; at.buy[1] += b.bv * b.c; at.sell[0] += (b.v - b.bv) * b.c * b.c; at.sell[1] += (b.v - b.bv) * b.c; if (foot) spreadOver(b, foot.lo, (foot.hi - foot.lo) / ROWS, cells.buy, cells.sell);
  }
  const sum = big.buy + big.sell; if (!n) return null; const d = (big.buy - big.sell) / sum, side = Math.abs(d) < 0.1 ? 0 : Math.sign(d), lead = d >= 0 ? 'buy' : 'sell';
  return { ...big, all, n, side, share: Math.round((100 * big[lead]) / sum), part: sum / (all.buy + all.sell), price: at[lead][0] / at[lead][1], cells };
}
