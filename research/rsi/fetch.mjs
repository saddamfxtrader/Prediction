/*
 * The candles of the RSI ENTRY test (PLAN.md), from Binance's public archive (data.binance.vision, no key; research only, never the app):
 *   node research/rsi/fetch.mjs <an empty folder for the files, about 700 MB>
 * BTCUSDT spot, its own 1m, 5m and 15m files: December 2018 (only so that the first day has candles before it) … 2026-07-13. A later day is
 * never asked for. Every zip is held against the archive's own sha256. → <folder>/M1.f64, M5.f64, M15.f64: [t (ms), o, h, l, c] a candle.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const LAST = Date.UTC(2026, 6, 14); // the first moment that is not opened
const dir = process.argv[2], run = promisify(execFile), BASE = 'https://data.binance.vision/data/spot';
if (!dir) throw new Error('usage: node research/rsi/fetch.mjs <folder>');
fs.mkdirSync(path.join(dir, 'zip'), { recursive: true });
const parts = [];
for (const d = new Date(Date.UTC(2018, 11, 1)); d < new Date(Date.UTC(2026, 6, 1)); d.setUTCMonth(d.getUTCMonth() + 1)) parts.push(['monthly', d.toISOString().slice(0, 7)]);
for (let t = Date.UTC(2026, 6, 1); t < LAST; t += 864e5) parts.push(['daily', new Date(t).toISOString().slice(0, 10)]);
const TFS = [['M1', '1m', 60_000], ['M5', '5m', 300_000], ['M15', '15m', 900_000]], jobs = TFS.flatMap(([, iv]) => parts.map(([kind, at]) => ({ iv, kind, name: `BTCUSDT-${iv}-${at}.zip` })));
const curl = (url, to) => run('curl', ['-sSf', '--retry', '5', '--retry-all-errors', '--max-time', '120', '-o', to, url]);
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let j = jobs.pop(); j; j = jobs.pop()) {
    const file = path.join(dir, 'zip', j.name), url = `${BASE}/${j.kind}/klines/BTCUSDT/${j.iv}/${j.name}`;
    if (fs.existsSync(file)) continue;
    await curl(url, `${file}.part`); await curl(`${url}.CHECKSUM`, `${file}.sum`);
    const sum = crypto.createHash('sha256').update(fs.readFileSync(`${file}.part`)).digest('hex');
    if (!fs.readFileSync(`${file}.sum`, 'utf8').startsWith(sum)) throw new Error(`${j.name}: not the archive's sha256`);
    fs.renameSync(`${file}.part`, file);
  }
}));
for (const [id, iv, ms] of TFS) {
  const all = [];
  for (const [, at] of parts) {
    const { stdout } = await run('unzip', ['-p', path.join(dir, 'zip', `BTCUSDT-${iv}-${at}.zip`)], { maxBuffer: 1 << 30 });
    for (const line of stdout.split('\n')) {
      const f = line.split(',');
      if (!/^\d+$/.test(f[0])) continue;
      const t = +f[0] > 1e14 ? Math.round(+f[0] / 1000) : +f[0]; // microseconds since 2025
      if (t >= LAST) throw new Error('a day that is not to be opened');
      all.push([t, +f[1], +f[2], +f[3], +f[4]]);
    }
  }
  all.sort((a, b) => a[0] - b[0]);
  const x = new Float64Array(all.length * 5);
  all.forEach((r, i) => x.set(r, 5 * i));
  const body = Buffer.from(x.buffer), iso = (t) => new Date(t).toISOString().slice(0, 16);
  fs.writeFileSync(path.join(dir, `${id}.f64`), body);
  console.log(`${id} ${all.length} candles, ${iso(all[0][0])} → ${iso(all.at(-1)[0])}, places where candles are missing ${all.filter((r, i) => i && r[0] - all[i - 1][0] !== ms).length}, sha256 ${crypto.createHash('sha256').update(body).digest('hex')}`);
}
