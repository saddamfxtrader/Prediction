import { SURE_TREES } from './trendSureTable.js';

/*
 * How sure a side of the trend engine (src/analyzers/trend.js) is: the chance, 0 … 1, that the depth's trend really goes up and that
 * it really goes down at a finished candle, and from the two of them the second grade of a side, CONFIRMED.
 *
 * Eight measures of a depth, all from the timeframe's own finished candles; n: the closes of the depth's average (4, 13, 55):
 *   far     how far price is from its average          (÷ ATRref × √n, in ordinary noises)
 *   steep   the engine's own number v: how steep the average is
 *   place   where price is between the high and the low of the last n candles: −1 at the low, +1 at the high
 *   clean   the way made in n candles ÷ all the steps it took: ±1 is a straight line
 *   move    the way made in n candles                  (÷ ATRref × √n, in ordinary noises)
 *   wide    high − low of the last n candles           (the same)
 *   swing   the length of the swing of half the depth's size (+ up, − down; 1 = just long enough to turn)
 *   fresh   the candles since the best price of the swing of the depth's own size ÷ the depth's length (+ up, − down)
 * A table of 40 small trees (src/analyzers/trendSureTable.js) makes the chance of "up" out of them; asked with every sign turned round, that of
 * "down". One table for every timeframe and depth, learned on BTCUSDT candles of 2022, 2024 and January … November 2025. The
 * chance is honest: of the closes at which the card said 70 – 79 %, 73 – 80 % were right in each of the years measured, two of them never
 * seen before (mockups/confirmed-2/README.md).
 *
 * CONFIRMED: chance of the side − 2 × chance of the other side is SURE_ON or more; it stays until that falls under SURE_ON − SURE_GIVE.
 *
 * It says how sure the side is NOW and is no forecast: price was further on that way an hour later in less than half of the times
 * it lit up. Nothing looks ahead: a finished candle's chance is made of it and the candles before it.
 */

/** How many usual candles (ATRref) back turn a swing of each depth's size: the size whose middle swing is as long as the depth. */
export const SURE_TURN = Object.freeze({
  M1: Object.freeze({ micro: 2.83, middle: 6.85, main: 14.4 }),
  M5: Object.freeze({ micro: 2.81, middle: 6.1, main: 10.97 }),
  M15: Object.freeze({ micro: 2.76, middle: 5.54, main: 11.09 }),
});
/** The candles of a usual trend of each depth. */
export const SURE_LENGTH = Object.freeze({ micro: 7, middle: 26, main: 110 });
/** CONFIRMED from here on (chance of the side − SURE_AGAINST × that of the other one), and how far it may fall back before it ends. */
export const SURE_ON = Object.freeze({ micro: 0.75, middle: 0.75, main: 0.69 });
export const SURE_GIVE = 0.12;
export const SURE_AGAINST = 2;
/** The measures' names, in the table's order, and which of them have a side (they change sign when up and down are swapped). */
export const SURE_MEASURES = Object.freeze(['far', 'steep', 'place', 'clean', 'move', 'wide', 'swing', 'fresh']);
const SIDED = Object.freeze([1, 1, 1, 1, 1, 0, 1, 1]);

/**
 * One candle further: the swing after w (null: the first candle) at candle b ({ h, l }), the i-th; turn: how far back from its best
 * price turns it (not a number: not known yet, nothing turns). → { dir: +1 up, −1 down, 0 none yet, hi, hiAt, lo, loAt: the best
 * high and low since the last turn and the candles that made them }. Going up, lo is where it turned; going down, hi is.
 */
export function nextSwing(w, b, i, turn) {
  if (!w) return { dir: 0, hi: b.h, hiAt: i, lo: b.l, loAt: i };
  const { dir, hi, hiAt, lo, loAt } = w, high = { hi: b.h, hiAt: i }, low = { lo: b.l, loAt: i };
  if (dir >= 0 && b.h >= hi) return { ...w, ...high, ...(!dir && b.l <= lo ? low : {}) };
  if (dir <= 0 && b.l <= lo) return { ...w, ...low };
  if (dir >= 0 && hi - b.l > turn) return { dir: -1, hi, hiAt, ...low };
  if (dir <= 0 && b.h - lo > turn) return { dir: 1, lo, loAt, ...high };
  return w;
}

/**
 * The eight measures of a depth at the i-th candle of list ({ h, l, c }; i ≥ n). unit: ATRref × √n × the depth's NOISE (trend.js),
 * ema: the average at this candle, v: the engine's number, half and whole: the swings (nextSwing) of half the depth's size and of its size, turn: what
 * turns the whole one, length: SURE_LENGTH.
 */
export function measuresOf(list, i, { n, unit, ema, v, half, whole, turn, length }) {
  const { c } = list[i];
  let hi = -Infinity, lo = Infinity, steps = 0;
  for (let j = i - n + 1; j <= i; j++) {
    const b = list[j];
    if (b.h > hi) hi = b.h;
    if (b.l < lo) lo = b.l;
    steps += Math.abs(b.c - list[j - 1].c);
  }
  const way = c - list[i - n].c, wide = hi - lo;
  return [
    (c - ema) / unit, v, wide > 0 ? (2 * c - hi - lo) / wide : 0, steps > 0 ? way / steps : 0, way / unit, wide / unit,
    (half.dir * (half.hi - half.lo)) / (turn / 2), (whole.dir * (i - (whole.dir > 0 ? whole.hiAt : whole.loAt))) / length,
  ];
}

/** The trees laid out in rows of numbers, a place for every knot: its measure (−1: an end), its limit (an end: what it adds), where to go on for ≤ limit and above it. */
const { of, at, under, over, starts } = (() => {
  const k = { of: [], at: [], under: [], over: [] };
  const put = (q) => {
    const i = k.of.length, end = typeof q === 'number';
    k.of.push(end ? -1 : q[0]); k.at.push(end ? q : q[1]); k.under.push(0); k.over.push(0);
    if (!end) { k.under[i] = put(q[2]); k.over[i] = put(q[3]); }
    return i;
  };
  const starts = Int32Array.from(SURE_TREES.map(put));
  return { of: Int32Array.from(k.of), at: Float64Array.from(k.at), under: Int32Array.from(k.under), over: Int32Array.from(k.over), starts };
})();
const asked = new Float64Array(SIDED.length);
/** The chance of "up" of the measures x; turn −1: with every sign turned round, that of "down". */
function chance(x, turn) {
  for (let j = 0; j < asked.length; j++) asked[j] = SIDED[j] ? turn * x[j] : x[j];
  let sum = 0;
  for (let k = 0; k < starts.length; k++) {
    let q = starts[k];
    while (of[q] >= 0) q = asked[of[q]] <= at[q] ? under[q] : over[q];
    sum += at[q];
  }
  return 1 / (1 + Math.exp(-sum));
}
/** The chances of the measures x: { up, down }, each 0 … 1 (what is left: sideways). */
export const chancesOf = (x) => ({ up: chance(x, 1), down: chance(x, -1) });

/** The side (+1, −1, 0) that is sure enough after `was`, the one before it. */
export function sureSide(was, { up, down }, d) {
  const score = (side) => (side > 0 ? up - SURE_AGAINST * down : down - SURE_AGAINST * up);
  if (was && score(was) >= SURE_ON[d] - SURE_GIVE) return was;
  return score(1) >= SURE_ON[d] ? 1 : score(-1) >= SURE_ON[d] ? -1 : 0;
}

/** A chance as it is said: whole percents, 1 – 99. */
export const percent = (p) => Math.min(99, Math.max(1, Math.round(100 * p)));
