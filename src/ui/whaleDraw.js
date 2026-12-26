/*
 * The Whale Tracker on the picture (src/analyzers/whale.js), called from src/ui/pipDraw.js: the third row under the Footprint's column, in its strip left of the candles; the candles keep all of their room.
 *  - A thin bar as wide as the column: all that was traded in the running M15 candle. Its coloured part is the big traders': green what they bought, red what they sold.
 *  - Under it "W" and their leading side in %: ▲86% green, they bought more; ▼67% red, they sold more; a grey dash: neither.
 *  - Right above it stand the whole market's ▲ and ▼ (src/ui/footDraw.js), so that the big ones on the other side are seen at once.
 *  - Where the chart is low (the page on a wide screen) the column's cells make room for it while it is there: they are a little lower.
 *  - No big trader in the candle yet, not known, no room, or the data is not live: nothing.
 */
import { ROWS } from '../analyzers/footprint.js';
import { FOOT_SIZE, footPlace } from './footDraw.js';

export const WHALE_COLORS = Object.freeze({ name: '#8fd3ff', buy: '#22c58b', sell: '#ff5367', even: '#c3cbd9', rest: 'rgba(138,150,171,0.3)' });
/** In lines: all of the row, the gap over it, its bar; `cell`: with a lower cell in the column there is no room for it. least: this share of the bar is coloured at least. */
export const WHALE_SIZE = Object.freeze({ row: 0.44, gap: 0.06, bar: 0.07, cell: 0.3, least: 0.06 });

/** The feed's value as it can be drawn, or null: nothing. */
export function whaleRowOf(x) {
  const part = (p) => p >= 0 && p <= 1, ok = x && [1, 0, -1].includes(x.side) && Number.isInteger(x.share) && x.share >= 50 && x.share <= 100 && part(x.buy) && part(x.sell) && x.buy + x.sell > 0 && x.buy + x.sell <= 1 + 1e-9;
  return ok ? { side: x.side, share: x.share, buy: x.buy, sell: x.sell } : null;
}

/** Where the row begins (px): right under the Footprint's column, which leaves room for it; null: none. area: the candles' box; line: a line's height. */
export function whalePlace({ area, line }) {
  const at = footPlace({ area, line }, WHALE_SIZE.row);
  return at && at.h / ROWS >= WHALE_SIZE.cell * line ? at.end : null;
}

/** v: whaleRowOf's; end: whalePlace's. T: the picture's own { text, measure }. */
export function whaleRow(c, v, { end, line }, { text, measure }) {
  const F = FOOT_SIZE, W = WHALE_SIZE, C = WHALE_COLORS, x = F.x * line, wide = F.wide * line, y = end + W.gap * line, bar = W.bar * line, big = v.buy + v.sell, part = Math.max(W.least, big) * wide, bought = (part * v.buy) / big;
  for (const [from, w, color] of [[x, wide, C.rest], [x, bought, C.buy], [x + bought, part - bought, C.sell]]) if (w > 0) { c.fillStyle = color; c.fillRect(from, y, w, bar); }
  const cy = y + bar + 0.16 * line, size = 0.27 * line, sign = 0.66 * size, name = 0.22 * line, num = String(v.share), nw = measure(c, num, size), sw = measure(c, '%', sign), ww = measure(c, 'W', name), gap = 0.03 * line, m = 0.14 * line;
  const all = ww + gap + m + gap + nw + sw, k = Math.min(1, ((F.strip - F.left) * line) / all), color = v.side > 0 ? C.buy : v.side < 0 ? C.sell : C.even, t = k * m;
  let at = Math.max(F.left * line, x + (wide - k * all) / 2);
  text(c, 'W', at, cy, k * name, C.name);
  at += k * (ww + gap);
  c.fillStyle = color;
  if (v.side) { c.beginPath(); c.moveTo(at, cy + v.side * 0.42 * t); c.lineTo(at + t, cy + v.side * 0.42 * t); c.lineTo(at + t / 2, cy - v.side * 0.42 * t); c.closePath(); c.fill(); } else c.fillRect(at, cy - 0.02 * line, t, 0.04 * line);
  at += k * (m + gap);
  text(c, num, at, cy, k * size, color);
  text(c, '%', at + k * nw, cy + 0.12 * k * size, k * sign, color);
}
