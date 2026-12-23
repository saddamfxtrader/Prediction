/* Proofs that the prototype reads what the bench measured: the normal volume, X and the RSI entries.   node tools/check-words.mjs <set>   (tools/words.mjs, tools/rows.mjs of that set first) */
import fs from 'node:fs';
import path from 'node:path';
import { kept, load, ROOT } from '../lib/candles.js';
import { market, real, geoLevel } from '../lib/flow.js';
import { normals } from '../lib/engine.js';
const set = process.argv[2] ?? 'work', M = market(set), m15 = Array.from({ length: Math.min(8000, M.m15.n) }, (_, i) => ({ t: M.m15.t[i], v: M.m15.v[i] })), a = normals(m15), b = geoLevel(M.m15, M.m15.v); let n = 0, worst = 0, only = 0;
for (let j = 704; j < m15.length; j++) { if (!Number.isFinite(a[j]) || !Number.isFinite(b[j])) { only++; continue; } n++; worst = Math.max(worst, Math.abs(a[j] - b[j])); }
console.log(`normal volume: ${n} M15 candles, the largest difference ${worst.toExponential(1)} of ln; not both known ${only}`);
const cut = m15.slice(3000, 3999), c = normals(cut); let same = 0, all = 0; for (let j = 704; j < cut.length; j++) { all++; if (c[j] === a[3000 + j]) same++; } console.log(`the same number from any 999 candles: ${same} of ${all}`);
const W = new Map(fs.readFileSync(path.join(ROOT, '.work', `${set}-words.jsonl`), 'utf8').trim().split('\n').map((l) => { const r = JSON.parse(l); return [r[0], r]; })), R = kept(`${set}-rows`), O = { entries: 0, entry: 0, x: 0, dir: 0, big: 0, missing: 0 }; const odd = [];
for (let k = 0; k < R.n; k++) { const w = W.get(M.m5.t[R.i[k]]); if (!w) { O.missing++; continue; } if (R.ent[k]) { O.entries++; if (w[1] === 'entry') O.entry++; } O.big++; if (w[2] === R.d[k]) O.dir++; if (w[17] === R.i[k] - R.x[k]) O.x++; else if (odd.length < 5) odd.push([new Date(w[0]).toISOString(), w[1], w[2], w[17], R.i[k] - R.x[k]]); }
console.log(JSON.stringify(O), 'entries the engine says', [...W.values()].filter((w) => w[1] === 'entry').length, odd);
