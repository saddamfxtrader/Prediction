/*
 * The Break Watch on the chart (src/analyzers/breaks.js), called from src/ui/pipDraw.js: at the broken level's own price a thin line from the breaking candle on, a bead at every close beyond. Watched: violet, the key
 * level's colour. Price came back: grey, a cross at that candle and the word FAKE. All the closes stayed beyond: white, a tick and the word HELD. Only what has happened: no green or red, no arrow, nothing foretold.
 * It takes no room: the candles, the scale and every other word stay where they are. What it draws is cut at the chart's edges; a price off the chart is not drawn. The words keep clear of the key level's label.
 */
import { BREAKS } from '../analyzers/breaks.js';
import { M5_MS } from '../analyzers/levels.js';

export const BREAK_COLORS = Object.freeze({ watched: '#b48cff', FAKE: '#9aa1b3', HELD: '#ffffff', mark: '#ffffff', fake: '#dfe3ec', bed: 'rgba(5,6,10,0.75)', rim: 'rgba(5,6,10,0.9)', ground: 'rgba(5,6,10,0.92)', plate: 'rgba(16,13,26,0.86)' });
/** In lines: a bead's radius (never more than its share of a candle's room), the line, the word; in beads: the mark's ground and size. */
const BEAD = Object.freeze({ r: 0.062, slot: 0.2, line: 0.028, word: 0.24, ground: 2.5, mark: 1.35 });

/** The picture's breaks from the feed's value, the newest first; or null: none. */
export function breaksOf(v) {
  if (!Array.isArray(v)) return null;
  const L = v.filter((w) => w && Number.isFinite(w.t) && w.price > 0 && Math.abs(w.side) === 1 && Number.isInteger(w.n) && w.n >= 0 && w.n <= BREAKS.ahead && (w.word === null || (w.n > 0 && (w.word === 'FAKE' || w.word === 'HELD')))).slice(0, BREAKS.most);
  return L.length ? L : null;
}

/** Where a break lies on the chart: { y, x0, x1: its line's ends, at(k): the middle of the k-th candle after its own }; null: its candle or its price is not on it. */
function placeOf(w, { objs, midOf, py, area, slot }) {
  const y = py(w.price); if (!(y > area.y && y < area.y + area.h)) return null;
  const i = objs.findLastIndex((b) => b.t === w.t); if (i < 0 || objs[i + w.n]?.t !== w.t + w.n * M5_MS) return null;
  const at = (k) => midOf(i + k); return { y, at, x0: at(0) - 0.4 * slot, x1: at(w.n) };
}
const beadOf = (line, slot) => Math.min(BEAD.slot * slot, BEAD.r * line);

/** The lines and their beads, over the candles; the newest break last. */
export function breakBeads(c, L, G) {
  const { line, slot } = G, r = beadOf(line, slot), h = Math.max(1.5, BEAD.line * line), dot = (x, y, R, color) => { c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = color; c.fill(); };
  for (const w of [...L].reverse()) {
    const p = placeOf(w, G); if (!p) continue; const { y, x0, x1 } = p, ink = BREAK_COLORS[w.word ?? 'watched'];
    c.fillStyle = BREAK_COLORS.bed; c.fillRect(x0 - h, y - 1.6 * h, x1 - x0 + 2 * h, 3.2 * h); c.fillStyle = ink; c.fillRect(x0, y - h / 2, x1 - x0, h);
    for (let k = 0; k <= w.n - (w.word ? 1 : 0); k++) { dot(p.at(k), y, r + 0.7 * h, BREAK_COLORS.rim); dot(p.at(k), y, r, ink); }
    if (!w.word) continue;
    const m = BEAD.mark * r; dot(x1, y, BEAD.ground * r, BREAK_COLORS.ground); c.beginPath();
    if (w.word === 'FAKE') { c.moveTo(x1 - m, y - m); c.lineTo(x1 + m, y + m); c.moveTo(x1 - m, y + m); c.lineTo(x1 + m, y - m); } else { c.moveTo(x1 - m, y); c.lineTo(x1 - 0.25 * m, y + 0.75 * m); c.lineTo(x1 + m, y - 0.8 * m); }
    c.lineWidth = 0.8 * r; c.strokeStyle = BREAK_COLORS.mark; c.lineCap = 'round'; c.stroke(); c.lineCap = 'butt';
  }
}

/** The words, on the side price broke from, under or over their cross or tick; on the other side where that one is taken. taken: boxes to keep clear of ({ x0, x1, y0, y1 }); returns them and the words' own. */
export function breakWords(c, L, G, { taken = [], text, measure, roundRect }) {
  const { line, slot, area, right } = G, r = beadOf(line, slot), s = BEAD.word * line, pad = 0.05 * line, full = [...taken];
  for (const w of [...L].reverse()) {
    const p = w.word && placeOf(w, G); if (!p || p.x1 < area.x || p.x1 > right) continue;
    const tw = measure(c, w.word, s), x = Math.min(right - tw, Math.max(area.x, p.x1 - tw / 2)), away = BEAD.ground * r + 0.62 * s;
    const box = (d) => { const y = Math.min(area.y + area.h - 0.6 * s, Math.max(area.y + 0.6 * s, p.y + d * away)); return { y, x0: x - pad, x1: x + tw + pad, y0: y - 0.6 * s, y1: y + 0.6 * s }; };
    const free = (b) => !full.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0), first = box(w.side), other = box(-w.side), b = free(first) || !free(other) ? first : other; full.push(b);
    roundRect(c, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 0.06 * line); c.fillStyle = BREAK_COLORS.plate; c.fill();
    text(c, w.word, x, b.y, s, w.word === 'FAKE' ? BREAK_COLORS.fake : BREAK_COLORS.HELD);
  }
  return full;
}
