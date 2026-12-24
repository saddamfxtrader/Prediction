/* node research/tools/random.mjs: T1 and T2 on random markets (4 seeds). */
import { split } from '../lib/pool.mjs'; import { tables, auc } from '../lib/evaluate.mjs'; import { FIXED } from '../lib/settings.mjs';
const sets = { START: {}, FIXED, 'FIXED equal': { ...FIXED, part: { W: 0 } } }, rs = await split(new URL('../lib/randomJob.mjs', import.meta.url).href, { sets, days: 200 }, { warm: 0, from: Date.UTC(2024, 11, 2), to: Date.UTC(2024, 11, 6) });
const names = Object.keys(sets), tab = (y) => rs.flatMap((D) => tables({ t: D.t, t1: D.t1, t2: D.t2 }, y, [...names.map((k) => D.scores[k]), D.a, D.c], { scale: [...names.map(() => 20), 2000, 2000] }));
for (const y of ['t1', 't2']) { const r = auc(tab(y), { times: 400 }); console.log(y, [...names, 'rival a', 'rival c'].map((k, i) => `${k} ${r.auc[i].toFixed(3)} [${r.ci[i].map((x) => x.toFixed(3))}]`).join('  ')); }
const [o, n] = rs.reduce((a, r) => [a[0] + r.turn[0], a[1] + r.turn[1]], [0, 0]); console.log('M15 External: the next break is the other way', ((100 * o) / n).toFixed(1), '% of', n);
