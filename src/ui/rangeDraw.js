/*
 * The consolidation ranges on the M5 chart (src/analyzers/range.js), called from src/ui/pipDraw.js. Only canvas calls: no DOM.
 * Everything else on the chart is a line, so a range is a room: a filled box that is seen at a glance.
 *  - The room now (it runs): deep blue, lit along its two edges; an ice-blue outline, thick, closed and rounded at the left where it
 *    began, open at the right. A broken one: the same room with a quiet grey blue outline, up to the middle of its breakout candle, and
 *    its fill says which way it broke: a light green upwards, a light red downwards, both far darker than the candles on it. Its
 *    ▲ / ▼ says the same without a colour (breakoutMark, src/ui/pipDraw.js).
 *  - The one that broke last (lastBroken): its outline jumps, a second out of its place, thicker and icy white, and a second back in it,
 *    until another one breaks. On the seconds of the time left, as the LIVE dot: the picture is painted anew then as it is, not more often.
 *  - The outline's upper and lower edge lie outside the box, against its high and its low: they cover no body of the range.
 *  - The volume profile from its left edge, behind the candles, in the room's own blue; the fullest bar, the POC's, is the lightest.
 *  - The POC, a light dashed line over the candles.
 *  - A key level at an edge's price is not lost under it: its dashes run on inside the edge, in a deep violet.
 */
export const RANGE_COLORS = Object.freeze({
  run: Object.freeze({ edge: '#86d0ff', fill: 'rgba(47,128,255,0.34)', bar: 'rgba(90,166,255,0.55)', top: 'rgba(214,239,255,0.85)', poc: 'rgba(214,239,255,0.95)', light: 'rgba(134,208,255,0.34)', dark: 'rgba(134,208,255,0)' }),
  out: Object.freeze({ edge: '#7f97b8', up: 'rgba(34,197,139,0.22)', down: 'rgba(255,83,103,0.22)', bar: 'rgba(127,156,198,0.34)', top: 'rgba(185,203,228,0.64)', poc: 'rgba(169,189,217,0.6)', jump: '#eaf3ff' }),
  rim: 'rgba(5,7,11,0.8)', level: '#5a21d8',
});

/** A range's fill: the blue of the one that runs, the green or red of the way it broke. */
export const rangeFill = (r, runs) => (runs ? RANGE_COLORS.run.fill : r.out.dir > 0 ? RANGE_COLORS.out.up : RANGE_COLORS.out.down);

/** The thickness of a range's outline (6 px in a 1280 × 720 picture while it runs, 4 px once broken) and of its POC line (3 px). */
export const rangeEdge = (line, runs) => Math.max(2, (runs ? 0.075 : 0.05) * line);
export const rangePoc = (line) => Math.max(1.5, 0.04 * line);

/** The width of a range's volume profile (its fullest bar): from x0, the range drawn to xEnd. */
export const profileWidth = (x0, xEnd, slot) => Math.min(0.45 * (xEnd - x0), 5 * slot);

/** The range that broke last (null: none has): the one whose outline jumps, until another one breaks. */
export const lastBroken = (ranges) => (ranges ?? []).reduce((m, r) => (Number.isFinite(r.out?.t) && (!m || r.out.t >= m.out.t) ? r : m), null);

/** How far that outline jumps out of its place, and how thick it is there (12 and 7 px in a 1280 × 720 picture). */
export const rangeJump = (line) => ({ out: 0.15 * line, w: Math.max(3, 0.09 * line) });

/** The middles of a range's two edges: outside the box, against its high and its low (rangeScale keeps the room for them). */
export function rangeEdges(r, runs, { py, line }) {
  const half = rangeEdge(line, runs) / 2;
  return { top: py(r.hi) - half, bottom: py(r.lo) + half };
}

/** The price scale { hi, lo } of a chart h high with room for the edges of these ranges too: at most as much wider as they are thick. */
export function rangeScale(drawn, { hi, lo }, h, line) {
  const e = rangeEdge(line, true), more = h > 4 * e ? (e / (h - 2 * e)) * (hi - lo) : 0;
  return { hi: Math.max(hi, ...drawn.map((d) => d.r.hi + more)), lo: Math.min(lo, ...drawn.map((d) => d.r.lo - more)) };
}

