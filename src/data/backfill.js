import { timeframe } from '../config.js';
import { CandleSession, replay } from '../session/candleSession.js';
import { buildContext, tolerances } from '../session/context.js';

/** H1: the last 24 finished hours. Other timeframes: TIMEFRAMES[id].backfill candles. */
export const BACKFILL_HOURS = 24;

/** Finished candles of tf (default H1) in the `count` candles before `before` that the history lacks, oldest first. */
export function missingCandles(history, before, count, tfIn) {
  const tf = timeframe(tfIn ?? history?.tf);
  const n = count ?? tf.backfill;
  const out = [];
  for (let t = before - n * tf.ms; t < before; t += tf.ms) if (!history.has(t)) out.push(t);
  return out;
}

/** Finished hours in the 24 hours before `before` that the history does not have, oldest first. */
export const missingHours = (history, before, count = BACKFILL_HOURS) => missingCandles(history, before, count, 'H1');

/** Calibration samples of candles before openTime only (no look-ahead). */
export const samplesBefore = (samples, openTime) => (samples ? samples.filter((s) => s.t < openTime) : null);

/**
 * Bars of `interval` (length `ms`) that cover [from, to): one request when 1000 bars
 * ending at `to` reach back far enough (always the case for H1), else paginated.
 */
async function barsCovering(api, interval, ms, from, to) {
  if ((to - from) / ms <= 1000) return api.klines(interval, { endTime: to - 1, limit: 1000 });
  return api.klineRange(interval, ms, from, to);
}

const INTERVAL_MS = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000 };

/**
 * Rebuilds finished candles of one timeframe from exchange data and saves them to the
 * history, marked backfilled. Their book comes from the 24-hour book cache, so it exists
 * only for seconds when a page was open; checkpoints without a book say so.
 *
 * api: { klines, klineRange }  books: BookStore  resolve(bars, open, tol): optional
 * tf: timeframe (default: the history's, else H1).
 * Returns how many candles were saved.
 */
export async function backfillHours(openTimes, { api, history, books, getSamples, resolve, pause = async () => {}, tf: tfIn }) {
  if (!openTimes.length) return 0;
  const tf = timeframe(tfIn ?? history?.tf);
  const cal = tf.calibration;
  const first = openTimes[0], last = openTimes[openTimes.length - 1];
  const blockFrom = first - (cal.lookback + 49) * cal.blockMs;
  const sameRange = tf.rangeInterval === cal.interval;
  const rangeMs = INTERVAL_MS[tf.rangeInterval];
  const [candles, minutes, blocks, ranges] = await Promise.all([
    api.klines(tf.interval, { startTime: first - (tf.contextCandles + 1) * tf.ms, endTime: last + tf.ms - 1, limit: 1000 }),
    api.klineRange('1m', 60_000, first - (tf.contextMinutes + 1) * 60_000, last),
    barsCovering(api, cal.interval, cal.blockMs, blockFrom, last),
    sameRange ? null : barsCovering(api, tf.rangeInterval, rangeMs, first - 50 * rangeMs, last),
  ]);
  let saved = 0;
  for (const openTime of openTimes) {
    if (history.has(openTime)) continue;
    const official = candles.find((b) => b.t === openTime);
    if (!official) continue;
    const seconds = await api.klineRange('1s', 1000, openTime, openTime + tf.ms);
    if (!seconds.length) continue;
    const context = buildContext({ openTime, candles, minutes, blocks, ranges: ranges ?? blocks }, tf);
    if (resolve) await resolve(seconds, official.o, tolerances(official.o, context.atr, tf));
    let before;
    const session = new CandleSession(openTime, official.o, context,
      () => (before ??= samplesBefore(getSamples(), openTime)), tf);
    replay(session, seconds, books ? await books.between(openTime, openTime + tf.ms) : []);
    if (history.has(openTime)) continue; // saved live meanwhile: the live record wins
    history.save({ ...session.finalize(official), backfilled: true });
    saved++;
    await pause();
  }
  return saved;
}
