/* A mockup (step 6): the app's ADX lines (src/ui/adxDraw.js as they are) and, along the candles where a depth is confirmed, a white core in its line. */
import { TREND_DEPTHS } from '/src/analyzers/trend.js';
import { adxLines as lines, adxBetween } from '/src/ui/adxDraw.js';
export * from '/src/ui/adxDraw.js';
export function adxLines(c, at, plan) {
  lines(c, at, plan);
  const { unit, points } = plan;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#ffffff';
  for (const { d, lane, pts } of at) for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k], b = pts[k + 1], q = points[k + 1].row?.[d]; // (the piece up to a confirmed candle)
    if (!TREND_DEPTHS.includes(d) || !a.t || !b.t || b.cut || b.t.dash || b.t.kind === 'dash' || b.t.kind === 'none' || !q?.sure || q.side !== lane) continue;
    c.lineWidth = Math.max(1.6, 0.34 * b.t.w * unit); c.beginPath();
    for (let s = 0; s <= 6; s++) { const p = adxBetween(pts, k, s / 6); if (s) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
    c.stroke();
  }
  c.restore();
}
