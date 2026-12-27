/*
 * node tools/cost.mjs : what an M5 close costs a page, where the code runs once in five minutes and the browser has put its compiled form away meanwhile: fresh processes without the optimizer, on real candles. What the app's other
 * feeds keep anyway (histories, level, lines, pools) is given, not worked out. In a loop, with compiled code: tools/feed.mjs; in the real page: tools/live.mjs.
 */
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { candles, windowAt, YEAR } from '../lib/data.mjs'; import { quartersOf, minutesOf, world, smcRun, smcAt } from '../../../src/analyzers/smcConfluence.js'; import { enginesOf, shownOf } from '../../../src/data/smcFeed.js';
import { scoreHistory } from '../../../src/analyzers/structureScore.js'; import { poolsOf } from '../../../src/analyzers/liquidity.js'; import { MS } from '../../../src/analyzers/smcContext.js';
const own = process.argv[2];
if (own === undefined) {
  const five = [], quarter = [], open = []; for (let k = 0; k < 7; k++) { const r = spawnSync(process.execPath, ['--no-opt', '--no-sparkplug', '--no-maglev', fileURLToPath(import.meta.url), String(k)], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); const x = JSON.parse(r.stdout); five.push(...x.five); quarter.push(...x.quarter); open.push(x.open); }
  const say = (name, l) => { l.sort((a, b) => a - b); console.log(`${name}: median ${l[l.length >> 1].toFixed(1)} ms, most ${l.at(-1).toFixed(1)} (${l.length})`); }; say('an M5 close', five); say("an M15 close's own part, a call before", quarter); say('a page opened, once', open);
} else {
  const T0 = Math.floor((YEAR.from + (30 + own * 45.3) * MS.D1) / MS.M5) * MS.M5, all = candles(T0 - 46 * MS.D1, T0 + MS.D1), done = new Map(), out = { five: [], quarter: [], open: 0 }; let run = null, Q = null, was = null;
  for (let n = 0; n < 12; n++) {
    const T = T0 + n * MS.M5, L = windowAt(all, T); if (was?.at(-1).t === L.m15.at(-1).t) L.m15 = was; was = L.m15; const H = { M1: scoreHistory(L.m1, 'M1'), M5: scoreHistory(L.m5, 'M5'), M15: scoreHistory(L.m15, 'M15') }, E = enginesOf(L, { done }), pools = poolsOf(L.m15, L.m5.filter((b) => b.t >= L.m15.at(-1).t + MS.M15)); E.level(T); E.lines(T);
    let a = performance.now(), q = 0; if (Q?.list !== L.m15) { Q = quartersOf(L.m15, H.M15); q = performance.now() - a; } a = performance.now(); const W = world({ ...L, histories: H, quarters: Q, pools: (t) => (t === T ? pools : undefined), ...E }); run = smcRun(W, T, run); shownOf(smcAt(W, T, run)); const ms = performance.now() - a;
    if (!n) out.open = q + ms; else { out.five.push(ms); if (q) out.quarter.push(q); }
  }
  console.log(JSON.stringify(out));
}
