import { CandleSession, replay } from '../session/candleSession.js';
import { buildContext, tolerances } from '../session/context.js';

const H = 3_600_000;
export const BACKFILL_HOURS = 24;

/** Finished hours in the 24 hours before `before` that the history does not have, oldest first. */
export function missingHours(history, before, count = BACKFILL_HOURS) {
  const out = [];
  for (let t = before - count * H; t < before; t += H) if (!history.has(t)) out.push(t);
  return out;
}

/** Calibration samples of hours before openTime only (no look-ahead). */
export const samplesBefore = (samples, openTime) => (samples ? samples.filter((s) => s.t < openTime) : null);

/**
 * Rebuilds finished H1 candles from exchange data and saves them to the history,
 * marked backfilled. Their book comes from the 24-hour book cache, so it exists only
 * for seconds when a page was open; checkpoints without a book say so.
 *
 * api: { klines, klineRange }  books: BookStore  resolve(bars, open, tol): optional
 * Returns how many candles were saved.
 */
export async function backfillHours(openTimes, { api, history, books, getSamples, resolve, pause = async () => {} }) {
  if (!openTimes.length) return 0;
  const first = openTimes[0], last = openTimes[openTimes.length - 1];
  const [hours, minutes, bars5m] = await Promise.all([
    api.klines('1h', { startTime: first - 49 * H, endTime: last + H - 1, limit: 1000 }),
    api.klineRange('1m', 60_000, first - 61 * 60_000, last),
    api.klines('5m', { endTime: last - 1, limit: 1000 }),
  ]);
  let saved = 0;
  for (const openTime of openTimes) {
    if (history.has(openTime)) continue;
    const official = hours.find((b) => b.t === openTime);
    if (!official) continue;
    const seconds = await api.klineRange('1s', 1000, openTime, openTime + H);
    if (!seconds.length) continue;
    const context = buildContext({ openTime, hours, minutes, bars5m });
    if (resolve) await resolve(seconds, official.o, tolerances(official.o, context.atr1h));
    let before;
    const session = new CandleSession(openTime, official.o, context,
      () => (before ??= samplesBefore(getSamples(), openTime)));
    replay(session, seconds, books ? await books.between(openTime, openTime + H) : []);
    if (history.has(openTime)) continue; // saved live meanwhile: the live record wins
    history.save({ ...session.finalize(official), backfilled: true });
    saved++;
    await pause();
  }
  return saved;
}
