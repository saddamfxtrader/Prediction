import { timeframe } from '../config.js';

/** What the floating window shows of a structure state: { bos, choch }, or null. */
const shownStructure = (x) => (x ? { bos: x.bos, choch: x.choch } : null);

/**
 * One candle of one timeframe = one session. Nothing is carried over to the next one.
 * It keeps the running candle (open, high, low, the latest close) for the floating window's
 * chart, and the E / I structure of the finished candles before it (`smc`, from the context:
 * fixed inside the candle, { bos, choch } each the direction of the latest one, +1 / −1,
 * 0 = none yet; null without finished candles).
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
    this.smc = { internal: shownStructure(context?.internal), external: shownStructure(context?.external) };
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
