import { TL_ROW, NO_DATA } from './trendlineRow.js';
import { TL_COLORS } from './trendDraw.js';
import { RANGE_WORDS, RANGE_ROW_COLORS, rowRoom, rowGround } from './rangeRow.js';
import { LEAN_SIZE } from './rowLeanDraw.js';
import { DIV } from '../analyzers/divergence.js';

/*
 * The regular divergences of M1, M5 and M15 in three rows right under the ranges' at the chart's top left, called from src/ui/pipDraw.js.
 * A sign only: nothing of M1 or M15 is ever drawn among the M5 candles. In the rows' own columns and letters, left to right:
 *  - Before M1 / M5 / M15, as in the rows above: the arrow (green ▲ bullish, red ▼ bearish) and a %. Here the % is how clear the divergence is
 *    (src/analyzers/divergence.js), not which side leads and not a chance.
 *  - The ranges' room, as wide as theirs: DIV and how many of its indicators agree (2/3, 3/3). Beside it, small AGO: the closed candles
 *    since its low (its high).
 *  - Sure (two candles closed after it): the room filled, a bright line at its foot that burns down with its age (gone after DIV.keep
 *    candles). Not sure yet, as in the rows above with a "?": the arrow hollow, the room only a dashed outline, DIV? and NOW?.
 *  - None: a dash and a quiet NO DIV. Nothing known: NO DATA.
 * Every sign is a path, never a glyph of the phone's font. The rows' room is always the same whatever they say, so nothing round them
 * moves; a dark ground behind each keeps it readable over candles. Never into the price column.
 */
export const DIV_WORDS = Object.freeze({ div: 'DIV', live: 'DIV?', now: 'NOW?', ago: 'AGO', none: 'NO DIV' });
export const DIV_COLORS = Object.freeze({ bull: 'rgba(14,104,74,0.94)', bear: 'rgba(150,34,52,0.94)', word: '#ffffff', none: '#7d879b' });
const IDS = ['M1', 'M5', 'M15'];
/** In letters: the room's half height, the room at its ends, its letters, AGO, the room's end to the age, the ground's end; the dashes; the line at its foot. */
const ROOM = Object.freeze({ h: 0.5, pad: 0.3, size: 0.86, ago: 0.76, age: 0.4, end: 0.3, dash: Object.freeze([0.3, 0.17]), fuse: 0.15 });

/** The rows from the feed's value (src/data/divergenceFeed.js), checked: { M1, M5, M15 }, each { d, pct, n, of, k, sure }, {} (none) or null (not known). What is not whole is not known. */
export function divergenceRowsOf(m) {
  const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const row = (r) => {
    if (!r || typeof r !== 'object') return null;
    if (r.d === undefined) return {};
    const { d, pct, n, of, k, sure } = r;
    return (d === 1 || d === -1) && whole(pct, 0, 100) && whole(of, 1, 9) && whole(n, 1, of) && whole(k, 0, DIV.keep) ? { d, pct, n, of, k, sure: sure === true } : null;
  };
  return m && typeof m === 'object' ? Object.fromEntries(IDS.map((id) => [id, row(m[id])])) : null;
}

/** The arrow of the rows above, or the same hollow, from x. */
function arrow(c, x, y, s, d, color, hollow) {
  const w = LEAN_SIZE.w * s, h = LEAN_SIZE.h * s, m = x + w, k = hollow ? 0.86 : 1;
  c.beginPath(); c.moveTo(m, y - d * h * k); c.lineTo(m + w * k, y + d * h * k); c.lineTo(m - w * k, y + d * h * k); c.closePath();
  if (hollow) { c.lineJoin = 'round'; c.strokeStyle = color; c.lineWidth = 0.13 * s; c.stroke(); } else { c.fillStyle = color; c.fill(); }
}

/**
 * Draws the three rows. rows: divergenceRowsOf's; G: the chart's { area, beside (the same from the rows' M1 / M15 on), right (the candles'
 * right edge), line, measure(c, str, size), text(c, str, x, y, size, color) → width (with the rim), plain (the same without it), colors }.
 * → { x0, x1, y0, y1 }: the place they keep, for what must keep clear of them.
 */
