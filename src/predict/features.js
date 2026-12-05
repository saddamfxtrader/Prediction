import { PREDICT } from '../config.js';
import { normCdf, logit, clamp, rmsLogReturn, median, finite } from './math.js';

/**
 * The ONE definition of the model's inputs, used for training (historical 1m bars) and live
 * (the rolling tape of 1s bars). Both go through computeFeatures() with a "view" that answers
 * the same questions, so a feature can never mean one thing in the backtest and another live.
 *
 * view = {
 *   strike      K: the candle's open (the price to beat)
 *   elapsedSec  seconds since the open (0 … 300)
 *   price(a)    price `a` seconds before now (0 = now)
 *   flow(s)     { v, bv } traded / taker-buy volume over the last `s` seconds
 *   sigma       rms ln(c/o) of the 1m bars BEFORE the open (P.sigmaLookbackMin of them)
 *   sigmaShort  rms ln(c/o) of the last 15 finished 1m bars (regime check only, not a feature)
 *   medVol      median 1m volume before the open
 *   prevMove    ln(close / open) of the previous 5-minute candle
 * }
 *
 * Every feature is in "sigma" units or in −1 … +1, then clipped to ±6, so one bad tick can
 * not dominate. Look-ahead: every value is known at decision time (see the training view).
 */
const CLIP = 6;
const c6 = (x) => (finite(x) ? clamp(x, -CLIP, CLIP) : 0);
const imbalance = (f) => (f && f.v > 0 ? (2 * f.bv - f.v) / f.v : 0);

/** Probability that the close is at/above the strike from the position alone (Brownian, no drift). */
export function baseProbability(z) {
  return normCdf(z);
}

/** z = ln(S/K) / sqrt(σ1m² × minutes left + basis²). */
export function zScore({ price, strike, sigma, elapsedSec }, P = PREDICT) {
  if (!(price > 0 && strike > 0 && sigma > 0)) return null;
  const minutesLeft = Math.max(P.minRemainingSec, P.candleSec - elapsedSec) / 60;
  const basis = P.basisBps / 1e4;
  return Math.log(price / strike) / Math.sqrt(sigma * sigma * minutesLeft + basis * basis);
}

/** Returns null when the view lacks what the base model needs (price, strike, sigma). */
export function computeFeatures(view, P = PREDICT) {
  const S = view.price(0);
  const { strike: K, sigma } = view;
  const z = zScore({ price: S, strike: K, sigma, elapsedSec: view.elapsedSec }, P);
  if (z == null) return null;
  const lr = (a) => {
    const p = view.price(a);
    return p > 0 ? Math.log(S / p) : null;
  };
  const f60 = view.flow(60);
  const f180 = view.flow(180);
  const flow1 = imbalance(f60);
  const volRatio = view.medVol > 0 && f60 ? Math.min(3, f60.v / view.medVol) : 0;
  const values = {
    base: logit(baseProbability(z)),
    mom1: c6(lr(60) / sigma),
    flow1: c6(flow1),
    flow3: c6(imbalance(f180)),
    trend15: c6(lr(900) / (sigma * Math.sqrt(15))),
    trend60: c6(lr(3600) / (sigma * Math.sqrt(60))),
    prev5: c6(view.prevMove / (sigma * Math.sqrt(5))),
    volr: c6(flow1 * volRatio),
  };
  const shock = finite(lr(60)) ? Math.abs(lr(60)) / sigma : 0;
  return {
    x: P.features.map((name) => values[name]),
    values, z,
    price: S, strike: K, sigma,
    regime: view.sigmaShort > 0 ? view.sigmaShort / sigma : null,
    shock,
  };
}

/**
 * Training view of a historical candle from contiguous 1m bars (no gaps; checked by the caller).
 * i: index of the candle's first 1m bar; m: whole minutes elapsed (0 … 4).
 * "Now" is the boundary after bar i+m−1, so only bars up to i+m−1 are read (no look-ahead);
 * the price at a boundary j is the close of bar j−1 (the strike is the open of bar i).
 */
export function trainingView(bars, i, m, P = PREDICT) {
  const L = P.sigmaLookbackMin;
  const now = i + m; // boundary index
  const pre = bars.slice(i - L, i);
  const sum = (from, to) => {
    let v = 0, bv = 0;
    for (let j = Math.max(0, from); j < to; j++) { v += bars[j].v; bv += bars[j].bv; }
    return { v, bv };
  };
  return {
    strike: bars[i].o,
    elapsedSec: m * 60,
    price: (a) => {
      if (a === 0 && m === 0) return bars[i].o;
      const j = now - Math.round(a / 60);
      return j >= 1 ? bars[j - 1].c : null;
    },
    flow: (s) => sum(now - Math.round(s / 60), now),
    sigma: rmsLogReturn(pre),
    sigmaShort: rmsLogReturn(bars.slice(Math.max(0, now - 15), now)),
    medVol: median(pre.map((b) => b.v)),
    prevMove: Math.log(bars[i - 1].c / bars[i - 5].o),
  };
}

/** 1 = Up won, 0 = Down won; an exact tie by the market's rule (P.tie: 'half' → 0.5). */
export function outcome(close, strike, P = PREDICT) {
  if (close > strike) return 1;
  if (close < strike) return 0;
  return P.tie === 'up' ? 1 : P.tie === 'down' ? 0 : 0.5;
}

/** Minutes of history a training candle needs before its open. */
export const historyNeeded = (P = PREDICT) => Math.max(P.sigmaLookbackMin, 60) + 1;

/**
 * Training rows from 1m bars (sorted, any gaps allowed: candles touching a gap are skipped).
 * Each row: { t (candle open), m, x, y (1 = Up won), z }.
 */
export function buildDataset(bars, P = PREDICT) {
  const rows = [];
  const need = historyNeeded(P);
  const points = P.fitPointsSec.map((s) => Math.round(s / 60));
  const candleMin = P.candleSec / 60;
  for (let i = need; i + candleMin <= bars.length; i++) {
    const t = bars[i].t;
    if (t % (P.candleSec * 1000) !== 0) continue;
    // contiguous from the start of the history window to the candle's close
    if (bars[i + candleMin - 1].t - bars[i - need].t !== (need + candleMin - 1) * 60_000) continue;
    const K = bars[i].o, close = bars[i + candleMin - 1].c;
    const y = outcome(close, K, P);
    for (const m of points) {
      const f = computeFeatures(trainingView(bars, i, m, P), P);
      if (f) rows.push({ t, m, x: f.x, y, z: f.z, regime: f.regime, shock: f.shock, sigma: f.sigma });
    }
  }
  return rows;
}
