
/**
 * Bull/Bear split of what each card section shows RIGHT NOW. Not a probability.
 * Every factor is first turned into a bull share 0..1 (0.5 = even), so $, %, σ and
 * counts are never added together. A section is the equal-weight mean of the
 * factors that have data; with none, the result is null (shown as N/A).
 *
 * Each factor has an id. `meter: false` marks a factor whose evidence is already
 * counted in another section: it still counts in its own section header, but the
 * Market Master Meter (consensus.js) leaves it out, so nothing is counted twice there.
 */
const finite = (x) => x != null && Number.isFinite(x);
const unit = (x) => Math.min(1, Math.max(0, x));

/**
 * Two opposing non-negative amounts ($, seconds, ₿). Nothing on either side = no evidence.
 * prior: a pseudo-amount added to each side (same unit as the amounts), so a few seconds or
 * a few dollars of evidence give a share near 50 instead of 100/0. It fades as real amounts
 * pile up, the same idea as EVENT_PRIOR for counts. No prior (null) = the plain ratio.
 */
const versus = (bull, bear, prior = null) => {
  if (!finite(bull) || !finite(bear) || !(bull + bear > 0)) return null;
  const k = finite(prior) && prior > 0 ? prior : 0;
  return (bull + k) / (bull + bear + 2 * k);
};

/**
 * Size of the pseudo-amount of versus(), as a multiple of one short window's worth of
 * evidence (tf.windows.short: 15 s on M15, 10 s on M5, 5 s on M1). 1 = one short window per side.
 */
export const AMOUNT_PRIOR = 1;
/**
 * The same for rates and averages ($/min, $/₿, the average swing). Their prior never fades
 * (they are not totals that grow), and they are the factors that turn first, so they get a
 * smaller one: enough to calm their flicker, small enough not to hold back a real turn.
 */
export const RATE_PRIOR = 0.25;

/**
 * Typical amounts of one short window, per unit, from the candle's own context (no old
 * candle data is mixed in, only scales). Stored on the snapshot as s.scales; a unit
 * without a scale is null and its factors get no prior.
 *   sec        seconds: the short window itself
 *   usd        $: a typical move in the short window (open × sigma1s × √short)
 *   btc        ₿: the median minute volume × short/60
 * Rates and averages (× RATE_PRIOR instead of AMOUNT_PRIOR):
 *   usdAvg     $: usd, for the average swing
 *   usdPerMin  $/min: a typical one-minute move
 *   usdPerBtc  $/₿: usd ÷ btc
 */
export function amountScales({ open, sigma1s, expectedMove, medianMinuteVol, short, candleSec }) {
  const pos = (x) => (finite(x) && x > 0 ? x : null);
  const usd = pos(sigma1s) && pos(open) ? open * sigma1s * Math.sqrt(short)
    : pos(expectedMove) && pos(candleSec) ? expectedMove * Math.sqrt(short / candleSec) : null;
  const btc = pos(medianMinuteVol) ? (medianMinuteVol * short) / 60 : null;
  const scale = (x, k = AMOUNT_PRIOR) => (pos(x) && k > 0 ? x * k : null);
  return {
    sec: scale(short),
    usd: scale(usd),
    btc: scale(btc),
    usdAvg: scale(usd, RATE_PRIOR),
    usdPerMin: scale(usd ? usd * Math.sqrt(60 / short) : null, RATE_PRIOR),
    usdPerBtc: scale(usd && btc ? usd / btc : null, RATE_PRIOR),
  };
}
/** The prior of one unit for a snapshot (null when the snapshot has no scales). */
const P = (s, unit) => s.scales?.[unit] ?? null;
/**
 * Pseudo-events added to each side of an event count, so a single BOS or a single
 * new high gives 60/40 instead of 100/0. The share still moves to a side as events
 * pile up (5 vs 0 = 79%, 20 vs 0 = 92%). Applied only to counts of rare events.
 */
export const EVENT_PRIOR = 2;
const events = (bull, bear) => (finite(bull) && finite(bear) && bull + bear > 0
  ? (bull + EVENT_PRIOR) / (bull + bear + 2 * EVENT_PRIOR) : null);
