/*
 * The Break Watch on the chart (src/analyzers/breaks.js), called from src/ui/pipDraw.js: at the broken level's own price a thin dotted line from the candle that broke it on, a bead at every close beyond, of each timeframe from M1 to H4 its
 * newest break (of M5 the newest two). Watched: violet, the key level's colour, and the word BREAK. Price came back: grey, a cross at that candle and FAKE. All the closes stayed beyond: white, a tick and HELD. After the word the timeframes it
 * is true of: those that say the same of the same price share one line and one word (FAKE M1 M3 M5).
 *  - The chart's candles are M5's: a bead of M15 to H4 stands at the M5 candle that timeframe's candle closed with, and small dots between two beads at every M5 candle; M1's and M3's at their minute. While a break of M15 to H4 is watched its
 *    line goes on to the last finished candle.
 *  - Only what has happened: no green or red, no arrow, nothing foretold.
 * It takes no room: the candles, the scale and every other word stay where they are. What it draws is cut at the chart's edges; a price off the chart, or a break that was judged further back than the candles shown, is not drawn (the page's
 * chart can be moved back to it). The words keep clear of the key level's label and, where there is room, of the candles.
 */
import { BREAKS } from '../analyzers/breaks.js';
import { M1_MS, M5_MS } from '../analyzers/levels.js';

export const BREAK_COLORS = Object.freeze({ watched: '#b48cff', FAKE: '#9aa1b3', HELD: '#ffffff', mark: '#ffffff', fake: '#dfe3ec', bed: 'rgba(5,6,10,0.75)', rim: 'rgba(5,6,10,0.9)', ground: 'rgba(5,6,10,0.92)', plate: 'rgba(16,13,26,0.86)' });
/** The timeframes, their candles' length. */
export const BREAK_TIMES = Object.freeze({ M1: M1_MS, M3: 3 * M1_MS, M5: M5_MS, M15: 3 * M5_MS, M30: 6 * M5_MS, H1: 12 * M5_MS, H2: 24 * M5_MS, H4: 48 * M5_MS });
/** In lines: a bead's radius (never more than its share of a candle's room), the line, the word; in beads: the mark's ground and size, a small dot; two prices so near (beads) are drawn as one; in lines: so far before its line's beginning a word may stand. */
const BEAD = Object.freeze({ r: 0.062, slot: 0.2, own: 0.42, line: 0.028, word: 0.24, ground: 2.5, mark: 1.35, dot: 0.55, same: 2.4, back: 5 });

/** The picture's breaks from the feed's value, of each timeframe the newest first (no tf: M5's); or null: none. */
export function breaksOf(v) {
  if (!Array.isArray(v)) return null;
  const n = {}, L = v.filter((w) => w && (w.tf === undefined || w.tf in BREAK_TIMES) && Number.isFinite(w.t) && w.price > 0 && Math.abs(w.side) === 1 && Number.isInteger(w.n) && w.n >= 0 && w.n <= BREAKS.ahead && (w.word === null || (w.n > 0 && (w.word === 'FAKE' || w.word === 'HELD'))))
    .map((w) => ({ ...w, tf: w.tf ?? 'M5' })).filter(({ tf }) => (n[tf] = (n[tf] ?? 0) + 1) <= BREAKS.most);
  return L.length ? L : null;
}

const beadOf = (line, slot) => Math.min(BEAD.slot * slot, BEAD.r * line);

/** What is drawn of the breaks: [{ …break, ms, y, xs: its closes' places, x0, x1: its line's ends, r: its beads' radius }], M5's as they come. A break whose candle or price is not on the chart is left out, and of each timeframe but M5 all but one. */
function linesOf(L, { objs, midOf, py, area, right, slot, line }) {
  const r = beadOf(line, slot), last = objs.length - 1, shown = {}, out = [];
  const xAt = (end, ms) => { const q = Math.floor((end - 1) / M5_MS) * M5_MS, i = last + (q - objs[last]?.t) / M5_MS; return Number.isInteger(i) && i <= last ? midOf(i) + (ms < M5_MS ? ((end - ms / 2 - q) / M5_MS - 0.5) * slot : 0) : null; }; // (a close's place: its M5 candle; M1's and M3's: their own minutes in it)
  for (const w of L) {
    const ms = BREAK_TIMES[w.tf], y = py(w.price); if (!(y > area.y && y < area.y + area.h)) continue;
    const xs = Array.from({ length: w.n + 1 }, (_, k) => xAt(w.t + (k + 1) * ms, ms)); if (xs.includes(null)) continue;
    const x0 = xs[0] - 0.4 * slot * Math.min(1, ms / M5_MS), x1 = w.word || ms <= M5_MS ? xs[w.n] : Math.max(xs[w.n], midOf(last - 1)); if (x1 < area.x || x0 > right) continue;
    if ((shown[w.tf] = (shown[w.tf] ?? 0) + 1) > (w.tf === 'M5' ? BREAKS.most : 1)) continue;
    const near = out.find((o) => Math.abs(o.y - y) < BEAD.same * r); out.push({ ...w, ms, xs, x0, x1, y: near ? near.y : y, r: Math.min(r, (BEAD.own * slot * ms) / M5_MS) });
  }
  return out;
}

