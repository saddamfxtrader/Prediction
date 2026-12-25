import { trendHistory } from './trend.js';
import { trendBias } from './trendBias.js';
import { rsiSeries } from './rsi.js';
import { groupCandles } from './levels.js';

/*
 * The dip inside a trend, and its mirror, the run that is not to be chased. Pure and stateless: finished candles in, one reading out.
 * At an M5 close, for a trend up (a trend down: everything mirrored):
 *   trend   the last finished H1 candle's EMA 9 is over its EMA 21, M15's Main (src/analyzers/trend.js) is not down, and the trend card
 *           (src/analyzers/trendBias.js) does not say DOWN: it says UP or waits
 *   dip     RSI 3 of the last finished M15 candle is under 20, and this M5 close is under each of the 12 closes before it
 *   chase   the other way round: RSI 3 over 80, and this M5 close is over each of the 12 closes before it
 * strong: a dip whose M5 candle closed together with an M15 candle. H1 is put together from the M15 candles, so nothing more is asked for.
 * It says when to look at the chart, not what comes next. How it was found and measured: research/dip/README.md.
 */
export const DIP = Object.freeze({ fast: 9, slow: 21, rsi: 3, low: 20, back: 12 });
const M5 = 300_000, M15 = 900_000, H1 = 3_600_000;

const emaLast = (closes, n) => { let e = closes[0]; for (const c of closes) e += (2 / (n + 1)) * (c - e); return e; };

/**
 * The reading at T, the close of an M5 candle. m5, m15: finished candles, oldest first, the last ones being those that were the last
 * finished at T (anything else, a candle that has not come yet: null). → { t: T, side: the trend's (+1, −1), kind: 'dip' | 'chase', strong } or null.
 */
export function dipReading(m5, m15, T) {
  if (!(m5?.length > DIP.back) || !m15?.length || m5.at(-1).t !== T - M5 || m15.at(-1).t !== Math.floor(T / M15) * M15 - M15) return null;
  const hours = groupCandles(m15, M15, H1);
  if (hours.at(-1)?.t !== Math.floor(T / H1) * H1 - H1) return null;
  const closes = hours.map((b) => b.c), side = Math.sign(emaLast(closes, DIP.fast) - emaLast(closes, DIP.slow));
  const v = rsiSeries(m15.map((b) => b.c), DIP.rsi).values.at(-1), x = side > 0 ? v : 100 - v, s = x < DIP.low ? 1 : x > 100 - DIP.low ? -1 : 0; // s: +1 against the trend, −1 with it
  if (!side || !s) return null;
  const now = m5.at(-1).c, before = m5.slice(-1 - DIP.back, -1);
  if (!before.every((b) => s * side * now < s * side * b.c)) return null;
  const low = trendHistory(m5, 'M5')?.rows.at(-1), high = trendHistory(m15, 'M15')?.rows.at(-1);
  if (!low || !high || high.main.side === -side || trendBias({ M5: low, M15: high }).side === -side) return null;
  return Object.freeze({ t: T, side, kind: s > 0 ? 'dip' : 'chase', strong: s > 0 && T % M15 === 0 });
}