/** A value already measured as a 0–100 bull share. */
const percent = (x) => (finite(x) ? unit(x / 100) : null);
/** A signed value; ±full means entirely one side. */
const signedShare = (x, full) => (finite(x) ? unit(0.5 + (0.5 * x) / full) : null);

/**
 * Width of the soft dead-zone of softShare(), as a share of `full`. Inside it a value
 * moves the share only a little (the flicker of a fast factor around zero); outside it
 * the share follows the value almost linearly, and ±full is still entirely one side.
 */
export const SOFT_ZONE = 0.1;
const shrink = (v, d) => v - d * Math.tanh(v / d);
/** signedShare() with a soft dead-zone around zero: for factors that change every second. */
export const softShare = (x, full) => {
  if (!finite(x)) return null;
  const d = SOFT_ZONE * full;
  const v = Math.max(-full, Math.min(full, x));
  return unit(0.5 + (0.5 * shrink(v, d)) / shrink(full, d));
};

const FACTORS = {
  price: [
    { id: 'price.timeAbove', fn: (s) => versus(s.price.secAbove, s.price.secBelow, P(s, 'sec')) },        // Time Above / Below
    { id: 'price.maxMove', fn: (s) => versus(s.maxUpMove, s.maxDownMove, P(s, 'usd')) },                  // Max Up / Down Move
    { id: 'price.speed', fn: (s) => versus(s.price.upSpeed, s.price.downSpeed, P(s, 'usdPerMin')) },            // Up / Down Speed
    { id: 'price.travel', fn: (s) => versus(s.price.upTravel, s.price.downTravel, P(s, 'usd')) },         // Up / Down Travel
    { id: 'price.fromExtreme', fn: (s) => versus(s.current - s.low, s.high - s.current, P(s, 'usd')) },   // From Low / From High
    { id: 'price.swing', fn: (s) => versus(s.price.avgUpSwing, s.price.avgDownSwing, P(s, 'usdAvg')) },      // Avg Up / Down Swing
  ],
  levels: [
    { id: 'levels.newExtremes', fn: (s) => events(s.extremes.high.newCount, s.extremes.low.newCount) },   // New Highs / Lows
    { id: 'levels.rejections', fn: (s) => events(s.extremes.low.rejections, s.extremes.high.rejections) }, // Low / High Rejections
  ],
  wick: [
    { id: 'wick.size', fn: (s) => versus(s.wick.lower, s.wick.upper, P(s, 'usd')) },                     // Lower / Upper Wick
    // Late Low / High Rejections: beyond the range in the last part of the candle, with volume,
    // and back inside (replaces Lower / Upper Growth, which said almost nothing about the close)
    { id: 'wick.late', fn: (s) => events(s.wick.lateLower, s.wick.lateUpper) },
    // Body (with direction) is price vs open: the position the Close Estimate already uses.
    { id: 'wick.body', meter: false,
      fn: (s) => (s.wick.range ? signedShare(s.current - s.open, s.wick.range) : null) },
  ],
  volume: [
    { id: 'volume.takerBuy', fn: (s) => percent(s.volume.buyPct) },                          // Taker Buy / Sell
  ],
  momentum: [
    // Bull / Bear Momentum (a blend of 30s, 1m and 5m); only one of the two is non-zero.
    // Soft dead-zone: it changes every second, so its flicker near zero barely moves the share.
    { id: 'momentum.blend', fn: (s) => (finite(s.momentum.bullish) && finite(s.momentum.bearish)
      ? softShare(s.momentum.bullish - s.momentum.bearish, 100) : null) },
  ],
  pressure: [
    { id: 'pressure.buying5m', fn: (s) => percent(s.pressure.buying5m) },                    // Buying / Selling 5m
    { id: 'pressure.breaks', fn: (s) => {                                                   // Breaks held / Sweeps
      const p = s.pressure;
      if (p.breakoutsHeld == null || p.breakdownsHeld == null) return null;
      // every level: a break that held counts for its own side, a sweep (back inside before
      // it held) for the other side; an attempt still pending counts for neither yet
      return events(p.breakoutsHeld + p.lowSweeps, p.breakdownsHeld + p.highSweeps);
    } },
    // Recovery / Pullback is (price − low) ÷ range: the same ratio as price.fromExtreme (From Low /
    // From High), so the meter counts it once, there. It still counts in the Pressure header.
    { id: 'pressure.recovery', meter: false, fn: (s) => percent(s.pressure.recoveryFromLow) },
    // Book Imbalance is the same top-20 book the Order Book Liquidity section reads.
    { id: 'pressure.book', meter: false, fn: (s) => signedShare(s.pressure.bookImbalance, 100) },
  ],
  flow: [
    { id: 'flow.ledSeconds', fn: (s) => versus(s.flow.buyLed, s.flow.sellLed, P(s, 'sec')) },              // Buy-Led / Sell-Led Seconds
    { id: 'flow.heavy', fn: (s) => events(s.flow.heavyBuy, s.flow.heavySell) },               // Heavy Buy / Sell Seconds
    { id: 'flow.absorbed', fn: (s) => events(s.flow.sellsAbsorbed, s.flow.buysAbsorbed) },    // Sells / Buys Absorbed
    { id: 'flow.push', fn: (s) => versus(s.flow.buyPush, s.flow.sellPush, P(s, 'usdPerBtc')) },                  // Buy / Sell Push
    { id: 'flow.divergence', fn: (s) => events(s.flow.bullDiv, s.flow.bearDiv) },             // Bullish / Bearish Divergence
    { id: 'flow.tickVolume', fn: (s) => versus(s.flow.upVolume, s.flow.downVolume, P(s, 'btc')) },         // Up-Tick / Down-Tick Volume
  ],
  liquidity: [
    // No prior on the two below: depth is a standing amount (never a few seconds of evidence),
    // and Buying vs Ask / Selling vs Bid are already ratios to that depth.
    { id: 'liquidity.nearDepth', fn: (s) => versus(s.liquidity.nearBid, s.liquidity.nearAsk) },     // Near Bid / Ask Depth
    { id: 'liquidity.heavyTime', fn: (s) => versus(s.liquidity.bidHeavy, s.liquidity.askHeavy, P(s, 'sec')) },   // Bid-Heavy / Ask-Heavy Time
    { id: 'liquidity.stacks', fn: (s) => events(s.liquidity.bidStacks, s.liquidity.askStacks) },    // Bid / Ask Stacks
    { id: 'liquidity.pulls', fn: (s) => events(s.liquidity.askPulls, s.liquidity.bidPulls) },       // Ask / Bid Pulls
    { id: 'liquidity.attack', fn: (s) => versus(s.liquidity.buyVsAsk, s.liquidity.sellVsBid) },     // Buying vs Ask / Selling vs Bid
    { id: 'liquidity.topLean', fn: (s) => softShare(s.liquidity.topLean, 100) },                  // Top-of-Book Lean
  ],
  structure: [
    { id: 'structure.highs', fn: (s) => events(s.structure.higherHighs, s.structure.lowerLows) },        // HH / LL
    { id: 'structure.lows', fn: (s) => events(s.structure.higherLows, s.structure.lowerHighs) },         // HL / LH
    // Bullish / Bearish BOS: a break that held counts for its side, a failed one for the other side
    { id: 'structure.bos', fn: (s) => events(
      s.structure.bosUp + (s.structure.failedBosDown ?? 0), s.structure.bosDown + (s.structure.failedBosUp ?? 0)) },
    { id: 'structure.choch', fn: (s) => events(s.structure.chochUp, s.structure.chochDown) },            // Bullish / Bearish CHoCH
    { id: 'structure.risingMinutes', fn: (s) => events(s.structure.risingMinutes, s.structure.fallingMinutes) }, // Rising / Falling
    { id: 'structure.greenMinutes', fn: (s) => events(s.structure.greenMinutes, s.structure.redMinutes) },      // Green / Red Minutes
  ],
  vwap: [
    { id: 'vwap.timeAbove', fn: (s) => versus(s.vwap.secAbove, s.vwap.secBelow, P(s, 'sec')) },            // Time Above / Below VWAP
    { id: 'vwap.band', fn: (s) => versus(s.vwap.aboveBand, s.vwap.belowBand, P(s, 'sec')) },               // Above +1σ / Below −1σ (seconds)
    { id: 'vwap.distance', fn: (s) => softShare(s.vwap.position, 3) },                        // VWAP Distance (±3σ = one side, soft near 0)
    { id: 'vwap.holds', fn: (s) => events(s.vwap.holds, s.vwap.rejects) },                    // VWAP Holds / Rejections
    { id: 'vwap.volume', fn: (s) => versus(s.vwap.volAbove, s.vwap.volBelow, P(s, 'btc')) },               // Volume Above / Below VWAP
    { id: 'vwap.value', fn: (s) => versus(s.vwap.aboveValue, s.vwap.belowValue, P(s, 'sec')) },            // Time Above / Below Value
    { id: 'vwap.poc', fn: (s) => events(s.vwap.pocUp, s.vwap.pocDown) },                      // POC Shifts Up / Down
  ],
};

