/**
 * Bull/Bear split of what each card section shows RIGHT NOW. Not a probability.
 * Every factor is first turned into a bull share 0..1 (0.5 = even), so $, %, σ and
 * counts are never added together. A section is the equal-weight mean of the
 * factors that have data; with none, the result is null (shown as N/A).
 */
const finite = (x) => x != null && Number.isFinite(x);
const unit = (x) => Math.min(1, Math.max(0, x));

/** Two opposing non-negative amounts. Nothing on either side = no evidence. */
const versus = (bull, bear) => (finite(bull) && finite(bear) && bull + bear > 0 ? bull / (bull + bear) : null);
/** A value already measured as a 0–100 bull share. */
const percent = (x) => (finite(x) ? unit(x / 100) : null);
/** A signed value; ±full means entirely one side. */
const signedShare = (x, full) => (finite(x) ? unit(0.5 + (0.5 * x) / full) : null);

export const BIAS_FACTORS = {
  price: [
    (s) => versus(s.price.secAbove, s.price.secBelow),                 // Time Above / Below
    (s) => versus(s.maxUpMove, s.maxDownMove),                         // Max Up / Down Move
    (s) => versus(s.price.upSpeed, s.price.downSpeed),                 // Up / Down Speed
    (s) => versus(s.price.upTravel, s.price.downTravel),               // Up / Down Travel
    (s) => versus(s.current - s.low, s.high - s.current),              // From Low / From High
    (s) => versus(s.price.avgUpSwing, s.price.avgDownSwing),           // Avg Up / Down Swing
  ],
  levels: [
    (s) => versus(s.extremes.high.newCount, s.extremes.low.newCount),     // New Highs / New Lows
    (s) => versus(s.extremes.low.rejections, s.extremes.high.rejections), // Low / High Rejections
  ],
  wick: [
    (s) => versus(s.wick.lower, s.wick.upper),                         // Lower / Upper Wick
    (s) => {                                                           // Lower / Upper Growth
      const { lowerGrowth: lo, upperGrowth: up } = s.wick;
      if (!finite(lo) || !finite(up)) return null;
      // a growing lower wick or a shrinking upper wick is bullish, and the reverse is bearish
      return versus(Math.max(lo, 0) + Math.max(-up, 0), Math.max(up, 0) + Math.max(-lo, 0));
    },
    (s) => (s.wick.range ? signedShare(s.current - s.open, s.wick.range) : null), // Body (with direction)
  ],
  volume: [
    (s) => percent(s.volume.buyPct),                                   // Taker Buy / Sell
  ],
  momentum: [
    // Bull / Bear Momentum (a blend of 30s, 1m and 5m); only one of the two is non-zero
    (s) => (finite(s.momentum.bullish) && finite(s.momentum.bearish)
      ? signedShare(s.momentum.bullish - s.momentum.bearish, 100) : null),
  ],
  pressure: [
    (s) => percent(s.pressure.buying5m),                               // Buying / Selling 5m
    (s) => {                                                           // Breakouts and breakdowns
      const p = s.pressure;
      if (p.breakoutAttempts == null || p.breakdownAttempts == null) return null;
      // each attempt counts once: for its own side if it held, for the other side if it failed
      return versus(
        p.breakoutAttempts - p.failedBreakouts + p.failedBreakdowns,
        p.breakdownAttempts - p.failedBreakdowns + p.failedBreakouts,
      );
    },
    (s) => percent(s.pressure.recoveryFromLow),                        // Recovery / Pullback
    (s) => signedShare(s.pressure.bookImbalance, 100),                 // Book Imbalance
  ],
};

/** { bull, bear } as whole percentages adding to 100, or null when there is no data. */
export function sectionBias(id, snapshot) {
  const shares = (BIAS_FACTORS[id] ?? []).map((f) => f(snapshot)).filter(finite);
  if (!shares.length) return null;
  const bull = Math.round((shares.reduce((a, b) => a + b, 0) / shares.length) * 100);
  return { bull, bear: 100 - bull };
}
