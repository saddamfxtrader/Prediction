/* The candles of the pictures with their volume (the FLOW line needs it), from the same monthly files as tools/fetch.mjs: April and May 2026 → .work/pictures.json (never committed). node pictures-data.mjs <zips dir> */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../lib/candles.js';
const dir = process.argv[2], out = {};
for (const [id, iv, from] of [['M1', '1m', '2026-05-01'], ['M5', '5m', '2026-04-20'], ['M15', '15m', '2026-04-01']]) {
  out[id] = [];
  for (const ym of ['2026-04', '2026-05']) for (const line of execFileSync('unzip', ['-p', path.join(dir, `BTCUSDT-${iv}-${ym}.zip`)], { maxBuffer: 1 << 28 }).toString('latin1').split('\n')) {
    const f = line.split(',').map(Number); if (!(f[0] > 0)) continue; const t = f[0] > 1e14 ? Math.round(f[0] / 1000) : f[0];
    if (t >= Date.parse(`${from}T00:00Z`)) out[id].push([t, f[1], f[2], f[3], f[4], f[5], f[8], f[9]]);
  }
  console.log(id, out[id].length);
}
fs.writeFileSync(path.join(ROOT, '.work/pictures.json'), JSON.stringify(out));
