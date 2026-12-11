import { CONFIG, timeframe } from '../config.js';
import { rms } from '../core/utils.js';
import { SeasonProfile, ewmaSigma, remainingVar } from './seasonality.js';

/**
 * Empirical close-outcome probability, per timeframe (tf, default M15).
 * The candle is split into `blocks` calibration bars (M15: fifteen 1m bars). For every
 * historical candle and block checkpoint we store
 *   z = ln(price/open) / (sigma of the move still to come)
 * and how that candle actually closed. The live estimate is a Gaussian-kernel weighted
 * frequency of historical cases with a similar z.
 *
 * Two answers come out of the same cases:
 *  - up / down: the Binance Up/Down (Prediction) rule, close above the open = Up, below = Down.
 *    A close exactly at the open (rare) counts half to each, so up + down = 1 always.
 *  - bull / bear / neutral: the older three-way split, where a close within
 *    CONFIG.neutralBandSigma × the candle's sigma of the open is Neutral (dashboard detail only).
 *
 * The sigma of the move still to come (src/engine/seasonality.js):
 *  - base sigma = EWMA (half-life a quarter of the lookback) of the block returns before the
 *    candle, each divided by the usual size of its own hour (UTC hour, weekday/weekend);
 *  - × √(Σ usual variance of the blocks still to come), so a quiet Asian hour and a busy
 *    New York open with the same distance from the open get different z.
 * The hour profile is built only from blocks before the candle (no look-ahead), the same way
 * for the historical cases and for the live candle (liveZ with the same profile).
 */

/** EWMA half-life of the base sigma, in blocks: a quarter of the lookback (4 h on M15 and M5, 15 min on M1). */
export const halfLifeOf = (tf) => Math.max(1, Math.round(tf.calibration.lookback / 4));

export function buildSamples(bars, band = CONFIG.neutralBandSigma, tfIn) {
  const tf = timeframe(tfIn);
  const { blocks: BARS, lookback: LOOKBACK, blockMs } = tf.calibration;
  const cal = tf.calibration;
  const half = halfLifeOf(tf);
  const samples = [];
  const rets = bars.map((b) => Math.log(b.c / b.o));
  const profile = new SeasonProfile();
  let added = 0; // bars [0, added) are in the profile
  for (let i = LOOKBACK; i + BARS <= bars.length; i++) {
    const first = bars[i];
    if (first.t % tf.ms !== 0) continue;
    const last = bars[i + BARS - 1];
    if (last.t - first.t !== (BARS - 1) * blockMs) continue; // gap inside the candle
    for (; added < i; added++) profile.add(bars[added].t, rets[added]);
    const window = rets.slice(i - LOOKBACK, i);
    const sigma = rms(window);
    if (!sigma) continue;
    const base = ewmaSigma(window.map((r, j) => ({ t: bars[i - LOOKBACK + j].t, r })), profile, half);
    if (!base) continue;
    const final = Math.log(last.c / first.o);
    const threshold = band * sigma * Math.sqrt(BARS);
    const outcome = final > threshold ? 1 : final < -threshold ? -1 : 0;
    const z = [];
    for (let k = 1; k < BARS; k++) {
      const v = remainingVar(first.t, k * cal.blockSec, { sec: tf.sec, blockSec: cal.blockSec }, profile);
      z.push(Math.log(bars[i + k - 1].c / first.o) / (base * Math.sqrt(v)));
    }
    samples.push({ t: first.t, z, outcome, up: final > 0 ? 1 : final < 0 ? 0 : 0.5 });
  }
  // the live candle opens after the last calibration bar: its z uses every bar's hour
  for (; added < bars.length; added++) profile.add(bars[added].t, rets[added]);
  return attach(samples, profile);
}

/** Keeps the hour profile with the samples (not enumerable: the array itself is unchanged). */
function attach(samples, profile) {
  Object.defineProperty(samples, 'profile', { value: profile, enumerable: false });
  return samples;
}

/** Calibration samples of candles before openTime only (no look-ahead). The profile goes with them. */
export const samplesBefore = (samples, openTime) => {
  if (!samples) return null;
  const out = samples.filter((s) => s.t < openTime);
  return samples.profile ? attach(out, samples.profile) : out;
};

export function estimate(samples, elapsedSec, z, bandwidth = 0.25, tfIn) {
  const { blocks: BARS, blockSec } = timeframe(tfIn).calibration;
  const k = Math.min(BARS - 1, Math.max(1, Math.round(elapsedSec / blockSec)));
  let w = 0, w2 = 0, bull = 0, bear = 0, flat = 0, up = 0;
  for (const s of samples) {
    const d = (s.z[k - 1] - z) / bandwidth;
    if (Math.abs(d) > 4) continue;
    const g = Math.exp(-0.5 * d * d);
    w += g; w2 += g * g;
    if (s.outcome > 0) bull += g; else if (s.outcome < 0) bear += g; else flat += g;
    up += g * (s.up ?? (s.outcome > 0 ? 1 : s.outcome < 0 ? 0 : 0.5));
  }
  const n = w2 ? (w * w) / w2 : 0; // Kish effective sample size
  if (n < CONFIG.minEffectiveSamples) return { ok: false, n: Math.round(n) };
  const pUp = up / w;
  return {
    ok: true,
    up: pUp, down: 1 - pUp,
    bull: bull / w, bear: bear / w, neutral: flat / w,
    n: Math.round(n),
    margin: 1.96 * Math.sqrt((pUp * (1 - pUp)) / n),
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
 * Sigma (log) of the move still to come in the live candle, consistent with buildSamples.
 * sigma: sigmaBlock of the context (plain rms). With a profile and the context's block
 * returns, the seasonal EWMA base × √(usual variance of the blocks left) is used instead.
 */
export function remainingSigma(sigma, elapsedSec, tfIn, { profile = null, returns = null, openTime = null } = {}) {
  const tf = timeframe(tfIn);
  const cal = tf.calibration;
  if (profile && returns?.length && openTime != null) {
    const base = ewmaSigma(returns, profile, halfLifeOf(tf));
    if (base) return base * Math.sqrt(remainingVar(openTime, elapsedSec, { sec: tf.sec, blockSec: cal.blockSec }, profile));
  }
  if (!sigma) return null;
  return sigma * Math.sqrt(Math.max(60, tf.sec - elapsedSec) / cal.blockSec);
}

/**
 * z for the live candle, consistent with buildSamples. sigma = sigmaBlock of the context.
 * season: { profile, returns, openTime } for the hour-of-day sigma (optional).
 */
export function liveZ(price, open, sigma, elapsedSec, tfIn, season = undefined) {
  const s = remainingSigma(sigma, elapsedSec, tfIn, season);
  if (!s) return null;
  return Math.log(price / open) / s;
}
