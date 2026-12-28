import { TL_ROW } from './trendlineRow.js';
import { TL_COLORS } from './trendDraw.js';

/*
 * Which way each of the four rows at the chart's top left leans, right before its M1 / M15, called from src/ui/pipDraw.js: the leading
 * side's arrow and its % (the other side has the rest of 100).
 *  - Green ▲ / red ▼: that side has LIT % or more. Less: the same in grey, too even to call. A grey dash: nothing in the row to speak,
 *    or not known.
 * The arrow is a path, never a glyph of the phone's font. Its room is always the same, so the labels stand still whatever the number says.
 */
export const LIT = 55;
const IDS = ['M1', 'M15'];
/** (src/ui/divergenceRow.js has the same.) In letters: the arrow's half width and height, the number after it, the room before the row's label; the ground round it. */
export const LEAN_SIZE = Object.freeze({ w: 0.4, h: 0.36, num: 1, gap: 0.5, pad: 0.16, tall: 0.5 });
const GROUND = 'rgba(5,7,11,0.78)';

/** The feed's value (src/data/rowLeanFeed.js), checked: { trendline, range }, each { M1, M15 }, 0 to 100 or null. */
export function rowLeanOf(m) {
  if (!m || typeof m !== 'object') return null;
  const rows = (r) => Object.fromEntries(IDS.map((id) => [id, Number.isInteger(r?.[id]) && r[id] >= 0 && r[id] <= 100 ? r[id] : null]));
  return { trendline: rows(m.trendline), range: rows(m.range) };
}

/** The room it takes from the rows' left edge. */
export const leanRoom = (c, { line, measure }) => { const s = TL_ROW.size * line; return LEAN_SIZE.num * s + measure(c, '88%', s) + LEAN_SIZE.gap * s; };

/** Draws them. lean: rowLeanOf's; kinds: the rows that are there, top to bottom ('trendline', 'range': two rows each, a place of its own each); G: the chart's { area, line, measure, text (with the rim), colors }. */
export function rowLean(c, lean, kinds, { area, line, measure, text, colors }) {
  const s = TL_ROW.size * line, x = area.x, end = x + LEAN_SIZE.num * s + measure(c, '88%', s) + LEAN_SIZE.pad * s;
  c.save(); c.setLineDash([]);
  kinds.forEach((kind, j) => kind && IDS.forEach((id, i) => {
    const up = lean[kind][id], y = area.y + (TL_ROW.y + (2 * j + i + 1) * TL_ROW.pitch) * line;
    c.fillStyle = GROUND; c.fillRect(x - LEAN_SIZE.pad * s, y - LEAN_SIZE.tall * s, end - x + LEAN_SIZE.pad * s, 2 * LEAN_SIZE.tall * s);
    const lead = up === null ? 0 : Math.max(up, 100 - up), d = lead > 50 ? (up > 50 ? 1 : -1) : 0, color = lead < LIT ? colors.na : d > 0 ? TL_COLORS.bull : TL_COLORS.bear;
    const w = LEAN_SIZE.w * s, h = LEAN_SIZE.h * s, m = x + w;
    c.fillStyle = color; c.beginPath();
    if (d) { c.moveTo(m, y - d * h); c.lineTo(m + w, y + d * h); c.lineTo(m - w, y + d * h); c.closePath(); } else c.rect(x, y - 0.07 * s, 2 * w, 0.14 * s);
    c.fill();
    if (up !== null) text(c, `${lead}%`, x + LEAN_SIZE.num * s, y, s, color);
  }));
  c.restore();
}
