import { CONFIG, timeframe } from '../config.js';
import { rms } from '../core/utils.js';

/**
 * Empirical close-outcome probability, per timeframe (tf, default H1).
 * The candle is split into `blocks` calibration bars (H1: twelve 5m bars). For every
 * historical candle and block checkpoint we store
 *   z = ln(price/open) / (sigmaBlock × sqrt(remaining blocks))
 * and how that candle actually closed (green / red / neutral). The live estimate is a
 * Gaussian-kernel weighted frequency of historical cases with a similar z.
 * sigmaBlock only uses bars BEFORE the candle (no look-ahead).
 */
export function buildSamples(bars, band = CONFIG.neutralBandSigma, tfIn) {
  const tf = timeframe(tfIn);
  const { blocks: BARS, lookback: LOOKBACK, blockMs } = tf.calibration;
  const samples = [];
  const rets = bars.map((b) => Math.log(b.c / b.o));
  for (let i = LOOKBACK; i + BARS <= bars.length; i++) {
    const first = bars[i];
    if (first.t % tf.ms !== 0) continue;
    const last = bars[i + BARS - 1];
    if (last.t - first.t !== (BARS - 1) * blockMs) continue; // gap inside the candle
    const sigma = rms(rets.slice(i - LOOKBACK, i));
    if (!sigma) continue;
    const final = Math.log(last.c / first.o);
    const threshold = band * sigma * Math.sqrt(BARS);
    const outcome = final > threshold ? 1 : final < -threshold ? -1 : 0;
    const z = [];
    for (let k = 1; k < BARS; k++) {
      z.push(Math.log(bars[i + k - 1].c / first.o) / (sigma * Math.sqrt(BARS - k)));
    }
    samples.push({ t: first.t, z, outcome });
  }
  return samples;
}

export function estimate(samples, elapsedSec, z, bandwidth = 0.25, tfIn) {
  const { blocks: BARS, blockSec } = timeframe(tfIn).calibration;
  const k = Math.min(BARS - 1, Math.max(1, Math.round(elapsedSec / blockSec)));
  let w = 0, w2 = 0, up = 0, down = 0, flat = 0;
  for (const s of samples) {
    const d = (s.z[k - 1] - z) / bandwidth;
    if (Math.abs(d) > 4) continue;
    const g = Math.exp(-0.5 * d * d);
    w += g; w2 += g * g;
    if (s.outcome > 0) up += g; else if (s.outcome < 0) down += g; else flat += g;
  }
  const n = w2 ? (w * w) / w2 : 0; // Kish effective sample size
  if (n < CONFIG.minEffectiveSamples) return { ok: false, n: Math.round(n) };
  const bull = up / w;
  return {
    ok: true, bull, bear: down / w, neutral: flat / w, n: Math.round(n),
    margin: 1.96 * Math.sqrt((bull * (1 - bull)) / n),
  };
}

/** Walk-forward test: fit on the first 70% of candles, score on the unseen last 30%, at the checkpoints. */
export function backtest(samples, tfIn) {
  const tf = timeframe(tfIn);
  const cut = Math.floor(samples.length * 0.7);
  const train = samples.slice(0, cut), test = samples.slice(cut);
  if (train.length < 200 || test.length < 50) return null;
  const base = train.filter((s) => s.outcome > 0).length / train.length;
  return tf.checkpoints.map((minute) => {
    const sec = minute * 60;
    const k = Math.min(tf.calibration.blocks - 1, Math.max(1, Math.round(sec / tf.calibration.blockSec)));
    let model = 0, naive = 0, n = 0;
    for (const s of test) {
      const e = estimate(train, sec, s.z[k - 1], 0.25, tf);
      if (!e.ok) continue;
      const y = s.outcome > 0 ? 1 : 0;
      model += (e.bull - y) ** 2;
      naive += (base - y) ** 2;
      n++;
    }
    return { minute, n, brier: n ? model / n : null, baseline: n ? naive / n : null };
  });
}

/**
 * z for the live candle, consistent with buildSamples. sigma = sigmaBlock of the context.
 * AUDIT FIX: the remaining time is never less than ONE calibration block. estimate() never
 * uses a checkpoint later than "one block left" (k ≤ blocks − 1), so those samples were all
 * scaled by √1. The old floor of 60 s let the live z grow up to √(blockSec/60) times larger
 * than the samples it was compared with (H1: ×2.2 in the last 5 minutes), which made the
 * Close Estimate over-confident at the end of every candle.
 */
export function liveZ(price, open, sigma, elapsedSec, tfIn) {
  if (!sigma) return null;
  const tf = timeframe(tfIn);
  const block = tf.calibration.blockSec;
  const remaining = Math.max(block, tf.sec - elapsedSec) / block;
  return Math.log(price / open) / (sigma * Math.sqrt(remaining));
}
