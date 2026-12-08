// @ts-check
/**
 * How the size of a price move depends on the time of day, and the volatility of the
 * recent past weighted toward the newest blocks. Used by the Close Estimate (z) and the
 * dollar range to the close, the same way in the historical samples and in the live candle.
 *
 * - Volatility of BTC changes by hour of the day (Asia, London, New York) and is lower on
 *   weekends. SeasonProfile keeps, per bucket (UTC hour × weekday/weekend, 48 buckets), the
 *   mean squared block return relative to the mean of all buckets: factor² = 1 is an average
 *   hour, 2 = twice the variance. A bucket with few blocks is pulled toward 1 (SEASON_PRIOR).
 * - The base sigma is an EWMA of the de-seasonalised block returns (return ÷ factor of its
 *   own hour), so a quiet night does not make the next busy hour look calm, and a burst an
 *   hour ago counts more than one twenty hours ago.
 * - The variance still to come in a candle = base² × Σ factor² of the blocks left (the part
 *   of the current block that is left counted by its share).
 * Nothing here looks ahead: a profile is built only from blocks before the candle.
 */

/** Pseudo-blocks of an average hour added to every bucket, so a thin bucket stays near 1. */
export const SEASON_PRIOR = 50;
/** Lowest and highest factor² a bucket can have (a bad data hour cannot blow the estimate up). */
const F2_MIN = 0.2, F2_MAX = 5;

/** Bucket of a time: UTC hour (0–23), +24 on Saturday and Sunday. */
export function bucketOf(t) {
  const d = new Date(t);
  const day = d.getUTCDay();
  return d.getUTCHours() + (day === 0 || day === 6 ? 24 : 0);
}

export class SeasonProfile {
  constructor() {
    this.sum = new Float64Array(48);
    this.n = new Float64Array(48);
    this.total = 0;
    this.count = 0;
  }

  /** One block return r (log) of the block starting at t. */
  add(t, r) {
    if (!Number.isFinite(r)) return;
    const b = bucketOf(t), r2 = r * r;
    this.sum[b] += r2; this.n[b]++;
    this.total += r2; this.count++;
  }

  /** factor² of the bucket of t (1 without data). */
  factor2(t) {
    if (!this.count || !this.total) return 1;
    const mean = this.total / this.count;
    const b = bucketOf(t);
    const f2 = (this.sum[b] + SEASON_PRIOR * mean) / (this.n[b] + SEASON_PRIOR) / mean;
    return Math.min(F2_MAX, Math.max(F2_MIN, f2));
  }

  /** A profile of all the given bars ({ t, o, c }). */
  static of(bars) {
    const p = new SeasonProfile();
    for (const b of bars) if (b.o > 0 && b.c > 0) p.add(b.t, Math.log(b.c / b.o));
    return p;
  }
}

/**
 * EWMA sigma of de-seasonalised block returns. returns: [{ t, r }] oldest first.
 * halfLife: in blocks (the newest block has weight 1, one `halfLife` older 0.5).
 * null with fewer than `min` returns.
 */
export function ewmaSigma(returns, profile, halfLife, min = 10) {
  if (!returns || returns.length < min) return null;
  const decay = Math.pow(0.5, 1 / Math.max(1, halfLife));
  let w = 1, sw = 0, s = 0;
  for (let i = returns.length - 1; i >= 0; i--) {
    const { t, r } = returns[i];
    if (Number.isFinite(r)) {
      const f2 = profile ? profile.factor2(t) : 1;
      s += (w * r * r) / f2;
      sw += w;
    }
    w *= decay;
  }
  return sw ? Math.sqrt(s / sw) : null;
}

/**
 * Σ factor² of what is left of a candle, in blocks: the blocks after `elapsedSec`, the
 * current one by the share of it that is left. At least `minSec` seconds are left (the
 * last minute is never treated as certain). Without a profile every block counts 1, which
 * is the plain "remaining blocks" of the old z.
 */
export function remainingVar(openTime, elapsedSec, { sec, blockSec }, profile, minSec = 60) {
  const from = Math.min(Math.max(0, elapsedSec), sec);
  const left = Math.max(minSec, sec - from);
  const start = Math.min(from, sec - minSec);
  let v = 0;
  for (let b = Math.floor(start / blockSec) * blockSec; b < sec; b += blockSec) {
    const part = (Math.min(b + blockSec, sec) - Math.max(b, start)) / blockSec;
    if (part <= 0) continue;
    v += part * (profile ? profile.factor2(openTime + b * 1000) : 1);
  }
  // the floor of minSec keeps the old z exact when there is no profile
  return profile ? v : left / blockSec;
}
