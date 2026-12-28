import { TL_ROW, NO_DATA } from './trendlineRow.js';
import { TL_COLORS } from './trendDraw.js';
import { RANGE_COLORS } from './rangeDraw.js';

/*
 * The ranges of M1 and M15 in two rows right under those of their trendlines at the chart's top left, called from src/ui/pipDraw.js.
 * A sign only: nothing of M1 or M15 is ever drawn among the M5 candles.
 * A row is the M5 chart's own range (src/ui/rangeDraw.js) made small, so there is nothing new to learn:
 *  - It runs: the blue room with its ice-blue outline, open at the right. In it NEW (its first ROW_NEW candles) or RANGE, and its candles
 *    so far. Beside it, small and grey blue, the breakout before it and how many closed candles ago.
 *  - It broke: the room in its quiet grey blue, and the ▲ / ▼ in green / red leaving it: NOW (the candle that closed last) or how many
 *    closed candles AGO.
 *  - What only the running candle says ends in "?", as in the rows above: BREAK?, its ▲ / ▼ hollow, the room still blue.
 *  - A breakout that failed: hollow and grey, △ / ▽, as on the M5 chart.
 * Every sign is a path, never a glyph of the phone's font. The room's place and width are always the same, so nothing moves when the
 * words change; a dark ground behind each row keeps it readable over candles. Never into the price column.
 */

/** A range is NEW up to this many candles: three of four ranges are found by their fourth. */
export const ROW_NEW = 4;
export const RANGE_WORDS = Object.freeze({ fresh: 'NEW', range: 'RANGE', live: 'BREAK?', now: 'NOW', ago: 'AGO' });
export const RANGE_ROW_COLORS = Object.freeze({
  ground: 'rgba(5,7,11,0.78)',
  run: Object.freeze({ fill: 'rgba(36,98,205,0.92)', edge: RANGE_COLORS.run.edge, word: '#eaf6ff', ink: '#ffffff' }),
  out: Object.freeze({ fill: 'rgba(62,82,116,0.62)', edge: RANGE_COLORS.out.edge, word: '#a9b8d0', ink: '#a9b8d0' }),
});
const IDS = ['M1', 'M15'];
/** In letters: the room's height, the room at its ends, its letters, the small number beside it, AGO; where the arrow and the words after it stand. */
const ROOM = Object.freeze({ h: 1, pad: 0.3, size: 0.86, small: 0.86, ago: 0.76, arrow: 0.32, words: 0.87, end: 0.3 });
const upTo99 = (n) => (n > 99 ? '99+' : String(n));

/**
 * The rows from the feed's value (src/data/rangeRowFeed.js), checked: { M1, M15 }, each { run: { n } or null, out: { d, k, failed } or
 * null, live } or null (not known). What is not whole is left out, and a BREAK? of a range that does not run.
 */
export function rangeRowsOf(m) {
  const row = (r) => {
    if (!r || typeof r !== 'object') return null;
    const run = Number.isInteger(r.run?.n) && r.run.n > 0 ? { n: r.run.n } : null, o = r.out;
    const out = (o?.d === 1 || o?.d === -1) && Number.isInteger(o.k) && o.k >= 0 ? { d: o.d, k: o.k, failed: o.failed === true } : null;
    return { run, out, live: run && (r.live === 1 || r.live === -1) ? r.live : 0 };
  };
  return m && typeof m === 'object' ? { M1: row(m.M1), M15: row(m.M15) } : null;
}

/** A ▲ (d +1) or ▼ round (x, y), k times its size, with the letters' dark rim. */
function arrow(c, x, y, s, d, k, color, hollow) {
  const h = 0.36 * s * k, w = 0.42 * s * k;
  const path = () => { c.beginPath(); c.moveTo(x, y - d * h); c.lineTo(x + w, y + d * h); c.lineTo(x - w, y + d * h); c.closePath(); };
  c.lineJoin = 'round';
  path(); c.strokeStyle = TL_COLORS.ring; c.lineWidth = (hollow ? 0.36 : 0.22) * s; c.stroke();
  path(); c.fillStyle = hollow ? TL_COLORS.ring : color; c.fill();
  if (hollow) { path(); c.strokeStyle = color; c.lineWidth = 0.12 * s; c.stroke(); }
}

/** The room's outline: its left corners rounded; closed at the right too, or open there. */
function room(c, x0, x1, y0, y1, r, closed) {
  c.beginPath(); c.moveTo(x1, y0); c.lineTo(x0 + r, y0); c.arcTo(x0, y0, x0, y0 + r, r); c.lineTo(x0, y1 - r); c.arcTo(x0, y1, x0 + r, y1, r); c.lineTo(x1, y1);
  if (closed) c.closePath();
}

