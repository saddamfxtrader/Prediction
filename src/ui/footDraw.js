/*
 * The Footprint on the picture (src/analyzers/footprint.js), called from src/ui/pipDraw.js: one narrow upright column in the black margin LEFT of the candles, always at the same place and height.
 *  - Eight cells, the last finished M5 candle's high at the top and its low at the bottom. The colour: who traded more there (green the buyers, red the sellers, grey: nearly the same); the brighter,
 *    the more was traded. The white frame: the busiest cell; the small white arrow: where the candle closed.
 *  - An orange line beside its upper (lower) three cells: TRAPPED, the buyers (sellers) of that end are stuck.
 *  - Not known, or the data is not live: nothing.
 * It takes no room of the candles: nothing else is drawn in that margin. On the dashboard the margin is narrower, and so is the column.
 */
import { ROWS, FOOT } from '../analyzers/footprint.js';

export const FOOT_COLORS = Object.freeze({ buy: '#22c58b', sell: '#ff5367', even: '#c9d2e3', stuck: '#ffb02e', mark: '#ffffff' });
/** The column's height, in lines. */
export const FOOT_H = 1.75;
/** A cell whose sides are nearer than this share of its volume is grey; the least brightness of a cell. */
const NEARLY = 0.1, DIM = 0.28;
const WORDS = ['BUYERS', 'SELLERS', 'EVEN', 'TRAPPED'];

/** The feed's value (src/data/footFeed.js) as it can be drawn, or null: not known. */
export function footOf(x) {
  const row = (a) => Array.isArray(a) && a.length === ROWS && a.every((v) => v >= 0 && Number.isFinite(v));
  const ok = x && [x.lo, x.hi, x.c].every(Number.isFinite) && x.hi > x.lo && row(x.buy) && row(x.sell) && Number.isInteger(x.poc) && x.buy[x.poc] + x.sell[x.poc] > 0
    && WORDS.includes(x.word) && [1, 0, -1].includes(x.side);
  return ok ? { lo: x.lo, hi: x.hi, c: x.c, buy: x.buy, sell: x.sell, poc: x.poc, word: x.word, side: x.side } : null;
}

/** v: footOf's; area: the candles' box (the margin is left of it); line: a line's height. */
export function footColumn(c, v, { area, line }) {
  if (!v) return;
  const thin = area.x < 0.3 * line; // the dashboard's margin: all of it (no round corner to keep clear of)
  const x0 = thin ? 1 : 0.05 * line, w = area.x - (thin ? 1.5 : 0.04 * line) - x0, y = area.y + 0.24 * line, h = Math.min(FOOT_H * line, area.h - 0.32 * line);
  if (w < 4 || h < 4 * ROWS) return; // no margin to stand in
  const x = x0 + 0.17 * w, wide = 0.62 * w, step = h / ROWS, top = (i) => y + (ROWS - 1 - i) * step, busiest = v.buy[v.poc] + v.sell[v.poc], alpha = c.globalAlpha;
  for (let i = 0; i < ROWS; i++) {
    const all = v.buy[i] + v.sell[i], d = (v.buy[i] - v.sell[i]) / (all || 1);
    c.globalAlpha = alpha * (DIM + (1 - DIM) * Math.sqrt(all / busiest));
    c.fillStyle = Math.abs(d) < NEARLY ? FOOT_COLORS.even : d > 0 ? FOOT_COLORS.buy : FOOT_COLORS.sell;
    c.fillRect(x, top(i) + 1, wide, step - 2);
  }
  c.globalAlpha = alpha;
  c.strokeStyle = FOOT_COLORS.mark; c.lineWidth = 2;
  c.strokeRect(x, top(v.poc) + 1, wide, step - 2);
  const ax = x + wide + 0.03 * w, s = 0.25 * w, ay = Math.min(y + h - 3, Math.max(y + 3, y + (h * (v.hi - v.c)) / (v.hi - v.lo)));
  c.fillStyle = FOOT_COLORS.mark;
  c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + 0.8 * s, ay - s / 2); c.lineTo(ax + 0.8 * s, ay + s / 2); c.closePath(); c.fill();
  if (v.word !== 'TRAPPED') return;
  c.fillStyle = FOOT_COLORS.stuck;
  c.fillRect(x0, v.side > 0 ? y + 1 : y + h - FOOT.top * step + 1, 0.13 * w, FOOT.top * step - 2);
}
