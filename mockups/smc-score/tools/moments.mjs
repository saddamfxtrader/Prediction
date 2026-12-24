/* The eight real moments of the mockups: the app's own model of each second (trendline-rows/lib/market.mjs) and the score (lib/score.mjs). → data/moments.json
 *   ROWS_DATA=<folder of 1-second days> node mockups/smc-score/tools/moments.mjs */
import fs from 'node:fs';
import { modelAt } from '../../trendline-rows/lib/market.mjs';
import { scoreNow } from '../lib/score.mjs';
const AT = [
  ['bull', 'শক্তিশালী Bullish', '2026-12-06T12:41:20Z'], ['bear', 'শক্তিশালী Bearish', '2026-12-15T04:45:20Z'],
  ['evenMuch', 'সমান, প্রমাণ বেশি', '2026-12-12T18:20:20Z'], ['evenLittle', 'সমান, প্রমাণ কম', '2026-12-08T14:06:20Z'],
  ['failedBos', 'Failed BOS (M15 External)', '2026-12-18T11:06:20Z'], ['failedChoch', 'Failed CHoCH (M15 External)', '2026-12-18T01:24:20Z'],
  ['whipsaw', 'Whipsaw (ছয়টিতেই ~)', '2026-12-10T05:26:20Z'], ['noData', 'M15-এর ডেটা নেই', '2026-12-06T12:41:20Z', 'M15'],
];
const out = AT.map(([id, say, at, missing = null]) => {
  const now = Date.parse(at), model = modelAt(now, { missing }), s = scoreNow(now, { missing, detail: true });
  return { id, say, at, missing, model, score: { status: s.status, bull: s.bull, bullPct: s.bullPct, bearPct: s.bearPct, strength: s.strength, step: s.step, lit: s.lit, B: s.B, R: s.R } };
});
fs.writeFileSync(new URL('../data/moments.json', import.meta.url), JSON.stringify(out));
for (const m of out) console.log(m.id.padEnd(12), m.at, JSON.stringify(m.score), m.model.smc.map((r) => r.key + ' ' + r.cells.map((c) => `${c.tf}:${c.state}${c.dir > 0 ? '▲' : c.dir < 0 ? '▼' : ''}${c.whipsaw ? '~' : ''}${c.age ?? ''}`).join(' ')).join(' | '));
console.log((fs.statSync(new URL('../data/moments.json', import.meta.url)).size / 1024).toFixed(0), 'kB');
