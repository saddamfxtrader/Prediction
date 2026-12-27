/*
 * node tools/cost.mjs : what the steps of an M5 close (src/data/smcFeed.js) cost a page, where the code runs once in five minutes and the browser has put its compiled form away meanwhile: fresh processes without the optimizer, on real candles. What the app's other
 * feeds keep anyway (histories, level, lines, pools) is given, not worked out. In a loop, with compiled code: tools/feed.mjs; in the real page: tools/live.mjs.
 */
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { candles, windowAt, YEAR } from '../lib/data.mjs'; import { quartersOf, world, withEth, smcRun, smcAt } from '../../../src/analyzers/smcConfluence.js'; import { enginesOf, shownOf } from '../../../src/data/smcFeed.js';
import { scoreHistory } from '../../../src/analyzers/structureScore.js'; import { poolsOf } from '../../../src/analyzers/liquidity.js'; import { MS } from '../../../src/analyzers/smcContext.js';
const own = process.argv[2];
if (own === undefined) {
  const quarter = [], rest = [], say = [], open = []; for (let k = 0; k < 7; k++) { const r = spawnSync(process.execPath, ['--no-opt', '--no-sparkplug', '--no-maglev', fileURLToPath(import.meta.url), String(k)], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); const x = JSON.parse(r.stdout); quarter.push(...x.quarter); rest.push(...x.rest); say.push(...x.say); open.push(x.open); }
  const tell = (name, l) => { l.sort((a, b) => a - b); console.log(`${name}: median ${l[l.length >> 1].toFixed(1)} ms, 95 % ${l[Math.floor(0.95 * l.length)].toFixed(1)}, most ${l.at(-1).toFixed(1)} (${l.length})`); }; tell("step 1, after an M15 close: what only M15 says", quarter); tell('step 2, an M5 close: the rest of the candles', rest); tell('step 3: the answer', say); tell('the answer of a page just opened, once', open);
} else {
  const T0 = Math.floor((YEAR.from + (30 + own * 45.3) * MS.D1) / MS.M5) * MS.M5, all = candles(T0 - 46 * MS.D1, T0 + MS.D1), done = new Map(), out = { quarter: [], rest: [], say: [], open: 0 }; let run = null, Q = null, was = null;
  for (let n = 0; n < 12; n++) {
    const T = T0 + n * MS.M5, L = windowAt(all, T); if (was?.at(-1).t === L.m15.at(-1).t) L.m15 = was; was = L.m15; const H = { M1: scoreHistory(L.m1, 'M1'), M5: scoreHistory(L.m5, 'M5'), M15: scoreHistory(L.m15, 'M15') }, E = enginesOf(L, { done }), pools = poolsOf(L.m15, L.m5.filter((b) => b.t >= L.m15.at(-1).t + MS.M15)); E.level(T); E.lines(T);
    let a = performance.now(); if (Q?.list !== L.m15) { Q = quartersOf(L.m15, H.M15); if (n) out.quarter.push(performance.now() - a); }
    a = performance.now(); const W = world({ ...L, eth: null, histories: H, quarters: Q, pools: (t) => (t === T ? pools : undefined), ...E }); if (n) out.rest.push(performance.now() - a);
    a = performance.now(); run = smcRun(withEth(W, L.eth), T, run); shownOf(smcAt(W, T, run)); const ms = performance.now() - a; if (n) out.say.push(ms); else out.open = ms;
  }
  console.log(JSON.stringify(out));
}
