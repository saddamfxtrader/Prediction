/*
 * DIP and DON'T CHASE on the M5 chart (src/analyzers/dip.js), called from src/ui/pipDraw.js. Only canvas calls: no DOM.
 * A plate in the corner away from the price, for the running candle's five minutes; nothing at all the rest of the time.
 *  - STRONG DIP: a plate filled with the trend's colour, a thick frame around the chart. DIP: a dark plate with a rim, a thin frame.
 *    Under it the trend it lies in (UP TREND ▲ / DOWN TREND ▼) and LOOK NOW: a call to look at the chart, not to trade.
 *  - After the first minute the frame goes, the plate is grey and says LATE.
 *  - DON'T CHASE: the no-entry sign, and a hatched field behind the candles on the side the price has just run to. No frame, no colour of
 *    a side: it calls nobody.
 * Words and shapes say it all without colour. It takes no room and moves nothing: the price scale, the lines and the words stay as they are.
 */
export const DIP_COLORS = Object.freeze({ up: '#14c9b0', down: '#ff6b63', no: '#e5202b', hatch: '#ff8a8f', plate: 'rgba(9,13,20,0.93)', ink: '#04110e', white: '#ffffff', quiet: '#8f9ab0', soft: '#c9d1df', call: '#ffd65a' });
const T = DIP_COLORS;

/** The feed's value (src/data/dipFeed.js) as it can be drawn, or null: nothing whole. */
export function dipOf(x) {
  if (!x || (x.side !== 1 && x.side !== -1) || (x.kind !== 'dip' && x.kind !== 'chase')) return null;
  return { side: x.side, chase: x.kind === 'chase', strong: x.kind === 'dip' && x.strong === true, late: x.late === true };
}

/** Behind the candles: the field that is not to be entered now, only for DON'T CHASE. k: { area, right, line, alpha }. */
export function dipBack(c, m, { area, right, line, alpha }) {
  if (!m.chase) return;
  const up = m.side > 0, h = 0.42 * area.h, y0 = up ? area.y : area.y + area.h - h, far = up ? y0 : y0 + h, near = up ? y0 + h : y0;
  c.save();
  c.beginPath(); c.rect(area.x, y0, right - area.x, h); c.clip();
  const g = c.createLinearGradient(0, far, 0, near);
  g.addColorStop(0, alpha(T.no, 0.34)); g.addColorStop(1, alpha(T.no, 0));
  c.fillStyle = g; c.fillRect(area.x, y0, right - area.x, h);
  c.lineWidth = 0.09 * line; c.strokeStyle = alpha(T.hatch, 0.13);
  c.beginPath();
  for (let x = area.x - h; x < right; x += 0.42 * line) { c.moveTo(x, y0 + h); c.lineTo(x + h, y0); }
  c.stroke();
  c.restore();
}

export function arrow(c, x, y, s, up, color) {
  const k = up ? 1 : -1;
  c.beginPath(); c.moveTo(x - s / 2, y + 0.36 * k * s); c.lineTo(x + s / 2, y + 0.36 * k * s); c.lineTo(x, y - 0.44 * k * s); c.closePath();
  c.fillStyle = color; c.fill();
}
/** The no-entry sign. */
function sign(c, x, y, r) {
  c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI);
  c.fillStyle = T.no; c.fill(); c.lineWidth = Math.max(1.5, 0.13 * r); c.strokeStyle = T.white; c.stroke();
  c.fillStyle = T.white; c.fillRect(x - 0.62 * r, y - 0.18 * r, 1.24 * r, 0.36 * r);
}

/**
 * Over everything of the chart but the candles: the frame and the plate. k: { area, right, line, words: the ends { x1, y1 } of the words at the chart's
 * top left (the plate goes under those it would lie on), text, measure, roundRect, alpha }. Returns the plate's box (the patterns' names keep clear of it).
 */
export function dipFront(c, m, { area, right, line, words = [], text, measure, roundRect, alpha }) {
  const up = m.side > 0, color = up ? T.up : T.down, lit = m.strong && !m.late;
  if (!m.chase && !m.late) {
    const w = (lit ? 0.13 : 0.06) * line, o = 0.07 * line + w / 2;
    c.lineWidth = w; c.strokeStyle = alpha(color, 0.9);
    c.strokeRect(area.x - o, area.y - o, area.w + 2 * o, area.h + 2 * o);
  }
  const u = (lit ? 0.72 : m.chase ? 0.5 : 0.6) * line, pad = 0.42 * u, r = 0.5 * u, small = (m.chase ? 0.58 : 0.5) * u, gap = 0.16 * line;
  const title = m.chase ? "DON'T CHASE" : m.strong ? 'STRONG DIP' : 'DIP', trend = m.chase ? (up ? 'JUST RAN UP' : 'JUST RAN DOWN') : up ? 'UP TREND' : 'DOWN TREND', call = m.chase ? '' : m.late ? 'LATE' : 'LOOK NOW';
  const head = (m.chase ? 2 * r + 0.32 * u : 0) + measure(c, title, u), foot = small + measure(c, trend, small) + (call ? 0.7 * u + measure(c, call, small) : 0);
  // no wider than the candles' area: a narrow picture makes the plate smaller, never the words cut
  const k = Math.min(1, (right - area.x - 2 * gap) / (Math.max(head, foot) + 2 * pad)), U = k * u, P = k * pad, S = k * small, R = k * r;
  const w = k * (Math.max(head, foot) + 2 * pad), h = 2.1 * U, x = right - w - gap, atTop = m.chase ? !up : up; // away from the price
  const y = atTop ? Math.max(area.y, ...words.filter((q) => q.x1 > x - gap).map((q) => q.y1)) + gap : area.y + area.h - h - gap, ink = lit ? T.ink : m.late ? T.soft : T.white;
  roundRect(c, x, y, w, h, 0.34 * U);
  c.fillStyle = lit ? color : T.plate; c.fill();
  c.lineWidth = Math.max(2, 0.07 * U); c.strokeStyle = lit ? T.white : m.chase ? T.no : m.late ? T.quiet : color; c.stroke();
  const y1 = y + 0.8 * U, y2 = y + 1.64 * U;
  if (m.chase) sign(c, x + P + R, y1, R);
  text(c, title, x + P + (m.chase ? 2 * R + 0.32 * U : 0), y1, U, ink);
  arrow(c, x + P + 0.4 * S, y2, 0.8 * S, up, lit ? T.ink : m.late || m.chase ? T.quiet : color);
  text(c, trend, x + P + S, y2, S, lit ? T.ink : T.soft);
  if (call) text(c, call, x + w - P, y2, S, lit ? T.ink : m.late ? T.quiet : T.call, { align: 'right' });
  return { x0: x, x1: x + w, y0: y, y1: y + h };
}
