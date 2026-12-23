/* One rule = its limits and points; the score of a row, and the entries. The names are those of data/plan.json and README. */
import { entries } from './lab.js';

export const RULE = { depth: 0.5, bars: 1, body: 0.1, deep: 4, long: 24, impulse: [1.25, 1.5, 1.75, 2], m15: [65, 70], kept: [70, 75], reset: [45, 38], back: 0.5, extreme: 48, points: { impulse: 1, m15: 2, kept: 1, reset: 2, back: 2, extreme: 2 }, limit: 8, by: 'min7' };
const steps = (v, l, up = true) => { let n = 0; for (const x of l) if (up ? v >= x : v <= x) n++; return n; };
/** The points of row i of table T, part by part. */
export function pointsOf(T, i, R = RULE) {
  const p = R.points, z = R.by === 'min7' ? steps(T.min7[i], R.reset, false) : R.by === 'g7' ? steps(T.g7[i], R.reset, false) : T.s7up[i] ? steps(T.s7[i], R.reset, false) : 0;
  return { impulse: p.impulse * steps(T.imp[i], R.impulse), m15: p.m15 * steps(T.h14[i], R.m15), kept: p.kept * steps(T.r14[i], R.kept), reset: p.reset * z, back: p.back * (T.back[i] > R.back), extreme: p.extreme * (T.best[i] < R.extreme) };
}
export const scoreOf = (T, i, R = RULE) => { const p = pointsOf(T, i, R); return p.impulse + p.m15 + p.kept + p.reset + p.back + p.extreme; };
export const fires = (T, R = RULE) => (i) => T.depth[i] >= R.depth && T.bars[i] >= R.bars && T.body[i] >= R.body && scoreOf(T, i, R) >= R.limit;
export const signals = (T, R = RULE, gate = 'strict') => entries(T, fires(T, R), gate);
