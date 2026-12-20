/*
 * Downloads real BTCUSDT spot 1-minute candles from Binance's public archive (data.binance.vision,
 * no key; the mockup and the test only, never the app) and keeps them as compact JSON:
 *   - development: 2026-03-01 → 2026-12-18 (monthly files, then daily ones for December)
 *     → mockups/doubles/.data/dev.json
 *   - hold-out:    2025-09-01 → 2026-02-28 → mockups/doubles/.sealed/holdout.json, with its sha256
 *     in mockups/doubles/data/sealed.json. The hold-out is NOT read by any tool while the rules are
 *     designed; tools/holdout.mjs reads it once, after data/freeze.json pins the rules.
 * Each candle: [t (ms), o, h, l, c, v]. Since 2025 the archive gives open times in microseconds:
 * they are turned into milliseconds. M5 and M15 are whole groups of these M1 candles (the app's own
 * M5 from Binance is the same aggregation; checked against the archive's 5m file for one month).
 *   node mockups/doubles/tools/fetch-archive.mjs <scratch dir for the zips>
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const scratch = process.argv[2];
if (!scratch) throw new Error('usage: node fetch-archive.mjs <scratch dir>');
fs.mkdirSync(scratch, { recursive: true });
const BASE = 'https://data.binance.vision/data/spot';

function get(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return true;
  for (let k = 0; k < 4; k++) {
    try {
      execFileSync('curl', ['-sSf', '--retry', '3', '-o', file, url], { stdio: ['ignore', 'ignore', 'pipe'] });
      return true;
    } catch (e) {
      if (String(e.stderr).includes('404')) return false;
    }
  }
  throw new Error(`download failed: ${url}`);
}

function rows(zip) {
  const csv = execFileSync('unzip', ['-p', zip], { maxBuffer: 1 << 30 }).toString('utf8');
  const out = [];
  for (const line of csv.split('\n')) {
    const f = line.split(',');
    if (f.length < 6 || !/^\d+$/.test(f[0])) continue;
    let t = Number(f[0]);
    if (t > 1e14) t = Math.round(t / 1000); // microseconds (2025 on) → ms
    out.push([t, +f[1], +f[2], +f[3], +f[4], +f[5]]);
  }
  return out;
}

function monthly(iv, ym) {
  const name = `BTCUSDT-${iv}-${ym}.zip`, file = path.join(scratch, name);
  return get(`${BASE}/monthly/klines/BTCUSDT/${iv}/${name}`, file) ? rows(file) : null;
}
function daily(iv, ymd) {
  const name = `BTCUSDT-${iv}-${ymd}.zip`, file = path.join(scratch, name);
  return get(`${BASE}/daily/klines/BTCUSDT/${iv}/${name}`, file) ? rows(file) : null;
}

const months = (from, to) => {
  const out = [];
  for (let d = new Date(`${from}-01T00:00:00Z`); d <= new Date(`${to}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1)) out.push(d.toISOString().slice(0, 7));
  return out;
};
const days = (from, to) => {
  const out = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
};

function join(parts) {
  const byT = new Map();
  for (const p of parts) for (const r of p ?? []) byT.set(r[0], r);
  const all = [...byT.values()].sort((a, b) => a[0] - b[0]);
  const gaps = all.filter((r, i) => i && r[0] - all[i - 1][0] !== 60_000);
  return { all, gaps: gaps.length, missingMin: gaps.reduce((s, r, i) => s, 0) };
}

function save(file, all, meta) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body = JSON.stringify({ ...meta, M1: all });
  fs.writeFileSync(file, body);
  return crypto.createHash('sha256').update(body).digest('hex');
}

// development
const devParts = [...months('2026-03', '2026-11').map((m) => monthly('1m', m)), ...days('2026-12-01', '2026-12-18').map((d) => daily('1m', d))];
const dev = join(devParts);
console.log('dev', dev.all.length, 'M1', new Date(dev.all[0][0]).toISOString(), '→', new Date(dev.all.at(-1)[0]).toISOString(), 'gaps', dev.gaps);
save(path.join(here, '../.data/dev.json'), dev.all, { made: 'Binance spot archive BTCUSDT 1m', part: 'development' });

// a check: the archive's own 5m candles of one month = groups of five 1m candles
{
  const m5 = monthly('5m', '2026-10'), m1 = monthly('1m', '2026-10');
  const by = new Map();
  for (const r of m1) {
    const t = Math.floor(r[0] / 300_000) * 300_000, g = by.get(t);
    if (!g) by.set(t, [t, r[1], r[2], r[3], r[4], r[5]]);
    else { g[2] = Math.max(g[2], r[2]); g[3] = Math.min(g[3], r[3]); g[4] = r[4]; g[5] += r[5]; }
  }
  let same = 0, diff = 0;
  for (const r of m5) {
    const g = by.get(r[0]);
    if (g && g[1] === r[1] && g[2] === r[2] && g[3] === r[3] && g[4] === r[4] && Math.abs(g[5] - r[5]) < 1e-6 * Math.max(1, r[5])) same++; else diff++;
  }
  console.log(`check 2026-10: 5m candles equal to five 1m candles: ${same}, different: ${diff}`);
}

// hold-out: downloaded and sealed, never read while designing
const hold = join(months('2025-09', '2026-02').map((m) => monthly('1m', m)));
const sha = save(path.join(here, '../.sealed/holdout.json'), hold.all, { made: 'Binance spot archive BTCUSDT 1m', part: 'hold-out (sealed)' });
const sealed = { file: 'mockups/doubles/.sealed/holdout.json', from: '2025-09-01', to: '2026-02-28', m1: hold.all.length, gaps: hold.gaps, sha256: sha,
  sealedAt: new Date().toISOString(), note: 'not read by any tool until data/freeze.json pins the rules (tools/holdout.mjs checks the hash and the freeze)' };
fs.writeFileSync(path.join(here, '../data/sealed.json'), JSON.stringify(sealed, null, 1));
console.log('hold-out sealed:', hold.all.length, 'M1 candles, sha256', sha.slice(0, 16));
