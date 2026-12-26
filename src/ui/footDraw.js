/*
 * The Footprint on the picture (src/analyzers/footprint.js), called from src/ui/pipDraw.js: one upright column in a strip of its own LEFT of the candles, always at the same place and height.
 *  - Over it "M15": it is the RUNNING M15 candle's, not one of the chart's. Its colour says how far that candle is: blue in its first five minutes, yellow in the next five, deep orange in its last five. Eight cells, that candle's high so far at the top and its low at the bottom.
 *  - In each cell the share of the side that traded more there, in %; the colour says which one: green the buyers, red the sellers, grey: nearly the same. The brighter, the more was traded; a cell
 *    without a trade is dark and has no number.
 *  - The white frame: the busiest cell; the small white arrow: the price now.
 *  - An orange line beside its upper (lower) three cells: TRAPPED, the buyers (sellers) of that end are stuck, as it stands now.
 *  - Under the cells the whole candle: a thin bar, parted as the buyers' and the sellers' shares of all that was traded, and the two in %: ▲ the buyers', ▼ the sellers' (together 100).
 *  - Not known, or the data is not live: an empty strip.
 * The strip (footStrip) is the black margin that was there and a little more: the candles are as wide as ever, the oldest one or two shown make room for it.
 */
import { ROWS, FOOT } from '../analyzers/footprint.js';

export const FOOT_COLORS = Object.freeze({ buy: '#22c58b', sell: '#ff5367', even: '#8a96ab', stuck: '#ffb02e', mark: '#ffffff', label: Object.freeze(['#5b9dff', '#ffdf4d', '#ff7a1a']) });
/** In lines: the strip's width, the label's and a cell's height, that of the whole candle's part (its gap and bar, a number's row), and across the strip: the orange line, the cell, the arrow. */
export const FOOT_SIZE = Object.freeze({ strip: 0.88, label: 0.29, cell: 0.42, gap: 0.09, bar: 0.07, total: 0.3, left: 0.05, stuck: 0.05, x: 0.12, wide: 0.62, arrow: 0.1 });
/** Where the column ends, in lines under the candles' box's top, when it has all of its room (what stands under it begins there). */
export const FOOT_END = FOOT_SIZE.label + ROWS * FOOT_SIZE.cell + FOOT_SIZE.gap + FOOT_SIZE.bar + 2 * FOOT_SIZE.total;
/** A cell whose sides are nearer than this share of its volume is grey; the brightness of the least and of the busiest cell (white numbers are read on both). */
const NEARLY = 0.1, DIM = 0.2, BRIGHT = 0.72;
const WORDS = ['BUYERS', 'SELLERS', 'EVEN', 'TRAPPED'];

/** The feed's value (src/data/footFeed.js) as it can be drawn, or null: not known. */
export function footOf(x) {
  const row = (a) => Array.isArray(a) && a.length === ROWS && a.every((v) => v >= 0 && Number.isFinite(v));
  const ok = x && [x.lo, x.hi, x.c].every(Number.isFinite) && x.hi > x.lo && row(x.buy) && row(x.sell) && Number.isInteger(x.poc) && x.buy[x.poc] + x.sell[x.poc] > 0
    && WORDS.includes(x.word) && [1, 0, -1].includes(x.side) && [0, 1, 2].includes(x.step);
  return ok ? { lo: x.lo, hi: x.hi, c: x.c, buy: x.buy, sell: x.sell, poc: x.poc, word: x.word, side: x.side, step: x.step } : null;
}

/** How far the candles' box begins right of the picture's left edge, at least, for the column to stand there. */
export const footStrip = (line) => FOOT_SIZE.strip * line;

/** Where the column stands: its cells from y on, together h high, and the end of all of it (px); null: no room. area: the candles' box; line: a line's height; more: so many lines are kept free under it (the Whale Tracker's row). In a low box (the page on a wide screen) the cells are lower. */
export function footPlace({ area, line }, more = 0) {
  const S = FOOT_SIZE, y = area.y + S.label * line, under = S.gap + S.bar + 2 * S.total, h = Math.min(ROWS * S.cell * line, area.h - (S.label + under + more) * line);
  return h / ROWS < 8 || area.x < footStrip(line) - 1 ? null : { y, h, end: y + h + under * line };
}