/** A row's room with all its corners rounded: the path (src/ui/divergenceRow.js too). */
export function rowRoom(c, x0, x1, y0, y1, r) {
  c.beginPath(); c.moveTo(x0 + r, y0); c.arcTo(x1, y0, x1, y1, r); c.arcTo(x1, y1, x0, y1, r); c.arcTo(x0, y1, x0, y0, r); c.arcTo(x0, y0, x1, y0, r); c.closePath();
}
/** The dark ground of a row. */
export function rowGround(c, x0, x1, y0, y1, r) { rowRoom(c, x0, x1, y0, y1, r); c.fillStyle = RANGE_ROW_COLORS.ground; c.fill(); }

/**
 * Draws the two rows. rows: rangeRowsOf's; G: the chart's { area, right (the candles' right edge), line, measure(c, str, size),
 * text(c, str, x, y, size, color) → width (with the rim), plain (the same without it), colors }. → { x1, y1 }: where they end at the most,
 * whatever they say, for what must keep clear of them.
 */
export function rangeRows(c, rows, { area, right, line, measure, text, plain, colors }) {
  const s = TL_ROW.size * line, width = (str, k = 1) => measure(c, str, k * s), say = (str, x, y, color, k = 1) => text(c, str, x, y, k * s, color);
  c.save();
  const x0 = area.x + width('M15') + 0.42 * s, x1 = x0 + width(`${RANGE_WORDS.range} 88`, ROOM.size) + 2 * ROOM.pad * s, r = 0.24 * s;
  const words = x1 + ROOM.words * s, ago = (n) => width(n) + 0.18 * s + width(RANGE_WORDS.ago, ROOM.ago);
  const far = words + Math.max(width(RANGE_WORDS.live), ago('99+')) + ROOM.end * s, yOf = (i) => area.y + (TL_ROW.y + (IDS.length + 1 + i) * TL_ROW.pitch) * line;
  // (never the price column: cut at whole pixels, as the trendlines' rows)
  const from = Math.floor(area.x - s), top = Math.floor(area.y);
  c.beginPath(); c.rect(from, top, Math.floor(right) - from, Math.ceil(area.h)); c.clip();
  c.setLineDash([]); c.lineCap = 'butt';
  IDS.forEach((id, i) => {
    const y = yOf(i), row = rows[id];
    say(id, area.x, y, colors.label);
    if (!row) { say(NO_DATA, x0, y, colors.na); return; }
    const { run, out, live } = row, C = run ? RANGE_ROW_COLORS.run : RANGE_ROW_COLORS.out, y0 = y - (ROOM.h * s) / 2, y1 = y + (ROOM.h * s) / 2;
    // the words after the arrow: BREAK?, or the latest breakout's NOW / number (AGO); quiet while a range runs
    const quiet = run && !live, tail = live ? RANGE_WORDS.live : !out ? null : out.k ? upTo99(out.k) : RANGE_WORDS.now, more = !run && out?.k > 0, k = quiet ? ROOM.small : 1;
    rowGround(c, x0, tail ? words + (more ? ago(tail) : width(tail, k)) + ROOM.end * s : x1, y0, y1, r);
    c.lineJoin = 'round';
    room(c, x0, x1, y0, y1, r, true); c.fillStyle = C.fill; c.fill();
    room(c, x0, x1, y0, y1, r, !run); c.strokeStyle = C.edge; c.lineWidth = (run ? 0.12 : 0.08) * s; c.stroke();
    const word = run && run.n <= ROW_NEW ? RANGE_WORDS.fresh : RANGE_WORDS.range, x = x0 + ROOM.pad * s;
    plain(c, word, x, y, ROOM.size * s, C.word);
    if (run) { const at = x + width(`${word} `, ROOM.size); plain(c, upTo99(run.n), at, y, ROOM.size * s, C.ink, { maxW: x1 - 0.1 * s - at }); }
    if (!tail) return;
    const way = live || out.d, color = !live && (quiet || out.failed) ? RANGE_ROW_COLORS.out.edge : way > 0 ? TL_COLORS.bull : TL_COLORS.bear;
    arrow(c, x1 + ROOM.arrow * s, y, s, way, quiet ? 0.68 : live ? 0.9 : 1, color, Boolean(live) || out.failed);
    say(tail, words, y, live ? color : quiet ? RANGE_ROW_COLORS.out.ink : colors.text, k);
    if (more) say(RANGE_WORDS.ago, words + width(tail) + 0.18 * s, y, colors.na, ROOM.ago);
  });
  c.restore();
  return { x1: far, y1: yOf(IDS.length - 1) + (TL_ROW.pitch / 2) * line };
}
