/*
 * Downloads the real BTCUSDT spot candles of the ADX v2 work from Binance's public archive (data.binance.vision, no
 * key; research only, never the app): the archive's own 1m, 5m and 15m monthly files, as data/plan.json says.
 *   mockups/adx-v2/.data/<tf>.f64    Train and Validation: [t (ms), o, h, l, c, v] per candle, Float64
 *   mockups/adx-v2/.sealed/<tf>.f64  Final (2026-06 .. 2026-11): sealed, its sha256 in data/sealed.json; no tool reads
 *                                    it before the rules are frozen
 *   node mockups/adx-v2/tools/fetch.mjs <scratch dir for the zips>
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), scratch = process.argv[2];
if (!scratch) throw new Error('usage: node fetch.mjs <scratch dir>');
fs.mkdirSync(scratch, { recursive: true });
const BASE = 'https://data.binance.vision/data/spot/monthly/klines/BTCUSDT';
const TFS = [['M1', '1m', 60_000, '2024-12'], ['M5', '5m', 300_000, '2024-12'], ['M15', '15m', 900_000, '2023-12']];
const FINAL = Date.UTC(2026, 5, 1), END = '2026-11';

function months(from, to) {
  const out = [];
  for (let d = new Date(`${from}-01T00:00:00Z`); d <= new Date(`${to}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1)) out.push(d.toISOString().slice(0, 7));
  return out;
}
function rows(iv, ym) {
  const name = `BTCUSDT-${iv}-${ym}`, zip = path.join(scratch, `${name}.zip`);
  if (!fs.existsSync(zip)) {
    execFileSync('curl', ['-sSf', '--retry', '4', '-o', `${zip}.part`, `${BASE}/${iv}/${name}.zip`]);
    fs.renameSync(`${zip}.part`, zip);
  }
  const out = [];
  for (const line of execFileSync('unzip', ['-p', zip], { maxBuffer: 1 << 30 }).toString('utf8').split('\n')) {
    const f = line.split(',');
    if (f.length < 6 || !/^\d+$/.test(f[0])) continue;
    const t = Number(f[0]);
    out.push([t > 1e14 ? Math.round(t / 1000) : t, +f[1], +f[2], +f[3], +f[4], +f[5]]); // microseconds since 2025
  }
  return out;
}
function save(dir, id, list) {
  fs.mkdirSync(path.join(root, dir), { recursive: true });
  const body = Buffer.from(Float64Array.from(list.flat()).buffer);
  fs.writeFileSync(path.join(root, dir, `${id}.f64`), body);
  return crypto.createHash('sha256').update(body).digest('hex');
}
const iso = (t) => new Date(t).toISOString().slice(0, 16), info = {}, sealed = {};
for (const [id, iv, ms, from] of TFS) {
  const all = months(from, END).flatMap((m) => rows(iv, m)).sort((a, b) => a[0] - b[0]);
  const gaps = all.filter((r, i) => i && r[0] - all[i - 1][0] !== ms).length;
  const work = all.filter((r) => r[0] < FINAL), last = all.filter((r) => r[0] >= FINAL);
  info[id] = { candles: work.length, from: iso(work[0][0]), to: iso(work.at(-1)[0]), gaps, sha256: save('.data', id, work) };
  sealed[id] = { candles: last.length, from: iso(last[0][0]), to: iso(last.at(-1)[0]), sha256: save('.sealed', id, last) };
  console.log(id, info[id].candles, info[id].from, info[id].to, 'gaps', gaps, '| sealed', sealed[id].candles);
}
fs.writeFileSync(path.join(root, 'data/candles.json'), JSON.stringify(info, null, 1));
fs.writeFileSync(path.join(root, 'data/sealed.json'), JSON.stringify({ note: 'Final test: not read before the rules are frozen (data/plan.json)', sealedAt: new Date().toISOString(), ...sealed }, null, 1));
