/*
 * Joins the downloaded Binance kline pages (BTCUSDT, 1m / 5m / 15m) into mockups/trendlines/data/candles.json.
 *
 *   node mockups/trendlines/tools/make-data.mjs <dir with 1m.N.json, 5m.N.json, 15m.N.json>
 *
 * The pages are what https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=..&limit=1000&endTime=..
 * returns (the public market-data host the app itself reads). Every candle is kept as the app parses
 * it (src/core/utils.js parseKline): [t, o, h, l, c, v, n, bv], oldest first, one per open time.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseKline } from '../../../src/core/utils.js';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node make-data.mjs <raw dir>');
const out = { made: 'real BTCUSDT candles, Binance public klines (data-api.binance.vision)', at: new Date().toISOString() };
for (const [id, iv] of [['M1', '1m'], ['M5', '5m'], ['M15', '15m']]) {
  const byT = new Map();
  for (const f of fs.readdirSync(dir).filter((n) => n.startsWith(`${iv}.`))) {
    for (const k of JSON.parse(fs.readFileSync(path.join(dir, f)))) byT.set(k[0], parseKline(k));
  }
  const all = [...byT.values()].sort((a, b) => a.t - b.t);
  out[id] = all.map((b) => [b.t, b.o, b.h, b.l, b.c, b.v, b.n, b.bv]);
  const ms = { M1: 6e4, M5: 3e5, M15: 9e5 }[id];
  const gaps = all.filter((b, i) => i && b.t - all[i - 1].t !== ms).length;
  console.log(id, all.length, 'candles', new Date(all[0].t).toISOString(), '→', new Date(all.at(-1).t).toISOString(), 'gaps', gaps);
}
const here = path.dirname(fileURLToPath(import.meta.url));
fs.writeFileSync(path.join(here, '../data/candles.json'), JSON.stringify(out));
