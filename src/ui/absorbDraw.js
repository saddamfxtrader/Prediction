/*
 * The Level Absorption on the chart (src/analyzers/absorption.js), called from src/ui/pipDraw.js: a wall on the key level's own line, behind the last three finished M5 candles, on the level's far side
 * (under a level that holds price up, over one that holds it down).
 *  - The thicker, the more came at the level (its thickest: ABSORB_FULL times the usual). Whole and light blue: it held; in orange pieces: price closed through it; a thin grey line: little came, or
 *    the close is only just beyond.
 *  - Nobody came, no level, the level off the chart, not known, or the data is not live: nothing.
 * It takes no room of the candles: it lies behind them, never outside the chart's box.
 * And hung on the key level's label a small row, the same level read on M1, M5 and M15 (each over its own last three finished candles): the name, and the wall in small in the same colours, with the level's
 * line over it (held up from below) or under it (held down from above); a faint dash: nobody came there. No row while nobody came on any of the three.
 */
import { ABSORB } from '../analyzers/absorption.js';
import { M5_MS } from '../analyzers/levels.js';

export const ABSORB_COLORS = Object.freeze({ held: '#7fe3ff', through: '#ffb02e', light: '#9aa4b8' });
/** The wall is thickest from this many times the usual on. */
export const ABSORB_FULL = 4;
const WORDS = ['ABSORBED', 'THROUGH', 'LIGHT', 'UNSURE'], PIECES = 7, NAMES = ['M1', 'M5', 'M15'];
/** The row, in lines: its height, its letters, the room at its ends, between two timeframes and after a name, the small wall's width and its thickest. */
export const ABSORB_ROW = Object.freeze({ height: 0.38, size: 0.27, pad: 0.1, gap: 0.17, after: 0.07, wide: 0.46, thick: 0.21, apart: 0.04 });

/** The feed's value (src/data/absorbFeed.js) as it can be drawn: { M1, M5, M15 }, each null when there is nothing to draw; or null: none of them. */
export function absorbOf(x) {
  const all = Object.fromEntries(NAMES.map((id) => [id, oneOf(x?.[id])]));
  return NAMES.some((id) => all[id]) ? all : null;
}
function oneOf(x) {
  const ok = x && Number.isFinite(x.t) && x.price > 0 && (x.side === 1 || x.side === -1) && x.force > 0 && Number.isFinite(x.force) && WORDS.includes(x.word);
  return ok ? { t: x.t, price: x.price, side: x.side, force: x.force, word: x.word } : null;
}

/** v: absorbOf's M5; y: the level's line; objs: the candles the chart's objects are placed on, midOf: the middle of the k-th; slot: a candle's room; area: the candles' box. */
export function absorbWall(c, v, { y, objs, midOf, slot, area, line }) {
  if (!v || !(y >= area.y - 1 && y <= area.y + area.h + 1)) return;
  let last = objs.length - 1;
  while (last >= 0 && objs[last].t >= v.t) last--;
  let first = last + 1;
  while (first > 0 && objs[first - 1].t >= v.t - ABSORB.candles * M5_MS) first--;
  if (first > last) return; // none of them is there
  const x0 = midOf(first) - slot / 2, w = midOf(last) + slot / 2 - x0, thick = thickOf(v, line, 0.32);
  bricks(c, v, x0, Math.min(area.y + area.h - thick, Math.max(area.y, v.side > 0 ? y : y - thick)), w, thick);
}

/** A wall's thickness, at most `most` lines. */
const thickOf = (v, line, most) => (v.word === 'ABSORBED' || v.word === 'THROUGH' ? most * (0.25 + 0.75 * Math.min(1, v.force / ABSORB_FULL)) : 0.05) * line;

/** One wall: whole (it held), in pieces (closed through) or a faint line. */
function bricks(c, v, x0, top, w, thick) {
  const alpha = c.globalAlpha;
  if (v.word === 'ABSORBED') { c.fillStyle = ABSORB_COLORS.held; c.fillRect(x0, top, w, thick); return; }
  if (v.word === 'THROUGH') {
    c.fillStyle = ABSORB_COLORS.through;
    for (let i = 0; i < PIECES; i += 2) c.fillRect(x0 + (i * w) / PIECES, top, w / PIECES, thick);
    return;
  }
  c.globalAlpha = 0.6 * alpha; c.fillStyle = ABSORB_COLORS.light;
  c.fillRect(x0, top, w, thick);
  c.globalAlpha = alpha;
}

/**
 * Where the row of the three timeframes stands: { x0, x1, y0, y1, names }, or null: nothing to show, or no room. Under the key level's label (tab), over it when it would leave the chart's box there, else
 * right of it; never on the rows at the chart's top left. right: the candles' right edge.
 */
export function absorbPlace(c, v, { tab, area, right, line, rows }, measure) {
  if (!v || !tab) return null;
  const R = ABSORB_ROW, names = NAMES.map((id) => ({ id, w: measure(c, id, R.size * line) })), h = R.height * line, w = names.reduce((sum, n) => sum + n.w, 0) + (2 * R.pad + 2 * R.gap + 3 * (R.after + R.wide)) * line;
  const at = (x0, y0) => ({ x0, x1: x0 + w, y0, y1: y0 + h, names }), fits = (b) => b.x1 <= right && b.y0 >= area.y && b.y1 <= area.y + area.h && !rows.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  return [at(tab.x0, tab.y1 + R.apart * line), at(tab.x0, tab.y0 - R.apart * line - h), at(tab.x1 + R.apart * line, (tab.y0 + tab.y1 - h) / 2)].find(fits) ?? null;
}

/** Draws the row at its place (absorbPlace's), over the candles on a dark plate. colors: { plate, rim, name, line }. */
export function absorbRow(c, v, { x0, x1, y0, y1, names }, line, { text, roundRect, colors }) {
  const R = ABSORB_ROW, cy = (y0 + y1) / 2, wide = R.wide * line, rule = Math.max(1.5, 0.028 * line), alpha = c.globalAlpha;
  roundRect(c, x0, y0, x1 - x0, y1 - y0, 0.1 * line);
  c.fillStyle = colors.plate; c.fill();
  c.strokeStyle = colors.rim; c.lineWidth = Math.max(1, 0.014 * line); c.stroke();
  let x = x0 + R.pad * line;
  for (const { id, w } of names) {
    const one = v[id];
    text(c, id, x, cy, R.size * line, colors.name);
    x += w + R.after * line;
    if (one) {
      const thick = thickOf(one, line, R.thick), half = (R.thick * line + rule) / 2, edge = cy - one.side * half; // the level's line, on the side price is held from
      c.fillStyle = colors.line; c.fillRect(x, one.side > 0 ? edge : edge - rule, wide, rule);
      bricks(c, one, x, one.side > 0 ? edge + rule : edge - rule - thick, wide, thick);
    } else { c.globalAlpha = 0.35 * alpha; c.fillStyle = colors.name; c.fillRect(x + 0.35 * wide, cy - rule / 2, 0.3 * wide, rule); c.globalAlpha = alpha; }
    x += wide + R.gap * line;
  }
}
