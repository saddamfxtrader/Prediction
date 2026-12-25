import { trendHistory } from './trend.js';
import { trendBias } from './trendBias.js';
import { fiveMeasures, FIVE_NEEDS } from './fiveMeasures.js';
import { FIVE_MODEL } from './fiveModel.js';

/*
 * UP or DOWN for the next five minutes: read once a minute, when an M1 candle closes, from finished candles alone. Pure and stateless.
 * What was learned (src/analyzers/fiveModel.js, 300 small trees) puts the measures of src/analyzers/fiveMeasures.js together into one number:
 * over 0 it leans up, under 0 down, and the same market turned upside down gives exactly the same number with the other sign. A minute is called only when
 * the number is far enough from 0, about 70 minutes of a day's 1440. How it was learned and measured, and what is weak in it: research/five/README.md.
 * The trend goes first: nothing against M15's Main or against the trend card. Three grades:
 *   2 STRONG   with the trend, and a number that high comes about 20 times a day
 *   1          with the trend: M15's Main has this side; with Main flat, H1's EMA 9 is on this side of its EMA 21
 *   0          no clear trend: Main is flat and H1 leans the other way. Not a call to trade with the trend; it is shown as that
 */
export const FIVE = Object.freeze({ bar: 0.1184, strong: 0.1689, quiet: 5 });
const M1 = 60_000, M5 = 300_000, M15 = 900_000;

/** The trees as arrays, read once out of their text: at a split its measure, cut and other side (the near side follows it), at a leaf −1 and its number. */
let grown = null;
function trees() {
  if (grown) return grown;
  const s = atob(FIVE_MODEL.trees), n = s.length, measure = new Int16Array(n), cut = new Float64Array(n), other = new Int32Array(n), roots = [], byte = (i) => s.charCodeAt(i);
  let at = 0, k = 0;
  const read = () => {
    const me = k++, m = byte(at) - 1;
    measure[me] = m;
    if (m < 0) { cut[me] = (((byte(at + 1) << 8) | byte(at + 2)) << 16 >> 16) * FIVE_MODEL.unit; at += 3; return; }
    cut[me] = FIVE_MODEL.cuts[m][1][byte(at + 1)];
    at += 2;
    read();
    other[me] = k;
    read();
  };
  while (at < n) { roots.push(k); read(); }
  return (grown = { roots, measure, cut, other, place: new Map(FIVE_MODEL.cuts.map(([name], i) => [name, i])) });
}
function sum(x) {
  const { roots, measure, cut, other } = trees();
  let total = 0;
  for (const root of roots) {
    let i = root;
    while (measure[i] >= 0) i = x[measure[i]] <= cut[i] ? i + 1 : other[i];
    total += cut[i];
  }
  return total;
}

/** The candles of `ms` up to the one that closed at T, without a gap: the newest whole stretch, or null when it is too short. */
function upTo(list, ms, T, need) {
  let end = Array.isArray(list) ? list.length : 0;
  while (end && list[end - 1].t + ms > T) end--;
  if (!end || list[end - 1].t !== Math.floor(T / ms) * ms - ms) return null;
  let from = end - 1;
  while (from > 0 && list[from - 1].t === list[from].t - ms) from--;
  return end - from >= need ? list.slice(from, end) : null;
}

/** The numbers at the last `count` closes up to T, the newest first, and H1's side at each: [{ T, score, hour }], or null: not enough whole candles. */
export function fiveScores(m1, m15, T, count = 1) {
  const a = upTo(m1, M1, T, FIVE_NEEDS.M1), q = upTo(m15, M15, T, FIVE_NEEDS.M15);
  if (!a || !q) return null;
  const { place } = trees(), size = place.size, rows = Array.from({ length: count }, () => new Float32Array(size)), turned = new Uint8Array(size), hour = new Array(count).fill(0);
  fiveMeasures(a, q, (name, signed, values) => {
    if (name === 'H1 ema 9-21') for (let j = 0; j < count; j++) hour[j] = Math.sign(values[a.length - 1 - j]);
    const p = place.get(name);
    if (p === undefined) return;
    turned[p] = signed ? 1 : 0;
    for (let j = 0; j < count; j++) rows[j][p] = values[a.length - 1 - j];
  });
  return rows.map((x, j) => ({ T: T - j * M1, score: (sum(x) - sum(x.map((v, p) => (turned[p] ? -v : v)))) / 2, hour: hour[j] }));
}

/**
 * What the minute that opens at T says, from the candles finished by then (m1, m15, m5: { t, o, h, l, c, v, bv }, oldest first):
 * { t: T, side: +1 up / −1 down, grade: 2, 1 or 0, fresh }, or null: nothing to say, or the candles are not there yet.
 * fresh: with the trend, and none of the five minutes before said the same side with this grade or a higher one.
 */
export function fiveReading(m1, m15, m5, T) {
  const list = fiveScores(m1, m15, T, 1 + FIVE.quiet), newest = m5?.at?.(-1);
  if (!list || !newest || newest.t < Math.floor(T / M5) * M5 - M5) return null;
  if (!(Math.abs(list[0].score) >= FIVE.bar)) return null;
  const high = trendHistory(m15, 'M15')?.rows, five = trendHistory(m5, 'M5')?.rows;
  if (!high?.length || !five?.length) return null;
  const row = (rows, ms, at) => { const t = Math.floor(at / ms) * ms - ms; return rows.findLast((r) => r.t === t); };
  const says = ({ T: at, score, hour }) => {
    const side = Math.sign(score), size = Math.abs(score), up = row(high, M15, at), low = row(five, M5, at);
    if (!(size >= FIVE.bar) || !up || !low) return null;
    const main = up.main.side * side;
    if (main < 0 || trendBias({ M5: low, M15: up }).side === -side) return null;
    return { side, grade: main > 0 || hour === side ? (size >= FIVE.strong ? 2 : 1) : 0 };
  };
  const now = says(list[0]);
  if (!now) return null;
  const again = (x) => x && x.side === now.side && x.grade >= now.grade;
  return { t: T, ...now, fresh: now.grade > 0 && !list.slice(1).some((x) => again(says(x))) };
}
