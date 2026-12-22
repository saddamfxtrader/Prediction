/* Can Main come earlier? Shorter lengths and other limits against the recommended 55 (0.6 / 0), on Validation. node …/early.mjs → data/early.json */
import fs from 'node:fs';
import path from 'node:path';
import { bench, TFS } from '../lib/research.js';
import { ROOT } from '../lib/candles.js';
import * as E from '../lib/evidence.js';
import { sides, table, read, starts } from '../lib/line.js';
import { timing } from '../lib/score.js';
const out = {};
for (const tf of TFS) {
  const S = bench(tf), V = S.P.val, old = JSON.parse(fs.readFileSync(path.join(ROOT, `data/chosen-${tf}.json`))).main.old.goneMean; out[tf] = [];
  for (const n of [20, 28, 39, 47, 55]) { const v = S.unit((T) => E.ema(T, n)); for (const [on, off] of [[0.4, 0], [0.6, 0], [0.6, -0.3]]) { const l = sides(v, on, off), t = timing(l, S.trends.main, S.k, V); out[tf].push({ n, on, off, ...read(table(l, S.truth.main, V)), per100: +starts(l, V).toFixed(1), gone: t.goneMean, againstPresent: +(t.goneMean / old).toFixed(2), late: t.late, breaks: t.breaksPerTrend, unbroken: t.unbroken }); } }
}
fs.writeFileSync(path.join(ROOT, 'data/early.json'), JSON.stringify(out)); console.log('early done');
