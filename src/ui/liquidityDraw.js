/*
 * Draw on Liquidity on the picture (src/analyzers/liquidity.js), called from src/ui/pipDraw.js: a tile of the Close Odds' own kind (src/ui/oddsDraw.js) left of it, and two arrow heads right of the candles.
 *  - BSL 67%: price reaches the pool above first, 67 times of 100; SSL 73%: the one below. The looks are the Close Odds': grey under 60, the surer the more of it filled, from 90 on the whole tile in the colour.
 *  - An arrow head at each pool's price in the narrow margin right of the candles, where the Expected Move stands: a bright one for the likelier pool, a small grey one for the other. A pool beyond the
 *    chart's top or bottom: the head at that end, pointing to it.
 *  - A candle that reaches up to the tile: its ground is left out and the words stand alone with a dark rim.
 *  - Its place is kept while the data is live, also when it says nothing: the words at the chart's top keep clear of it and do not jump.
 *  - A pool on one side only, not known, or the data is not live: nothing.
 */
import { ODDS_COLORS, ODDS_LOOK, ODDS_SIZE, tileGround } from './oddsDraw.js';

export const LIQUIDITY_NAMES = Object.freeze({ 1: 'BSL', '-1': 'SSL' });
export const LIQUIDITY_COLORS = Object.freeze({ up: '#7fe3bf', down: '#ff9aa6', other: '#8a96ab', rim: '#05070b' });
/** In lines: its number, its name, the gap between them, the room at its ends and between the two tiles; the arrow heads, the likelier pool's and the other's. */
export const LIQUIDITY_SIZE = Object.freeze({ size: 0.32, name: 0.24, gap: 0.06, pad: 0.08, apart: 0.07, head: 0.18, other: 0.11 });

/** The engine's value as it can be drawn, or null: nothing. */
export function liquidityOf(x) {
  const ok = x && (x.side === 1 || x.side === -1) && Number.isInteger(x.pct) && x.pct >= 50 && x.pct <= 99 && x.down > 0 && x.up > x.down && Number.isFinite(x.up);
  return ok ? { side: x.side, pct: x.pct, up: x.up, down: x.down } : null;
}

/** The widths of BSL 99% at a line's height: all of it and its parts (the name's place as wide for both names). */
function parts(c, pct, line, measure) {
  const S = LIQUIDITY_SIZE, size = S.size * line, sign = 0.66 * size, small = S.name * line, name = Math.max(...Object.values(LIQUIDITY_NAMES).map((n) => measure(c, n, small))) + S.gap * line, num = measure(c, String(pct), size);
  return { size, sign, small, name, num, w: name + num + measure(c, '%', sign) };
}

/** Where the tile stands: { x0, x1, y0, y1 }. odds: the Close Odds' tile, which it stands left of, as high. (It begins behind the first 0.73 of the chart in every window; the rows at the top left end before.) */
export function liquidityPlace(c, { odds, line }, measure) {
  const S = LIQUIDITY_SIZE, x1 = odds.x0 - S.apart * line;
  return { x0: x1 - parts(c, 99, line, measure).w - 2 * S.pad * line, x1, y0: odds.y0, y1: odds.y1 };
}

/** v: liquidityOf's; at: liquidityPlace's; bare: a candle is there. T: the picture's own { text, rimmed, measure, roundRect }. */
export function liquidityTile(c, v, at, line, bare, T) {
  const C = ODDS_COLORS, up = v.side > 0, even = v.pct < ODDS_LOOK.even, sure = v.pct >= ODDS_LOOK.sure, tone = even ? C.even : up ? C.up : C.down, p = parts(c, v.pct, line, T.measure);
  const x = at.x0 + (at.x1 - at.x0 - p.w) / 2, y = (at.y0 + at.y1) / 2 + 0.005 * line, ink = bare ? (even ? C.white : tone) : even ? C.even : C.white, put = bare ? T.rimmed : T.text;
  if (!bare) tileGround(c, v, at, line, T);
  put(c, LIQUIDITY_NAMES[v.side], x, y + 0.02 * line, p.small, even ? C.even : bare ? tone : sure ? C.white : up ? LIQUIDITY_COLORS.up : LIQUIDITY_COLORS.down);
  put(c, '%', x + p.name + p.num, y + 0.12 * p.size, p.sign, ink);
  put(c, String(v.pct), x + p.name, y, p.size, ink);
}

/** The arrow heads. box: { x: the candles' right edge, x1: the picture's (in a big window the margin between them is narrow, and so are the heads then), y0, y1: the chart's top and bottom }; py: a price's y. */
export function liquidityHeads(c, v, { x, x1, y0, y1, py, line }) {
  const S = LIQUIDITY_SIZE, x0 = x + 0.02 * line, near = 0.02 * line, wide = (w) => Math.min(w, x1 - x0);
  for (const side of [-v.side, v.side]) { // the likelier one last: over the other
    const likely = side === v.side, t = (likely ? S.head : S.other) * line, y = py(side > 0 ? v.up : v.down);
    c.beginPath();
    if (y >= y0 - near && y <= y1 + near) { const m = Math.max(y0, Math.min(y1, y)); c.moveTo(x0, m); c.lineTo(x0 + wide(1.05 * t), m - 0.62 * t); c.lineTo(x0 + wide(1.05 * t), m + 0.62 * t); }
    else { const tip = y < y0 ? y0 + near : y1 - near, foot = tip + (y < y0 ? 1.05 : -1.05) * t; c.moveTo(x0 + wide(1.24 * t) / 2, tip); c.lineTo(x0, foot); c.lineTo(x0 + wide(1.24 * t), foot); }
    c.closePath();
    c.lineJoin = 'round'; c.lineWidth = 0.05 * line; c.strokeStyle = LIQUIDITY_COLORS.rim; c.stroke();
    c.fillStyle = !likely ? LIQUIDITY_COLORS.other : v.pct < ODDS_LOOK.even ? ODDS_COLORS.white : v.side > 0 ? ODDS_COLORS.up : ODDS_COLORS.down; c.fill();
  }
}
