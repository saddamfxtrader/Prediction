/*
 * node research/ten/data.mjs <folder> <name> <from> <to> : the exchange's own public daily archives (data.binance.vision, no key) of the UTC days from … to (without `to`) as flat files of float64:
 *   <name>-m1.f64    a row a minute: o h l c v bv, spot's own M1 candles     <name>-sec.f64   up down net all (secondsOf of src/analyzers/ten.js) of that minute's 1-second candles
 *   <name>-late.f64  a row a minute: the price 5, 10, 30 and 60 seconds after it began           <name>-oi.f64    the futures' open interest at each M5 close
 *   <name>-book.f64  the lean of the futures' order book within 0.2 % of the price, the first look at or after each M5 close (none within 90 s: NaN)
 * A day whose file is not there leaves NaN and is told.
 */
import fs from 'node:fs'; import zlib from 'node:zlib'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import { secondsOf } from '../../src/analyzers/ten.js';
const run = promisify(execFile), DAY = 86_400_000, ROOT = 'https://data.binance.vision/data', [, , dir, name, from, to] = process.argv, T0 = Date.parse(from), days = (Date.parse(to) - T0) / DAY, n = days * 1440, n5 = days * 288 + 1;
const kept = `${dir}/zips`; fs.mkdirSync(kept, { recursive: true });
/** The one file in a zip. */
function unzip(b) { const e = b.lastIndexOf(Buffer.from('PK\x05\x06')), d = b.readUInt32LE(e + 16), size = b.readUInt32LE(d + 20), h = b.readUInt32LE(d + 42), at = h + 30 + b.readUInt16LE(h + 26) + b.readUInt16LE(h + 28), raw = b.subarray(at, at + size); return (b.readUInt16LE(d + 10) ? zlib.inflateRawSync(raw) : raw).toString('latin1'); }
async function rows(url) { const f = `${kept}/${url.split('/').at(-1)}`; if (!fs.existsSync(f)) try { await run('curl', ['-sS', '--fail', '--retry', '4', '-o', `${f}.part`, `${ROOT}/${url}`]); fs.renameSync(`${f}.part`, f); } catch { console.log('not there:', url); return []; } return unzip(fs.readFileSync(f)).split('\n').filter((l) => /^\d/.test(l)).map((l) => l.split(',')); }
const m1 = new Float64Array(6 * n).fill(NaN), sec = new Float64Array(4 * n), late = new Float64Array(4 * n).fill(NaN), oi = new Float64Array(n5).fill(NaN), book = new Float64Array(n5).fill(NaN), at = new Float64Array(n5).fill(Infinity);
async function day(i) {
  const d = new Date(T0 + i * DAY).toISOString().slice(0, 10), [K, S, M, B] = await Promise.all([rows(`spot/daily/klines/BTCUSDT/1m/BTCUSDT-1m-${d}.zip`), rows(`spot/daily/klines/BTCUSDT/1s/BTCUSDT-1s-${d}.zip`), rows(`futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-${d}.zip`), rows(`futures/um/daily/bookDepth/BTCUSDT/BTCUSDT-bookDepth-${d}.zip`)]);
  const by = new Map(), ms = (k) => (+k[0] > 1e14 ? +k[0] / 1000 : +k[0]);
  for (const k of K) m1.set([+k[1], +k[2], +k[3], +k[4], +k[5], +k[9]], 6 * ((ms(k) - T0) / 60_000));
  for (const k of S) { const t = ms(k), j = Math.floor((t - T0) / 60_000); (by.get(j) ?? by.set(j, []).get(j)).push({ t, c: +k[4], v: +k[5], bv: +k[9] }); }
  for (const [j, L] of by) { for (const b of L) { const s = [4000, 9000, 29000, 59000].indexOf(b.t % 60_000); if (s >= 0) late[4 * j + s] = b.c; } const s = secondsOf(L); sec.set([s.up, s.down, s.net, s.all], 4 * j); }
  for (const k of M) { const x = (Date.parse(`${k[0].replace(' ', 'T')}Z`) - T0) / 300_000; if (Number.isInteger(x) && x >= 0 && x < n5) oi[x] = +k[2]; }
  const looks = new Map(); for (const k of B) { const p = +k[1]; if (Math.abs(p) === 0.2) (looks.get(k[0]) ?? looks.set(k[0], {}).get(k[0]))[p < 0 ? 'b' : 'a'] = +k[3]; }
  for (const [w, { a, b }] of looks) { const t = Date.parse(`${w.replace(' ', 'T')}Z`) - T0, x = Math.floor(t / 300_000), after = t % 300_000; if (after <= 90_000 && x >= 0 && x < n5 && after < at[x] && a + b > 0) { at[x] = after; book[x] = (b - a) / (a + b); } }
}
let next = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (next < days) await day(next++); }));
let last = NaN, holes = 0; for (let j = 0; j < n; j++) { if (Number.isNaN(m1[6 * j + 3])) { holes++; m1.set([last, last, last, last, 0, 0], 6 * j); } last = m1[6 * j + 3]; }
for (const [k, x] of Object.entries({ m1, sec, late, oi, book })) fs.writeFileSync(`${dir}/${name}-${k}.f64`, Buffer.from(x.buffer));
console.log(`${days} days, minutes without a candle: ${holes}, closes without open interest: ${oi.filter(Number.isNaN).length}, without the book: ${book.filter(Number.isNaN).length}`);
