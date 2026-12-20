/*
 * Bullish and bearish engulfing candles of M5 for the floating window's chart: a candle whose body
 * swallows the body of the candle before it, against the way price just went, at the end of a leg.
 * Found by the engine itself, on FINISHED candles only: an engulfing is known when its candle closes
 * and never changes after (no repaint: its id is its candle's time). The running candle is never
 * read (a body that "engulfs" while it runs changes with every trade).
 *
 * Volatility: every limit is in ATR (Wilder's, EG_ATR candles: src/analyzers/range.js atrSeries),
 * the ATR of the candle before (the engulfing candle is not measured by itself).
 *
 * A bullish engulfing at candle i (bearish: the mirror, `s` −1, every comparison made on s × price):
 *  1. the two bodies: candle i−1 falls with a body of at least EG_PREV ATR (no doji), candle i rises
 *     with a body of at least EG_BODY ATR and larger than the one before;
 *  2. it engulfs:  i closes beyond i−1's open, and opens at most EG_OPEN ATR beyond i−1's close
 *     (Binance trades all day and night: a candle opens where the last one closed, so the textbook
 *     gap below the last close is not asked for);
 *  3. a leg before it: price fell at least EG_LEG.atr ATR, from the highest high of the EG_LEG.candles
 *     candles before i−1 to the lower low of the two candles;
 *  4. at the end of it: that low is the lowest of the last EG_LOW candles.
 * Its life: 'fresh' from its close; 'failed' at a later close beyond its far end (for a bullish one
 * under the two candles' low: price went on the way it was going). It stays on the chart EG_KEEP.fresh
 * candles, a failed one EG_KEEP.failed candles after it failed (and never past EG_KEEP.fresh).
 *
 * Which one the engine reads (engulfReading): at most ONE, the newest. Measured, not a forecast
 * (README: the placebo test). Heavy work once per candle (engulfHistory, on the M5 engine's context
 * download: no request of its own); the reading is a look-up.
 */
import { atrSeries } from './range.js';

/** Candles of the ATR every limit is measured in. */
export const EG_ATR = 14;
/** The engulfing body: at least this many ATR. */
export const EG_BODY = 0.8;
/** The body engulfed: at least this many ATR (not a doji). */
export const EG_PREV = 0.15;
/** The engulfing candle opens at most this many ATR beyond the last close. */
export const EG_OPEN = 0.05;
/** The leg before it: at least `atr` ATR over the `candles` candles before the engulfed one. */
export const EG_LEG = Object.freeze({ candles: 6, atr: 2 });
/** Its low (a bearish one's high) is the extreme of this many candles. */
export const EG_LOW = 12;
/** On the chart: `fresh` candles after its close, a failed one `failed` candles after it failed. */
export const EG_KEEP = Object.freeze({ fresh: 12, failed: 3 });
/** Fewest finished candles before any engulfing. */
export const EG_MIN_CANDLES = EG_ATR + EG_LEG.candles + 2;

/** The states engulfReading gives. */
export const EG_STATES = Object.freeze(['fresh', 'failed']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const round = (x, k = 100) => Math.round(x * k) / k;

/** Whether candle i is an engulfing of side s (+1 bullish, −1 bearish) by rules 1–4, with a the ATR of candle i−1. */
function engulfsAt(bars, i, s, a) {
  const p = bars[i - 1], b = bars[i];
  const pb = s * (p.c - p.o), bb = s * (b.c - b.o);
  if (!(pb <= -EG_PREV * a) || !(bb >= EG_BODY * a) || !(bb > -pb)) return false;
  if (!(s * b.c > s * p.o) || !(s * b.o <= s * p.c + EG_OPEN * a)) return false;
  const low = Math.min(opp(p, s), opp(b, s));
  let high = -Infinity;
  for (let m = i - 1 - EG_LEG.candles; m <= i - 2; m++) high = Math.max(high, ext(bars[m], s));
  if (high - low < EG_LEG.atr * a) return false;
  for (let m = i - EG_LOW + 1; m <= i - 2; m++) if (opp(bars[m], s) < low) return false;
  return true;
}

/**
 * The engulfing candles of FINISHED candles ({ t, o, h, l, c }, oldest first): { t (the newest
 * candle's open time), n (candles read), atr (its ATR), pats }. pats: every engulfing of the last
 * EG_KEEP.fresh candles, oldest first, each
 *   { id, s (+1 bullish, −1 bearish), i (its candle's index), hi, lo (the two candles' high and low),
 *     a (the ATR of the candle before), st ('fresh' | 'failed'), end (the index of the close it
 *     failed at, null none) }
 * all: every engulfing ever found (measures), with t (its candle's time).
 */
export function engulfHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, atr: null, pats: [] };
  if (n < EG_MIN_CANDLES) return H;
  const atr = atrSeries(bars, EG_ATR), last = n - 1;
  const pats = [];
  for (let i = Math.max(EG_LEG.candles + 1, EG_LOW - 1); i < n; i++) {
    for (const P of pats) {
      if (P.st === 'fresh' && i > P.i && i - P.i <= EG_KEEP.fresh && P.s * bars[i].c < P.s * (P.s > 0 ? P.lo : P.hi)) Object.assign(P, { st: 'failed', end: i });
    }
    const a = atr[i - 1];
    if (!(a > 0)) continue;
    for (const s of [1, -1]) {
      if (!engulfsAt(bars, i, s, a)) continue;
      const p = bars[i - 1], b = bars[i];
      pats.push({ id: `E${s > 0 ? '+' : '-'}${b.t}`, s, i, hi: Math.max(p.h, b.h), lo: Math.min(p.l, b.l), a, st: 'fresh', end: null, ...(all ? { t: b.t } : {}) });
    }
  }
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.pats = all ? pats : pats.filter((P) => last - P.i <= EG_KEEP.fresh);
  return H;
}

/**
 * What the chart shows of a history H (engulfHistory), or null when there is nothing to read (no
 * ATR): { t (H's newest finished candle: the chart draws on its own candles only), a (the ATR), pat }
 * where pat is null (none) or the newest engulfing, while it is kept (EG_KEEP; an older one never
 * comes back after a newer one is gone):
 *   { id, s, st (EG_STATES), at (its candle, candles back from the newest finished one: 0 is that
 *     candle), end (the close it failed at, candles back; null none), hi, lo (prices) }
 */
export function engulfReading(H) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1;
  const P = H.pats.reduce((x, y) => (!x || y.i >= x.i ? y : x), null);
  const out = { t: H.t, a: round(H.atr), pat: null };
  if (!P || last - P.i > EG_KEEP.fresh || (P.end != null && last - P.end > EG_KEEP.failed)) return out;
  out.pat = { id: P.id, s: P.s, st: P.st, at: last - P.i, end: P.end == null ? null : last - P.end, hi: round(P.hi), lo: round(P.lo) };
  return out;
}
