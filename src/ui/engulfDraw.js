/*
 * Paints the engulfing candle (src/analyzers/engulfing.js) on the floating window's M5 chart: a slim
 * rounded frame around the two candles (the one engulfed and the one that engulfed it), faintly
 * filled, behind the candles. Only canvas calls: no DOM, so tests can run it on a recording fake
 * context. No text, no arrow and no green or red of its own: the candles say which way they went
 * (their own colours), the frame only says "this candle swallowed the one before it", so it never
 * looks like a buy or a sell.
 *  - Its colour is a soft white ink: nothing else on the chart is a frame around candles (the range
 *    box is wide and blue, the patterns champagne lines), and it stays under every line and mark.
 *  - Fresh: the frame drawn whole. Failed (a later close beyond its far end): grey and dashed,
 *    fainter. Gone EG_KEEP candles later.
 *  - Behind the candles, clipped to the candles' area (never the price column or the top line; down
 *    behind the floating line at the chart's bottom). It never changes the price scale. Dimmed with
 *    the whole picture, once.
 */

/** The frame's colours: soft white ink (fresh), grey (failed). */
export const EG_COLORS = Object.freeze({ line: '#dfe7f5', dim: '#8a93a6' });
/** Per state: frame opacity, fill opacity, dash (at 79 px a line; null solid). */
export const EG_STYLE = Object.freeze({
  fresh: Object.freeze({ a: 0.6, fill: 0.08, dash: null }),
  failed: Object.freeze({ a: 0.4, fill: 0.04, dash: [5, 5] }),
});

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/**
 * The picture's engulfing from the engine's reading (engulfReading: { t, a, pat }), or null when it
 * is not whole. A reading with no engulfing stays { t, a, pat: null }.
 */
export function engulfOf(m) {
  if (!m || typeof m !== 'object' || !Number.isFinite(m.t) || !(m.a > 0)) return null;
  const P = m.pat, none = { t: m.t, a: m.a, pat: null };
  if (P == null || typeof P !== 'object') return none;
  const ok = (P.s === 1 || P.s === -1) && Object.hasOwn(EG_STYLE, P.st) && Number.isInteger(P.at) && P.at >= 0
    && Number.isFinite(P.hi) && Number.isFinite(P.lo) && P.hi >= P.lo;
  if (!ok) return none;
  return { t: m.t, a: m.a, pat: { id: String(P.id ?? ''), s: P.s, st: P.st, at: P.at, end: Number.isInteger(P.end) && P.end >= 0 ? P.end : null, hi: P.hi, lo: P.lo } };
}

/** A rounded rectangle path. */
function rounded(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, y + h - r);
  c.arcTo(x + w, y + h, x + w - r, y + h, r);
  c.lineTo(x + r, y + h);
  c.arcTo(x, y + h, x, y + h - r, r);
  c.lineTo(x, y + r);
  c.arcTo(x, y, x + r, y, r);
  c.closePath();
}

/**
 * The frame, behind the candles (call after the key level line, before the double top / bottom).
 * G from the chart: list (the candles, newest last), running (the last is the running one), midOf,
 * py, area, right, slot, line. Nothing is drawn when the reading is not of these candles, or when
 * the two candles are not both on the chart.
 */
export function engulfBack(c, eg, G) {
  const P = eg?.pat;
  if (!P) return;
  const iLast = G.list.length - 1 - (G.running ? 1 : 0);
  if (iLast < 0 || G.list[iLast].t !== eg.t) return;
  const i = iLast - P.at;
  if (i < 1) return;
  const S = EG_STYLE[P.st], tone = P.st === 'failed' ? EG_COLORS.dim : EG_COLORS.line, u = G.line / 79;
  const pad = Math.max(2, 0.07 * G.line), inset = Math.max(1, 0.06 * G.slot);
  const x0 = G.midOf(i - 1) - G.slot / 2 + inset, x1 = G.midOf(i) + G.slot / 2 - inset;
  const y0 = G.py(P.hi) - pad, y1 = G.py(P.lo) + pad;
  if (!(x1 > x0) || !(y1 > y0)) return;
  c.save();
  c.beginPath();
  c.rect(G.area.x, G.area.y, Math.max(0, G.right - G.area.x), G.area.h);
  c.clip();
  rounded(c, x0, y0, x1 - x0, y1 - y0, Math.min(0.3 * G.slot, (x1 - x0) / 3, (y1 - y0) / 3));
  c.fillStyle = alpha(tone, S.fill);
  c.fill();
  c.setLineDash(S.dash ? S.dash.map((d) => d * u) : []);
  c.strokeStyle = alpha(tone, S.a);
  c.lineWidth = Math.max(1, 0.022 * G.line);
  c.stroke();
  c.setLineDash([]);
  c.restore();
}
