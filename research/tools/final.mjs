/* node research/tools/final.mjs <validate|final>: the frozen numbers against the starting ones, equal weights and the two simple rivals.
 * The final part is for one look only, after every number was fixed: the tool will not run on it a second time. → data/final-<part>.json */
import fs from 'node:fs';
import { scores, tables, auc, jumps } from '../lib/evaluate.mjs'; import { PERIODS, iso } from '../lib/periods.mjs'; import { PICK, all } from '../lib/settings.mjs'; import { load } from '../lib/data.mjs'; import { indexAt } from '../lib/structureScore.js';
const part = process.argv[2] ?? 'validate', file = new URL(`../data/final-${part}.json`, import.meta.url);
if (part === 'final' && fs.existsSync(file)) { console.log('The final part has been used already: see data/final-final.json'); process.exit(1); }
const sets = { 'proposed': PICK, 'start (instruction v2)': {}, 'b: proposed, equal weights': all(PICK, { part: { W: 0 } }) }, names = Object.keys(sets), D = await scores(PERIODS[part], sets, { step: 5 });
// how the market went: the last 5 days' change in price, known at the time (3 % is about the middle of its size on the tune part)
const day = 864e5, C = load({ from: PERIODS[part].from - 6 * day, to: PERIODS[part].to }).M15, X = { n: C.length, ms: 900_000, t: C.map((b) => b.t) }, way = Array.from(D.t, (t) => { const a = indexAt(X, t - 5 * day), b = indexAt(X, t), r = C[b].c / C[a].c - 1; return r > 0.03 ? 'up' : r < -0.03 ? 'down' : 'range'; });
const rows = [...names, 'a: six directions counted', 'c: place in 40 M15 candles'], list = [...names.map((k) => D.s[k]), D.a, D.c], scale = [...names.map(() => 20), 2000, 2000], f = (x) => x.toFixed(4), F = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(4);
const out = { part, from: iso(PERIODS[part].from), to: iso(PERIODS[part].to), moments: D.t.length, targets: {}, regimes: {}, tenths: {}, jumps: {} };
for (const y of ['t1', 't2']) {
  for (const block of [1, 7]) {
    const r = auc(tables(D, y, list, { scale, block }), { times: 1000 }), o = (out.targets[`${y}/${block}`] = { blocks: r.blocks, ups: D[y].filter((v) => v > 0).length, downs: D[y].filter((v) => v < 0).length, rows: {} });
    console.log(`\n${part} ${y.toUpperCase()}, blocks of ${block} day${block > 1 ? 's' : ''} (${r.blocks}); ups ${o.ups}, downs ${o.downs}`);
    rows.forEach((k, i) => { o.rows[k] = { auc: r.auc[i], ci: r.ci[i], less: r.diff[i], lessCi: r.diffCi[i] }; console.log(`  ${k.padEnd(28)} ${f(r.auc[i])} [${r.ci[i].map(f)}]   proposed − this ${F(r.diff[i])} [${r.diffCi[i].map(F)}]`); });
  }
  for (const w of ['up', 'down', 'range']) { const keep = (i) => way[i] === w, r = auc(tables(D, y, list, { scale, keep }), { times: 1000 }); const n = way.reduce((a, x, i) => a + (x === w && D[y][i] ? 1 : 0), 0); out.regimes[`${y}/${w}`] = { n, share: n / D.t.length, rows: Object.fromEntries(rows.map((k, i) => [k, { auc: r.auc[i], ci: r.ci[i] }])) }; console.log(`  ${w.padEnd(6)} ${((100 * n) / D.t.length).toFixed(0)}% of the time: ` + rows.map((k, i) => `${k.split(' ')[0]} ${f(r.auc[i])}`).join('  ') + `   proposed [${r.ci[0].map(f)}]`); }
  const ok = [...D.t.keys()].filter((i) => D[y][i] && Number.isFinite(D.s.proposed[i])).sort((a, b) => D.s.proposed[a] - D.s.proposed[b]), n = ok.length;
  out.tenths[y] = Array.from({ length: 10 }, (_, k) => { const p = ok.slice(Math.floor((n * k) / 10), Math.floor((n * (k + 1)) / 10)); return { from: D.s.proposed[p[0]], to: D.s.proposed[p.at(-1)], n: p.length, up: p.filter((i) => D[y][i] > 0).length / p.length }; });
  console.log(`  tenths of Bullish %: ` + out.tenths[y].map((q) => `${q.from.toFixed(0)}–${q.to.toFixed(0)}: ${(100 * q.up).toFixed(1)}%`).join('  '));
}
for (const k of names) { out.jumps[k] = jumps(D, k); console.log(`5-minute change, ${k}: median ${out.jumps[k].med.toFixed(2)}, 95% ${out.jumps[k].p95.toFixed(2)}, most ${out.jumps[k].max.toFixed(1)}, over 25: ${out.jumps[k].over25} of ${out.jumps[k].n}`); }
fs.writeFileSync(file, JSON.stringify(out, null, 1));
