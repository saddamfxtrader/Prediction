/*
 * Paints the candle patterns on the floating window's M5 chart: the engulfing candle (src/analyzers/engulfing.js),
 * the pin bar, the star and the inside bar (src/analyzers/candlePatterns.js): a slim rounded frame around the
 * pattern's own candles (one for a pin bar, two for an engulfing or an inside bar, three for a star), faintly
 * filled, behind the candles. Only canvas calls: no DOM, so tests can run it on a recording fake context.
 * No arrow and no green or red of its own: the candles say which way they went (their own colours), the frame
 * only says "these candles belong together", so it never looks like a buy or a sell. Its name stands next to
 * it in very small letters (src/ui/patternName.js writes it, at a place of frameSpots here).
 *  - Its colour is a soft white ink: nothing else on the chart is a frame around candles (the range
 *    box is wide and blue, the patterns champagne lines), and it stays under every line and mark.
 *  - Fresh: the frame drawn whole. Failed (a later close beyond its far end): grey and dashed,
 *    fainter. How long each stays: the engines' own (EG_KEEP, CD_KEEP, INSIDE).
 *  - Behind the candles, clipped to the candles' area (never the price column or the top line).
 *    It never changes the price scale. Dimmed with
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

/** The candle patterns: an engulfing, a pin bar, a star, an inside bar; and how many candles each is made of. */
const SPAN = Object.freeze({ eng: 2, pin: 1, star: 3, in: 2 });

/**
 * The picture's candle pattern from the engine's reading ({ t, a, pat }: engulfReading's, or one of candleReading's two),
 * or null when it is not whole. A reading with none stays { t, a, pat: null }. (A pattern without a kind is an engulfing;
 * only an inside bar may have no side, 0: price has not left it yet.)
 */
export function engulfOf(m) {
  if (!m || typeof m !== 'object' || !Number.isFinite(m.t) || !(m.a > 0)) return null;
  const P = m.pat, none = { t: m.t, a: m.a, pat: null };
  if (P == null || typeof P !== 'object') return none;
  const kind = P.kind ?? 'eng', ok = Object.hasOwn(SPAN, kind) && (P.s === 1 || P.s === -1 || (P.s === 0 && kind === 'in')) && Object.hasOwn(EG_STYLE, P.st)
    && Number.isInteger(P.at) && P.at >= 0 && Number.isFinite(P.hi) && Number.isFinite(P.lo) && P.hi >= P.lo;
  if (!ok) return none;
  return { t: m.t, a: m.a, pat: { kind, id: String(P.id ?? ''), s: P.s, st: P.st, at: P.at, k: SPAN[kind], end: Number.isInteger(P.end) && P.end >= 0 ? P.end : null, hi: P.hi, lo: P.lo } };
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

/** The frame's box in the picture; null when the reading is not of these candles, or when not all of the pattern's candles are among them. */
function frameBox(eg, G) {
  const P = eg?.pat;
  if (!P) return null;
  const iLast = G.list.length - 1 - (G.running ? 1 : 0);
  if (iLast < 0 || G.list[iLast].t !== eg.t) return null;
  const i = iLast - P.at, i0 = i - (P.k ?? SPAN.eng) + 1; // (an engulfing's own reading does not say how many)
  if (i0 < 0) return null;
  const pad = Math.max(2, 0.07 * G.line), inset = Math.max(1, 0.06 * G.slot);
  const box = { x0: G.midOf(i0) - G.slot / 2 + inset, x1: G.midOf(i) + G.slot / 2 - inset, y0: G.py(P.hi) - pad, y1: G.py(P.lo) + pad };
  return box.x1 > box.x0 && box.y1 > box.y0 ? box : null;
}

/**
 * The frame, behind the candles (call after the key level line, before the double top / bottom).
 * G from the chart: list (the candles, newest last), running (the last is the running one), midOf,
 * py, area, right, slot, line. Nothing is drawn when frameBox has none.
 */
export function engulfBack(c, eg, G) {
  const box = frameBox(eg, G);
  if (!box) return;
  const { x0, x1, y0, y1 } = box, P = eg.pat, S = EG_STYLE[P.st], tone = P.st === 'failed' ? EG_COLORS.dim : EG_COLORS.line, u = G.line / 79;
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

/**
 * Where its name may stand (src/ui/patternName.js picks the clearest and writes it): { kind, s, tone, box (the frame: no other pattern's name on it), spots } or null. At the frame's far
 * end first (under a pattern at a low, over one at a high: price went away from there), then beside that end, then at the other one.
 */
export function frameSpots(eg, G) {
  const box = frameBox(eg, G);
  if (!box) return null;
  const { kind, s, st } = eg.pat, { x0, x1 } = box, mid = (x0 + x1) / 2, out = s > 0 ? 1 : -1, [far, near] = out > 0 ? [box.y1, box.y0] : [box.y0, box.y1];
  return { kind, s, tone: st === 'failed' ? EG_COLORS.dim : EG_COLORS.line, box, spots: [
    { x: mid, y: far, h: 0, v: out, cost: 0 }, { x: x0, y: far, h: -1, v: -out, cost: 0.08 }, { x: x1, y: far, h: 1, v: -out, cost: 0.1 },
    { x: mid, y: near, h: 0, v: -out, cost: 0.15 }, { x: x0, y: near, h: -1, v: out, cost: 0.25 }, { x: x1, y: near, h: 1, v: out, cost: 0.25 },
    { x: mid, y: far, h: 0, v: out, row: 1, cost: 0.4 }, { x: mid, y: near, h: 0, v: -out, row: 1, cost: 0.5 }] };
}
