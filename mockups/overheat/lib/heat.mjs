/*
 * Overheat, as ../tools/measure.py has it. Every finished M1 candle's move warms its own side, the warmth halves every 3 minutes, and it is counted in the usual minute's move of the last 960 minutes.
 * m1: the finished M1 candles, the oldest first. → how much hotter the up side is at the last of them (below 0: the down side), or null: not enough candles, or one missing among them.
 */
export const HEAT = Object.freeze({ half: 3, usual: 960, bar: 1, warm: 60 });
export function heatAt(m1, end = m1.length) {
  const from = end - HEAT.usual - 1, k = 0.5 ** (1 / HEAT.half); if (from < 0 || m1[end - 1].t !== m1[from].t + HEAT.usual * 60_000) return null;
  let all = 0, warm = 0; for (let i = from + 1; i < end; i++) { const r = Math.log(m1[i].c / m1[i - 1].c); all += Math.abs(r); if (i >= end - HEAT.warm) warm = warm * k + (1 - k) * r; }
  return all > 0 ? warm / (all / HEAT.usual) : null;
}
/** Hot now: { side: where it is said to go, against the run, heat: 1 or more }, or null. */
export const hotOf = (h) => (h !== null && Math.abs(h) >= HEAT.bar ? { side: h > 0 ? -1 : 1, heat: Math.abs(h) } : null);
