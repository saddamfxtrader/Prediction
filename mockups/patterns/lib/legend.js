/*
 * The legend's small pictures, each drawn by the app's own drawing code (src/ui/patternDraw.js:
 * patternBack / patternFront; src/ui/engulfDraw.js: engulfBack) on a few made-up candles, at the
 * floating window's scale (a line of 79 px, as the 16:9 picture's). Only the legend's candles are
 * made up: every pattern in the README's real pictures comes from the engines on real candles.
 */
import { patternBack, patternFront } from '../../../src/ui/patternDraw.js';
import { engulfBack } from '../../../src/ui/engulfDraw.js';

const BG = '#05070b', BULL = '#22c58b', BEAR = '#ff5367';

/** Candles from closes (prices 0 … 10): each opens at the last close, small wicks; `fix` sets a candle's high / low. */
function fromCloses(closes, o0, fix = {}) {
  const out = [];
  let o = o0;
  closes.forEach((c, i) => {
    const b = { t: i, o, h: Math.max(o, c) + 0.14, l: Math.min(o, c) - 0.14, c, ...fix[i] };
    out.push(b);
    o = c;
  });
  return out;
}
const mirror = (list) => list.map((b) => ({ t: b.t, o: 10 - b.o, h: 10 - b.l, l: 10 - b.h, c: 10 - b.c }));

// ---- head & shoulders top: foot 1, left shoulder 4 (8.2), trough 6 (5.4), head 9 (9.6), trough 12 (5.4), right shoulder 15 (8.2)
const HS_BASE = [4.0, 5.0, 6.2, 7.2, 7.8, 7.0, 5.9, 6.8, 8.0, 9.0, 7.8, 6.7, 5.9, 6.8, 7.6, 7.9, 7.0, 6.2];
const HS_FIX = { 1: { l: 5.3 }, 4: { h: 8.2 }, 6: { l: 5.4 }, 9: { h: 9.6 }, 12: { l: 5.4 }, 15: { h: 8.2 } };
const HS = {
  dev: { closes: HS_BASE.slice(0, 15), run: { c: 7.9, h: 8.15 }, st: 'dev' },
  armed: { tail: [], run: { c: 6.0 }, st: 'armed' },
  confirmed: { tail: [5.0, 4.6, 4.2], run: { c: 4.0 }, st: 'confirmed', ci: 18 },
  done: { tail: [5.0, 4.4, 3.4, 2.4, 1.9], fix: { 22: { l: 1.35 } }, st: 'done', why: 'hit', ci: 18, end: 22 },
  failed: { tail: [5.0, 5.3, 6.2], run: { c: 6.4 }, st: 'failed', why: 'back', ci: 18, end: 20 },
  void: { tail: [7.6, 8.6], st: 'void', why: 'over', end: 19 },
  break: { tail: [], run: { c: 5.0 }, st: 'armed', live: 'break' },
  back: { tail: [5.0, 4.7], run: { c: 5.8 }, st: 'confirmed', ci: 18, live: 'back' },
  over: { tail: [], run: { c: 8.5 }, st: 'armed', live: 'over' },
  hit: { tail: [5.0, 4.2, 3.2, 2.2], run: { c: 1.8, l: 1.35 }, st: 'confirmed', ci: 18, live: 'hit' },
};

// ---- bull flag: foot 2 (2.8), pole top 6 (6.2), second high 10 (5.6); the upper edge falls 0.15 a candle, the channel 1.3 wide
const FL_BASE = [
  [3.8, 3.9, 3.4, 3.6], [3.6, 3.7, 3.1, 3.3], [3.3, 3.4, 2.8, 3.2], [3.2, 4.1, 3.1, 4.0], [4.0, 4.9, 3.9, 4.8], [4.8, 5.6, 4.7, 5.5],
  [5.5, 6.2, 5.4, 5.9], [5.9, 6.0, 5.3, 5.4], [5.4, 5.5, 4.75, 4.9], [4.9, 5.3, 4.8, 5.2], [5.2, 5.6, 5.1, 5.4], [5.4, 5.45, 4.9, 5.0], [5.0, 5.1, 4.6, 4.8],
].map(([o, h, l, c], t) => ({ t, o, h, l, c }));
const FL = {
  dev: { upto: 10, run: { c: 5.4, h: 5.6, l: 5.15 }, st: 'dev' },
  armed: { tail: [], run: { c: 4.9 }, st: 'armed' },
  confirmed: { tail: [5.2, 5.9, 6.3], run: { c: 6.5 }, st: 'confirmed', ci: 14 },
  done: { tail: [5.2, 5.9, 6.6, 7.4, 8.2], fix: { 17: { h: 8.5 } }, st: 'done', why: 'hit', ci: 14, end: 17 },
  failed: { tail: [5.2, 5.9, 5.0, 4.3], st: 'failed', why: 'back', ci: 14, end: 16 },
  void: { tail: [4.6, 3.6], st: 'void', why: 'deep', end: 14 },
  break: { tail: [], run: { c: 5.35 }, st: 'armed', live: 'break' },
  back: { tail: [5.2, 5.9, 5.4], run: { c: 4.6 }, st: 'confirmed', ci: 14, live: 'back' },
  deep: { tail: [], run: { c: 3.7 }, st: 'armed', live: 'deep' },
  hit: { tail: [5.2, 5.9, 6.8, 7.6], run: { c: 8.3, h: 8.5 }, st: 'confirmed', ci: 14, live: 'hit' },
};

