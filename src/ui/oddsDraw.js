/*
 * The Close Odds on the picture (src/analyzers/closeOdds.js), called from src/ui/pipDraw.js: a small tile right under the time left until the M5 candle closes. The clock says when, the tile how sure.
 *  - ▲78%: above its opening now, and so it closed 78 times of 100; ▼: below. Grey under ODDS_LOOK.even: as good as a coin still.
 *  - The surer, the more of it is filled; from ODDS_LOOK.sure on the whole tile is in the colour, so that it is seen without reading.
 *  - A candle that reaches up to it: the tile's ground is left out and the number stands alone with a dark rim, so the candle, drawn over it, stands on the plain chart.
 *  - Its place is kept while the data is live, also when it says nothing: the words and the plates at the chart's top right keep clear of it and do not jump.
 *  - Price at the opening, the candle's last 10 seconds, not known, or the data is not live: nothing.
 */
export const ODDS_COLORS = Object.freeze({ up: '#22c58b', down: '#ff5367', even: '#c3cbd9', upDeep: '#0f7a55', downDeep: '#a82c3d', white: '#ffffff', plate: 'rgba(5,7,11,0.82)', rim: 'rgba(138,150,171,0.3)', dark: 'rgba(5,7,11,0.9)' });
export const ODDS_LOOK = Object.freeze({ even: 60, sure: 90, fill: 0.34 });
/** In lines: its number, its height, how far under the chart's top it begins, the room at its ends, its corners. */
export const ODDS_SIZE = Object.freeze({ size: 0.34, height: 0.38, top: 0.045, pad: 0.08, corner: 0.08 });

/** The engine's value as it can be drawn, or null: nothing. */
export function oddsOf(x) {
  return x && (x.side === 1 || x.side === -1) && Number.isInteger(x.pct) && x.pct >= 50 && x.pct <= 99 ? { side: x.side, pct: x.pct } : null;
}

/** The widths of ▲99% at a line's height: all of it and its parts. */
function parts(c, pct, line, measure) {
  const size = ODDS_SIZE.size * line, sign = 0.66 * size, mark = 0.5 * size, gap = 0.1 * size, num = measure(c, String(pct), size);
  return { size, sign, mark, gap, num, w: mark + gap + num + measure(c, '%', sign) };
}

/** Where the tile stands: { x0, x1, y0, y1 }. right: the clock's right end; clock: the clock's width (that of its widest digits: it does not change with the seconds); top: the chart's top. */
export function oddsPlace(c, { right, clock, top, line }, measure) {
  const w = Math.max(clock, parts(c, 99, line, measure).w + 2 * ODDS_SIZE.pad * line), y0 = top + ODDS_SIZE.top * line;
  return { x0: right - w, x1: right, y0, y1: y0 + ODDS_SIZE.height * line };
}

/** A tile's ground: dark, the part of it that says how sure in the tone, from ODDS_LOOK.sure on all of it; and its rim. v: { side, pct }; at: its place. */
export function tileGround(c, v, at, line, { roundRect }) {
  const C = ODDS_COLORS, up = v.side > 0, sure = v.pct >= ODDS_LOOK.sure, tone = v.pct < ODDS_LOOK.even ? C.even : up ? C.up : C.down, w = at.x1 - at.x0, h = at.y1 - at.y0, r = ODDS_SIZE.corner * line, part = (v.pct - 50) / 50;
  roundRect(c, at.x0, at.y0, w, h, r); c.fillStyle = sure ? (up ? C.upDeep : C.downDeep) : C.plate; c.fill();
  if (!sure && part > 0) { const was = c.globalAlpha; c.save(); roundRect(c, at.x0, at.y0, w, h, r); c.clip(); c.globalAlpha = was * ODDS_LOOK.fill; c.fillStyle = tone; c.fillRect(at.x0, at.y0, w * part, h); c.restore(); }
  const b = Math.max(1.2, 0.024 * line); c.lineWidth = b; c.strokeStyle = sure ? tone : C.rim; roundRect(c, at.x0 + b / 2, at.y0 + b / 2, w - b, h - b, r); c.stroke();
}

/** v: oddsOf's; at: oddsPlace's; bare: a candle is there. T: the picture's own { text, rimmed, measure, roundRect }. */
export function oddsTile(c, v, at, line, bare, { text, rimmed, measure, roundRect }) {
  const C = ODDS_COLORS, up = v.side > 0, even = v.pct < ODDS_LOOK.even, sure = v.pct >= ODDS_LOOK.sure && !bare, tone = even ? C.even : up ? C.up : C.down, ink = bare ? (even ? C.white : tone) : even ? C.even : C.white;
  const p = parts(c, v.pct, line, measure), x = at.x0 + (at.x1 - at.x0 - p.w) / 2, y = (at.y0 + at.y1) / 2 + 0.005 * line;
  if (!bare) tileGround(c, v, at, line, { roundRect });
  const tri = () => { c.beginPath(); c.moveTo(x, y + v.side * 0.42 * p.mark); c.lineTo(x + p.mark, y + v.side * 0.42 * p.mark); c.lineTo(x + p.mark / 2, y - v.side * 0.42 * p.mark); c.closePath(); };
  if (bare) { c.lineJoin = 'round'; c.lineWidth = 0.2 * p.size; c.strokeStyle = C.dark; tri(); c.stroke(); }
  tri(); c.fillStyle = sure ? C.white : bare ? ink : tone; c.fill();
  const put = bare ? rimmed : text;
  put(c, '%', x + p.mark + p.gap + p.num, y + 0.12 * p.size, p.sign, ink);
  put(c, String(v.pct), x + p.mark + p.gap, y, p.size, ink);
}