export function divergenceRows(c, rows, { area, beside, right, line, measure, text, plain, colors }) {
  const s = TL_ROW.size * line, width = (str, k = 1) => measure(c, str, k * s), yOf = (i) => area.y + (TL_ROW.y + (5 + i) * TL_ROW.pitch) * line;
  const x0 = beside.x + width('M15') + 0.42 * s, x1 = x0 + width(`${RANGE_WORDS.range} 88`, ROOM.size) + 2 * ROOM.pad * s, age = x1 + ROOM.age * s, r = 0.24 * s; // (the ranges' columns)
  const ago = (n) => width(n) + 0.18 * s + width(DIV_WORDS.ago, ROOM.ago), far = age + Math.max(width(DIV_WORDS.now), ago(String(DIV.keep)));
  c.save();
  // (never the price column: cut at whole pixels, as the rows above)
  const from = Math.floor(area.x - s), top = Math.floor(area.y);
  c.beginPath(); c.rect(from, top, Math.floor(right) - from, Math.ceil(area.h)); c.clip();
  c.setLineDash([]); c.lineCap = 'butt';
  IDS.forEach((id, i) => {
    const y = yOf(i), row = rows[id], y0 = y - ROOM.h * s, y1 = y + ROOM.h * s, say = (str, x, color, k = 1) => text(c, str, x, y, k * s, color);
    const word = !row ? NO_DATA : row.d ? null : DIV_WORDS.none, k = row ? ROOM.size : 1;
    c.fillStyle = RANGE_ROW_COLORS.ground; c.fillRect(area.x - LEAN_SIZE.pad * s, y0, x0 - area.x + (LEAN_SIZE.pad - 0.1) * s, y1 - y0);
    rowGround(c, x0 - 0.1 * s, word ? x0 + width(word, k) + 0.2 * s : far + 0.2 * s, y0, y1, r);
    if (word) { c.fillStyle = colors.na; c.fillRect(area.x, y - 0.07 * s, 2 * LEAN_SIZE.w * s, 0.14 * s); }
    say(id, beside.x, colors.label);
    if (word) { say(word, x0, row ? DIV_COLORS.none : colors.na, k); return; }
    const { d, pct, sure } = row, ink = d > 0 ? TL_COLORS.bull : TL_COLORS.bear, inside = sure ? DIV_COLORS.word : ink;
    arrow(c, area.x, y, s, d, ink, !sure);
    say(`${pct}%`, area.x + LEAN_SIZE.num * s, ink);
    rowRoom(c, x0, x1, y0, y1, r);
    if (sure) {
      c.fillStyle = d > 0 ? DIV_COLORS.bull : DIV_COLORS.bear; c.fill();
      c.save(); c.clip(); c.fillStyle = ink; c.fillRect(x0, y1 - ROOM.fuse * s, (x1 - x0) * (1 - row.k / DIV.keep), ROOM.fuse * s); c.restore();
      rowRoom(c, x0, x1, y0, y1, r);
    } else c.setLineDash(ROOM.dash.map((q) => q * s));
    c.strokeStyle = ink; c.lineWidth = 0.1 * s; c.stroke(); c.setLineDash([]);
    plain(c, sure ? DIV_WORDS.div : DIV_WORDS.live, x0 + ROOM.pad * s, y, ROOM.size * s, inside);
    plain(c, `${row.n}/${row.of}`, x1 - ROOM.pad * s, y, ROOM.size * s, inside, { align: 'right' });
    if (!sure) { say(DIV_WORDS.now, age, ink); return; }
    const w = say(String(row.k), age, colors.text);
    say(DIV_WORDS.ago, age + w + 0.18 * s, colors.na, ROOM.ago);
  });
  c.restore();
  return { x0: area.x, x1: Math.min(right, far + ROOM.end * s), y0: area.y, y1: yOf(IDS.length - 1) + (TL_ROW.pitch / 2) * line };
}
