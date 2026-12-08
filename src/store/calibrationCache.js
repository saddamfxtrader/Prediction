/**
 * The bar history behind Close Estimate, cached between visits, one entry per timeframe
 * (TIMEFRAMES[id].calibration: H1 = 120 days of 5m bars under 'calibration-5m'; the other
 * timeframes use their own interval, length and key, so no timeframe overwrites another).
 *
 * The exchange almost never changes an old bar, so:
 *  - within 24 hours of the last download only the new bars are fetched (usually one request);
 *  - once a day the last RECENT_DAYS days are fetched again (a bar corrected lately is fixed);
 *  - once a week (FULL_REFRESH_MS) everything is downloaded again.
 * Rows are [t, o, c, v]: buildSamples() reads t, o, c; the volume gives the same-hour volume
 * baseline (src/session/levels.js sameHourVolume). A cache of the older [t, o, c] rows is
 * not valid any more, so it is downloaded again once.
 */
export const CALIBRATION_KEY = 'calibration-5m';
export const FULL_REFRESH_MS = 7 * 24 * 3_600_000;
export const RECENT_REFRESH_MS = 24 * 3_600_000;
export const RECENT_DAYS = 3;
const H1_BARS = { step: 300_000, lookback: 288 };

const valid = (c) => c && Number.isFinite(c.fullAt) && Array.isArray(c.bars)
  && c.bars.every((b) => Array.isArray(b) && b.length === 4 && b.every(Number.isFinite));

/** Cached bars -> { t, o, c, v } bars. */
export const unpackBars = (rows) => rows.map(([t, o, c, v]) => ({ t, o, c, v }));

/**
 * What to download now. full = true: everything from `from`.
 * Otherwise only [start, end), possibly empty; recent = true: the last RECENT_DAYS days again.
 * bars: { step: bar length in ms, lookback: bars needed before the first candle } (default H1: 5m, 288).
 */
export function plan(cached, now, from, end, { step = H1_BARS.step, lookback = H1_BARS.lookback } = {}) {
  if (!valid(cached) || !cached.bars.length || now - cached.fullAt >= FULL_REFRESH_MS
    || cached.bars[0][0] > from + step * lookback) {
    return { full: true, start: from, end };
  }
  if (now - (cached.recentAt ?? cached.fullAt) >= RECENT_REFRESH_MS) {
    return { full: false, recent: true, start: Math.max(from, end - RECENT_DAYS * 86_400_000), end };
  }
  const last = cached.bars[cached.bars.length - 1][0];
  return { full: false, start: last + step, end };
}

/** Merge old rows with new bars, keep [from, end), sorted, one row per time (new bars win). */
export function merge(rows, fresh, from, end) {
  const byT = new Map();
  for (const r of rows) byT.set(r[0], r);
  for (const b of fresh) byT.set(b.t, [b.t, b.o, b.c, Number.isFinite(b.v) ? b.v : 0]);
  return [...byT.values()].filter((r) => r[0] >= from && r[0] < end).sort((a, b) => a[0] - b[0]);
}

/** key: the timeframe's calibration.cacheKey (default H1). onError: told when reading fails. */
export async function readCache(backend, key = CALIBRATION_KEY, onError = null) {
  try {
    const c = await backend.getKV(key);
    return valid(c) ? c : null;
  } catch (e) { onError?.(e); return null; }
}

export async function writeCache(backend, value, key = CALIBRATION_KEY, onError = null) {
  try { await backend.setKV(key, value); } catch (e) { onError?.(e); /* quota: next visit downloads again */ }
}
