/*
 * The dip inside a trend: the rule the search of README.md ended with. Pure: finished candles in, moments out. No money, no order.
 *
 * At an M5 close, for the side d (+1 up, −1 down: everything mirrored):
 *   trend   the last finished H1 candle's EMA 9 is on d's side of its EMA 21; M15's Main (src/analyzers/trend.js) is not against d
 *   dip     RSI 3 of the last finished M15 candle is under 20 (down: over 80), and this M5 close is under each of the 12 closes before it
 *   card    the trend card (src/analyzers/trendBias.js) does not say the other way: it says d or waits
 * The bet is on d for the next M5 candle. chase is the mirror of the dip in the same trend: price has just run d's way.
 */
import { trendHistory } from '../../src/analyzers/trend.js';
import { trendBias } from '../../src/analyzers/trendBias.js';
import { rsiSeries } from '../../src/analyzers/rsi.js';
import { groupCandles } from '../../src/analyzers/levels.js';

export const DIP = Object.freeze({ fast: 9, slow: 21, rsi: 3, low: 20, back: 12 });
const M5 = 300_000, M15 = 900_000, H1 = 3_600_000;

const emaSeries = (closes, n) => { let e = closes[0]; return closes.map((c) => (e += (2 / (n + 1)) * (c - e))); };
/** The value of the last candle of length ms finished at T, out of a Map by open time. */
const at = (map, T, ms) => map.get(Math.floor(T / ms) * ms - ms);

/**
 * The moments of a trend, from finished candles (m5, m15: oldest first): Map T (the M5 close, the open of the candle to bet on) →
 * { side: the trend's, kind: 'dip' | 'chase', card: −1 the trend card says the other way, 0 it waits, 1 it says the same, quarter: M15 closed with it }.
 * chase is the dip's mirror inside the same trend: price has just run the trend's way.
 */
export function moments(m5, m15) {
  const hours = groupCandles(m15, M15, H1), closes = hours.map((b) => b.c), fast = emaSeries(closes, DIP.fast), slow = emaSeries(closes, DIP.slow);
  const way = new Map(hours.map((b, i) => [b.t, Math.sign(fast[i] - slow[i])])), out = new Map(), rows = (list, id) => new Map((trendHistory(list, id)?.rows ?? []).map((r) => [r.t, r]));
  const high = rows(m15, 'M15'), five = rows(m5, 'M5'), r = rsiSeries(m15.map((b) => b.c), DIP.rsi).values, rsi = new Map(m15.map((b, i) => [b.t, r[i]]));
  for (let i = DIP.back; i < m5.length; i++) {
    const T = m5[i].t + M5, d = at(way, T, H1), up = at(high, T, M15), v = at(rsi, T, M15), row = five.get(m5[i].t);
    if (!d || !up || !row || up.main.side === -d) continue;
    const x = d > 0 ? v : 100 - v, s = x < DIP.low ? 1 : x > 100 - DIP.low ? -1 : 0; // s: +1 under all the closes before it, −1 over them
    if (!s) continue;
    let far = true;
    for (let k = 1; k <= DIP.back && far; k++) far = s * d * m5[i].c < s * d * m5[i - k].c;
    if (far) out.set(T, { side: d, kind: s > 0 ? 'dip' : 'chase', card: d * trendBias({ M5: row, M15: up }).side, quarter: T % M15 === 0 });
  }
  return out;
}

/** Map T → +1 or −1, only where there is a dip and the trend card does not say the other way. */
export const dips = (m5, m15) => new Map([...moments(m5, m15)].filter(([, x]) => x.kind === 'dip' && x.card >= 0).map(([T, x]) => [T, x.side]));
