/* The steps from the instruction's starting numbers to the proposed ones, each a named change with its reason in research/README.md. */
export const FIX = Object.freeze({
  atBreak: { m: { atBreak: false } },                       // the break candle itself is not judged again (its distance is already in Q)
  fail: { m: { fail: 0.5, F: { I: 3, E: 4 } } },            // at most 40 % of the breaks fail
  q: { q: { bodyScale: 2.6, penScale: 1.95 } },             // a usual break is × 1
  chop: { n: { chopBars: { I: 40, E: 160 } } },             // External breaks come four times as seldom
  power: { c: { powerHi: { I: 2, E: 5 }, powerLo: { I: 1, E: 3 } } }, // every External swing goes over 2 ATR
  data: { minCandles: 400, graceMs: 60_000 },
});
const merge = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, k in b ? (k in a && b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k], b[k]) : b[k]) : a[k]]));
export const all = (...list) => list.reduce(merge, {});
export const FIXED = all(...Object.values(FIX));
/** The proposed numbers. */
export { CHANGES as PICK } from './final.js';
