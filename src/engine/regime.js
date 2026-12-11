/**
 * What kind of market the candle is in, from numbers the snapshot already has. A label to
 * read the score by, not a signal: it changes no weight. It is used for
 *  - the Bullish/Bearish threshold: RANGE needs a larger score to start a side (consensus.js sideOf),
 *  - the VOL↑ caution (masterBias.js), and
 *  - the chip beside the caution on the dashboard meter.
 *
 *  EXPANSION  volatility is expanding (VolatilityAnalyzer: mid-window rms ≥ 1.5× normal, ends < 1.3×)
 *  TREND      a one-way path: consistency (efficiency ratio of the long window) ≥ 55%, or ≥ 40%
 *             with the swings in an Uptrend / Downtrend
 *  RANGE      a back-and-forth path: consistency ≤ 25% while price is inside the value area,
 *             the swings are mixed (Range) or price crossed the VWAP at least 3 times
 * In between the last label is kept (hysteresis), so the chip does not blink; null until the
 * long window has filled (3 minutes on M15).
 */
export const REGIME = Object.freeze({ trend: 55, trendWithSwings: 40, range: 25, rangeCrosses: 3 });
const finite = (x) => x != null && Number.isFinite(x);

/** The label the snapshot alone gives (null = no clear one). */
export function regimeOf(s) {
  if (!s) return null;
  if (s.volatility?.regime === 'Expanding') return 'EXPANSION';
  const c = s.volatility?.consistency;
  if (!finite(c)) return null;
  const trend = s.structure?.trend;
  if (c >= REGIME.trend || (c >= REGIME.trendWithSwings && (trend === 'Uptrend' || trend === 'Downtrend'))) return 'TREND';
  if (c <= REGIME.range && (s.vwap?.valuePosition === 'Inside value' || trend === 'Range'
    || (s.vwap?.crosses ?? 0) >= REGIME.rangeCrosses)) return 'RANGE';
  return null;
}

/** Keeps the last clear label of one candle (one per CandleSession). */
export class RegimeTracker {
  constructor() { this.tag = null; }

  /** s: the snapshot being built. Returns { tag } (tag null until a first clear label). */
  update(s) {
    const now = regimeOf(s);
    if (now) this.tag = now;
    else if (this.tag === 'EXPANSION') this.tag = null; // expansion ended with no other clear label
    return { tag: this.tag };
  }
}
