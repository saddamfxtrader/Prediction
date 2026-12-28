import { doubleHistory, doubleReading } from './doubles.js';
import { tripleHistory, tripleReading } from './triples.js';
import { hsHistory, hsReading } from './headShoulders.js';
import { flagHistory, flagReading } from './flags.js';
import { pennantHistory, pennantReading } from './pennants.js';
import { triangleHistory, triangleReading } from './triangles.js';
import { engulfHistory } from './engulfing.js';
import { candleHistory } from './candlePatterns.js';

/*
 * The Pattern Engine, part 1 of 3: the classic patterns of one timeframe, of any timeframe.
 *
 * The shapes themselves are found by the app's own M5 engines (doubles, triples, headShoulders, flags, pennants, triangles, engulfing, candlePatterns), imported and not changed: every limit in them is in
 * the ATR and the candles they are given, so they read an H4 candle as they read an M5 one. What is made of them here is one common form, whatever the pattern is:
 *
 *   { code, name, kind, dir, i0, i1, born, ci, cut, trig(i), out(i), goal, edges(i), q }
 *     code   at most four letters, for a small cell (CODES); name: whole, for the wide one
 *     kind   'rev' (price turns), 'cont' (the leg goes on) or 'brk' (it leaves a place where it was closed in): what its context is judged by (./patternScore.js)
 *     dir    +1 bullish, −1 bearish, 0: closed in, no side until price leaves it (then edges(i) gives the two prices, and `ci`, `dir`, `trig`, `out` are of the side it left by)
 *     i0 i1  the first and the last candle it is made of; born: the candle at whose close it was known; ci: the one whose close confirmed it, null not yet
 *     cut    the candle at which it was given up before it was confirmed: { i, fail }: fail: price went through its end (else its time was over)
 *     trig   the price a close beyond confirms it at, for candle i (an edge may slope); out: the price a close beyond ends it at, the shape's own far end; goal: where its measured move ends, null none
 *     q      how close to the textbook it is, 0.6 (it just is one) … 1
 *
 * A candle pattern is a warning, not yet a trade: it is ready at its own close, and confirmed when a later candle closes beyond it.
 */
export const CODES = Object.freeze(['DBL', 'TPL', 'H&S', 'FLAG', 'PENN', 'TRI', 'WDG', 'PIN', 'ENG', 'STAR', 'INS', 'SQZ', 'BRK', 'FAKE', 'SWP']);
/** The candle patterns: small, and soon old. */
export const SMALL = Object.freeze(['PIN', 'ENG', 'STAR', 'INS', 'SWP']);

/** x on the way from a (0) to b (1), never outside. */
export const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
/** The quality of a shape: 0.6 for one that just is one, up to 1; parts: [weight, 0 … 1]. */
export const grade = (...parts) => 0.6 + (0.4 * parts.reduce((s, [w, x]) => s + w * Math.min(1, Math.max(0, x)), 0)) / parts.reduce((s, [w]) => s + w, 0);
const line = (i0, p0, i1, p1) => (i) => p0 + ((p1 - p0) * (i - i0)) / (i1 - i0);
const lowest = (bars, from, to, s) => { let v = Infinity; for (let i = Math.max(0, from); i <= to; i++) v = Math.min(v, s * (s > 0 ? bars[i].l : bars[i].h)); return s * v; };
/** The nearer to price of two ends, for a pattern of side s. */
const nearer = (s, a, b) => s * Math.max(s * a, s * b);

/** What the detectors say of a pattern that is over before it was confirmed. */
const cutOf = (P) => (P.ci === null && P.end !== null ? { i: P.end, fail: P.why === 'over' || P.why === 'deep' } : null);

/** A double or a triple top (s +1 in its engine) or bottom. */
function topsOf(P, code, points, i1) {
  const dir = -P.s, gap = Math.max(...points) - Math.min(...points), end = dir * Math.min(...points.map((p) => dir * p));
  return { code, name: `${code === 'DBL' ? 'DOUBLE' : 'TRIPLE'} ${dir > 0 ? 'BOTTOM' : 'TOP'}`, kind: 'rev', dir, i0: P.fi, i1, born: P.born, ci: P.ci, cut: cutOf(P), trig: () => P.np, out: () => end, goal: P.tp, q: grade([0.6, 1 - gap / P.tol], [0.4, ramp(P.h / P.a, 1, 2.5)]) };
}

