/*
 * The Whale Tracker on the picture (src/analyzers/whale.js), called from src/ui/pipDraw.js: the third row under the Footprint's column, in its strip left of the candles; the candles keep all of their room.
 *  - A thin bar as wide as the column: all that was traded, a mean of the eight running candles from M1 to H4. Its coloured part is the big traders': green what they bought, red what they sold.
 *  - Under it "W" and their leading side in %: ▲68% green, they bought more; ▼67% red, they sold more; a grey dash: neither.
 *  - Right above it stand the whole market's ▲ and ▼ of the same candles (src/ui/footDraw.js), so that the big ones on the other side are seen at once.
 *  - It is never gone. Not known yet, or the data is not live: W and two grey dashes, the bar empty. No big trader in any of the candles: a grey dash and 50%, the bar empty.
 *  - Where the chart is low (the page on a wide screen) the column's cells are lower for it, and it is a little smaller itself.
 */
import { FOOT_SIZE, FOOT_END, footPlace } from './footDraw.js';

export const WHALE_COLORS = Object.freeze({ name: '#8fd3ff', buy: '#22c58b', sell: '#ff5367', even: '#c3cbd9', rest: 'rgba(138,150,171,0.3)' });
/** In lines: all of the row, the gap over it, its bar. small: so much smaller all of it is in a low chart. least: this share of the bar is coloured at least, when a big trader was there. */
export const WHALE_SIZE = Object.freeze({ row: 0.44, gap: 0.06, bar: 0.07, small: 0.8, least: 0.06 });
/** Not known, or not live. */
export const NOT_KNOWN = Object.freeze({ side: 0, share: null, buy: 0, sell: 0 });

/** The feed's value as it can be drawn; anything else: NOT_KNOWN. */
export function whaleRowOf(x) {
  const part = (p) => p >= 0 && p <= 1, ok = x && [1, 0, -1].includes(x.side) && Number.isInteger(x.share) && x.share >= 50 && x.share <= 100 && part(x.buy) && part(x.sell) && x.buy + x.sell <= 1 + 1e-9;
  return ok ? { side: x.side, share: x.share, buy: x.buy, sell: x.sell } : NOT_KNOWN;
}

/** Where the row stands, right under the Footprint's column, which leaves room for it: { y (px), k: how large it is, row: the lines it takes }; null: there is no such strip. area: the candles' box; line: a line's height. */
export function whalePlace({ area, line }) {
  const k = footPlace({ area, line }, WHALE_SIZE.row)?.end >= area.y + FOOT_END * line - 0.5 ? 1 : WHALE_SIZE.small, row = k * WHALE_SIZE.row, at = footPlace({ area, line }, row);
  return at && { y: at.end, k, row };
}

/** v: whaleRowOf's; at: whalePlace's. T: the picture's own { text, measure }. */
export function whaleRow(c, v, at, line, { text, measure }) {
  const F = FOOT_SIZE, W = WHALE_SIZE, C = WHALE_COLORS, x = F.x * line, wide = F.wide * line, u = at.k * line, y = at.y + W.gap * u, bar = W.bar * u, big = v.buy + v.sell, part = big > 0 ? Math.max(W.least, big) * wide : 0, bought = big > 0 ? (part * v.buy) / big : 0;
  for (const [from, w, color] of [[x, wide, C.rest], [x, bought, C.buy], [x + bought, part - bought, C.sell]]) if (w > 0) { c.fillStyle = color; c.fillRect(from, y, w, bar); }
  const cy = y + bar + 0.16 * u, size = 0.27 * u, sign = 0.66 * size, name = 0.22 * u, known = v.share !== null, num = known ? String(v.share) : '', nw = known ? measure(c, num, size) : 0, sw = known ? measure(c, '%', sign) : 0, ww = measure(c, 'W', name), gap = 0.03 * u, m = 0.14 * u;
  const all = ww + gap + m + gap + (known ? nw + sw : m), k = Math.min(1, ((F.strip - F.left) * line) / all), color = v.side > 0 ? C.buy : v.side < 0 ? C.sell : C.even, t = k * m, dash = (from) => c.fillRect(from, cy - 0.02 * u, t, 0.04 * u);
  let from = Math.max(F.left * line, x + (wide - k * all) / 2);
  text(c, 'W', from, cy, k * name, C.name);
  from += k * (ww + gap);
  c.fillStyle = color;
  if (v.side) { c.beginPath(); c.moveTo(from, cy + v.side * 0.42 * t); c.lineTo(from + t, cy + v.side * 0.42 * t); c.lineTo(from + t / 2, cy - v.side * 0.42 * t); c.closePath(); c.fill(); } else dash(from);
  from += k * (m + gap);
  if (!known) { dash(from); return; }
  text(c, num, from, cy, k * size, color);
  text(c, '%', from + k * nw, cy + 0.12 * k * size, k * sign, color);
}
