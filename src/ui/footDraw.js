/*
 * The Footprint on the picture (src/analyzers/footprint.js), called from src/ui/pipDraw.js: one upright column in a strip of its own LEFT of the candles, always at the same place and height.
 *  - At its top the answer, a plate: an arrow and up to three bars, green ▲ the buyers press, red ▼ the sellers. Three bars: the plate is full and bright; two: half; one: only its edge.
 *    Orange with two arrows: SPLIT, the big timeframes (left, M30 – H4) and the small ones (right, M1 – M5) go against each other. A grey dash: nobody. NEW in a dashed edge: the candles have just opened.
 *  - Under it the eight running candles, H4 at the top, M1 at the bottom, M5 the biggest and in a white frame: the leading side's share in %. Green or red, the brighter the more unusual for that timeframe; grey: nothing unusual.
 *    Two that opened together hold the very same trades: no gap between them. An orange edge: that side is TRAPPED in that candle. While it is NEW all are dim.
 *  - At its foot a thin bar, parted as the buyers' and the sellers' shares of all eight, and the two in %: ▲ the buyers', ▼ the sellers' (together 100).
 *  - Not known, or the data is not live: an empty strip.
 * The strip (footStrip) is the black margin that was there and a little more: the candles are as wide as ever, the oldest one or two shown make room for it.
 */
import { ROWS, FRAMES } from '../analyzers/footprint.js';

export const FOOT_COLORS = Object.freeze({ buy: '#22c58b', sell: '#ff5367', even: '#8a96ab', stuck: '#ffb02e', mark: '#ffffff', name: '#c3cbd9', dark: '#05070b' });
/** In lines: the strip's width; the column's height: label + ROWS cells, then the foot's part (its gap and bar, a number's row); across the strip: the W row's left edge, the foot's part (x, wide). What stands under the column goes by these. */
export const FOOT_SIZE = Object.freeze({ strip: 0.88, label: 0.29, cell: 0.42, gap: 0.09, bar: 0.07, total: 0.3, left: 0.05, x: 0.12, wide: 0.62 });
/** Where the column ends, in lines under the candles' box's top, when it has all of its room (what stands under it begins there). */
export const FOOT_END = FOOT_SIZE.label + ROWS * FOOT_SIZE.cell + FOOT_SIZE.gap + FOOT_SIZE.bar + 2 * FOOT_SIZE.total;
/** In lines too: across the strip the plate and the cells (right of an orange edge); down it the plate and the gap under it, a timeframe's cell, M5's. Together as high as label + ROWS cells. */
const G = Object.freeze({ x: 0.05, wide: 0.81, edge: 0.06, plate: 0.84, gap: 0.09, cell: 0.323, five: 0.459 });
/** So many times the usual a cell is at its brightest. */
const FULL = 1.7;
const WORDS = ['BUYERS', 'SELLERS', 'EVEN', 'SPLIT', 'NEW'], TFS = Object.keys(FRAMES), DOWN = [...TFS].reverse();
const sideInk = (d) => (d > 0 ? FOOT_COLORS.buy : d < 0 ? FOOT_COLORS.sell : FOOT_COLORS.even), isSide = (d) => d === 1 || d === 0 || d === -1, percent = (n, least) => Number.isInteger(n) && n >= least && n <= 100;

/** The feed's value (src/data/footFeed.js) as it can be drawn; { word: 'WAIT' }: an empty column (the Whale Tracker's row stands under it all the same); or null: not known. */
export function footOf(x) {
  if (x?.word === 'WAIT') return { word: 'WAIT' };
  const cell = (m, i) => m && m.id === TFS[i] && percent(m.share, 50) && isSide(m.side) && m.z >= 0 && Number.isFinite(m.z) && typeof m.same === 'boolean' && typeof m.stuck === 'boolean';
  const ok = x && WORDS.includes(x.word) && isSide(x.side) && isSide(x.small) && isSide(x.big) && percent(x.buyers, 0) && Array.isArray(x.cells) && x.cells.length === ROWS && x.cells.every(cell)
    && (x.side ? x.word === (x.side > 0 ? 'BUYERS' : 'SELLERS') && [1, 2, 3].includes(x.level) : !['BUYERS', 'SELLERS'].includes(x.word) && x.level === 0);
  return ok ? { word: x.word, side: x.side, level: x.level, small: x.small, big: x.big, buyers: x.buyers, cells: x.cells.map(({ id, share, side, z, same, stuck }) => ({ id, share, side, z, same, stuck })) } : null;
}

