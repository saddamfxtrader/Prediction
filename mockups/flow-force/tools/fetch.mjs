/*
 * Real candles WITH their volume, taker buy volume and trade count, from Binance's public archive (data.binance.vision, no key;
 * research only, never the app): the archive's own monthly files, several at a time. Float64 rows [t (ms), o, h, l, c, v, bv, n].
 *   work   2021-01 .. 2026-05   .data/<name>.f64     learning years and the check half-year
 *   old    2018-01 .. 2020-12   .sealed/old/...      sealed: refused unless data/winner.json is committed
 *   now    2026-06 .. 2026-11   .sealed/now/...      sealed: the same (with the last 20 days of `work` before it, to warm up)
 * Names: M1 M5 M15 (BTCUSDT spot) · F5 (BTCUSDT USD-M futures, 5m) · D5 (BTCFDUSD spot, 5m). A month a market did not exist for is left out.
 *   node tools/fetch.mjs <scratch dir for the zips> <work|old|now> [names, comma separated]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [scratch, what = 'work', only] = process.argv.slice(2);
if (!scratch) throw new Error('usage: node fetch.mjs <scratch dir> [work|old|now] [M1,M5,M15,F5,D5]');
const SPAN = { work: ['2021-01', '2026-05', '.data'], old: ['2018-01', '2020-12', '.sealed/old'], now: ['2026-06', '2026-11', '.sealed/now'] }[what];
if (what !== 'work' && !execFileSync('git', ['-C', root, 'log', '--oneline', '--', 'data/winner.json']).toString().trim()) throw new Error('the sealed data is opened only after data/winner.json is committed');
const S = 'https://data.binance.vision/data/spot/monthly/klines', F = 'https://data.binance.vision/data/futures/um/monthly/klines';
const ALL = { M1: [S, 'BTCUSDT', '1m', 60_000], M5: [S, 'BTCUSDT', '5m', 300_000], M15: [S, 'BTCUSDT', '15m', 900_000], F5: [F, 'BTCUSDT', '5m', 300_000], D5: [S, 'BTCFDUSD', '5m', 300_000] };
const names = only ? only.split(',') : Object.keys(ALL);
fs.mkdirSync(scratch, { recursive: true });
fs.mkdirSync(path.join(root, SPAN[2]), { recursive: true });

const months = [];
for (let d = new Date(`${SPAN[0]}-01T00:00:00Z`); d <= new Date(`${SPAN[1]}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
const file = (id, ym) => path.join(scratch, `${id}-${ym}.zip`), none = [];
const jobs = names.flatMap((id) => months.map((ym) => ({ id, ym })));
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let j = jobs.pop(); j; j = jobs.pop()) {
    const zip = file(j.id, j.ym), [base, sym, iv] = ALL[j.id];
    if (fs.existsSync(zip)) continue;
    const { stdout } = await run('curl', ['-sS', '--retry', '4', '-w', '%{http_code}', '-o', `${zip}.part`, `${base}/${sym}/${iv}/${sym}-${iv}-${j.ym}.zip`]);
    if (stdout.trim() === '404') { none.push(`${j.id} ${j.ym}`); fs.rmSync(`${zip}.part`); continue; }
    if (stdout.trim() !== '200') throw new Error(`${j.id} ${j.ym}: ${stdout}`);
    fs.renameSync(`${zip}.part`, zip);
  }
}));
const iso = (t) => new Date(t).toISOString().slice(0, 16), out = path.join(root, 'data', `candles-${what}.json`), info = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : {};
for (const id of names) {
  const ms = ALL[id][3], all = [];
  for (const ym of months) {
    if (!fs.existsSync(file(id, ym))) continue;
    for (const line of execFileSync('unzip', ['-p', file(id, ym)], { maxBuffer: 1 << 30 }).toString('latin1').split('\n')) {
      const f = line.split(',');
      if (f.length < 10 || !/^\d+$/.test(f[0])) continue;
      const t = Number(f[0]); // t o h l c v closeTime quoteVol trades takerBuy
      all.push([t > 1e14 ? Math.round(t / 1000) : t, +f[1], +f[2], +f[3], +f[4], +f[5], +f[9], +f[8]]); // microseconds since 2025
    }
  }
  if (what === 'now') { // the 20 days before it (already known) come first, only to warm the engines up; tools/verdict.mjs counts from 1 June
    const raw = fs.readFileSync(path.join(root, '.data', `${id}.f64`)), k = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), since = Date.UTC(2026, 4, 12);
    for (let i = 0; i < k.length; i += 8) if (k[i] >= since) all.push([...k.subarray(i, i + 8)]);
  }
  all.sort((a, b) => a[0] - b[0]);
  const x = new Float64Array(all.length * 8);
  all.forEach((r, i) => x.set(r, 8 * i));
  const body = Buffer.from(x.buffer);
  fs.writeFileSync(path.join(root, SPAN[2], `${id}.f64`), body);
  info[id] = { market: `${ALL[id][1]} ${ALL[id][0] === F ? 'futures (USD-M)' : 'spot'} ${ALL[id][2]}`, candles: all.length, from: iso(all[0][0]), to: iso(all.at(-1)[0]), gaps: all.filter((r, i) => i && r[0] - all[i - 1][0] !== ms).length, sha256: crypto.createHash('sha256').update(body).digest('hex') };
  console.log(id, info[id].candles, info[id].from, info[id].to, 'gaps', info[id].gaps);
}
if (none.length) console.log('not in the archive:', none.length, none.sort().slice(0, 3).join(', '), '…');
fs.writeFileSync(out, JSON.stringify(info, null, 1));
