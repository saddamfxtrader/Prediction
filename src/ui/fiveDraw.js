import { DIP_COLORS as T, arrow } from './dipDraw.js';

/*
 * The five-minute call on the M5 chart (src/analyzers/five.js), called from src/ui/pipDraw.js. Only canvas calls: no DOM.
 * A plate in the corner DIP has, for the one minute it is for; it takes DIP's place for that minute and says so when a DIP is on.
 *  - STRONG UP / STRONG DOWN: a plate filled with the side's colour, a thick frame around the chart. UP / DOWN: a dark plate with a rim, a thin frame.
 *  - With a DIP on: the second line is larger and the word DIP in it stands on a plate of its own.
 *  - With no clear trend: a grey plate that says NO CLEAR TREND, no frame, no colour of a side.
 *  - While the next minute's candle has not come yet (a second or two): grey, LATE.
 * Words and arrows say it all without colour. It takes no room and moves nothing.
 */
/** The feed's value (src/data/fiveFeed.js) as it can be drawn, or null: nothing whole. */
export function fiveOf(x) {
  if (!x || (x.side !== 1 && x.side !== -1) || ![0, 1, 2].includes(x.grade)) return null;
  return { side: x.side, grade: x.grade, late: x.late === true, dip: x.dip === true };
}

/** Over everything of the chart but the candles: the frame and the plate. k: as dipFront's (src/ui/dipDraw.js). */
export function fiveFront(c, m, { area, right, line, words = [], text, measure, roundRect, alpha }) {
  const up = m.side > 0, color = up ? T.up : T.down, called = m.grade > 0 && !m.late, lit = called && m.grade === 2;
  if (called) {
    const w = (lit ? 0.13 : 0.06) * line, o = 0.07 * line + w / 2;
    c.lineWidth = w; c.strokeStyle = alpha(color, 0.9);
    c.strokeRect(area.x - o, area.y - o, area.w + 2 * o, area.h + 2 * o);
  }
  const own = called && m.dip; // DIP is a mark of its own: a larger second line, its word on a plate in the plate
  const u = (lit ? 0.72 : m.grade ? 0.6 : 0.5) * line, pad = 0.42 * u, small = 0.5 * u, second = own ? 0.66 * u : small, gap = 0.16 * line;
  const title = (m.grade === 2 ? 'STRONG ' : '') + (up ? 'UP' : 'DOWN'), span = '5 MIN', trend = m.grade === 0 ? 'NO CLEAR TREND' : m.dip ? 'WITH TREND + DIP' : 'WITH TREND', call = m.late ? 'LATE' : '';
  const lead = 1.05 * u, head = lead + measure(c, title, u) + 0.45 * u + measure(c, span, small), foot = measure(c, trend, second) + (own ? 0.4 * second : 0) + (call ? 0.7 * u + measure(c, call, small) : 0);
  // no wider than the candles' area: a narrow picture makes the plate smaller, never the words cut
  const k = Math.min(1, (right - area.x - 2 * gap) / (Math.max(head, foot) + 2 * pad)), U = k * u, P = k * pad, S = k * small, S2 = k * second;
  const w = k * (Math.max(head, foot) + 2 * pad), h = (own ? 2.4 : 2.1) * U, x = right - w - gap; // the corner away from where the price has come from
  const y = up ? Math.max(area.y, ...words.filter((q) => q.x1 > x - gap).map((q) => q.y1)) + gap : area.y + area.h - h - gap;
  const ink = lit ? T.ink : called ? T.white : T.soft, quiet = lit ? T.ink : T.soft;
  roundRect(c, x, y, w, h, 0.34 * U);
  c.fillStyle = lit ? color : T.plate; c.fill();
  c.lineWidth = Math.max(2, 0.07 * U); c.strokeStyle = lit ? T.white : called ? color : T.quiet; c.stroke();
  const y1 = y + 0.8 * U, y2 = y + (own ? 1.76 : 1.64) * U;
  arrow(c, x + P + 0.42 * U, y1, 0.84 * U, up, lit ? T.ink : called ? color : T.quiet);
  text(c, title, x + P + k * lead, y1, U, ink);
  text(c, span, x + w - P, y1 + 0.12 * U, S, quiet, { align: 'right' });
  if (own) {
    const at = measure(c, 'WITH TREND + ', S2), q = 0.12 * S2; // (narrow on the left: the plus sign is there)
    roundRect(c, x + P + at - q, y2 - 0.7 * S2, measure(c, trend, S2) - at + 2.7 * q, 1.4 * S2, 0.34 * S2);
    c.fillStyle = lit ? T.white : alpha(color, 0.5); c.fill();
    c.lineWidth = Math.max(2, 0.1 * S2); c.strokeStyle = lit ? T.ink : T.call; c.stroke();
  }
  text(c, trend, x + P, y2, S2, m.grade === 0 ? T.quiet : own ? ink : quiet);
  if (call) text(c, call, x + w - P, y2, S, T.quiet, { align: 'right' });
  return { x0: x, x1: x + w, y0: y, y1: y + h }; // (the patterns' names keep clear of it)
}