/**
 * The quick factors of the fast sections (meter.fast in config.js): what the small triangle and
 * TURN? read (consensus.js fastScore). Not added to the needle a second time: the needle uses
 * FACTORS above. Taker share over the mid window (30 s on M15) is a fast-only factor.
 */
export const FAST_FACTORS = Object.freeze({
  pressure: [
    { id: 'pressure.buying1m', fn: (s) => percent(s.pressure?.buying1m) },
    { id: 'pressure.buying5m', fn: (s) => percent(s.pressure?.buying5m) },
  ],
  momentum: [
    { id: 'momentum.blend', fn: (s) => (finite(s.momentum?.bullish) && finite(s.momentum?.bearish)
      ? softShare(s.momentum.bullish - s.momentum.bearish, 100) : null) },
  ],
  liquidity: [
    { id: 'liquidity.attack', fn: (s) => (s.liquidity ? versus(s.liquidity.buyVsAsk, s.liquidity.sellVsBid) : null) },
    { id: 'liquidity.topLean', fn: (s) => softShare(s.liquidity?.topLean, 100) },
  ],
});

/**
 * Section ids in dashboard order (top to bottom), the same on every timeframe: the order the
 * dashboard has always shown (the weight order of the first, one-hour version, heaviest first).
 */
export const SECTION_ORDER = Object.freeze(['vwap', 'structure', 'flow', 'volume', 'price', 'levels', 'pressure', 'wick', 'momentum', 'liquidity']);

