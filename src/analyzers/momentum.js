/**
 * Momentum = return over a trailing window, expressed in "sigmas": the move divided
 * by what the market typically does over the same duration. Uses this candle only.
 */
export function normalizedMove(closes, window, sigma1s, endOffset = 0) {
  const end = closes.length - 1 - endOffset;
  const start = end - window;
  if (start < 0 || !sigma1s) return null;
  return Math.log(closes[end] / closes[start]) / (sigma1s * Math.sqrt(window));
}

export class MomentumAnalyzer {
  constructor(sigma1s) {
    this.sigma = sigma1s;
    this.state = 0;
    this.lastSpike = -Infinity;
  }

  update(bar, closes, emit) {
    const m = normalizedMove(closes, 60, this.sigma);
    if (m != null && Math.abs(m) >= 1) {
      const s = Math.sign(m);
      if (this.state && s !== this.state) emit('MOMENTUM_SHIFT', bar, s, `1m momentum ${m.toFixed(1)}σ`);
      this.state = s;
    }
    const spike = normalizedMove(closes, 10, this.sigma);
    if (spike != null && Math.abs(spike) >= 4 && bar.t - this.lastSpike > 60_000) {
      this.lastSpike = bar.t;
      const pct = (closes[closes.length - 1] / closes[closes.length - 11] - 1) * 100;
      emit(spike > 0 ? 'PRICE_SPIKE' : 'PRICE_DROP', bar, Math.sign(spike), `${pct.toFixed(2)}% in 10s`);
    }
  }

  snapshot(closes) {
    const w = (s) => normalizedMove(closes, s, this.sigma);
    const m30 = w(30), m60 = w(60), m300 = w(300);
    const prev60 = normalizedMove(closes, 60, this.sigma, 60);
    const parts = [[m30, 0.2], [m60, 0.3], [m300, 0.5]].filter(([v]) => v != null);
    const blend = parts.length
      ? parts.reduce((s, [v, k]) => s + v * k, 0) / parts.reduce((s, [, k]) => s + k, 0)
      : null;
    const strength = blend == null ? null : Math.min(100, Math.abs(blend) * 40);
    const accel = m60 != null && prev60 != null ? m60 - prev60 : null;
    let phase = null;
    if (accel != null) {
      if (Math.abs(m60) < 0.4) phase = 'Flat';
      else phase = Math.abs(m60) > Math.abs(prev60) || Math.sign(m60) !== Math.sign(prev60)
        ? 'Accelerating' : 'Decelerating';
    }
    return {
      m30, m60, m300, blend, strength, accel, phase,
      bullish: blend == null ? null : blend > 0 ? strength : 0,
      bearish: blend == null ? null : blend < 0 ? strength : 0,
      spikeNow: w(10),
    };
  }
}
