/* node research/tools/sweep.mjs <group>: the eight numbers that may be tuned, one at a time from FIXED, on the tune part. */
import fs from 'node:fs';
import { scores, tables, auc, jumps } from '../lib/evaluate.mjs'; import { PERIODS } from '../lib/periods.mjs'; import { FIXED, all } from '../lib/settings.mjs';
const G = {
  a: { FIXED, 'α 0': { alpha: 0 }, 'α 0.25': { alpha: 0.25 }, 'α 0.75': { alpha: 0.75 }, 'α 1': { alpha: 1 }, 'ρ 0.45': { rho: { choch: 0.45 } }, 'ρ 0.75': { rho: { choch: 0.75 } }, 'K 20': { K: 20 }, 'K 60': { K: 60 }, 'K 80': { K: 80 }, 'dedupe 0.25': { dedupe: { r: 0.25 } }, 'dedupe 0.75': { dedupe: { r: 0.75 } }, 'dedupe 1': { part: { DD: 0 } } },
  b: { FIXED, 'half I 6': { d: { half: { I: 6, E: 30 } } }, 'half I 24': { d: { half: { I: 24, E: 30 } } }, 'half E 15': { d: { half: { I: 12, E: 15 } } }, 'half E 60': { d: { half: { I: 12, E: 60 } } }, 'depth 0.25': { m: { fail: 0.25 } }, 'depth 0.75': { m: { fail: 0.75 } }, 'F 2/3': { m: { F: { I: 2, E: 3 } } }, 'F 4/6': { m: { F: { I: 4, E: 6 } } } },
}[process.argv[2] ?? 'a'], sets = Object.fromEntries(Object.entries(G).map(([k, v]) => [k, k === 'FIXED' ? v : all(FIXED, v)]));
const D = await scores(PERIODS.tune, sets, { step: 15 }), names = Object.keys(sets), out = {};
const R = Object.fromEntries(['t1', 't2'].map((y) => [y, auc(tables(D, y, names.map((k) => D.s[k])), { times: 300 })]));
names.forEach((k, i) => { const j = jumps(D, k, 15); out[k] = { t1: R.t1.auc[i], t1less: [-R.t1.diffCi[i][1], -R.t1.diffCi[i][0]], t2: R.t2.auc[i], t2less: [-R.t2.diffCi[i][1], -R.t2.diffCi[i][0]], jump95: j.p95 }; console.log(k.padEnd(12), 'T1', R.t1.auc[i].toFixed(4), `(${(-R.t1.diff[i]).toFixed(4)} [${out[k].t1less.map((x) => x.toFixed(4))}])`, ' T2', R.t2.auc[i].toFixed(4), `(${(-R.t2.diff[i]).toFixed(4)} [${out[k].t2less.map((x) => x.toFixed(4))}])`, ' 15-min move 95%', j.p95.toFixed(1)); });
fs.writeFileSync(new URL(`../data/sweep-${process.argv[2] ?? 'a'}.json`, import.meta.url), JSON.stringify(out, null, 1));
