/*
 * The Expected Move on the chart (src/analyzers/expectedMove.js), called from src/ui/pipDraw.js: one upright bar in the narrow black margin right of the candles, on the chart's own prices.
 *  - Its dim part ends where price stays within 8 times of 10 in the next 15 minutes, its bright part where it stays half of the times; the dark notch is the last M5 close, from which both go.
 *  - A thin line at an end that is on the chart, a small arrow where the end is beyond the chart's top or bottom; the whole bar beyond it (the dashboard moved or scrolled back): the arrow alone.
 *  - Amber; orange once price has already been beyond the 8 of 10 in the running candle. Not known, or the data is not live: nothing.
 *  - It takes no room of the candles: in the floating window it stands in the margin kept for the window's round corners, where nothing else is drawn; on the dashboard in the same margin and in
 *    moveColumn, which is there in the round-number scale's place and much narrower.
 * It has no direction: as far up as down.
 */
export const MOVE_COLORS = Object.freeze({ ink: '#ffcf7d', passed: '#ff9d3c', notch: '#05070b' });
/** The dim part's brightness. */
export const MOVE_DIM = 0.38;

/** The dashboard's column right of the candles (px) at a line's height. */
export const moveColumn = (line) => Math.round(0.28 * line);

/** The feed's value (src/data/moveFeed.js) as it can be drawn, or null: not known. */
export function moveOf(x) {
  const ok = [x?.p, x?.near, x?.far].every(Number.isFinite) && x.near > 0 && x.far >= x.near;
  return ok ? { p: x.p, near: x.near, far: x.far, passed: Boolean(x.passed) } : null;
}

/** v: moveOf's; box: { x0: the candles' right edge, x1: the picture's right edge, y0, y1: the chart's top and bottom }; py: a price's y. */
export function moveBar(c, v, { box, py, line }, { roundRect }) {
  if (!v) return;
  const left = box.x0 + 0.035 * line, right = box.x1 - 0.045 * line, top = box.y0 + 0.06 * line, bottom = box.y1;
  const w = 0.13 * line, x = left + 0.03 * line, ink = v.passed ? MOVE_COLORS.passed : MOVE_COLORS.ink, mid = py(v.p);
  const end = (d) => ({ y: py(v.p + d), at: Math.min(bottom, Math.max(top, py(v.p + d))) }), alpha = c.globalAlpha;
  for (const [d, dim] of [[v.far, MOVE_DIM], [v.near, 1]]) {
    const a = end(d), b = end(-d);
    if (b.y <= top || a.y >= bottom) continue; // all of it beyond the chart
    c.globalAlpha = alpha * dim; c.fillStyle = ink;
    roundRect(c, x, a.at, w, Math.max(2, b.at - a.at), w / 2); c.fill();
  }
  c.globalAlpha = alpha;
  if (mid > top && mid < bottom) { c.fillStyle = MOVE_COLORS.notch; c.fillRect(x - 1, mid - 2, w + 2, 4); }
  c.fillStyle = ink;
  for (const k of [1, -1]) {
    const e = end(k * v.far), up = e.y < top, down = e.y > bottom;
    if (!up && !down) { c.fillRect(x, e.y - 1.5, 0.8 * (right - left), 3); continue; }
    if (up !== (k > 0)) continue; // the bar's other end says it
    const s = 0.13 * line, ax = right - 0.09 * line, tip = e.at + k * 0.02 * line;
    c.beginPath(); c.moveTo(ax, tip); c.lineTo(ax - s / 1.6, tip + k * s); c.lineTo(ax + s / 1.6, tip + k * s); c.closePath(); c.fill();
  }
}
