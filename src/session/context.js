import { timeframe } from '../config.js';
import { median, mean, rms } from '../core/utils.js';
import { swingLevels } from './levels.js';
import { externalStructure } from '../analyzers/structure.js';

/**
 * Pre-candle baselines (scales and reference levels only — no old candle data is
 * ever added into the live metrics). Everything is measured on the candle's own
 * timeframe (tf):
 *   candles  finished candles of this timeframe (`hours` for H1)
 *   minutes  1m bars
 *   blocks   calibration bars (tf.calibration.interval; `bars5m` for H1)
 *   ranges   bars as long as tf.windows.long; defaults to `blocks` (same interval for H1/H4/H8)
 *
 * Returned:
 *   atr         ATR(14) of this timeframe's candles
 *   sigmaBlock  rms log return of one calibration block (5m for H1), last `lookback` blocks
 *   avgRange    mean range of the last 48 long-window bars
 *   blockReturns [{ t, r }] log returns of those calibration blocks, oldest first: the
 *               Close Estimate's seasonal EWMA sigma (src/engine/seasonality.js)
 *   levels      swing and equal highs/lows of this timeframe's candles (src/session/levels.js);
 *               the engine adds the day, session and larger-timeframe levels
 *   external    the external MICRO (SMC) market structure: fractal swings of the calibration
 *               blocks (the micro candles: 5m for H1), the direction of the latest BOS / CHoCH
 *               and the last blocks to go on live (src/analyzers/structure.js)
 *   microAtr    ATR(14) of those blocks: the scale of the internal micro structure
 * H1 also returns the old names (atr1h, sigma5m, avgRange5m), which mean the same.
 */
export function buildContext({ openTime, hours, candles = hours, minutes, bars5m, blocks = bars5m, ranges = blocks }, tfIn) {
  const tf = timeframe(tfIn);
  const cal = tf.calibration;
  const h = candles.filter((b) => b.t < openTime);
  const m = minutes.filter((b) => b.t < openTime).slice(-tf.contextMinutes);
  const f = blocks.filter((b) => b.t < openTime).slice(-cal.lookback);
  const r = ranges.filter((b) => b.t < openTime).slice(-48);
  const prev = h.find((b) => b.t === openTime - tf.ms) ?? null;
  const trueRanges = (bars) => bars.slice(-15).map((b, i, a) => (i === 0 ? null
    : Math.max(b.h - b.l, Math.abs(b.h - a[i - 1].c), Math.abs(b.l - a[i - 1].c)))).filter((x) => x != null);
  const tr = trueRanges(h);
  const dayStart = Math.floor(openTime / 86_400_000) * 86_400_000;
  const today = h.filter((b) => b.t >= dayStart);
  const expectedDayBars = (openTime - dayStart) / tf.ms;
  const rm = m.map((b) => Math.log(b.c / b.o));
  const ctx = {
    atr: mean(tr),
    sigma1s: rm.length >= 30 ? rms(rm) / Math.sqrt(60) : null,
    sigmaBlock: f.length >= Math.min(100, Math.ceil(cal.lookback / 2)) ? rms(f.map((b) => Math.log(b.c / b.o))) : null,
    avgRange: mean(r.map((b) => b.h - b.l)),
    blockReturns: f.map((b) => ({ t: b.t, r: Math.log(b.c / b.o) })),
    medianMinuteVol: median(m.map((b) => b.v)),
    prevHigh: prev?.h ?? null,
    prevLow: prev?.l ?? null,
    priorDayDelta: today.length === expectedDayBars
      ? today.reduce((s, b) => s + (2 * b.bv - b.v), 0) : null,
  };
  // SMC micro structure (shown only): the swings of the micro candles (calibration blocks)
  ctx.external = f.length ? externalStructure(f) : null;
  ctx.microAtr = mean(trueRanges(f));
  ctx.levels = swingLevels(h, openTime, { touchTol: tolerances(m[m.length - 1]?.c ?? h[h.length - 1]?.c ?? 0, ctx.atr, tf).touchTol, label: ` ${tf.label}` });
  if (tf.id === 'H1') Object.assign(ctx, { atr1h: ctx.atr, sigma5m: ctx.sigmaBlock, avgRange5m: ctx.avgRange });
  return ctx;
}

/** Accepts the generic names and the old H1 names (atr1h, sigma5m, avgRange5m). */
export function normalizeContext(c = {}) {
  return {
    ...c,
    atr: c.atr ?? c.atr1h ?? null,
    sigmaBlock: c.sigmaBlock ?? c.sigma5m ?? null,
    avgRange: c.avgRange ?? c.avgRange5m ?? null,
  };
}

/** Price tolerances from the candle's ATR. Without an ATR: 0.4% of the open for H1, scaled by √(length). */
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
