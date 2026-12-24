/* In the page: the rows of any model alone on the chart's ground, at any letter size (the learning pages, the measure of tools/distinct.mjs). */
import { drawRows } from '/mockups/trendline-rows/lib/draw.js';
import { TREND_COLORS, COLORS } from '/src/ui/pipDraw.js';
const font = (s) => `800 ${s.toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
export const colors = { ...TREND_COLORS, bg: COLORS.bg };
/** rows on a canvas: s px a letter, `wide` letters across; only: 1 cuts it to the first row. → the rows' box */
export function sample(cv, design, rows, { s = 24, wide = 34, height = null, bg = COLORS.bg } = {}) {
  const c = cv.getContext('2d'), h = Math.ceil(height ?? 2.7 * s); cv.width = Math.ceil(wide * s); cv.height = h; c.fillStyle = bg; c.fillRect(0, 0, cv.width, h);
  const width = (t) => { c.font = font(s); return c.measureText(t).width; }, text = (t, x, y, color) => { c.font = font(s); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.setLineDash([]); c.lineWidth = 0.2 * s; c.strokeStyle = COLORS.bg; c.strokeText(t, x, y); c.fillStyle = color; c.fillText(t, x, y); return c.measureText(t).width; };
  return drawRows(c, design, rows, { x: 0.25 * s, right: cv.width, y: -0.45 * s, pitch: 1.2 * s, s, colors, width, text });
}
/** A line made up (for the learning pages and the measure): d, st, live, sure, fails, n, x as given, the rest to fit. */
export function line(o) {
  const gone = o.st === 'broken' || o.st === 'retest', n = o.n ?? { forming: 2, active: 3, strong: 4 }[o.st] ?? 3, d = o.d ?? 1;
  return { d, st: o.st, n, x: o.x ?? (gone ? -1.2 * d : 0.8 * d), live: o.live ?? null, sure: o.sure ?? o.st === 'retest', fails: o.fails ?? 0, main: !gone, k: 0.12 * d, b0: 16, at: Array.from({ length: n }, (_, i) => 16 - Math.round((i * 13) / Math.max(1, n - 1))), brk: gone ? (o.st === 'retest' ? 6 : o.sure ? 4 : 1) : null, rt: o.st === 'retest' ? 1 : null, bad: o.fails ? [7] : [] };
}
