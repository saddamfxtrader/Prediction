/* node research/tools/choose.mjs <tune|validate>: whole versions of the engine side by side. → data/choose-<part>.json */
import fs from 'node:fs';
import { scores, tables, auc, jumps } from '../lib/evaluate.mjs'; import { PERIODS } from '../lib/periods.mjs'; import { FIXED, all } from '../lib/settings.mjs';
const part = process.argv[2] ?? 'tune', step = part === 'tune' ? 15 : 5, L1 = all(FIXED, { part: { G8: 0, G9: 0, SW: 0, AL: 0 } });
const sets = { START: {}, FIXED, 'L1 no G8 G9 SW AL': L1, 'L2 L1, G4 G5 G7 half': all(L1, { part: { G4: 0.5, G5: 0.5, G7: 0.5 } }), 'L3 L1, no G4 G5 G7': all(L1, { part: { G4: 0, G5: 0, G7: 0 } }), 'L4 L3, no Q': all(L1, { part: { G4: 0, G5: 0, G7: 0, Q: 0 } }),
  'L2 F 4/4': all(L1, { part: { G4: 0.5, G5: 0.5, G7: 0.5 }, m: { F: { I: 4, E: 4 } } }), 'simple: W ρ D U, failed 0': all(FIXED, { part: { Q: 0, T: 0, G4: 0, G5: 0, G6: 0, G7: 0, G8: 0, G9: 0, N: 0, SW: 0, AL: 0 }, m: { M: { ACCEPTED: 1, RETEST_HELD: 1, WEAKENING: 1, LEVEL_LOST: 1, RECLAIMED: 1 } } }) };
const D = await scores(PERIODS[part], sets, { step }), names = Object.keys(sets), out = {}, list = [...names.map((k) => D.s[k]), D.a, D.c], scale = [...names.map(() => 20), 2000, 2000];
const f = (x) => x.toFixed(4), R = Object.fromEntries(['t1', 't2'].map((y) => [y, auc(tables(D, y, list, { scale }), { times: 300 })]));
[...names, 'rival a', 'rival c'].forEach((k, i) => { const j = D.s[k] ? jumps(D, k, step) : null; out[k] = { t1: R.t1.auc[i], t1Ci: R.t1.ci[i], t2: R.t2.auc[i], t2Ci: R.t2.ci[i], jump: j }; console.log(k.padEnd(28), `T1 ${f(R.t1.auc[i])} [${R.t1.ci[i].map(f)}]  T2 ${f(R.t2.auc[i])} [${R.t2.ci[i].map(f)}]`, j ? ` ${step}-min 95% ${j.p95.toFixed(1)} max ${j.max.toFixed(0)} over25 ${j.over25}` : ''); });
fs.writeFileSync(new URL(`../data/choose-${part}.json`, import.meta.url), JSON.stringify(out, null, 1));
