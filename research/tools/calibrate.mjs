/* node research/tools/calibrate.mjs: on the tune part only. Failure limits and the scales of Q. → research/data/calibrate.json */
import fs from 'node:fs';
import { split } from '../lib/pool.mjs'; import { PERIODS, iso } from '../lib/periods.mjs'; import { SLOTS } from '../lib/structureScore.js';
const rs = await split(new URL('../lib/calJob.mjs', import.meta.url).href, {}, PERIODS.tune), add = (f) => rs.map(f).reduce((a, x) => a.map((v, i) => v + x[i])), pc = (a, b) => ((100 * a) / b).toFixed(1).padStart(5), out = { fail: {} };
console.log('tune', iso(PERIODS.tune.from), iso(PERIODS.tune.to));
for (const s of SLOTS) {
  const [n, o] = add((r) => r.base[s.id]); console.log(`\n${s.id}: ${n} breaks, the next break is the other way ${pc(o, n)}%\n  F\\depth  fails% | next opposite if failed % / if not % | came back % (reclaimed)`);
  for (const F of s.scope === 'I' ? [1, 2, 3, 4] : [2, 3, 4, 5, 6]) console.log(`  ${F}  ` + [0.25, 0.35, 0.5, 0.75, 1].map((d) => { const [k, op, back] = add((r) => r.fail[`${s.id}|${F}|${d}`]); out.fail[`${s.id}|${F}|${d}`] = { fail: +pc(k, n), opp: +pc(op, k), oppNot: +pc(o - op, n - k), back: +pc(back, k) }; return `${d}: ${pc(k, n)} | ${pc(op, k)}/${pc(o - op, n - k)} | ${pc(back, k)}`; }).join('   '));
}
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], clip = (x) => Math.max(0.5, Math.min(1.5, x)), all = Object.fromEntries(SLOTS.map((s) => [s.id, rs.flatMap((r) => r.q[s.id])]));
const Q = ([b, p, c, a], k) => { const q = clip(0.5 + 0.35 * Math.min(b / (2 * k), 1) + 0.35 * Math.min(p / (1.5 * k), 1) + 0.3 * c + a); return b > 3 ? Math.min(1, q) : q; };
console.log('\nmedian Q by one scale factor k (body 2k, pen 1.5k):'); out.q = {};
for (const k of [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2]) { const row = Object.fromEntries(SLOTS.map((s) => [s.id, +med(all[s.id].map((x) => Q(x, k))).toFixed(3)])); out.q[k] = row; console.log(k, JSON.stringify(row)); }
fs.writeFileSync(new URL('../data/calibrate.json', import.meta.url), JSON.stringify(out, null, 1));
