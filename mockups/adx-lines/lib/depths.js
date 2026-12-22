/*
 * The M5 depths a real moment had (the model's `adx`), from the app's own feed as it was before the trend engine v2 (mockups/adx-v2/before/trendFeed.js) fed with kept
 * candles instead of the exchange: every candle measured, the running one as it stands.
 */
import { TrendFeed, TREND_FIRST } from '../../adx-v2/before/trendFeed.js';

/** done: the finished M5 candles (oldest first), running: the candle after them so far. → { t, rows, ahead } (TrendFeed.depths). */
export async function depthsAt(done, running) {
  const candles = [...done.slice(1 - TREND_FIRST), running], now = running.t + 2_000;
  const exchange = { klines: async (interval, { limit }) => (interval === '5m' ? candles.slice(-limit) : []) };
  const feed = new TrendFeed({ now: () => now, exchange });
  feed.tick();
  await new Promise((r) => setTimeout(r, 0));
  for (let k = 0; k * 60 < TREND_FIRST; k++) feed.tick(); // the older candles, a part at a time
  return feed.depths({ recent: done.slice(-60), running });
}