/** The box with its left corners rounded by k. */
function room(c, x0, x1, yT, yB, k) {
  c.beginPath(); c.moveTo(x1, yT); c.lineTo(x0 + k, yT); c.arcTo(x0, yT, x0, yT + k, k); c.lineTo(x0, yB - k); c.arcTo(x0, yB, x0 + k, yB, k); c.lineTo(x1, yB); c.closePath();
}
const corner = (d, h, line) => (d.began ? Math.min(0.12 * line, (d.xEnd - d.x0) / 2, h / 2) : 0);

/**
 * Behind the candles: the room, its light and its volume profile. d: { r: the range, runs: not broken, x0, x1: its own candles' ends (x1 not beyond x0:
 * none is shown, no profile), xEnd: where it ends, began: its first candle is shown }; k: { py, line, slot }.
 */
export function rangeBack(c, d, { py, line, slot }) {
  const { r, runs, x0, x1, xEnd } = d, C = runs ? RANGE_COLORS.run : RANGE_COLORS.out, yT = py(r.hi), yB = py(r.lo), h = yB - yT;
  room(c, x0, xEnd, yT, yB, corner(d, h, line));
  c.fillStyle = rangeFill(r, runs); c.fill();
  if (runs && typeof c.createLinearGradient === 'function') {
    const far = Math.min(0.5 * h, 0.3 * line);
    for (const [y, to] of [[yT, yT + far], [yB, yB - far]]) {
      const g = c.createLinearGradient(0, y, 0, to);
      g.addColorStop(0, C.light); g.addColorStop(1, C.dark);
      c.fillStyle = g; c.fillRect(x0, Math.min(y, to), xEnd - x0, far);
    }
  }
  if (!(x1 > x0)) return;
  const bins = Array.isArray(r.profile) ? r.profile : [], binH = h / Math.max(1, bins.length), gap = Math.min(2, binH * 0.25), maxW = profileWidth(x0, xEnd, slot);
  bins.forEach((v, k) => {
    const w = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) * maxW : 0;
    if (w < 0.5) return;
    c.fillStyle = k === r.pocBin ? C.top : C.bar;
    c.fillRect(x0, yB - (k + 1) * binH + gap / 2, w, Math.max(1, binH - gap));
  });
}

/**
 * Over the candles: the outline on a dark rim, the key level's dashes in it (levelY: the level's height, null for none) and the POC.
 * d.jump: the outline has jumped (the last broken range, every other second): out of its place on every side, as far as the
 * chart's box (area) lets it, thicker and bright. Nothing else of the range moves.
 */
export function rangeFront(c, d, { py, line, area, levelY = null }) {
  const { r, runs, x0, xEnd, jump = false } = d, C = runs ? RANGE_COLORS.run : RANGE_COLORS.out, e0 = rangeEdge(line, runs), J = rangeJump(line), e = jump ? J.w : e0;
  let { top, bottom } = rangeEdges(r, runs, { py, line }), left = x0 + e0 / 2;
  if (jump) {
    top = Math.min(top, Math.max(top - J.out, area.y + e / 2)); left = Math.min(left, Math.max(left - J.out, area.x + e / 2));
    bottom = Math.max(bottom, Math.min(bottom + J.out, area.y + area.h - e / 2));
  }
  const k = d.began ? Math.min(0.12 * line + e / 2 + (jump ? J.out : 0), (xEnd - left) / 2, (bottom - top) / 2) : 0;
  c.lineCap = 'butt'; c.lineJoin = 'round'; c.setLineDash([]);
  for (const [color, w] of [[RANGE_COLORS.rim, e + 0.05 * line], [jump ? C.jump : C.edge, e]]) {
    c.beginPath(); c.moveTo(xEnd, top);
    if (d.began) { c.lineTo(left + k, top); c.arcTo(left, top, left, top + k, k); c.lineTo(left, bottom - k); c.arcTo(left, bottom, left + k, bottom, k); } else { c.lineTo(x0, top); c.moveTo(x0, bottom); }
    c.lineTo(xEnd, bottom);
    c.strokeStyle = color; c.lineWidth = w; c.stroke();
  }
  const line1 = (y, from, w, dash, color) => { c.setLineDash(dash); c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(from, y); c.lineTo(xEnd, y); c.stroke(); };
  if (levelY !== null) for (const y of [top, bottom]) if (Math.abs(y - levelY) < e) line1(y, Math.min(x0 + 0.2 * line, xEnd), 0.55 * e, [0.2 * line, 0.14 * line], RANGE_COLORS.level);
  line1(py(r.poc), Math.min(x0 + (d.began ? 2 * e0 : 0), xEnd), rangePoc(line), [0.16 * line, 0.1 * line], C.poc);
  c.setLineDash([]);
}
