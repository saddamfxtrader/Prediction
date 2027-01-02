/*
 * The Event Risk Clock on the picture (src/analyzers/eventClock.js), called from src/ui/pipDraw.js: a small tile in the Footprint's strip left of the candles, under its column (and under the Whale Tracker's row, src/ui/whaleDraw.js, when that is there); the candles keep all of their room.
 *  - Above the event's name (CPI, JOBS, PPI, FOMC; NYSE: New York's stock market opens), under it the minutes: 25 (still to come), NOW, +12 (ago); at the foot a line that runs empty.
 *  - Yellow, the colour of no side. The outline alone: an event is near; all of the tile yellow: it is about to be, or has just been. The opening, every workday's: a grey outline.
 *  - With less room under the column all of the tile is smaller, down to EVENT_SIZE.small. Where the chart is too low for that too (the page on a wide computer screen), or has no such strip: a plate in one line after the volatility's row; words keep clear of it.
 *  - No event near, not known, or the data is not live: nothing.
 */
import { EVENT, EVENT_KINDS } from '../analyzers/eventClock.js';
import { FOOT_SIZE, FOOT_END, footStrip } from './footDraw.js';

export const EVENT_COLORS = Object.freeze({ strong: '#ffd43b', lesser: '#c3cbd9', dark: '#0b0d12', plate: 'rgba(5,7,11,0.9)' });
/** In lines: the gap under the Footprint's column, the tile's height; small: the smallest it may be, as a part of that; the plate's height and its gap after the volatility's row. */
export const EVENT_SIZE = Object.freeze({ gap: 0.14, tile: 0.68, small: 0.6, plate: 0.36, after: 0.18 });
const F = FOOT_SIZE;

/** The clock's value as it can be drawn, or null: none. */
export function eventOf(x) {
  const k = Object.hasOwn(EVENT_KINDS, x?.name ?? '') ? EVENT_KINDS[x.name] : null;
  const ok = k && Number.isInteger(x.m) && x.m <= EVENT.before && -x.m < EVENT.after + k.then && x.left >= 0 && x.left <= 1;
  return ok ? { name: x.name, strong: k.strong, m: x.m, hot: k.strong && Boolean(x.hot), left: x.left } : null;
}

/** Where it stands: the tile under the Footprint's column, or the plate right of `vol` (the volatility's row { x1, y }, null: none): { tile, x0, x1, y0, y1; k: how large the tile is, 1 or less }. G: the candles' box (area) and a line's height; lower: so many lines lower than right under the column (the Whale Tracker's row is there). */
export function eventPlace(c, v, { area, from: edge = 0, line, vol, lower = 0 }, measure) {
  const from = area.y + (FOOT_END + lower) * line, k = Math.min(1, (area.y + area.h - from) / ((EVENT_SIZE.gap + EVENT_SIZE.tile) * line) + 1e-9), u = k * line, y0 = from + EVENT_SIZE.gap * u, mid = edge + (F.x + F.wide / 2) * line;
  if (area.x - edge >= footStrip(line) - 1 && k >= EVENT_SIZE.small) return { tile: true, k, x0: mid - (F.wide / 2) * u, x1: mid + (F.wide / 2) * u, y0, y1: y0 + EVENT_SIZE.tile * u };
  const h = EVENT_SIZE.plate * line, x0 = (vol?.x1 ?? area.x) + EVENT_SIZE.after * line, y = vol?.y ?? area.y + 0.6 * h, w = words(c, v, h, measure);
  return { tile: false, x0, x1: x0 + w.all, y0: y - h / 2, y1: y + h / 2 };
}

const minutes = (m, unit = '') => (m > 0 ? `${m}${unit}` : m ? `+${-m}${unit}` : 'NOW');
/** The plate's two words: their sizes and widths. */
function words(c, v, h, measure) {
  const s = 0.72 * h, pad = 0.32 * s, a = measure(c, v.name, 0.86 * s);
  return { s, pad, at: pad + a + 0.3 * s, all: 2 * pad + a + 0.3 * s + measure(c, minutes(v.m, 'm'), s) };
}

/** v: eventOf's; at: eventPlace's. T: the picture's own { text, measure, roundRect }. */
export function eventMark(c, v, at, line, { text, measure, roundRect }) {
  line *= at.k ?? 1; const { x0, y0 } = at, w = at.x1 - x0, h = at.y1 - y0, ink = v.strong ? EVENT_COLORS.strong : EVENT_COLORS.lesser, r = Math.min(0.09 * line, h / 3), on = v.hot ? EVENT_COLORS.dark : ink;
  roundRect(c, x0, y0, w, h, r); c.fillStyle = v.hot ? ink : EVENT_COLORS.plate; c.fill();
  if (!v.hot) { const b = Math.max(1.5, 0.028 * line); c.lineWidth = b; c.strokeStyle = ink; roundRect(c, x0 + b / 2, y0 + b / 2, w - b, h - b, r); c.stroke(); }
  if (!at.tile) {
    const { s, pad, at: next } = words(c, v, h, measure), y = y0 + h / 2;
    text(c, v.name, x0 + pad, y, 0.86 * s, on); text(c, minutes(v.m, 'm'), x0 + next, y, s, on);
    return;
  }
  const mid = x0 + w / 2, o = { align: 'center', maxW: 0.86 * w };
  text(c, v.name, mid, y0 + 0.17 * line, 0.25 * line, on, o); text(c, minutes(v.m), mid, y0 + 0.42 * line, 0.36 * line, on, o);
  c.fillStyle = on; c.fillRect(x0 + 0.09 * w, y0 + h - 0.085 * line, 0.82 * w * v.left, 0.04 * line);
}
