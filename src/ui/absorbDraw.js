/*
 * The Level Absorption on the chart (src/analyzers/absorption.js), called from src/ui/pipDraw.js: a wall on the key level's own line, behind the last three finished M5 candles, on the level's far side
 * (under a level that holds price up, over one that holds it down).
 *  - The thicker, the more came at the level (its thickest: ABSORB_FULL times the usual). Whole and light blue: it held; in orange pieces: price closed through it; a thin grey line: little came, or
 *    the close is only just beyond.
 *  - Nobody came, no level, the level off the chart, not known, or the data is not live: nothing.
 * It takes no room of the candles: it lies behind them, never outside the chart's box.
 */
import { ABSORB } from '../analyzers/absorption.js';
import { M5_MS } from '../analyzers/levels.js';

export const ABSORB_COLORS = Object.freeze({ held: '#7fe3ff', through: '#ffb02e', light: '#9aa4b8' });
/** The wall is thickest from this many times the usual on. */
export const ABSORB_FULL = 4;
const WORDS = ['ABSORBED', 'THROUGH', 'LIGHT', 'UNSURE'], PIECES = 7;

/** The feed's value (src/data/absorbFeed.js) as it can be drawn, or null: nothing to draw. */
export function absorbOf(x) {
  const ok = x && Number.isFinite(x.t) && x.price > 0 && (x.side === 1 || x.side === -1) && x.force > 0 && Number.isFinite(x.force) && WORDS.includes(x.word);
  return ok ? { t: x.t, price: x.price, side: x.side, force: x.force, word: x.word } : null;
}

/** v: absorbOf's; y: the level's line; objs: the candles the chart's objects are placed on, midOf: the middle of the k-th; slot: a candle's room; area: the candles' box. */
export function absorbWall(c, v, { y, objs, midOf, slot, area, line }) {
  if (!v || !(y >= area.y - 1 && y <= area.y + area.h + 1)) return;
  let last = objs.length - 1;
  while (last >= 0 && objs[last].t >= v.t) last--;
  let first = last + 1;
  while (first > 0 && objs[first - 1].t >= v.t - ABSORB.candles * M5_MS) first--;
  if (first > last) return; // none of them is there
  const x0 = midOf(first) - slot / 2, w = midOf(last) + slot / 2 - x0, whole = v.word === 'ABSORBED', broken = v.word === 'THROUGH';
  const thick = (whole || broken ? 0.08 + 0.24 * Math.min(1, v.force / ABSORB_FULL) : 0.05) * line;
  const top = Math.min(area.y + area.h - thick, Math.max(area.y, v.side > 0 ? y : y - thick)), alpha = c.globalAlpha;
  if (whole) { c.fillStyle = ABSORB_COLORS.held; c.fillRect(x0, top, w, thick); return; }
  if (broken) {
    c.fillStyle = ABSORB_COLORS.through;
    for (let i = 0; i < PIECES; i += 2) c.fillRect(x0 + (i * w) / PIECES, top, w / PIECES, thick);
    return;
  }
  c.globalAlpha = 0.6 * alpha; c.fillStyle = ABSORB_COLORS.light;
  c.fillRect(x0, top, w, thick);
  c.globalAlpha = alpha;
}
