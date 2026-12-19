import { timeframe } from '../config.js';
import { shownStructure } from '../analyzers/structure.js';

/**
 * One candle of one timeframe = one session. Nothing is carried over to the next one.
 * It keeps the running candle (open, high, low, the latest close) for the floating window's
 * chart, and what the finished candles before it show, all from the context and fixed inside
 * the candle:
 *   smc        the E / I structure ({ bos, choch } each the direction of the latest one,
 *              +1 / −1, 0 = none yet; bosT / chochT the times of their candles; run the CHoCHs in a
 *              row with no BOS; bosBreak / chochBreak the swings they broke; chochAge / bosAge the
 *              candles since them and flip the distance to the next CHoCH swing in ATRs,
 *              src/analyzers/structure.js shownStructure; null without finished candles)
 *   ranges     the consolidation ranges of the trend now (src/analyzers/range.js)
 *   breakouts  their breakouts: { external, internal }, each { up, down } since the latest E / I
 *              CHoCH, or null (no such CHoCH yet)
 *   breakout   the latest range breakout ({ t, dir }, for its sound), or null
 * tf: a TIMEFRAMES entry or id (default M5). context: buildContext() of this candle.
 */
export class CandleSession {
  constructor(openTime, open, context, tfIn = null) {
    const tf = timeframe(tfIn);
    this.tf = tf;
    this.openTime = openTime;
    this.closeTime = openTime + tf.ms - 1;
    this.open = open;
    this.high = open;
    this.low = open;
    this.close = null;
    this.bars = 0;
    this.lastBarT = openTime - 1000;
    const last = context?.last ? { ...context.last, ms: tf.ms } : null;
    this.smc = { internal: shownStructure(context?.internal, last), external: shownStructure(context?.external, last) };
    this.ranges = context?.range?.ranges ?? [];
    this.breakouts = context?.range?.count ?? null;
    this.breakout = context?.range?.breakout ?? null;
  }

  get current() { return this.close ?? this.open; }

  /** Accepts a 1s bar. Rejects duplicates, out-of-order and foreign-candle bars. */
  addBar(bar) {
    if (bar.t <= this.lastBarT || bar.t < this.openTime || bar.t > this.closeTime) return false;
    this.lastBarT = bar.t;
    this.bars++;
    if (bar.h > this.high) this.high = bar.h;
    if (bar.l < this.low) this.low = bar.l;
    this.close = bar.c;
    return true;
  }
}

/** Feeds exchange (or kept) 1s bars in time order, as live data arrives. */
export function replay(session, bars) {
  for (const bar of bars) session.addBar(bar);
  return session;
}
