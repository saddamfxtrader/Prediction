import { median, mean, rms } from '../core/utils.js';

/**
 * Pre-candle baselines (scales and reference levels only — no old candle data is
 * ever added into the live metrics).
 */
export function buildContext({ openTime, hours, minutes, bars5m }) {
  const h = hours.filter((b) => b.t < openTime);
  const m = minutes.filter((b) => b.t < openTime).slice(-60);
  const f = bars5m.filter((b) => b.t < openTime).slice(-288);
  const prev = h.find((b) => b.t === openTime - 3_600_000) ?? null;
  const tr = h.slice(-15).map((b, i, a) => (i === 0 ? null
    : Math.max(b.h - b.l, Math.abs(b.h - a[i - 1].c), Math.abs(b.l - a[i - 1].c)))).filter((x) => x != null);
  const dayStart = Math.floor(openTime / 86_400_000) * 86_400_000;
  const today = h.filter((b) => b.t >= dayStart);
  const expectedDayBars = (openTime - dayStart) / 3_600_000;
  const rm = m.map((b) => Math.log(b.c / b.o));
  return {
    atr1h: mean(tr),
    sigma1s: rm.length >= 30 ? rms(rm) / Math.sqrt(60) : null,
    sigma5m: f.length >= 100 ? rms(f.map((b) => Math.log(b.c / b.o))) : null,
    avgRange5m: mean(f.slice(-48).map((b) => b.h - b.l)),
    medianMinuteVol: median(m.map((b) => b.v)),
    prevHigh: prev?.h ?? null,
    prevLow: prev?.l ?? null,
    priorDayDelta: today.length === expectedDayBars
      ? today.reduce((s, b) => s + (2 * b.bv - b.v), 0) : null,
  };
}

export function tolerances(open, atr1h) {
  const atr = atr1h || open * 0.004;
  return {
    touchTol: Math.max(1, atr * 0.03),
    leaveDist: Math.max(3, atr * 0.1),
    rejectDist: Math.max(5, atr * 0.2),
    crossTol: Math.max(0.5, atr * 0.01),
    priceBin: [5, 10, 25, 50, 100, 250].find((s) => s >= atr / 15) ?? 500,
  };
}