/** The lines and their beads; the longest timeframe first, of each the newest break last. */
export function breakBeads(c, L, G) {
  const { line, slot, midOf } = G, all = linesOf(L, G).reverse().sort((a, b) => b.ms - a.ms), R = beadOf(line, slot), h = Math.max(1.5, BEAD.line * line), dot = (x, y, r, color) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = color; c.fill(); };
  const marks = []; // one cross or tick where several end at one place: the last one's
  for (const w of [...all].sort((a, b) => b.x1 - a.x1)) if (w.word && !marks.some((m) => m.y === w.y && m.word === w.word && m.x1 - w.x1 < 2 * BEAD.ground * R)) marks.push(w);
  for (const w of all) {
    const { y, x0, x1, xs, r } = w, ink = BREAK_COLORS[w.word ?? 'watched'];
    c.fillStyle = BREAK_COLORS.bed; c.fillRect(x0 - h, y - 1.6 * h, x1 - x0 + 2 * h, 3.2 * h); c.fillStyle = ink; c.fillRect(x0, y - h / 2, x1 - x0, h);
    if (w.ms > M5_MS) for (let x = x1; x > Math.max(G.area.x - slot, xs[0]) + slot / 2; x -= slot) if (x <= G.right) dot(x, y, BEAD.dot * r, ink);
    for (let k = 0; k <= w.n - (w.word ? 1 : 0); k++) { dot(xs[k], y, r + 0.7 * h, BREAK_COLORS.rim); dot(xs[k], y, r, ink); }
    if (!marks.includes(w)) continue;
    const m = BEAD.mark * R; dot(x1, y, BEAD.ground * R, BREAK_COLORS.ground); c.beginPath();
    if (w.word === 'FAKE') { c.moveTo(x1 - m, y - m); c.lineTo(x1 + m, y + m); c.moveTo(x1 - m, y + m); c.lineTo(x1 + m, y - m); } else { c.moveTo(x1 - m, y); c.lineTo(x1 - 0.25 * m, y + 0.75 * m); c.lineTo(x1 + m, y - 0.8 * m); }
    c.lineWidth = 0.8 * R; c.strokeStyle = BREAK_COLORS.mark; c.lineCap = 'round'; c.stroke(); c.lineCap = 'butt';
  }
}

/**
 * Where the words stand, each with its timeframes' names: [{ word, names, ink, x, y, ww: the word's width, s: the letters' size, x0, x1, y0, y1 }]. At their line's end, on the side price broke from, under or over their cross or tick; on the
 * other side where that one is taken; else further back along the line, before its beginning, or a row further off. taken: boxes to keep clear of ({ x0, x1, y0, y1 }); the candles and the line at the price now (G.now) too, and where there is no such place as few of them as can be.
 */
export function breakPlaces(c, L, G, { taken = [], measure }) {
  const { line, slot, area, right, objs, midOf, py } = G, R = beadOf(line, slot), s = BEAD.word * line, pad = 0.05 * line, gap = 0.3 * s, full = [...taken], said = [], out = [];
  for (const w of linesOf(L, G)) { const o = said.find((x) => x.y === w.y && x.word === w.word); if (o) { o.names.push(w.tf); o.x0 = Math.min(o.x0, w.x0); o.x1 = Math.max(o.x1, w.x1); } else said.push({ ...w, names: [w.tf] }); }
  if (!said.length) return out;
  const candles = objs.flatMap((b, i) => { const x0 = midOf(i) - slot / 2, x1 = x0 + slot; return x1 < area.x || x0 > right ? [] : [i === objs.length - 1 ? { x0, x1, y0: area.y, y1: area.y + area.h } : { x0, x1, y0: py(b.h), y1: py(b.l) }]; }); // (the running one: its whole column, so that no word jumps with a trade)
  if (G.now) candles.push(G.now.candle); // (the line at the price now: as a candle)
  const on = (b, list) => list.reduce((n, o) => n + (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0), 0), order = Object.keys(BREAK_TIMES);
  for (const w of said.sort((a, b) => a.x1 - b.x1)) {
    const word = w.word ?? 'BREAK', names = [...new Set(w.names)].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(' '), ww = measure(c, word, s), tw = ww + gap + measure(c, names, s), end = Math.min(w.x1, right), away = BEAD.ground * R + 0.62 * s;
    const box = (x, dy) => { const y = Math.min(area.y + area.h - 0.6 * s, Math.max(area.y + 0.6 * s, w.y + dy)); return { x, y, x0: x - pad, x1: x + tw + pad, y0: y - 0.6 * s, y1: y + 0.6 * s }; }, before = Math.max(w.x0, area.x) - tw - 3 * pad, places = [];
    for (const row of [0, 1]) for (let x = Math.min(right - tw, Math.max(area.x, end - tw / 2)), least = Math.max(area.x, before - BEAD.back * line); x >= least; x -= tw / 4) { if (!row && x <= before) places.push(box(x, 0)); for (const d of [w.side, -w.side]) places.push(box(x, d * (away + row * 1.3 * s))); }
    const open = places.filter((q) => !on(q, full)), b = open.find((q) => !on(q, candles)) ?? open.reduce((best, q) => (best && on(best, candles) <= on(q, candles) ? best : q), null) ?? places[0];
    full.push(b); out.push({ ...b, word, names, ww: ww + gap, s, ink: w.word === 'FAKE' ? BREAK_COLORS.fake : BREAK_COLORS[w.word ?? 'watched'] });
  }
  return out;
}

/** Draws the words at their places (breakPlaces'); returns these. */
export function breakWords(c, L, G, { taken, text, measure, roundRect }) {
  const at = breakPlaces(c, L, G, { taken, measure });
  for (const b of at) {
    roundRect(c, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 0.06 * G.line); c.fillStyle = BREAK_COLORS.plate; c.fill();
    text(c, b.word, b.x, b.y, b.s, b.ink); text(c, b.names, b.x + b.ww, b.y, b.s, b.ink);
  }
  return at;
}
