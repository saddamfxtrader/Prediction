/* The other markets' searches (tools/sources.mjs, its shuffles put together) → data/sources.json   node tools/source-table.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, writeJson } from '../lib/candles.js';
const W = path.join(ROOT, '.work'), out = {}, r = (x) => (typeof x === 'number' ? Math.round(100 * x) / 100 : x);
for (const w of ['spot', 'futures', 'both', 'fdusd']) {
  const s = JSON.parse(fs.readFileSync(path.join(W, `source-${w}.json`))), many = fs.readdirSync(W).filter((f) => new RegExp(`^fake-${w}-\\d+\\.json$`).test(f)).flatMap((f) => JSON.parse(fs.readFileSync(path.join(W, f)))), fake = many.length ? many : null;
  const n = fake ? fake.length : s.shuffles, beats = fake ? (100 * fake.filter((x) => x < s.best.value).length) / n : s['beats % of them'];
  out[w] = { rows: s.rows, tries: s.tries, rule: s.best.rule, 'learning gap': r(s.best.gap), z: r(s.best.z), twin: r(s.best.twin), own: r(s.best.own), shuffles: n, 'beats % of them': r(beats), 'check gap': r(s.check.gap) };
}
writeJson('sources.json', { note: 'M5 and M15 evidence only, so that every market is asked the same; fdusd: from 2023-09-15 (the pair is young)', ...out }); for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v));