function shouldersOf(P) {
  const dir = -P.s, neck = line(P.m1, P.p1, P.m2, P.p2);
  return { code: 'H&S', name: dir > 0 ? 'INVERSE H&S' : 'HEAD & SHOULDERS', kind: 'rev', dir, i0: P.fi, i1: P.bi, born: P.born, ci: P.ci, cut: cutOf(P), trig: (i) => P.np ?? neck(i), out: () => P.bp, goal: P.tp, q: grade([0.6, 1 - Math.abs(P.ap - P.bp) / P.tol], [0.4, ramp(P.h / P.a, 1.5, 3.5)]) };
}

/** A flag, or with its two lows a pennant: a pole and a pause that leans on it. */
function poleOf(P, code, bars) {
  const s = P.s, top = line(P.ti, P.tp1, P.bi, P.bp), foot = code === 'PENN' ? line(P.di, P.dp, P.ei, P.ep) : (i) => top(i) - s * P.w, half = P.tp1 - s * 0.5 * P.L, low = lowest(bars, P.ti + 1, P.ci ?? bars.length - 1, s);
  return {
    code, name: `${s > 0 ? 'BULL' : 'BEAR'} ${code === 'PENN' ? 'PENNANT' : 'FLAG'}`, kind: 'cont', dir: s, i0: P.fi, i1: P.x ?? P.bi, born: P.born, ci: P.ci, cut: cutOf(P), pole: P.ti,
    trig: (i) => P.np ?? top(i), out: (i) => (P.ci === null ? nearer(s, foot(i), half) : low), goal: P.tp, q: grade([0.5, ramp(P.L / P.a, 2.5, 5)], [0.5, 1 - (2 * s * (P.tp1 - low)) / P.L]),
  };
}

const FORMS = Object.freeze({ asc: ['TRI', 'ASC TRIANGLE'], desc: ['TRI', 'DESC TRIANGLE'], sym: ['TRI', 'TRIANGLE'], rise: ['WDG', 'RISING WEDGE'], fall: ['WDG', 'FALLING WEDGE'] });
/** A triangle or a wedge: the books' sides are not taken for granted, it has the side it breaks to. */
function wedgeOf(P) {
  const [code, name] = FORMS[P.form], edge = (E) => (i) => E.p + E.k * (Math.min(i, P.tip) - E.i), up = edge(P.up), lo = edge(P.lo);
  return { code, name, kind: 'brk', dir: P.s, i0: P.x0, i1: P.x1, born: P.born, ci: P.ci, cut: cutOf(P), edges: (i) => [up(i), lo(i)], trig: () => P.np, out: () => (P.s > 0 ? lo : up)(P.ci), goal: P.tp, q: grade([1, 0.25 + ramp(P.n, 5, 8)]) };
}

/** A pattern of one to three candles whose life is told by the closes after it. */
function candlesOf(P, code, k, name, q) {
  return { code, name, kind: 'rev', dir: P.s, i0: P.i - k + 1, i1: P.i, born: P.i, ci: undefined, cut: null, trig: () => (P.s > 0 ? P.hi : P.lo), out: () => (P.s > 0 ? P.lo : P.hi), goal: null, q };
}

function insideOf(P, bars) {
  const m = bars[P.i - 1], b = bars[P.i];
  return { code: 'INS', name: 'INSIDE BAR', kind: 'brk', dir: P.s, i0: P.i - 1, i1: P.i, born: P.i, ci: P.end, cut: null, edges: () => [P.hi, P.lo], trig: () => (P.s > 0 ? P.hi : P.lo), out: () => (P.s > 0 ? P.lo : P.hi), goal: null, q: grade([1, ramp(-(b.h - b.l) / (m.h - m.l), -0.5, -0.2)]) };
}