/** A legend's candles and the reading the engine would give for them (a top / bull flag; bottom: mirrored). */
function sceneOf(pattern, kind, bottom) {
  let list, K;
  if (pattern === 'hs') {
    K = HS[kind];
    const closes = K.closes ?? [...HS_BASE, ...K.tail];
    list = fromCloses(closes, 3.6, { ...HS_FIX, ...K.fix });
  } else {
    K = FL[kind];
    const base = FL_BASE.slice(0, (K.upto ?? 12) + (K.upto ? 0 : 1));
    list = [...base.map((b) => ({ ...b })), ...fromCloses(K.tail ?? [], base.at(-1).c, Object.fromEntries(Object.entries(K.fix ?? {}).map(([i, f]) => [i - base.length, f])))];
    list.forEach((b, t) => { b.t = t; });
  }
  const running = !!K.run;
  if (running) {
    const p = list.at(-1), r = K.run;
    list.push({ t: list.length, o: p.c, h: r.h ?? Math.max(p.c, r.c) + 0.12, l: r.l ?? Math.min(p.c, r.c) - 0.12, c: r.c });
  }
  if (bottom) list = mirror(list);
  const last = list.length - 1 - (running ? 1 : 0), back = (i) => (i == null ? null : last - i), m = (p) => (bottom ? 10 - p : p), s = bottom ? -1 : 1;
  let pat;
  if (pattern === 'hs') {
    const dev = K.st === 'dev';
    pat = { kind: 'hs', id: kind, s, st: K.st, why: K.why ?? null, f: back(1), ls: back(4), t1: back(6), hd: back(9), t2: back(12), rs: dev ? -1 : back(15),
      ci: back(K.ci), end: back(K.end), lsp: m(8.2), t1p: m(5.4), hdp: m(9.6), t2p: m(5.4), rsp: m(dev ? 8.15 : 8.2),
      np: K.ci != null ? m(5.4) : null, tp: K.ci != null ? m(1.4) : null, live: K.live ?? null };
  } else {
    const up = (i) => 6.2 - 0.15 * (i - 6), dev = K.st === 'dev';
    pat = { kind: 'flag', id: kind, s, st: K.st, why: K.why ?? null, f: back(2), p1: back(6), p2: dev ? -1 : back(10), ci: back(K.ci), end: back(K.end),
      fp: m(2.8), p1p: m(6.2), p2p: m(5.6), w: 1.3, np: K.ci != null ? m(up(K.ci)) : null, tp: K.ci != null ? m(up(K.ci) + 3.4) : null, live: K.live ?? null };
  }
  return { list, running, reading: { t: list[last].t, a: 1, pat } };
}

/** An engulfing's candles: a fall, the candle it engulfs (8), the engulfing one (9), then a few more (failed: a close under their low). */
function engulfScene(kind, bottom) {
  const closes = [7.6, 7.2, 7.4, 6.6, 6.0, 6.2, 5.3, 4.8, 4.0, 5.4];
  const tail = kind === 'failed' ? [5.0, 4.3, 3.4, 3.6] : [5.6, 5.3, 5.9];
  let list = fromCloses([...closes, ...tail], 7.8, { 8: { o: 4.8, l: 3.7 }, 9: { o: 3.95, h: 5.55 } });
  list[9].o = 3.95;
  if (bottom) list = mirror(list);
  const last = list.length - 1, s = bottom ? -1 : 1;
  const hi = Math.max(list[8].h, list[9].h), lo = Math.min(list[8].l, list[9].l);
  const end = kind === 'failed' ? last - 12 : null; // the close at index 12 (3.4) under the low 3.7
  return { list, running: false, reading: { t: list[last].t, a: 1, pat: { id: kind, s, st: kind === 'failed' ? 'failed' : 'fresh', at: last - 9, end, hi, lo } } };
}

/**
 * Draws one legend picture on a canvas (its size in px): candles, then the real pattern drawing.
 * pattern: 'hs' | 'flag' | 'eg'; kind: a state or a running candle's mark; bottom: the mirror
 * (inverse head & shoulders, bear flag, bearish engulfing).
 */
export function drawLegend(canvas, pattern, kind, { bottom = false, beat = true, line = 79 } = {}) {
  const W = canvas.width, Hh = canvas.height, c = canvas.getContext('2d');
  const { list, running, reading } = pattern === 'eg' ? engulfScene(kind, bottom) : sceneOf(pattern, kind, bottom);
  const n = pattern === 'hs' ? 25 : pattern === 'flag' ? 20 : 15, slot = (W - 12) / n;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = BG;
  c.fillRect(0, 0, W, Hh);
  const area = { x: 6, y: 6, w: W - 12, h: Hh - 12 }, right = area.x + area.w;
  const midOf = (i) => area.x + (i + 0.5) * slot;
  const [hi, lo] = { hs: [10.2, 0.8], flag: [9.0, 1.0], eg: [8.4, 3.0] }[pattern];
  const [top, bot] = bottom ? [10 - lo, 10 - hi] : [hi, lo];
  const py = (p) => area.y + ((top - p) / (top - bot)) * area.h;
  const G = { list, running, midOf, py, area, right, slot, line, left: beat ? 0 : 1 };
  if (pattern === 'eg') engulfBack(c, reading, G);
  else patternBack(c, reading, G);
  const body = slot * 0.62;
  for (const [i, b] of list.entries()) {
    c.fillStyle = b.c >= b.o ? BULL : BEAR;
    c.fillRect(midOf(i) - Math.max(1, body / 9), py(b.h), Math.max(2, body / 4.5), py(b.l) - py(b.h));
    c.fillRect(midOf(i) - body / 2, py(Math.max(b.o, b.c)), body, Math.max(1, Math.abs(py(b.o) - py(b.c))));
  }
  if (pattern !== 'eg') patternFront(c, reading, G);
}
