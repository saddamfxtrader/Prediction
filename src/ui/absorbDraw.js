/*
 * The Level Absorption on the chart (src/analyzers/absorption.js), called from src/ui/pipDraw.js: a wall on the key level's own line, behind the last three finished M5 candles, on the level's far side
 * (under a level that holds price up, over one that holds it down).
 *  - The thicker, the more came at the level (its thickest: ABSORB_FULL times the usual). Whole and light blue: it held; in orange pieces: price closed through it; a thin grey line: little came, or
 *    the close is only just beyond.
 *  - Nobody came, no level, the level off the chart, not known, or the data is not live: nothing.
 * It takes no room of the candles: it lies behind them, never outside the chart's box.
 * And hung on the key level's label, as wide as it, a small row of eight tiles, the same level read on M1, M3, M5, M15, M30, H1, H2 and H4 (each over its own last three finished candles): the name (white; grey: nobody came), under it the
 * wall in small in the same colours, with the level's line over it (held up from below) or under it (held down from above); a faint dash: nobody came there. No row while nobody came on any of them.
 */
import { ABSORB } from '../analyzers/absorption.js';
import { M5_MS } from '../analyzers/levels.js';
import { clearOfPrice } from './priceLine.js';

export const ABSORB_COLORS = Object.freeze({ held: '#7fe3ff', through: '#ffb02e', light: '#9aa4b8' });
/** The wall is thickest from this many times the usual on. */
export const ABSORB_FULL = 4;
const WORDS = ['ABSORBED', 'THROUGH', 'LIGHT', 'UNSURE'], PIECES = 7, NAMES = ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4'];
/** The row, in lines: its height, its letters, the room at its ends, between two timeframes, the small wall's least width and its thickest, the height of the name's part. */
export const ABSORB_ROW = Object.freeze({ height: 0.49, size: 0.25, pad: 0.1, gap: 0.08, wide: 0.55, thick: 0.17, name: 0.25, apart: 0.04 });

/** The feed's value (src/data/absorbFeed.js) as it can be drawn: { M1 … H4 }, each null when there is nothing to draw; or null: none of them. */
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
 * Where the row stands: { x0, x1, y0, y1 }, or null: nothing to show, or no room. Under the key level's label (tab) and as wide as it, over it when it would leave the chart's box there, else right of it; never on the rows at the chart's
 * top left. right: the candles' right edge. now: the line at the price now (priceRoom's), or null: of these places the first that it leaves free.
 */
export function absorbPlace(c, v, { tab, area, right, line, rows, now = null }) {
  if (!v || !tab) return null;
  const R = ABSORB_ROW, h = R.height * line, w = Math.max(tab.x1 - tab.x0, (8 * R.wide + 7 * R.gap + 2 * R.pad) * line);
  const at = (x0, y0) => ({ x0, x1: x0 + w, y0, y1: y0 + h }), fits = (b) => b.x1 <= right && b.y0 >= area.y && b.y1 <= area.y + area.h && !rows.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  return clearOfPrice([at(tab.x0, tab.y1 + R.apart * line), at(tab.x0, tab.y0 - R.apart * line - h), at(tab.x1 + R.apart * line, (tab.y0 + tab.y1 - h) / 2)].filter(fits), now);
}

/** Draws the row at its place (absorbPlace's), on a dark plate. colors: { plate, rim, name, line }. */
export function absorbRow(c, v, { x0, x1, y0, y1 }, line, { text, roundRect, colors }) {
  const R = ABSORB_ROW, rule = Math.max(1.5, 0.028 * line), alpha = c.globalAlpha;
  roundRect(c, x0, y0, x1 - x0, y1 - y0, 0.1 * line); c.fillStyle = colors.plate; c.fill(); c.strokeStyle = colors.rim; c.lineWidth = Math.max(1, 0.014 * line); c.stroke();
  const wall = (one, x, cy, wide, most) => { // the small wall with the level's line on the side price is held from; nobody came: a faint dash
    if (!one) { c.globalAlpha = 0.35 * alpha; c.fillStyle = colors.name; c.fillRect(x + 0.35 * wide, cy - rule / 2, 0.3 * wide, rule); c.globalAlpha = alpha; return; }
    const thick = thickOf(one, line, most), edge = cy - (one.side * (most * line + rule)) / 2;
    c.fillStyle = colors.line; c.fillRect(x, one.side > 0 ? edge : edge - rule, wide, rule); bricks(c, one, x, one.side > 0 ? edge + rule : edge - rule - thick, wide, thick);
  };
  const wide = (x1 - x0 - (2 * R.pad + 7 * R.gap) * line) / 8;
  NAMES.forEach((id, i) => {
    const x = x0 + R.pad * line + i * (wide + R.gap * line), one = v[id], size = R.size * line;
    text(c, id, x + wide / 2, y0 + (0.03 + R.name / 2) * line, size, one ? '#ffffff' : colors.name, { align: 'center' });
    wall(one, x, y0 + (R.name + (R.height - R.name) / 2) * line, wide, R.thick);
  });
}
