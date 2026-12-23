/*
 * Real BTCUSDT spot candles of the RSI pullback work, from Binance's public archive (data.binance.vision, no key;
 * research only, never the app): the archive's own 1m, 5m and 15m monthly files, several at a time.
 *   work    2021-01 .. 2026-05   mockups/rsi-pullback/.data/<tf>.f64     [t (ms), o, h, l, c] per candle, Float64
 *   sealed  2019-01 .. 2020-12   mockups/rsi-pullback/.sealed/<tf>.f64   refused unless data/winner.json is committed
 * June .. November 2026 is the ADX v2 work's Final Test: never asked for here.
 *   node mockups/rsi-pullback/tools/fetch.mjs <scratch dir for the zips> [work | sealed]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [scratch, what = 'work'] = process.argv.slice(2);
if (!scratch) throw new Error('usage: node fetch.mjs <scratch dir> [work|sealed]');
const SPAN = { work: ['2021-01', '2026-05', '.data'], sealed: ['2019-01', '2020-12', '.sealed'] }[what];
if (what === 'sealed') {
  const kept = execFileSync('git', ['-C', root, 'log', '--oneline', '--', 'data/winner.json']).toString().trim();
  if (!kept) throw new Error('the sealed years are opened only after data/winner.json is committed');
}
fs.mkdirSync(scratch, { recursive: true });
fs.mkdirSync(path.join(root, SPAN[2]), { recursive: true });
const BASE = 'https://data.binance.vision/data/spot/monthly/klines/BTCUSDT';
const TFS = [['M1', '1m', 60_000], ['M5', '5m', 300_000], ['M15', '15m', 900_000]];

const months = [];
for (let d = new Date(`${SPAN[0]}-01T00:00:00Z`); d <= new Date(`${SPAN[1]}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
const jobs = TFS.flatMap(([, iv]) => months.map((ym) => ({ iv, name: `BTCUSDT-${iv}-${ym}` })));
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let j = jobs.pop(); j; j = jobs.pop()) {
    const zip = path.join(scratch, `${j.name}.zip`);
    if (fs.existsSync(zip)) continue;
    await run('curl', ['-sSf', '--retry', '4', '-o', `${zip}.part`, `${BASE}/${j.iv}/${j.name}.zip`]);
    fs.renameSync(`${zip}.part`, zip);
  }
}));
const iso = (t) => new Date(t).toISOString().slice(0, 16), info = {};
for (const [id, iv, ms] of TFS) {
  const all = [];
  for (const ym of months) {
    for (const line of execFileSync('unzip', ['-p', path.join(scratch, `BTCUSDT-${iv}-${ym}.zip`)], { maxBuffer: 1 << 30 }).toString('latin1').split('\n')) {
      const f = line.split(',');
      if (f.length < 6 || !/^\d+$/.test(f[0])) continue;
      const t = Number(f[0]);
      all.push([t > 1e14 ? Math.round(t / 1000) : t, +f[1], +f[2], +f[3], +f[4]]); // microseconds since 2025
    }
  }
  all.sort((a, b) => a[0] - b[0]);
  const x = new Float64Array(all.length * 5);
  all.forEach((r, i) => x.set(r, 5 * i));
  const body = Buffer.from(x.buffer);
  fs.writeFileSync(path.join(root, SPAN[2], `${id}.f64`), body);
  info[id] = { candles: all.length, from: iso(all[0][0]), to: iso(all.at(-1)[0]), gaps: all.filter((r, i) => i && r[0] - all[i - 1][0] !== ms).length,
    sha256: crypto.createHash('sha256').update(body).digest('hex') };
  console.log(id, info[id].candles, info[id].from, info[id].to, 'gaps', info[id].gaps);
}
fs.writeFileSync(path.join(root, 'data', what === 'work' ? 'candles.json' : 'candles-sealed.json'), JSON.stringify(info, null, 1));
