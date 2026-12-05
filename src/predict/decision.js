import { PREDICT } from '../config.js';
/** Probability needed to break even at a payout (profit per 1 staked): 1 / (1 + payout). */
export const breakEven = (payout) => 1 / (1 + payout);

/**
 * From a probability to what the floating window says: UP, DOWN, NO TRADE or STALE.
 * Pure function + a small state machine (SignalTracker) for confirmation and hysteresis.
 *
 * Order of the checks = order of importance:
 *  1. STALE         data not live / not synced: no signal at all (the window hides it)
 *  2. warm-up       model or sigma not ready
 *  3. entry window  before entry.fromSec or after entry.toSec
 *  4. quiet         1m sigma below minSigmaBps: spread/settlement noise decides, not the market
 *  5. spike         last 60 s moved more than shockSigma sigmas: sigma is out of date (news)
 *  6. volatile      15-minute sigma > volRegimeMax × the 2-hour one
 *  7. edge          probability of the better side − break-even < minEdge
 *
 * Break-even: 1 / (1 + payout). In 'market' pricing (default) it is at least the fair price
 * of that side's share from the position alone, Φ(z) + spread/2, and the side is the one the
 * model favours MORE than the market (p vs Φ(z)), not simply p ≥ 50%.
 */
export const REASONS = Object.freeze({
  stale: 'Data not live',
  warmup: 'Warming up',
  early: 'Too early',
  closed: 'Entry closed',
  quiet: 'Market too quiet',
  spike: 'Price spike',
  volatile: 'Volatility jump',
  edge: 'Edge too small',
  confirm: 'Confirming…',
});

/** The side to consider and the probability needed for it. */
export function sideAndBreakEven(p, pBase, { payout = PREDICT.payout, pricing = PREDICT.pricing, P = PREDICT } = {}) {
  const fixed = breakEven(payout);
  if (pricing === 'market' && Number.isFinite(pBase)) {
    const side = p >= pBase ? 'UP' : 'DOWN';
    const fair = (side === 'UP' ? pBase : 1 - pBase) + P.marketSpread / 2;
    return { side, pSide: side === 'UP' ? p : 1 - p, breakEven: Math.min(0.99, Math.max(fixed, fair)), fair };
  }
  const side = p >= 0.5 ? 'UP' : 'DOWN';
  return { side, pSide: side === 'UP' ? p : 1 - p, breakEven: fixed, fair: null };
}

/**
 * pred: { p, pBase, features: { sigma, shock, regime } } or null.
 * ctx: { live, elapsedSec, payout, entry, pricing }.
 */
export function decide(pred, { live, elapsedSec, payout = PREDICT.payout, entry = PREDICT.entry, pricing = PREDICT.pricing, P = PREDICT } = {}) {
  const out = { state: 'NO_TRADE', reason: null, p: null, side: null, pSide: null, edge: null, breakEven: breakEven(payout), fair: null, maxPrice: null };
  if (!live) return { ...out, state: 'STALE', reason: 'stale' };
  if (!pred || !Number.isFinite(pred.p)) return { ...out, reason: 'warmup' };
  const p = pred.p;
  const { side, pSide, breakEven: be, fair } = sideAndBreakEven(p, pred.pBase, { payout, pricing, P });
  Object.assign(out, { p, side, pSide, breakEven: be, fair, edge: pSide - be, maxPrice: Math.max(0, pSide - P.minEdge) });
  const f = pred.features ?? {};
  if (elapsedSec < entry.fromSec) return { ...out, reason: 'early' };
  if (elapsedSec > entry.toSec) return { ...out, reason: 'closed' };
  if (f.sigma != null && f.sigma * 1e4 < P.minSigmaBps) return { ...out, reason: 'quiet' };
  if (f.shock != null && f.shock > P.shockSigma) return { ...out, reason: 'spike' };
  if (f.regime != null && f.regime > P.volRegimeMax) return { ...out, reason: 'volatile' };
  if (out.edge < P.minEdge) return { ...out, reason: 'edge' };
  return { ...out, state: side };
}

/**
 * Confirmation and hysteresis, per candle:
 * - a raw UP/DOWN must hold confirmSec before it is shown;
 * - once shown it stays while the same side keeps an edge ≥ minEdge − edgeExit and no
 *   filter other than "edge" blocks it (a stale feed or a closed window ends it at once);
 * - everything starts over at a new candle.
 */
export class SignalTracker {
  constructor(P = PREDICT) {
    this.P = P;
    this.reset(null);
  }

  reset(openTime) {
    this.openTime = openTime;
    this.candidate = null;
    this.since = null;
    this.shown = null;
  }

  /** raw: decide() result. Returns what to display. */
  update(raw, now, openTime) {
    if (openTime !== this.openTime) this.reset(openTime);
    const P = this.P;
    const softEdge = raw.reason === 'edge' && raw.edge != null && raw.edge >= P.minEdge - P.edgeExit;
    if (this.shown && raw.side === this.shown && (raw.state === this.shown || softEdge)) {
      return { ...raw, state: this.shown, reason: null };
    }
    this.shown = null;
    if (raw.state === 'UP' || raw.state === 'DOWN') {
      if (this.candidate !== raw.state) { this.candidate = raw.state; this.since = now; }
      if (now - this.since >= P.confirmSec * 1000) {
        this.shown = raw.state;
        return raw;
      }
      return { ...raw, state: 'NO_TRADE', reason: 'confirm' };
    }
    this.candidate = null;
    this.since = null;
    return raw;
  }
}
