/*
 * The five-minute call on the M5 chart (src/analyzers/five.js), called from src/ui/pipDraw.js. Only canvas calls: no DOM.
 * A plate in the corner away from where price has come from, for the one minute it is for.
 *  - STRONG UP / STRONG DOWN: a plate filled with the side's colour, a thick frame around the chart. UP / DOWN: a dark plate with a rim, a thin frame.
 *  - With no clear trend: a grey plate that says NO CLEAR TREND, no frame, no colour of a side.
 *  - While the next minute's candle has not come yet (a second or two): grey, LATE.
 * Words and arrows say it all without colour. It takes no room and moves nothing.
 */
export const FIVE_COLORS = Object.freeze({ up: '#14c9b0', down: '#ff6b63', plate: 'rgba(9,13,20,0.93)', ink: '#04110e', white: '#ffffff', quiet: '#8f9ab0', soft: '#c9d1df' });
const T = FIVE_COLORS;

function arrow(c, x, y, s, up, color) {
  const k = up ? 1 : -1;
  c.beginPath(); c.moveTo(x - s / 2, y + 0.36 * k * s); c.lineTo(x + s / 2, y + 0.36 * k * s); c.lineTo(x, y - 0.44 * k * s); c.closePath();
  c.fillStyle = color; c.fill();
}

/** The feed's value (src/data/fiveFeed.js) as it can be drawn, or null: nothing whole. */
export function fiveOf(x) {
  if (!x || (x.side !== 1 && x.side !== -1) || ![0, 1, 2].includes(x.grade)) return null;
  return { side: x.side, grade: x.grade, late: x.late === true };
}

/**
 * Over everything of the chart but the candles: the frame and the plate. k: { area, right, line, words: the ends { x1, y1 } of the words at the chart's
 * top left (the plate goes under those it would lie on), text, measure, roundRect, alpha }. Returns the plate's box (the patterns' names keep clear of it).
 */
export function fiveFront(c, m, { area, right, line, words = [], text, measure, roundRect, alpha }) {
  const up = m.side > 0, color = up ? T.up : T.down, called = m.grade > 0 && !m.late, lit = called && m.grade === 2;
  if (called) {
    const w = (lit ? 0.13 : 0.06) * line, o = 0.07 * line + w / 2;
    c.lineWidth = w; c.strokeStyle = alpha(color, 0.9);
    c.strokeRect(area.x - o, area.y - o, area.w + 2 * o, area.h + 2 * o);
  }
  const u = (lit ? 0.72 : m.grade ? 0.6 : 0.5) * line, pad = 0.42 * u, small = 0.5 * u, gap = 0.16 * line;
  const title = (m.grade === 2 ? 'STRONG ' : '') + (up ? 'UP' : 'DOWN'), span = '5 MIN', trend = m.grade === 0 ? 'NO CLEAR TREND' : 'WITH TREND', call = m.late ? 'LATE' : '';
  const lead = 1.05 * u, head = lead + measure(c, title, u) + 0.45 * u + measure(c, span, small), foot = measure(c, trend, small) + (call ? 0.7 * u + measure(c, call, small) : 0);
  // no wider than the candles' area: a narrow picture makes the plate smaller, never the words cut
  const k = Math.min(1, (right - area.x - 2 * gap) / (Math.max(head, foot) + 2 * pad)), U = k * u, P = k * pad, S = k * small;
  const w = k * (Math.max(head, foot) + 2 * pad), h = 2.1 * U, x = right - w - gap; // the corner away from where the price has come from
  const y = up ? Math.max(area.y, ...words.filter((q) => q.x1 > x - gap).map((q) => q.y1)) + gap : area.y + area.h - h - gap;
  const ink = lit ? T.ink : called ? T.white : T.soft, quiet = lit ? T.ink : T.soft;
  roundRect(c, x, y, w, h, 0.34 * U);
  c.fillStyle = lit ? color : T.plate; c.fill();
  c.lineWidth = Math.max(2, 0.07 * U); c.strokeStyle = lit ? T.white : called ? color : T.quiet; c.stroke();
  const y1 = y + 0.8 * U, y2 = y + 1.64 * U;
  arrow(c, x + P + 0.42 * U, y1, 0.84 * U, up, lit ? T.ink : called ? color : T.quiet);
  text(c, title, x + P + k * lead, y1, U, ink);
  text(c, span, x + w - P, y1 + 0.12 * U, S, quiet, { align: 'right' });
  text(c, trend, x + P, y2, S, m.grade === 0 ? T.quiet : quiet);
  if (call) text(c, call, x + w - P, y2, S, T.quiet, { align: 'right' });
  return { x0: x, x1: x + w, y0: y, y1: y + h }; // (the patterns' names keep clear of it)
}
