/**
 * The bar history behind Close Estimate, cached between visits, one entry per timeframe
 * (TIMEFRAMES[id].calibration: H1 = 120 days of 5m bars under 'calibration-5m'; the other
 * timeframes use their own interval, length and key, so no timeframe overwrites another).
 * Within 24 hours of the last full download only the new bars are fetched
 * (usually one request); after 24 hours everything is downloaded again.
 * Only t, o, c are kept: buildSamples() reads nothing else.
 */
export const CALIBRATION_KEY = 'calibration-5m';
export const FULL_REFRESH_MS = 24 * 3_600_000;
const H1_BARS = { step: 300_000, lookback: 288 };

const valid = (c) => c && Number.isFinite(c.fullAt) && Array.isArray(c.bars)
  && c.bars.every((b) => Array.isArray(b) && b.length === 3 && b.every(Number.isFinite));

/** Cached bars -> { t, o, c } bars. */
export const unpackBars = (rows) => rows.map(([t, o, c]) => ({ t, o, c }));

/**
 * What to download now. full = true: everything from `from`.
 * Otherwise only [start, end), possibly empty.
 * bars: { step: bar length in ms, lookback: bars needed before the first candle } (default H1: 5m, 288).
 */
export function plan(cached, now, from, end, { step = H1_BARS.step, lookback = H1_BARS.lookback } = {}) {
  if (!valid(cached) || !cached.bars.length || now - cached.fullAt >= FULL_REFRESH_MS
    || cached.bars[0][0] > from + step * lookback) {
    return { full: true, start: from, end };
  }
  const last = cached.bars[cached.bars.length - 1][0];
  return { full: false, start: last + step, end };
}

/** Merge old rows with new bars, keep [from, end), sorted, one row per time. */
export function merge(rows, fresh, from, end) {
  const byT = new Map();
  for (const r of rows) byT.set(r[0], r);
  for (const b of fresh) byT.set(b.t, [b.t, b.o, b.c]);
  return [...byT.values()].filter((r) => r[0] >= from && r[0] < end).sort((a, b) => a[0] - b[0]);
}

/** key: the timeframe's calibration.cacheKey (default H1). */
export async function readCache(backend, key = CALIBRATION_KEY) {
  try {
    const c = await backend.getKV(key);
    return valid(c) ? c : null;
  } catch { return null; }
}

export async function writeCache(backend, value, key = CALIBRATION_KEY) {
  try { await backend.setKV(key, value); } catch { /* quota: next visit downloads again */ }
}
