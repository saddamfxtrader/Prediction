/*
 * The legend's small pictures, each drawn by the pattern's own drawing code (src/ui/doubleDraw.js:
 * doubleBack / doubleFront, the app's) on a few made-up candles, at the
 * floating window's scale (a line of 79 px, as the 16:9 picture's). Only the legend's candles are
 * made up: every pattern on the sheets' charts comes from the engine on real candles.
 */
import { doubleBack, doubleFront, DB_COLORS } from '../../../src/ui/doubleDraw.js';

const BG = '#05070b', BULL = '#22c58b', BEAR = '#ff5367';

// a double top's closes, candle by candle (prices 0 … 10): left foot (1), first top (4), trough (7), second top (10)
const BASE = [3.6, 4.7, 6.2, 7.8, 8.6, 7.4, 6.0, 5.6, 6.6, 7.9, 8.5, 7.4, 6.2];
const TAIL = {
  armed: [], confirmed: [4.5, 3.9, 3.4], done: [4.5, 3.8, 3.0, 2.0, 1.5], failed: [4.5, 4.8, 5.7], void: [8.4, 9.5],
  dev: null, break: [], back: [4.5, 4.2], over: [], hit: [4.5, 3.6, 2.6, 1.9],
};
const RUN = { armed: 5.9, confirmed: 3.0, done: null, failed: 6.1, void: null, dev: 8.7, break: 4.6, back: 5.3, over: 9.3, hit: 1.4 };
/**
 * The legend's kinds: the state, the running candle's mark, and how it ended. ci / end: the index of
 * the breaking / ending candle among the closes.
 */
export const KINDS = Object.freeze({
  dev: { st: 'dev' },
  armed: { st: 'armed' },
  confirmed: { st: 'confirmed', ci: 13 },
  done: { st: 'done', why: 'hit', ci: 13, end: 17 },
  failed: { st: 'failed', why: 'back', ci: 13, end: 15 },
  void: { st: 'void', why: 'over', end: 14 },
  break: { st: 'armed', live: 'break' },
  back: { st: 'confirmed', ci: 13, live: 'back' },
  over: { st: 'armed', live: 'over' },
  hit: { st: 'confirmed', ci: 13, live: 'hit' },
});

/** The candles of a kind (a top; bottom: mirrored), the running one last when the kind has one. */
function candlesOf(kind, bottom) {
  const closes = kind === 'dev' ? BASE.slice(0, 10) : [...BASE, ...TAIL[kind]];
  const run = RUN[kind];
  const all = run == null ? closes : [...closes, run];
  const out = [];
  let o = 3.2;
  all.forEach((c, i) => {
    let h = Math.max(o, c) + 0.22 + 0.12 * (i % 2), l = Math.min(o, c) - 0.2 - 0.1 * ((i + 1) % 2);
    if (i === 4) h = 9.0;
    if (i === 10 && kind !== 'dev') h = 8.9;
    if (i === 7) l = 5.0;
    if (i === 1) l = 4.4;
    if (kind === 'dev' && i === all.length - 1) { h = 8.95; o = 8.0; }
    if (kind === 'done' && i === 17) l = 1.0;
    if (kind === 'hit' && i === all.length - 1) l = 0.95;
    const b = { t: i, o, h, l, c };
    out.push(bottom ? { t: i, o: 10 - b.o, h: 10 - b.l, l: 10 - b.h, c: 10 - b.c } : b);
    o = c;
  });
  return { list: out, running: run != null };
}

/** The reading the engine would give for a kind (a top; bottom: mirrored), its candles counted back from the newest finished one. */
function readingOf(kind, bottom, list, running) {
  const K = KINDS[kind], last = list.length - 1 - (running ? 1 : 0), back = (i) => (i == null ? null : last - i);
  const m = (p) => (bottom ? 10 - p : p);
  const p2 = kind === 'dev' ? -1 : back(10);
  const va = 9.0, vb = kind === 'dev' ? 8.95 : 8.9, vn = 5.0;
  const tp = vn - ((va + vb) / 2 - vn);
  return {
    t: list[last].t, a: 1,
    pat: { id: kind, s: bottom ? -1 : 1, st: K.st, why: K.why ?? null, f: back(1), p1: back(4), tr: back(7), p2, ci: back(K.ci), end: back(K.end),
      p1p: m(va), trp: m(vn), p2p: m(vb), tp: K.st === 'dev' ? null : m(tp), live: K.live ?? null },
  };
}

