import { M5, T0, flip, next, pennant, tailed, triangle, triple } from './patternScenes.js';

/*
 * The made-up candles of the Pattern Engine's tests (tests/patternScore.test.js, patternScoreCard.test.js): 60 quiet candles around 1000, each exactly 20 high (an ATR of 20) and of the usual volume, then the pattern, its points at
 * prices known by hand. All of them are the bullish or the bearish side as named; the other side is their mirror (flip).
 */
export { M5, T0, flip, next };
export const LEAD = 60;
/** Candles by [open, high, low, close] after `before`. */
export const and = (before, list) => { const C = [...before]; for (const [o, h, l, c] of list) C.push({ t: C.length ? C.at(-1).t + M5 : T0, o, h, l, c }); return C; };
/** A candle of 20 whose middle is x, on the way up or down. */
const mid = (x, up) => (up ? [x - 3, x + 10, x - 10, x + 3] : [x + 3, x + 10, x - 10, x - 3]);
export const quiet = (n = LEAD, at = 1000) => and([], Array.from({ length: n }, (_, i) => mid(at, i % 2 === 0)));
/** On from C through the middles x: [how many candles, to which middle], … */
export const through = (C, ...legs) => { let x = (C.at(-1).h + C.at(-1).l) / 2; const list = []; for (const [n, to] of legs) { const from = x; for (let k = 1; k <= n; k++) { x = from + ((to - from) * k) / n; list.push(mid(x, to >= from)); } } return and(C, list); };
/** The same candles later in time, with as many quiet ones before them as make it `n` whole: a scene of tests/patternScenes.js is long enough then. */
const led = (C, n = 40) => { const first = quiet(n); return [...first, ...C].map((b, i) => ({ ...b, t: T0 + i * M5 })); };
/** The same with volumes: 10 a candle; those of `loud` (index, or from the end: −1 the last) as given. */
export const heard = (C, loud = {}) => C.map((b, i) => ({ ...b, v: loud[i] ?? loud[i - C.length] ?? 10 }));

const fall = () => through(quiet(), [6, 940]); // six candles down, 3 ATR
export const SCENES = Object.freeze({
  /** Tops at 1050 (index 67, 79), the trough's low 990 between them: the neckline. */
  double: (tail = []) => tailed(through(quiet(), [8, 1040], [6, 1000], [6, 1040]), tail),
  /** Shoulders at 1050 (65, 83), the head at 1090 (74), the neckline 990. */
  shoulders: (tail = [], right = 1040) => tailed(through(quiet(), [6, 1040], [4, 1000], [5, 1080], [5, 1000], [4, right]), tail),
  /** A bull flag: the pole from 990 to 1110 (64), the second high 1100 (69); the upper edge falls 2 a candle, the lower one is 38 under it. */
  flag: (tail = [], pole = [1020, 1040, 1060, 1080, 1100]) => tailed(and(quiet(), [...pole, 1092, 1082, 1076, 1084, 1090, 1080, 1072].map((x, i, m) => mid(x, i === 0 || x >= m[i - 1]))), tail),
  triple: (tail = [], tops) => tailed(led(triple(1000, tops)), tail),
  pennant: (tail = []) => tailed(led(pennant()), tail),
  triangle: (form, tail = []) => tailed(led(triangle(form)), tail),
  /** After a fall to 930: a small body at the top of a long lower wick. */
  hammer: (fix = {}, before = fall()) => { const C = and(before, [[937, 941, 907, 939]]); Object.assign(C.at(-1), fix); return C; },
  /** After the fall: a red candle, and a green one over the whole of it. */
  engulf: (fix = {}, before = fall()) => { const C = and(before, [[937, 940, 921, 924], [923, 951, 920, 948]]); Object.assign(C.at(-1), fix); return C; },
  /** After the fall: a big red candle, a small one, a big green one back into the first. */
  star: (fix = {}, before = fall()) => { const C = and(before, [[937, 939, 913, 915], [915, 920, 907, 917], [917, 936, 915, 934]]); Object.assign(C.at(-1), fix); return C; },
  /** A big candle, 1035 high and 995 low, and a small one inside it. */
  inside: (fix = {}) => { const C = and(quiet(), [[1000, 1035, 995, 1033], [1030, 1032, 1022, 1025]]); Object.assign(C.at(-1), fix); return C; },
  /** Eight candles of 8 between 1000 and 1010. */
  squeeze: (n = 8, r = 4) => and(quiet(), Array.from({ length: n }, (_, i) => (i % 2 ? [1003, 1004 + r, 1004 - r, 1005] : [1007, 1006 + r, 1006 - r, 1005]))),
  /** Up to 1060, and then the same candle as the hammer: nothing has fallen. */
  hanging: () => and(through(quiet(), [6, 1060]), [[1067, 1071, 1037, 1069]]),
  /** Two swing highs at 1040 (64, 74) and price under them again. */
  level: () => through(quiet(), [5, 1030], [5, 1000], [5, 1029], [5, 1000]),
  /** A swing low at 960 (64), and nine candles over it. */
  low: () => through(quiet(), [5, 970], [6, 1000], [4, 985]),
});
