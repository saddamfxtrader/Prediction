import { percent } from './trendSure.js';

/*
 * How sure a side of the trend engine is, as it is told: the engine's own chances of the newest finished candle (src/analyzers/trendSure.js `up`, `down`), nothing worked out anew. Read by the meter (src/analyzers/lean.js) and by the
 * trend's card and lines (src/ui/adxCard.js, src/ui/trendTrust.js).
 */
/** Under this a side's number is grey: it is as likely wrong, or the market sideways, as right. Without a side the likelier one is told from TRUST_LEAN on. */
export const TRUST_LOW = 50;
export const TRUST_LEAN = 40;

/** What a depth's state says: { side, p: 1 … 99, on: it has that side, sure: CONFIRMED, low: to be shown grey }, or null: nothing to say. */
export function trustOf(q) {
  if (!q || !Number.isFinite(q.up) || !Number.isFinite(q.down)) return null;
  const side = q.side || (q.up >= q.down ? 1 : -1), p = percent(side > 0 ? q.up : q.down), on = q.side !== 0;
  return on || p >= TRUST_LEAN ? { side, p, on, sure: on && q.confirmed === true, low: !on || p < TRUST_LOW } : null;
}