/** Draws one legend picture on a canvas (its size in px): candles, then the real pattern drawing. bottom: the W. */
export function drawLegend(canvas, kind, { bottom = false, beat = true, line = 79 } = {}) {
  const W = canvas.width, Hh = canvas.height, c = canvas.getContext('2d');
  const { list, running } = candlesOf(kind, bottom);
  const n = 19, slot = (W - 12) / n;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = BG;
  c.fillRect(0, 0, W, Hh);
  const area = { x: 6, y: 6, w: W - 12, h: Hh - 12 }, right = area.x + area.w;
  const midOf = (i) => area.x + (i + 0.5) * slot;
  const hi = 10.2, lo = 0.4;
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  const G = { list, running, midOf, py, area, right, slot, line, left: beat ? 0 : 1 };
  const db = readingOf(kind, bottom, list, running);
  doubleBack(c, db, G);
  const body = slot * 0.62;
  for (const [i, b] of list.entries()) {
    c.fillStyle = b.c >= b.o ? BULL : BEAR;
    c.fillRect(midOf(i) - Math.max(1, body / 9), py(b.h), Math.max(2, body / 4.5), py(b.l) - py(b.h));
    c.fillRect(midOf(i) - body / 2, py(Math.max(b.o, b.c)), body, Math.max(1, Math.abs(py(b.o) - py(b.c))));
  }
  doubleFront(c, db, G);
}

/**
 * The designs NOT chosen, on the same candles (a confirmed top), for the notes' comparison:
 *  'box': a zone box from the neckline up to the tops (as many indicators draw it);
 *  'label': only a horizontal neckline and the letters "DT" over the tops (text-led);
 *  'bracket': a dimension line over the two tops ("|——|") and the neckline under them.
 * Drawn here only: never part of the app.
 */
export function drawAlternative(canvas, which, { line = 79 } = {}) {
  const W = canvas.width, Hh = canvas.height, c = canvas.getContext('2d');
  const { list, running } = candlesOf('confirmed', false);
  const n = 19, slot = (W - 12) / n;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = BG;
  c.fillRect(0, 0, W, Hh);
  const area = { x: 6, y: 6, w: W - 12, h: Hh - 12 };
  const midOf = (i) => area.x + (i + 0.5) * slot, hi = 10.2, lo = 0.4;
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  const ink = DB_COLORS.line, u = line / 79;
  const candles = () => {
    const body = slot * 0.62;
    for (const [i, b] of list.entries()) {
      c.fillStyle = b.c >= b.o ? BULL : BEAR;
      c.fillRect(midOf(i) - Math.max(1, body / 9), py(b.h), Math.max(2, body / 4.5), py(b.l) - py(b.h));
      c.fillRect(midOf(i) - body / 2, py(Math.max(b.o, b.c)), body, Math.max(1, Math.abs(py(b.o) - py(b.c))));
    }
  };
  c.lineWidth = Math.max(1, 0.03 * line);
  if (which === 'box') {
    c.fillStyle = 'rgba(238,221,136,0.12)';
    c.fillRect(midOf(1), py(9.0), midOf(13) - midOf(1), py(5.0) - py(9.0));
    c.strokeStyle = 'rgba(238,221,136,0.7)';
    c.strokeRect(midOf(1), py(9.0), midOf(13) - midOf(1), py(5.0) - py(9.0));
    candles();
  } else if (which === 'label') {
    candles();
    c.strokeStyle = 'rgba(238,221,136,0.9)';
    c.beginPath(); c.moveTo(midOf(1), py(5.0)); c.lineTo(area.x + area.w, py(5.0)); c.stroke();
    c.fillStyle = ink;
    c.font = `700 ${Math.round(0.2 * line)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.fillText('DT', midOf(4), py(9.0) - 0.08 * line);
    c.fillText('DT', midOf(10), py(8.9) - 0.08 * line);
  } else {
    candles();
    const y = py(9.0) - 0.14 * line;
    c.strokeStyle = 'rgba(238,221,136,0.95)';
    c.beginPath();
    c.moveTo(midOf(4), y - 0.06 * line); c.lineTo(midOf(4), y + 0.06 * line);
    c.moveTo(midOf(4), y); c.lineTo(midOf(10), y);
    c.moveTo(midOf(10), y - 0.06 * line); c.lineTo(midOf(10), y + 0.06 * line);
    c.stroke();
    c.setLineDash([10 * u, 7 * u]);
    c.beginPath(); c.moveTo(midOf(1), py(5.0)); c.lineTo(midOf(13), py(5.0)); c.stroke();
    c.setLineDash([]);
  }
}

export { DB_COLORS };
