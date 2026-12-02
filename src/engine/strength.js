import { clamp, safeDiv } from '../core/utils.js';
/** |net| at or above this is a directional call; the Master Meter gauge uses the same limit. */
export const SIDE_THRESHOLD = 15;
/**
 * Explainable directional score. Each family uses one distinct kind of evidence,
 * so nothing is counted twice. Volatility is NOT directional and is excluded;
 * it only appears as a reliability note.
 */
export const FAMILIES = [
  { key: 'position', label: 'Price vs open', weight: 20,
    value: (s) => (s.expectedMove ? s.price.diff / s.expectedMove : null) },
  { key: 'time', label: 'Time above/below', weight: 12,
    value: (s) => safeDiv(s.price.secAbove - s.price.secBelow, s.elapsedSec) },
  { key: 'momentum', label: 'Momentum + acceleration', weight: 18,
    value: (s) => (s.momentum.blend == null ? null
      : 0.8 * clamp(s.momentum.blend / 2) + 0.2 * clamp((s.momentum.accel ?? 0) / 3)) },
  { key: 'flow', label: 'Taker volume delta', weight: 22,
    value: (s) => {
      if (s.volume.deltaPct == null) return null;
      const recent = s.pressure.buying5m == null ? s.volume.deltaPct : s.pressure.buying5m * 2 - 100;
      return (0.6 * s.volume.deltaPct + 0.4 * recent) / 25;
    } },
  { key: 'rejection', label: 'Wick rejection', weight: 12,
    value: (s) => safeDiv(s.wick.lower - s.wick.upper, s.wick.range) },
  { key: 'structure', label: 'Structure (high/low, breaks)', weight: 10,
    value: (s) => {
      const { high, low } = s.extremes;
      const extremes = safeDiv(high.newCount - low.newCount, high.newCount + low.newCount) ?? 0;
      let breaks = 0;
      if (s.pressure.prevHigh != null && s.current > s.pressure.prevHigh) breaks += 1;
      if (s.pressure.prevLow != null && s.current < s.pressure.prevLow) breaks -= 1;
      if (s.pressure.failedBreakouts > 0 && breaks <= 0) breaks -= 0.5;
      if (s.pressure.failedBreakdowns > 0 && breaks >= 0) breaks += 0.5;
      return 0.5 * extremes + 0.5 * clamp(breaks);
    } },
  { key: 'book', label: 'Order book (top 20)', weight: 6,
    value: (s) => (s.pressure.bookImbalance == null ? null : s.pressure.bookImbalance / 50) },
];

export function candleStrength(snapshot) {
  const parts = FAMILIES.map((f) => {
    const raw = f.value(snapshot);
    const value = raw == null || Number.isNaN(raw) ? null : clamp(raw);
    return { key: f.key, label: f.label, weight: f.weight, value, points: value == null ? 0 : value * f.weight };
  });
  const available = parts.filter((p) => p.value != null);
  const weight = available.reduce((s, p) => s + p.weight, 0);
  if (weight < 40 || snapshot.elapsedSec < 60) return { parts, bull: null, bear: null, net: null, side: 'Insufficient data', coverage: weight };
  const scale = 100 / weight;
  const bull = available.reduce((s, p) => s + Math.max(0, p.points), 0) * scale;
  const bear = available.reduce((s, p) => s + Math.max(0, -p.points), 0) * scale;
  const net = bull - bear;
    const side = net >= SIDE_THRESHOLD ? 'Bullish' : net <= -SIDE_THRESHOLD ? 'Bearish' : 'Balanced';
  return { parts, bull, bear, net, side, coverage: weight };
}
