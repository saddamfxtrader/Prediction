/* Every setting tried in step 2, good and bad: data/tried.csv; and quarter by quarter, the setting chosen again on the quarters before: data/walk.json. */
import fs from 'node:fs';
import path from 'node:path';
import { kept, sum, split, DEPTHS, TFS } from '../lib/research.js';
import { choose } from './choose.mjs';
import { ROOT } from '../lib/candles.js';
const rows = [['layer', 'depth', 'what', 'setting', 'Train match (mean of 3)', ...TFS.map((t) => `${t} Val match`), ...TFS.map((t) => `${t} Val second`), ...TFS.map((t) => `${t} Val sides per 100`)].join(';')], count = {};
for (const layer of ['1', '2', '3', '4', '5', '6', '7', 'A']) for (const d of DEPTHS) { const R = TFS.map((tf) => kept(layer, tf, d)); count[layer] = (count[layer] ?? 0) + R[0].length; R[0].forEach((r, j) => { const T = R.map((x, q) => sum(x[j].q, split(TFS[q]).train)), V = R.map((x, q) => sum(x[j].q, split(TFS[q]).val)); rows.push([layer, d, r.id, Object.entries(r.set).map(([a, b]) => `${a} ${b}`).join(' '), (T.reduce((s, x) => s + x.exact, 0) / 3).toFixed(1), ...V.map((x) => x.match), ...V.map((x) => x.second), ...V.map((x) => x.per100)].join(';')); }); }
fs.writeFileSync(path.join(ROOT, 'data/tried.csv'), rows.join('\n')); console.log('tried', rows.length - 1, JSON.stringify(count));
const walk = {};
for (const d of DEPTHS) { walk[d] = {}; for (const tf of ['M5', 'M15']) { const n = kept('2', tf, d)[0].q.length, L = []; for (let q = 2; q < n; q++) { const use = (t) => Array.from({ length: t === 'M15' ? (tf === 'M15' ? q : q + 4) : tf === 'M15' ? Math.max(1, q - 4) : q }, (_, j) => j), x = choose('2', d, { ids: ['two limits'], use })['two limits'], old = kept('1', tf, d).findIndex((r) => r.id === 'present engine'), a = sum(kept('2', tf, d)[x.j].q, [q]), b = sum(kept('1', tf, d)[old].q, [q]); L.push({ set: x.set, new: a.match, old: b.match, right: a.right, right0: b.right, wrong: a.wrong, wrong0: b.wrong, false: a.false, false0: b.false, per100: a.per100, per1000: b.per100 }); } walk[d][tf] = L; } }
fs.writeFileSync(path.join(ROOT, 'data/walk.json'), JSON.stringify(walk));
for (const d of DEPTHS) for (const tf of ['M5', 'M15']) console.log(d, tf, walk[d][tf].map((x) => `${x.new}/${x.old} ${x.set.n}:${x.set.on}/${x.set.off}`).join(' | '));
fs.writeFileSync(path.join(ROOT, 'data/info.json'), JSON.stringify(Object.fromEntries(DEPTHS.map((d) => [d, Object.fromEntries(TFS.map((tf) => [tf, kept('info', tf, d)]))]))));
