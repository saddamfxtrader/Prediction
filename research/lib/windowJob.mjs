import { prepare, scoreAt, START } from './structureScore.js';
import { FINAL } from './final.js';
/** Many times close together share one long preparation; the short windows are prepared anew at each. */
export function run(C, { from, to, n, part }) {
  const out = { 400: [], 500: [], 700: [], 999: [] }, MSS = { M1: 6e4, M5: 3e5, M15: 9e5 }, P = prepare(C, FINAL);
  for (let k = 0; k < n * 5; k++) {
    const t = from + Math.floor(((k + 0.37 + 0.1 * part) / (n * 5)) * (to - from) / 6e4) * 6e4, full = scoreAt(P, t).bull;
    for (const w of [400, 500, 700, 999]) { const c = Object.fromEntries(Object.entries(C).map(([id, l]) => { const e = Math.floor((t - l[0].t) / MSS[id]); return [id, l.slice(Math.max(0, e - w), e)]; })); out[w].push(Math.abs(scoreAt(prepare(c, FINAL), t).bull - full)); }
  }
  return out;
}
