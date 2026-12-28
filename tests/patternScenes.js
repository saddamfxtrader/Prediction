import { readFileSync } from 'node:fs';

/*
 * The made-up M5 candles of the tests of the triangles and wedges, the pennants and the triple tops (tests/triangles.test.js, pennants.test.js, triples.test.js,
 * patternPip.test.js): 30 flat candles at `at` (an ATR of exactly 20), then the pattern, its points at prices known by hand. A tail of closes goes on from there.
 */
export const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);
/** A candle of half-height r whose middle is x. */
const bar = (i, x, up, r = 10) => ({ t: T0 + i * M5, o: up ? x - 3 : x + 3, h: x + r, l: x - r, c: up ? x + 3 : x - 3 });
/** The next candle after C: from its last close to c, wicks of w. */
export function next(C, c, w = 5) {
  const p = C.at(-1);
  C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + w, l: Math.min(p.c, c) - w, c });
  return C;
}
export const flip = (C, at = 2000) => C.map((b) => ({ t: b.t, o: at - b.o, h: at - b.l, l: at - b.h, c: at - b.c }));
/** Candles through the points [index, middle, half-height], straight from one to the next. */
function through(points) {
  const C = [];
  for (let q = 1; q < points.length; q++) {
    const [i0, x0, r0] = points[q - 1], [i1, x1, r1] = points[q];
    for (let i = q === 1 ? i0 : i0 + 1; i <= i1; i++) { const x = x0 + ((x1 - x0) * (i - i0)) / (i1 - i0); C.push(bar(i, x, x1 > x0 || (x1 === x0 && i % 2 === 0), i === i1 ? r1 : r0)); }
  }
  return C;
}
const FLAT = [[0, 0, 10], [29, 0, 10]];

/** How fast the edges of each form move, points a candle: [upper, lower]. */
export const FORMS = Object.freeze({ asc: [0, 2.2], desc: [-2.2, 0], sym: [-1.5, 1], rise: [1, 3], fall: [-3, -1] });
/** Where the triangle's five touches are: high, low, high, low, high; it is born two candles after the last. */
export const TRI = Object.freeze({ touches: [34, 40, 46, 52, 57], born: 59, x0: 34 });
export const triUp = (form, i, at = 1000) => at + 90 + FORMS[form][0] * (i - 34), triLo = (form, i, at = 1000) => at + FORMS[form][1] * (i - 40);
/** The triangle or wedge of a form: its upper edge from the high at + 90 (34), its lower one from the low at (40). */
export function triangle(form = 'sym', at = 1000) {
  const hi = (i) => [i, triUp(form, i, at) - 10, 10], lo = (i) => [i, triLo(form, i, at) + 10, 10], end = hi(57)[1];
  return through([...FLAT.map(([i, x, r]) => [i, at + x, r]), hi(34), lo(40), hi(46), lo(52), hi(57), [59, end - 0.4 * (triUp(form, 59, at) - triLo(form, 59, at) - 20), 6]]);
}

/** Where the bull pennant's points are: the pole's foot and top, the lowest low, the second high, the second low; it is born two candles after the last. */
export const PEN = Object.freeze({ foot: 29, top: 34, low: 38, high: 42, end: 46, born: 48 });
export const penUp = (i, at = 1000) => at + 110 - 2 * (i - 34), penLo = (i, at = 1000) => at + 60 + (i - 38);
/** The bull pennant: a pole from the low at − 10 (29) to the high at + 110 (34), then a small triangle: lows at + 60 (38) and at + 68 (46), a high at + 94 (42). */
export const pennant = (at = 1000) => through([[0, at, 10], [29, at, 10], [34, at + 100, 10], [38, at + 64, 4], [42, at + 90, 4], [46, at + 72, 4], [48, at + 77, 4]]);

/** Where the triple top's points are: three tops at + 80 and the two troughs at + 10; it is born two candles after the last top. */
export const TPL = Object.freeze({ tops: [36, 48, 60], troughs: [42, 54], born: 62, top: 80, neck: 10 });
export const triple = (at = 1000, tops = [80, 80, 80], troughs = [10, 10]) => through([...FLAT.map(([i, x, r]) => [i, at + x, r]), [36, at + tops[0] - 10, 10], [42, at + troughs[0] + 10, 10], [48, at + tops[1] - 10, 10], [54, at + troughs[1] + 10, 10], [60, at + tops[2] - 10, 10], [62, at + 54, 10]]);

/** C with a tail: closes, or (i) => the close of candle i for `many` candles. */
export function tailed(C, closes, many = 0) {
  if (typeof closes === 'function') for (let k = 0; k < many; k++) next(C, closes(C.length), 2); else for (const c of closes) next(C, c);
  return C;
}
export const allFinite = (x) => { JSON.stringify(x, (k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${k}: ${v}`); return v; }); return true; };
/** A pattern of a long run as it stood after candle `last`. */
export const asOf = (f, last) => {
  const ended = f.end != null && f.end <= last, broke = f.ci != null && f.ci <= last;
  return { st: ended ? f.st : broke ? 'confirmed' : 'armed', why: ended ? f.why : null, ci: broke ? f.ci : null, end: ended ? f.end : null };
};
/** A random walk of n candles. */
export function walk(n, seed = 5) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648), out = [];
  for (let i = 0, p = 100_000, drift = 0; i < n; i++) {
    if (i % 12 === 0) drift = (rnd() - 0.5) * 60;
    const o = p;
    p += drift + (rnd() - 0.5) * 80;
    out.push({ t: T0 + i * M5, o, h: Math.max(o, p) + rnd() * 30, l: Math.min(o, p) - rnd() * 30, c: p });
  }
  return out;
}
/** Real BTCUSDT M5 candles (Binance's public archive, saved in mockups/doubles/data: the app never downloads them). */
export const REAL = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
