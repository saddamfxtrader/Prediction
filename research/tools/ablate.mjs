/* node research/tools/ablate.mjs <tune|validate> [start|final]: every part left out alone, and at half and one and a half. → data/ablate-<part>-<cfg>.json */
import fs from 'node:fs';
import { scores, tables, auc, jumps } from '../lib/evaluate.mjs'; import { PERIODS } from '../lib/periods.mjs'; import { FIXED, PICK, all } from '../lib/settings.mjs';
const part = process.argv[2] ?? 'tune', which = process.argv[3] ?? 'fixed', B = which === 'final' ? PICK : FIXED, step = part === 'tune' ? 15 : 5;
const P = ['Q', 'RHO', 'M', 'T', 'U', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'D', 'N', 'SW', 'DD', 'AL'], sets = { all: B, ...Object.fromEntries(P.map((k) => [`−${k}`, all(B, { part: { [k]: 0 } })])) };
const D = await scores(PERIODS[part], sets, { step }), names = Object.keys(sets), out = {}, f = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(4);
const R = Object.fromEntries(['t1', 't2'].map((y) => [y, auc(tables(D, y, names.map((k) => D.s[k])), { times: 300 })]));
names.forEach((k, i) => { const j = jumps(D, k, step); out[k] = { t1: R.t1.auc[i], t1Lost: R.t1.diff[i], t1Ci: R.t1.diffCi[i], t2: R.t2.auc[i], t2Lost: R.t2.diff[i], t2Ci: R.t2.diffCi[i], jump: j }; let dif = 0, n = 0; for (let q = 0; q < D.t.length; q++) if (Number.isFinite(D.s[k][q])) { dif += Math.abs(D.s[k][q] - D.s.all[q]); n++; } out[k].moves = dif / n;
  console.log(k.padEnd(6), `T1 ${R.t1.auc[i].toFixed(4)} lost ${f(R.t1.diff[i])} [${R.t1.diffCi[i].map(f)}]  T2 ${R.t2.auc[i].toFixed(4)} lost ${f(R.t2.diff[i])} [${R.t2.diffCi[i].map(f)}]  % differs ${out[k].moves.toFixed(1)}  ${step}-min: 95% ${j.p95.toFixed(1)} max ${j.max.toFixed(0)} over25 ${j.over25}`); });
fs.writeFileSync(new URL(`../data/ablate-${part}-${which}.json`, import.meta.url), JSON.stringify(out, null, 1));