/** How far the candles' box begins right of the picture's left edge, at least, for the column to stand there. */
export const footStrip = (line) => FOOT_SIZE.strip * line;

/** Where the column stands: what is over its foot's part ends at y + h, all of it at `end` (px); null: no room. area: the candles' box; line: a line's height; more: so many lines are kept free under it (the Whale Tracker's row). In a low box (the page on a wide screen) the plate and the cells are lower. */
export function footPlace({ area, line }, more = 0) {
  const S = FOOT_SIZE, y = area.y + S.label * line, under = S.gap + S.bar + 2 * S.total, h = Math.min(ROWS * S.cell * line, area.h - (S.label + under + more) * line);
  return h / ROWS < 8 || area.x < footStrip(line) - 1 ? null : { y, h, end: y + h + under * line };
}

/** An arrow head round (x, y), as wide as s: up (d 1) or down (−1). */
function head(c, x, y, s, d, color) {
  c.fillStyle = color;
  c.beginPath(); c.moveTo(x - s / 2, y + d * 0.42 * s); c.lineTo(x + s / 2, y + d * 0.42 * s); c.lineTo(x, y - d * 0.42 * s); c.closePath(); c.fill();
}

/** v: footOf's; area: the candles' box (the strip is left of it); line: a line's height; more: as in footPlace. T: the picture's own { text, measure, roundRect }. */
export function footColumn(c, v, { area, line, more = 0 }, T) {
  const at = v && v.word !== 'WAIT' && footPlace({ area, line }, more);
  if (!at) return;
  const S = FOOT_SIZE, low = (at.y + at.h - area.y) / ((S.label + ROWS * S.cell) * line), down = low * line, x = G.x * line, wide = G.wide * line; // (low: 1, or how much lower it is than it would be)
  plate(c, v, { x, y: area.y, wide, h: G.plate * down, line }, T);
  let y = area.y + (G.plate + G.gap) * down;
  DOWN.forEach((id, i) => {
    const m = v.cells[ROWS - 1 - i], five = id === 'M5', h = (five ? G.five : G.cell) * down;
    timeframe(c, m, { x, y, wide, h, line, five, open: m.same, dim: v.word === 'NEW' }, T);
    y += h;
  });
  whole(c, v.buyers / 100, { x: S.x * line, wide: S.wide * line, y: at.y + at.h + S.gap * line, line }, T);
}

/** The answer. */
function plate(c, v, { x, y, wide, h, line }, { text, roundRect }) {
  const K = FOOT_COLORS, was = c.globalAlpha, mid = x + wide / 2, cy = y + h / 2, u = Math.min(line, h / G.plate), rim = 0.02 * line, thin = Math.max(2, 0.035 * line);
  const box = (color, fill, edge) => {
    roundRect(c, x + rim, y + 0.04 * u, wide - 2 * rim, h - 0.05 * u, 0.09 * line);
    if (fill) { c.globalAlpha = was * fill; c.fillStyle = color; c.fill(); c.globalAlpha = was; }
    if (edge) { c.strokeStyle = color; c.lineWidth = thin; c.stroke(); }
  };
  if (v.word === 'NEW') {
    c.setLineDash([0.08 * line, 0.06 * line]); box(K.even, 0.14, true); c.setLineDash([]);
    text(c, 'NEW', mid, cy, 0.27 * u, K.name, { align: 'center', maxW: 0.9 * wide });
  } else if (v.word === 'SPLIT') {
    box(K.stuck, 0.2, true);
    head(c, mid - 0.17 * line, cy, 0.3 * u, v.big || 1, sideInk(v.big)); head(c, mid + 0.17 * line, cy, 0.3 * u, v.small || 1, sideInk(v.small));
  } else if (!v.side) {
    box(K.even, 0.2);
    c.fillStyle = K.name; c.fillRect(mid - 0.2 * line, cy - 0.035 * u, 0.4 * line, 0.07 * u);
  } else {
    const color = sideInk(v.side), ink = v.level === 3 ? K.dark : v.level === 2 ? K.mark : color;
    box(color, [0.14, 0.42, 1][v.level - 1], v.level < 3);
    head(c, mid, y + 0.32 * u, 0.52 * u, v.side, ink);
    for (let i = 0; i < 3; i++) { c.globalAlpha = was * (i < v.level ? 1 : 0.28); c.fillStyle = ink; c.fillRect(mid + (0.2 * i - 0.29) * line, y + 0.65 * u, 0.17 * line, 0.08 * u); }
    c.globalAlpha = was;
  }
}

