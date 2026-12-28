/*
 * Writes the name of every pattern on the floating window's M5 chart: one word in very small letters right at the pattern's own shape ("DOUBLE TOP", "BULL FLAG",
 * "HAMMER"). Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - So that it is clear whose name it is: in the pattern's own colour (champagne; a candle pattern's soft white; grey once it failed or went void), and only at the
 *    few places the pattern's own drawing gives (doubleSpots, patternSpots, frameSpots: over its head, beside its tops, along its edge, at its frame's end), a
 *    hair's breadth from its line. Never anywhere else on the chart.
 *  - So that it is never in the way: of those places the one with the fewest candles, lines and other patterns behind it; never on another word, label, tile or plate (`taken`), never
 *    out of the candles' area. When every place is taken there is no name (the shape is still there).
 *  - So that it stands still: the running candle's changing height does not count, only the column it stands in (it would else jump with every trade).
 *  - It never changes the price scale, and no other word moves for it (called after all of them).
 * The names: PATTERN_NAMES. A name is not a signal: it says what the shape is called, no more.
 */
import { crosses } from './structureDraw.js';

/** The letters' size and the gap to the pattern (in lines: the picture's row height). */
export const NAME_SIZE = 0.27;
const GAP = 0.09;
/** A name beside its pattern is moved in from the area's top or bottom by at most this (in lines): the pattern itself may stand at that edge. */
const MOVE = 0.2;

/** The names, by kind: [of side +1, of side −1] (a double, a triple, a head & shoulders: +1 is the top), a triangle's by its form. */
export const PATTERN_NAMES = Object.freeze({
  dbl: Object.freeze(['DOUBLE TOP', 'DOUBLE BOTTOM']), tpl: Object.freeze(['TRIPLE TOP', 'TRIPLE BOTTOM']), hs: Object.freeze(['H&S', 'INV H&S']),
  flag: Object.freeze(['BULL FLAG', 'BEAR FLAG']), pen: Object.freeze(['BULL PENNANT', 'BEAR PENNANT']),
  tri: Object.freeze({ asc: 'ASC TRIANGLE', desc: 'DESC TRIANGLE', sym: 'SYM TRIANGLE', rise: 'RISING WEDGE', fall: 'FALLING WEDGE' }),
  eng: Object.freeze(['BULL ENGULF', 'BEAR ENGULF']), pin: Object.freeze(['HAMMER', 'SHOOTING STAR']), star: Object.freeze(['MORNING STAR', 'EVENING STAR']),
  in: Object.freeze(['INSIDE BAR', 'INSIDE BAR']),
});

/** A pattern's name ({ kind, form, s }), or null for one that has none. */
export function patternNameOf({ kind, form, s }) {
  const N = Object.hasOwn(PATTERN_NAMES, kind) ? PATTERN_NAMES[kind] : null;
  return (Array.isArray(N) ? N[s < 0 ? 1 : 0] : N?.[form]) ?? null;
}

const over = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const shared = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/**
 * The box of a name w × size px at a spot: { x, y (or edge: the y of a line at a picture x), h (−1 the name ends left of x, 0 centred on it, 1 begins right of it),
 * v (−1 over y, 0 level with it, 1 under it), flush (no gap to y), row (that many names further out), room (px it must fit in) }; null when it does not fit there. A
 * centred one is moved in from the area's side edge, no further than its place still lies over or under it; one beside it from the area's top or bottom, by at most `move`.
 */
function boxAt(s, w, size, gap, move, area) {
  if (s.room != null && w > s.room) return null;
  let x0 = s.h < 0 ? s.x - gap - w : s.h > 0 ? s.x + gap : s.x - w / 2;
  if (!s.h) {
    if (s.x < area.x || s.x > area.x + area.w) return null;
    x0 = Math.min(Math.max(x0, area.x), area.x + area.w - w);
  }
  const x1 = x0 + w, ys = s.edge ? [s.edge(x0), s.edge((x0 + x1) / 2), s.edge(x1)] : [s.y], y = s.v < 0 ? Math.min(...ys) : Math.max(...ys);
  const off = (s.h || s.flush ? 0 : gap) + (s.row ?? 0) * 1.1 * size, at = s.v < 0 ? y - off - size : s.v > 0 ? y + off : y - size / 2;
  const y0 = s.h || s.flush ? at + Math.min(move, Math.max(0, area.y - at)) - Math.min(move, Math.max(0, at + size - area.y - area.h)) : at, box = { x0, x1, y0, y1: y0 + size };
  return [x0, y0].every(Number.isFinite) && x0 >= area.x && x1 <= area.x + area.w && y0 >= area.y && box.y1 <= area.y + area.h ? box : null;
}

/**
 * The names of the patterns on the chart (pats: what doubleSpots, patternSpots and frameSpots give, the first first; null: not there), each written by text(c, str,
 * x, y, size, color, opts) (pipDraw's, with a dark rim), none on a box of `taken` (their own are added to it). area: where words may stand; candles: the candles'
 * boxes; lines: the segments on the chart; measure(c, str, size): pipDraw's. Returns the boxes, one per name written: { word, x0, x1, y0, y1 }.
 */
export function patternNames(c, pats, { area, line, taken, candles = [], lines = [], text, measure }) {
  const size = NAME_SIZE * line, gap = GAP * line, out = [];
  const all = [...lines, ...pats.flatMap((P) => P?.own ?? [])];
  for (const P of pats) {
    const word = P && patternNameOf(P);
    if (!word) continue;
    const w = measure(c, word, size), behind = [...candles, ...pats.map((Q) => (Q === P ? null : Q?.box)).filter(Boolean)];
    let best = null;
    for (const s of P.spots) {
      const box = boxAt(s, w, size, gap, MOVE * line, area);
      if (!box || taken.some((o) => over(o, box))) continue;
      const cost = s.cost + behind.reduce((sum, k) => sum + (3 * shared(box, k)) / (w * size), 0) + 0.3 * all.filter((l) => crosses(l, box)).length;
      if (!best || cost < best.cost - 1e-9) best = { box, cost };
    }
    if (!best) continue;
    const { box } = best;
    text(c, word, box.x0, (box.y0 + box.y1) / 2, size, P.tone);
    taken.push(box);
    out.push({ word, ...box });
  }
  return out;
}