/** Factors per section, in dashboard order. */
export const BIAS_FACTORS = Object.freeze(Object.fromEntries(SECTION_ORDER.map((id) => [id, FACTORS[id]])));

/**
 * The order book exists only for the seconds a page was open. A few minutes of book
 * must not get the same vote as a full candle of trades, so the Liquidity section
 * counts in totals only when the book covers at least this share of the candle so far.
 * Its cards still show their values below this.
 */
export const MIN_BOOK_COVERAGE = 50; // % of elapsed seconds
export const SECTION_GATES = {
  liquidity: (s) => finite(s.liquidity?.coverage) && s.liquidity.coverage >= MIN_BOOK_COVERAGE,
};

/**
 * How much of its weight a section gets in the Master Meter, 0..1. The gate above is an
 * on/off switch for the section header; the meter instead ramps the Liquidity weight with
 * the book coverage (25% coverage = half its weight, MIN_BOOK_COVERAGE or more = all of it),
 * so the needle does not jump when the gate opens. Every other section: 1.
 */
export function sectionConfidence(id, s) {
  if (id !== 'liquidity') return 1;
  const c = s?.liquidity?.coverage;
  return finite(c) && c > 0 ? Math.min(1, c / MIN_BOOK_COVERAGE) : 0;
}

/**
 * { bull, bear } as whole percentages adding to 100, or null when there is no data.
 * meter = true: only the factors the Master Meter counts (no duplicates across sections).
 * gated = false: skip SECTION_GATES (the meter uses sectionConfidence() instead).
 */
export function sectionBias(id, snapshot, { meter = false, gated = true } = {}) {
  if (gated && SECTION_GATES[id] && !SECTION_GATES[id](snapshot)) return null;
  const shares = (BIAS_FACTORS[id] ?? [])
    .filter((f) => !meter || f.meter !== false)
    .map((f) => f.fn(snapshot)).filter(finite);
  if (!shares.length) return null;
  const bull = Math.round((shares.reduce((a, b) => a + b, 0) / shares.length) * 100);
  return { bull, bear: 100 - bull };
}
