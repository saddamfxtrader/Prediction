/* node tools/cost.mjs : what one M5 close and one M1 close would cost the page, with the histories the app keeps anyway (scoreFeed) given and its level and lines read, not computed. */
import { candles, windowAt, engines, YEAR } from '../lib/data.mjs';
import { world, smcAt, simulate, judge } from '../lib/smcConfluence.mjs';
import { scoreHistory } from '../../../src/analyzers/structureScore.js';
import { MS, displacementAt, gapsOf, breaksOf } from '../lib/smcContext.mjs';
const all = candles(YEAR.to - 60 * MS.D1, YEAR.to), at5 = [], at1 = [], lv = [], q = (l, p) => l.sort((a, b) => a - b)[Math.floor(p * (l.length - 1))].toFixed(1);
for (let k = 0; k < 160; k++) {
  const T = YEAR.to - 40 * MS.D1 + k * 71 * MS.M5, L = windowAt(all, T), E = engines(L), kept = new Map(), level = (t) => { if (!kept.has(t)) { const a = performance.now(); kept.set(t, E.level(t)); lv.push(performance.now() - a); } return kept.get(t); }, histories = { M1: scoreHistory(L.m1, 'M1'), M5: scoreHistory(L.m5, 'M5'), M15: scoreHistory(L.m15, 'M15') };
  smcAt(world({ ...L, histories, ...E, level }), T); // (the level of the closes before is kept by then, as it would be in the app)
  let a = performance.now(); const W = world({ ...L, histories, ...E, level }); smcAt(W, T); if (k > 9) at5.push(performance.now() - a);
  // an M1 close in a zone, as the feed would do it: M1's own breaks again, and only M1's part of the judgement
  const n = W.X.M5.n - 1, S = simulate(W, n - 60, n, { minutes: false }).live.find((x) => x.J); if (S) for (let m = 1; m < 5; m++) { const N = windowAt(all, T + m * MS.M1).m1, H1 = scoreHistory(N, 'M1'); a = performance.now(); const X = H1.X, d = Array.from({ length: X.n }, (_, i) => (i ? displacementAt(X, i) : null)), V = { ...W, X: { ...W.X, M1: X }, breaks: { ...W.breaks, M1: { I: breaksOf(H1, 'I', d, gapsOf(X, d)) } } }; judge(V, T, S, { Tm: T + m * MS.M1, base: S.J }); at1.push(performance.now() - a); }
}
console.log(`one M5 close: median ${q(at5, 0.5)} ms, 95 % under ${q(at5, 0.95)} ms`); console.log(`one M1 close with a setup in its zone (${at1.length} of them): median ${q(at1, 0.5)} ms, 95 % under ${q(at1, 0.95)} ms`); console.log(`the app's level at one older close (only after a reload, once each): median ${q(lv, 0.5)} ms, ${(lv.length / 160).toFixed(1)} of them a reload`);
