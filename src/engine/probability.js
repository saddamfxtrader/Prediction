import { CONFIG } from '../config.js';
import { rms, hourStart } from '../core/utils.js';

/**
 * Empirical close-outcome probability.
 * For every historical hour and 5-minute checkpoint we store
 *   z = ln(price/open) / (sigma5m × sqrt(remaining 5m blocks))
 * and how that hour actually closed (green / red / neutral). The live estimate is a
 * Gaussian-kernel weighted frequency of historical cases with a similar z.
 * sigma5m only uses bars BEFORE the hour (no look-ahead).
 */
const BARS = 12;
const LOOKBACK = 288;

export function buildSamples(bars5m, band = CONFIG.neutralBandSigma) {
  const samples = [];
  const rets = bars5m.map((b) => Math.log(b.c / b.o));
  for (let i = LOOKBACK; i + BARS <= bars5m.length; i++) {
    const first = bars5m[i];
    if (first.t !== hourStart(first.t)) continue;
    const last = bars5m[i + BARS - 1];
    if (last.t - first.t !== (BARS - 1) * 300_000) continue; // gap inside the hour
    const sigma = rms(rets.slice(i - LOOKBACK, i));
    if (!sigma) continue;
    const final = Math.log(last.c / first.o);
    const threshold = band * sigma * Math.sqrt(BARS);
    const outcome = final > threshold ? 1 : final < -threshold ? -1 : 0;
    const z = [];
    for (let k = 1; k < BARS; k++) {
      z.push(Math.log(bars5m[i + k - 1].c / first.o) / (sigma * Math.sqrt(BARS - k)));
    }
    samples.push({ t: first.t, z, outcome });
  }
  return samples;
}

export function estimate(samples, elapsedSec, z, bandwidth = 0.25) {
  const k = Math.min(BARS - 1, Math.max(1, Math.round(elapsedSec / 300)));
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

/** Walk-forward test: fit on the first 70% of hours, score on the unseen last 30%. */
export function backtest(samples) {
  const cut = Math.floor(samples.length * 0.7);
  const train = samples.slice(0, cut), test = samples.slice(cut);
  if (train.length < 200 || test.length < 50) return null;
  const base = train.filter((s) => s.outcome > 0).length / train.length;
  return [3, 6, 9].map((k) => {
    let model = 0, naive = 0, n = 0;
    for (const s of test) {
      const e = estimate(train, k * 300, s.z[k - 1]);
      if (!e.ok) continue;
      const y = s.outcome > 0 ? 1 : 0;
      model += (e.bull - y) ** 2;
      naive += (base - y) ** 2;
      n++;
    }
    return { minute: k * 5, n, brier: n ? model / n : null, baseline: n ? naive / n : null };
  });
}

/** z for the live candle, consistent with buildSamples. */
export function liveZ(price, open, sigma5m, elapsedSec) {
  if (!sigma5m) return null;
  const remaining = Math.max(60, 3600 - elapsedSec) / 300;
  return Math.log(price / open) / (sigma5m * Math.sqrt(remaining));
}
