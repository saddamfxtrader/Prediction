/*
 * Downloads a FRESH hold-out for the head & shoulders, flag and engulfing engines: Binance BTCUSDT
 * spot 1-minute candles, 2025-03-01 → 2025-08-31, from the public archive (data.binance.vision, no
 * key; tests only, never the app). This stretch was never downloaded before (the double tops' hold-out
 * was 2025-09 → 2026-02 and was opened once, so it is not clean any more). The file is sealed: its
 * sha256 goes to data/sealed.json, and no tool reads it until data/freeze.json pins the engines and
 * the test (tools/holdout.mjs checks both).
 * Development data: the double tops' own (2026-03-01 → 2026-12-18), made by
 * mockups/doubles/tools/fetch-archive.mjs into mockups/doubles/.data/dev.json.
 *   node mockups/patterns/tools/fetch-holdout.mjs <scratch dir for the zips>
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const scratch = process.argv[2];
if (!scratch) throw new Error('usage: node fetch-holdout.mjs <scratch dir>');
fs.mkdirSync(scratch, { recursive: true });
const BASE = 'https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/1m';

function rowsOf(ym) {
  const name = `BTCUSDT-1m-${ym}.zip`, file = path.join(scratch, name);
  if (!(fs.existsSync(file) && fs.statSync(file).size > 0)) execFileSync('curl', ['-sSf', '--retry', '4', '-o', file, `${BASE}/${name}`]);
  const out = [];
  for (const line of execFileSync('unzip', ['-p', file], { maxBuffer: 1 << 30 }).toString('utf8').split('\n')) {
    const f = line.split(',');
    if (f.length < 6 || !/^\d+$/.test(f[0])) continue;
    let t = Number(f[0]);
    if (t > 1e14) t = Math.round(t / 1000); // microseconds (2025 on) → ms
    out.push([t, +f[1], +f[2], +f[3], +f[4], +f[5]]);
  }
  return out;
}

const byT = new Map();
for (const ym of ['2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08']) for (const r of rowsOf(ym)) byT.set(r[0], r);
const all = [...byT.values()].sort((a, b) => a[0] - b[0]);
const gaps = all.filter((r, i) => i && r[0] - all[i - 1][0] !== 60_000).length;
const body = JSON.stringify({ made: 'Binance spot archive BTCUSDT 1m', part: 'hold-out (sealed)', M1: all });
fs.mkdirSync(path.join(here, '../.sealed'), { recursive: true });
fs.writeFileSync(path.join(here, '../.sealed/holdout.json'), body);
const sha256 = crypto.createHash('sha256').update(body).digest('hex');
const sealed = { file: 'mockups/patterns/.sealed/holdout.json', from: '2025-03-01', to: '2025-08-31', m1: all.length, gaps, sha256,
  sealedAt: new Date().toISOString(), note: 'not read by any tool until data/freeze.json pins the engines and the test (tools/holdout.mjs checks the hash and the freeze)' };
fs.writeFileSync(path.join(here, '../data/sealed.json'), JSON.stringify(sealed, null, 1));
console.log('hold-out sealed:', all.length, 'M1 candles, gaps', gaps, 'sha256', sha256.slice(0, 16));
