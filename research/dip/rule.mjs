/*
 * The dip inside a trend: the rule the search of README.md ended with. Pure: finished candles in, sides out. No money, no order.
 *
 * At an M5 close, for the side d (+1 up, −1 down: everything mirrored):
 *   trend   the last finished H1 candle's EMA 9 is on d's side of its EMA 21, and M15's Main (src/analyzers/trend.js) is not against d
 *   dip     RSI 3 of the last finished M15 candle is under 20 (down: over 80), and this M5 close is under each of the 12 closes before it
 * The bet is on d for the next M5 candle.
 */
import { trendHistory } from '../../src/analyzers/trend.js';
import { rsiSeries } from '../../src/analyzers/rsi.js';
import { groupCandles } from '../../src/analyzers/levels.js';

export const DIP = Object.freeze({ fast: 9, slow: 21, rsi: 3, low: 20, back: 12 });
const M5 = 300_000, M15 = 900_000, H1 = 3_600_000;

const emaSeries = (closes, n) => { let e = closes[0]; return closes.map((c) => (e += (2 / (n + 1)) * (c - e))); };
/** The value of the last candle of length ms finished at T, out of a Map by open time. */
const at = (map, T, ms) => map.get(Math.floor(T / ms) * ms - ms);

/** Map T (the M5 close, the open of the candle to bet on) → +1 or −1, only where there is a dip. m5, m15: finished candles, oldest first. */
export function dips(m5, m15) {
  const hours = groupCandles(m15, M15, H1), closes = hours.map((b) => b.c), fast = emaSeries(closes, DIP.fast), slow = emaSeries(closes, DIP.slow);
  const way = new Map(hours.map((b, i) => [b.t, Math.sign(fast[i] - slow[i])])), out = new Map();
  const main = new Map((trendHistory(m15, 'M15')?.rows ?? []).map((r) => [r.t, r.main.side]));
  const r = rsiSeries(m15.map((b) => b.c), DIP.rsi).values, rsi = new Map(m15.map((b, i) => [b.t, r[i]]));
  for (let i = DIP.back; i < m5.length; i++) {
    const T = m5[i].t + M5, d = at(way, T, H1), side = at(main, T, M15), v = at(rsi, T, M15);
    if (!d || side === undefined || side === -d || !((d > 0 ? v : 100 - v) < DIP.low)) continue;
    let low = true;
    for (let k = 1; k <= DIP.back && low; k++) low = d * m5[i].c < d * m5[i - k].c;
    if (low) out.set(T, d);
  }
  return out;
}