/** v: footOf's; area: the candles' box (the strip is left of it); line: a line's height; more: as in footPlace. T: the picture's own { text, measure }. */
export function footColumn(c, v, { area, line, more = 0 }, { text, measure }) {
  const at = v && footPlace({ area, line }, more);
  if (!at) return;
  const S = FOOT_SIZE, x = S.x * line, wide = S.wide * line, { y, h } = at, step = h / ROWS, alpha = c.globalAlpha;
  const top = (i) => y + (ROWS - 1 - i) * step, busiest = v.buy[v.poc] + v.sell[v.poc], mid = x + wide / 2;
  text(c, 'M15', mid, area.y + 0.5 * S.label * line, 0.27 * line, FOOT_COLORS.label[v.step], { align: 'center', maxW: wide });
  const size = Math.min(0.32 * line, 0.86 * step), sign = 0.66 * size;
  for (let i = 0; i < ROWS; i++) {
    const all = v.buy[i] + v.sell[i], d = (v.buy[i] - v.sell[i]) / (all || 1), cy = top(i) + step / 2;
    c.globalAlpha = alpha * (all > 0 ? DIM + (BRIGHT - DIM) * Math.sqrt(all / busiest) : DIM / 2);
    c.fillStyle = Math.abs(d) < NEARLY ? FOOT_COLORS.even : d > 0 ? FOOT_COLORS.buy : FOOT_COLORS.sell;
    c.fillRect(x, top(i) + 1, wide, step - 2);
    c.globalAlpha = alpha;
    if (!(all > 0)) continue;
    const share = String(Math.round(50 * (1 + Math.abs(d)))), nw = measure(c, share, size), sw = measure(c, '%', sign), k = Math.min(1, (0.94 * wide) / (nw + sw)), x0 = mid - (k * (nw + sw)) / 2;
    text(c, share, x0, cy, k * size, FOOT_COLORS.mark);
    text(c, '%', x0 + k * nw, cy + 0.12 * k * size, k * sign, FOOT_COLORS.mark);
  }
  c.strokeStyle = FOOT_COLORS.mark; c.lineWidth = Math.max(2, 0.03 * line);
  c.strokeRect(x, top(v.poc) + 1, wide, step - 2);
  const ax = x + wide + 0.02 * line, s = S.arrow * line, ay = Math.min(y + h - 0.6 * s, Math.max(y + 0.6 * s, y + (h * (v.hi - v.c)) / (v.hi - v.lo)));
  c.fillStyle = FOOT_COLORS.mark;
  c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + s, ay - 0.6 * s); c.lineTo(ax + s, ay + 0.6 * s); c.closePath(); c.fill();
  whole(c, v, { x, wide, y: y + h + S.gap * line, line }, { text, measure });
  if (v.word !== 'TRAPPED') return;
  c.fillStyle = FOOT_COLORS.stuck;
  c.fillRect(S.left * line, v.side > 0 ? y + 1 : y + h - FOOT.top * step + 1, S.stuck * line, FOOT.top * step - 2);
}

/** The whole candle under the cells: the bar and the two shares, the buyers' first. */
function whole(c, v, { x, wide, y, line }, { text, measure }) {
  const S = FOOT_SIZE, sum = (a) => a.reduce((p, q) => p + q, 0), bought = sum(v.buy), share = bought / (bought + sum(v.sell)), pct = Math.round(100 * share), size = 0.27 * line, sign = 0.66 * size, m = 0.15 * line;
  for (const [part, from, color] of [[share, x, FOOT_COLORS.buy], [1 - share, x + share * wide, FOOT_COLORS.sell]]) if (part > 0) { c.fillStyle = color; c.fillRect(from, y, part * wide, S.bar * line); }
  [[1, pct, FOOT_COLORS.buy], [-1, 100 - pct, FOOT_COLORS.sell]].forEach(([up, n, color], i) => {
    const cy = y + (S.bar + (i + 0.55) * S.total) * line, num = String(n), nw = measure(c, num, size), sw = measure(c, '%', sign), all = m + 0.04 * line + nw + sw, k = Math.min(1, (S.strip * line - x) / all), x0 = Math.max(x, x + (wide - k * all) / 2), t = k * m;
    c.fillStyle = color;
    c.beginPath(); c.moveTo(x0, cy + up * 0.42 * t); c.lineTo(x0 + t, cy + up * 0.42 * t); c.lineTo(x0 + t / 2, cy - up * 0.42 * t); c.closePath(); c.fill();
    text(c, num, x0 + t + 0.04 * k * line, cy, k * size, color);
    text(c, '%', x0 + t + 0.04 * k * line + k * nw, cy + 0.12 * k * size, k * sign, color);
  });
}