/** One timeframe: its name and its leading side's share. open: no gap under it. */
function timeframe(c, m, { x, y, wide, h, line, five, open, dim }, { text, measure }) {
  const K = FOOT_COLORS, was = c.globalAlpha, X = x + G.edge * line, w = wide - G.edge * line, cy = y + h / 2, size = Math.min((five ? 0.33 : 0.27) * line, 0.86 * h), name = Math.min((five ? 0.215 : 0.18) * line, 0.62 * h);
  c.globalAlpha = was * (dim ? 0.42 : 1) * (m.side ? 0.24 + 0.56 * Math.min(1, m.z / FULL) : 0.26);
  c.fillStyle = sideInk(m.side); c.fillRect(X, y + 1, w, h - (open ? 0 : 2));
  c.globalAlpha = was;
  if (m.stuck) { c.fillStyle = K.stuck; c.fillRect(x, y + 1, 0.045 * line, h - 2); }
  const from = X + 0.4 * w, room = 0.58 * w, num = String(m.share), nw = measure(c, num, size), k = Math.min(1, room / nw);
  text(c, m.id, X + 0.04 * line, cy, name, K.name, { maxW: 0.4 * w - 0.05 * line });
  text(c, num, from + (room - k * nw) / 2, cy, k * size, K.mark);
  if (five) { c.strokeStyle = K.mark; c.lineWidth = Math.max(2, 0.03 * line); c.strokeRect(X, y + 1, w, h - 2); }
}

/** All eight together under the cells: the bar and the two shares, the buyers' first. */
function whole(c, share, { x, wide, y, line }, { text, measure }) {
  const S = FOOT_SIZE, pct = Math.round(100 * share), size = 0.27 * line, sign = 0.66 * size, m = 0.15 * line;
  for (const [part, from, color] of [[share, x, FOOT_COLORS.buy], [1 - share, x + share * wide, FOOT_COLORS.sell]]) if (part > 0) { c.fillStyle = color; c.fillRect(from, y, part * wide, S.bar * line); }
  [[1, pct, FOOT_COLORS.buy], [-1, 100 - pct, FOOT_COLORS.sell]].forEach(([up, n, color], i) => {
    const cy = y + (S.bar + (i + 0.55) * S.total) * line, num = String(n), nw = measure(c, num, size), sw = measure(c, '%', sign), all = m + 0.04 * line + nw + sw, k = Math.min(1, (S.strip * line - x) / all), x0 = Math.max(x, x + (wide - k * all) / 2), t = k * m;
    c.fillStyle = color;
    c.beginPath(); c.moveTo(x0, cy + up * 0.42 * t); c.lineTo(x0 + t, cy + up * 0.42 * t); c.lineTo(x0 + t / 2, cy - up * 0.42 * t); c.closePath(); c.fill();
    text(c, num, x0 + t + 0.04 * k * line, cy, k * size, color);
    text(c, '%', x0 + t + 0.04 * k * line + k * nw, cy + 0.12 * k * size, k * sign, color);
  });
}
