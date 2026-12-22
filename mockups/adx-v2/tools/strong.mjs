/* May Main be called Strong against CHoCH? Per quarter: the share really in the trend while the number is 1 or more, with I (and E) and against it. node …/strong.mjs → data/strong.json */
import fs from 'node:fs';
import path from 'node:path';
import { bench, DEPTHS, TFS } from '../lib/research.js';
import { chosen } from '../lib/chosen.js';
import { ROOT } from '../lib/candles.js';
import { pct } from '../lib/score.js';
import * as F from '../lib/filters.js';
const out = {};
for (const tf of TFS) { const S = bench(tf), st = F.structures(S.k, S.ref); out[tf] = {};
  for (const d of DEPTHS) { const { v, side } = chosen(S, d), t = S.truth[d]; out[tf][d] = {};
    for (const w of ['I', 'E']) { const q = S.Q.map(([a, b]) => { const c = [0, 0, 0, 0]; for (let i = a; i < b; i++) { if (side[i] * v[i] < 1 || !side[i] || !st[w].dir[i]) continue; const x = st[w].dir[i] === side[i] ? 0 : 2; c[x + 1]++; if (t[i] === side[i]) c[x]++; } return c; }), T = q.reduce((a, c) => a.map((x, i) => x + c[i]), [0, 0, 0, 0]);
      out[tf][d][w] = { with: pct(T[0], T[1]), against: pct(T[2], T[3]), shareAgainst: pct(T[3], T[1] + T[3]), quartersLower: `${q.filter((c) => c[3] > 20 && c[2] / c[3] < c[0] / c[1]).length} of ${q.filter((c) => c[3] > 20).length}`, val: [4, 5].map((j) => (tf === 'M15' ? j + 4 : j)).map((j) => [pct(q[j][0], q[j][1]), pct(q[j][2], q[j][3])]) }; } } }
fs.writeFileSync(path.join(ROOT, 'data/strong.json'), JSON.stringify(out)); for (const tf of TFS) for (const d of DEPTHS) console.log(tf, d, JSON.stringify(out[tf][d]));
