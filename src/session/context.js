import { timeframe, SIGNAL } from '../config.js';
import { median, mean, rms } from '../core/utils.js';
import { sigmaOf } from '../engine/m5Signal.js';
import { swingLevels, sameHourVolume } from './levels.js';
import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../analyzers/structure.js';

/**
 * Pre-candle baselines (scales and reference levels only — no old candle data is
 * ever added into the live metrics). Everything is measured on the candle's own
 * timeframe (tf):
 *   candles  finished candles of this timeframe
 *   structure  more candles of this timeframe (tf.structureCandles), for the SMC structure
 *            only; defaults to `candles`
 *   minutes  1m bars
 *   blocks   calibration bars (tf.calibration.interval: 1m for M15 / M5, 5 s for M1)
 *   ranges   bars as long as tf.windows.long; defaults to `blocks` (same interval for M5)
 *
 * Returned:
 *   atr         ATR(14) of this timeframe's candles
 *   sigmaBlock  rms log return of one calibration block (1m for M15), last `lookback` blocks
 *   sigmaMinute rms of the 1-minute log returns (close to close) of the last SIGNAL.sigmaMinutes
 *               minutes: the σ of the M5 signal (src/engine/m5Signal.js)
 *   avgRange    mean range of the last 48 long-window bars
 *   blockReturns [{ t, r }] log returns of those calibration blocks, oldest first: the
 *               Close Estimate's seasonal EWMA sigma (src/engine/seasonality.js)
 *   levels      swing and equal highs/lows of this timeframe's candles (src/session/levels.js);
 *               the engine adds the day, session and larger-timeframe levels
 *   internal    the internal (SMC) market structure of this timeframe's finished candles:
 *               5-candle fractal swings (INTERNAL_PIVOT), the direction of the latest BOS /
 *               CHoCH (src/analyzers/structure.js)
 *   external    the same with 21-candle fractal swings (EXTERNAL_PIVOT): the large swings
 */
export function buildContext({ openTime, candles, structure = candles, minutes, blocks, ranges = blocks }, tfIn) {
  const tf = timeframe(tfIn);
  const cal = tf.calibration;
  const h = candles.filter((b) => b.t < openTime);
  const m = minutes.filter((b) => b.t < openTime).slice(-tf.contextMinutes);
  const f = blocks.filter((b) => b.t < openTime).slice(-cal.lookback);
  const r = ranges.filter((b) => b.t < openTime).slice(-48);
  const prev = h.find((b) => b.t === openTime - tf.ms) ?? null;
  const dayStart = Math.floor(openTime / 86_400_000) * 86_400_000;
  const today = h.filter((b) => b.t >= dayStart);
  const expectedDayBars = (openTime - dayStart) / tf.ms;
  const rm = m.map((b) => Math.log(b.c / b.o));
  const ctx = {
    atr: atrOf(h),
    sigma1s: rm.length >= 30 ? rms(rm) / Math.sqrt(60) : null,
    sigmaBlock: f.length >= Math.min(100, Math.ceil(cal.lookback / 2)) ? rms(f.map((b) => Math.log(b.c / b.o))) : null,
    sigmaMinute: sigmaOf(minutes.filter((b) => b.t < openTime).slice(-(SIGNAL.sigmaMinutes + 1))),
    avgRange: mean(r.map((b) => b.h - b.l)),
    blockReturns: f.map((b) => ({ t: b.t, r: Math.log(b.c / b.o) })),
    medianMinuteVol: median(m.map((b) => b.v)),
    prevHigh: prev?.h ?? null,
    prevLow: prev?.l ?? null,
    priorDayDelta: today.length === expectedDayBars
      ? today.reduce((s, b) => s + (2 * b.bv - b.v), 0) : null,
  };
  // SMC structure (shown only): the swings of this timeframe's own finished candles, small and large
  const sc = structure.filter((b) => b.t < openTime);
  ctx.internal = sc.length ? fractalStructure(sc, { strength: INTERNAL_PIVOT }) : null;
  ctx.external = sc.length ? fractalStructure(sc, { strength: EXTERNAL_PIVOT }) : null;
  ctx.levels = swingLevels(h, openTime, { touchTol: tolerances(m[m.length - 1]?.c ?? h[h.length - 1]?.c ?? 0, ctx.atr, tf).touchTol, label: ` ${tf.label}` });
  return ctx;
}

/** ATR(14) of finished candles: the mean true range of the last 15. */
function atrOf(h) {
  const tr = h.slice(-15).map((b, i, a) => (i === 0 ? null
    : Math.max(b.h - b.l, Math.abs(b.h - a[i - 1].c), Math.abs(b.l - a[i - 1].c)))).filter((x) => x != null);
  return mean(tr);
}

/**
 * The context of a level source's candle (H8, H4, H1: shown only as levels): ATR, the
 * previous candle's high / low and the swing / equal highs and lows of its candles, exactly
 * as buildContext finds them.
 */
export function levelContext({ openTime, candles }, tf) {
  const h = candles.filter((b) => b.t < openTime);
  const prev = h.find((b) => b.t === openTime - tf.ms) ?? null;
  const atr = atrOf(h);
  return {
    atr, prevHigh: prev?.h ?? null, prevLow: prev?.l ?? null,
    levels: swingLevels(h, openTime, { touchTol: tolerances(h[h.length - 1]?.c ?? 0, atr, tf).touchTol, label: ` ${tf.label}` }),
  };
}

/** Missing scales are null (a context from tests or a failed download may lack them). */
export function normalizeContext(c = {}) {
  return { ...c, atr: c.atr ?? null, sigmaBlock: c.sigmaBlock ?? null, avgRange: c.avgRange ?? null };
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

/**
 * The volume the "heavy", "spike" and "pace" cards compare with: the median minute volume
 * of the last minutes before the open, or of the same hours on the last 14 days when that
 * is larger (the New York open is not "all heavy" after a quiet Asian hour). calBars: the
 * timeframe's calibration bars { t, o, c, v }. Changes `context` in place.
 */
export function addBaseline(context, tf, calBars, openTime) {
  const recent = context.medianMinuteVol;
  const sameHour = sameHourVolume(calBars, openTime, { sec: tf.sec, blockMs: tf.calibration.blockMs });
  const useSame = sameHour != null && !(recent >= sameHour);
  context.volumeBase = { recent, sameHour, minutes: tf.contextMinutes, used: useSame ? 'sameHour' : 'recent' };
  if (useSame) context.medianMinuteVol = sameHour;
  return context;
}