/** The detectors' histories of one timeframe's finished candles: worked out once at a close, and kept for the running candle's hint (hintOf). */
export const historiesOf = (bars) => ({ dbl: doubleHistory(bars, { all: true }), tpl: tripleHistory(bars, { all: true }), hs: hsHistory(bars, { all: true }), flag: flagHistory(bars, { all: true }), pen: pennantHistory(bars, { all: true }), tri: triangleHistory(bars, { all: true }), eng: engulfHistory(bars, { all: true }), cand: candleHistory(bars, { all: true }) });

/** Every classic pattern of these candles born from candle `from` on, in the common form. H: historiesOf(bars). */
export function classicShapes(bars, H, from = 0) {
  const late = (list) => list.filter((P) => (P.born ?? P.i) >= from), body = (b) => Math.abs(b.c - b.o), pens = late(H.pen.pats);
  return [
    ...late(H.dbl.pats).map((P) => topsOf(P, 'DBL', [P.ap, P.bp], P.bi)), ...late(H.tpl.pats).map((P) => topsOf(P, 'TPL', [P.p1, P.p2, P.p3], P.i3)), ...late(H.hs.pats).map(shouldersOf),
    ...late(H.flag.pats).filter((P) => !pens.some((x) => x.ti === P.ti && x.s === P.s)).map((P) => poleOf(P, 'FLAG', bars)), ...pens.map((P) => poleOf(P, 'PENN', bars)), ...late(H.tri.pats).map(wedgeOf), // (of a flag and a pennant on one pole: the pennant)
    ...late(H.eng.pats).map((P) => candlesOf(P, 'ENG', 2, `${P.s > 0 ? 'BULL' : 'BEAR'} ENGULFING`, grade([1, ramp(body(bars[P.i]) / P.a, 0.8, 1.8)]))),
    ...late(H.cand.pats).map((P) => {
      const b = bars[P.i];
      if (P.kind === 'in') return insideOf(P, bars);
      if (P.kind === 'pin') return candlesOf(P, 'PIN', 1, P.s > 0 ? 'HAMMER' : 'SHOOTING STAR', grade([1, ramp((P.s > 0 ? Math.min(b.o, b.c) - b.l : b.h - Math.max(b.o, b.c)) / (b.h - b.l), 0.6, 0.85)]));
      const x = bars[P.i - 2]; return candlesOf(P, 'STAR', 3, `${P.s > 0 ? 'MORNING' : 'EVENING'} STAR`, grade([1, ramp((P.s * (b.c - x.c)) / body(x), 0.5, 1)]));
    }),
  ];
}

const READERS = Object.freeze([['hs', 'H&S', hsReading, -1], ['tpl', 'TPL', tripleReading, -1], ['dbl', 'DBL', doubleReading, -1], ['pen', 'PENN', pennantReading, 1], ['flag', 'FLAG', flagReading, 1], ['tri', 'TRI', triangleReading, 0]]);
const NAMES = Object.freeze({ 'H&S': ['HEAD & SHOULDERS', 'INVERSE H&S'], TPL: ['TRIPLE TOP', 'TRIPLE BOTTOM'], DBL: ['DOUBLE TOP', 'DOUBLE BOTTOM'], PENN: ['BEAR PENNANT', 'BULL PENNANT'], FLAG: ['BEAR FLAG', 'BULL FLAG'] });
/** A chart pattern that is forming with the running candle ({ h, l, c }), as the detectors' own developing readings tell it: { code, name, dir }, or null. It may be gone with the next trade: only a hint, never a part of the score. */
export function hintOf(H, running) {
  for (const [key, code, read, side] of READERS) { const pat = read(H[key], running)?.pat; if (pat?.st !== 'dev') continue; const dir = side * pat.s || 0, [own, name] = NAMES[code] ? [code, NAMES[code][dir > 0 ? 1 : 0]] : FORMS[pat.form] ?? FORMS.sym; return { code: own, name, dir }; }
  return null;
}
