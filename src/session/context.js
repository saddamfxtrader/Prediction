import { timeframe } from '../config.js';
import { median, mean, rms } from '../core/utils.js';
import { swingLevels } from './levels.js';
import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../analyzers/structure.js';

/**
 * Pre-candle baselines (scales and reference levels only — no old candle data is
 * ever added into the live metrics). Everything is measured on the candle's own
 * timeframe (tf):
 *   candles    finished candles of this timeframe
 *   structure  more candles of this timeframe (tf.structureCandles), for the E / I structure
 *              only; defaults to `candles`
 *   minutes    1m bars
 *
 * Returned:
 *   atr          ATR(14) of this timeframe's candles
 *   sigma1s      the typical 1-second move (log), from the last tf.contextMinutes minutes
 *   medianMinuteVol  the median minute volume of those minutes: the "normal" volume
 *   prevHigh / prevLow  the previous candle's high and low
 *   priorDayDelta  the UTC day's taker delta before the open, when the candles cover the day
 *   levels       swing and equal highs/lows of this timeframe's candles (src/session/levels.js)
 *   internal     the internal market structure of this timeframe's finished candles: 5-candle
 *                fractal swings (INTERNAL_PIVOT), the direction of the latest BOS / CHoCH
 *                (src/analyzers/structure.js)
 *   external     the same with 21-candle fractal swings (EXTERNAL_PIVOT): the large swings
 */
export function buildContext({ openTime, candles, structure = candles, minutes }, tfIn) {
  const tf = timeframe(tfIn);
  const h = candles.filter((b) => b.t < openTime);
  const m = minutes.filter((b) => b.t < openTime).slice(-tf.contextMinutes);
  const prev = h.find((b) => b.t === openTime - tf.ms) ?? null;
  const dayStart = Math.floor(openTime / 86_400_000) * 86_400_000;
  const today = h.filter((b) => b.t >= dayStart);
  const expectedDayBars = (openTime - dayStart) / tf.ms;
  const rm = m.map((b) => Math.log(b.c / b.o));
  const ctx = {
    atr: atrOf(h),
    sigma1s: rm.length >= 30 ? rms(rm) / Math.sqrt(60) : null,
    medianMinuteVol: median(m.map((b) => b.v)),
    prevHigh: prev?.h ?? null,
    prevLow: prev?.l ?? null,
    priorDayDelta: today.length === expectedDayBars
      ? today.reduce((s, b) => s + (2 * b.bv - b.v), 0) : null,
  };
  const sc = structure.filter((b) => b.t < openTime);
  ctx.internal = sc.length ? fractalStructure(sc, { strength: INTERNAL_PIVOT }) : null;
  ctx.external = sc.length ? fractalStructure(sc, { strength: EXTERNAL_PIVOT }) : null;
  ctx.levels = swingLevels(h, openTime, { touchTol: tolerances(m[m.length - 1]?.c ?? h[h.length - 1]?.c ?? 0, ctx.atr, tf).touchTol });
  return ctx;
}

/** ATR(14) of finished candles: the mean true range of the last 15. */
function atrOf(h) {
  const tr = h.slice(-15).map((b, i, a) => (i === 0 ? null
    : Math.max(b.h - b.l, Math.abs(b.h - a[i - 1].c), Math.abs(b.l - a[i - 1].c)))).filter((x) => x != null);
  return mean(tr);
}

/** Price tolerances from the candle's ATR. Without an ATR: 0.4% of the open per hour of candle, scaled by √(length). */
export function tolerances(open, atrIn, tfIn) {
  const tf = timeframe(tfIn);
  const atr = atrIn || open * 0.004 * Math.sqrt(tf.sec / 3600);
  return {
    touchTol: Math.max(1, atr * 0.03),
    leaveDist: Math.max(3, atr * 0.1),
    rejectDist: Math.max(5, atr * 0.2),
    crossTol: Math.max(0.5, atr * 0.01),
    priceBin: [5, 10, 25, 50, 100, 250].find((s) => s >= atr / 15) ?? 500,
  };
}
