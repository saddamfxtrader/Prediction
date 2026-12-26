/* node mockups/midline/tools/engine.mjs : the app's own engine (src/analyzers/midline.js) against the mockup's votes (lib/votes.mjs), the candles' eleven and the two of ETH, at 288 candles of the stored history. */
import { load, votesAt, LIST, M5 } from '../lib/votes.mjs'; import { ownMarks, ethMarks, voteOf } from '../../../src/analyzers/midline.js';
const D = load(), E = new Map((D.E ?? D.eth).map((k) => [k.t, k.c])), NOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 23, 21, 22], off = {}; let same = 0, all = 0;
for (let i = D.C.length, n = 0; n < 288 && i > 1000; i -= 7, n++) {
  const C = D.C.slice(i - 1000, i), T = C.at(-1).t + M5, V = votesAt(D, T, { only: NOS }), closes = C.slice(-300).map((k) => E.get(k.t)), M = { ...ownMarks(C, T), ...ethMarks(C, closes) };
  for (const no of NOS) { all++; const a = V[no]?.side ?? null, b = voteOf(no, M[no]); if ((a || 0) === (b || 0)) same++; else off[LIST[no]] = (off[LIST[no]] ?? 0) + 1; }
}
console.log(`${same} of ${all} votes the same`, off);
