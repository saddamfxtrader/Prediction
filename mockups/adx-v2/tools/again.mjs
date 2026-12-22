/* The same states after a reload? The last 40 candles read from 1000 candles only, against the whole stretch. node …/again.mjs → prints the differences (none: {}) */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TFS } from '../lib/candles.js';
import { statesOf } from '../lib/moment.js';
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, '../doubles/data/candles.json'))), keys = ['side', 'level', 'phase', 'strength', 'to', 'fast', 'age'];
for (const tf of TFS) {
  const list = raw[tf].map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })), n = list.length, full = new Map(statesOf(list, tf).rows.map((r) => [r.t, r])), bad = {}; let all = 0;
  for (let e = n; e > 1500 && e > n - 6000; e -= 97) for (const r of statesOf(list.slice(e - 1000, e), tf).rows.slice(-40)) for (const d of ['micro', 'middle', 'main']) { all++; for (const k of keys) if (r[d][k] !== full.get(r.t)[d][k]) bad[`${d}.${k}`] = (bad[`${d}.${k}`] ?? 0) + 1; }
  console.log(tf, all, JSON.stringify(bad));
}
