/*
 * The mockup's real candles (BTCUSDT, Binance public klines from data-api.binance.vision, the
 * market-data host the app itself reads; the mockup only) → mockups/doubles/data/candles.json, in the
 * shape mockups/trendlines/lib/sim.js reads: [t, o, h, l, c, v, n, bv] per candle, as the app parses
 * them (src/core/utils.js parseKline). The replay runs over the last REPLAY_DAYS days; before them as
 * many candles as the app's engines keep (999 M1, 999 M5, 999 M15).
 *   node mockups/doubles/tools/make-data.mjs [end ISO time, default: now]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseKline } from '../../../src/core/utils.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPLAY_DAYS = 14;
const end = process.argv[2] ? Date.parse(process.argv[2]) : Date.now();
const startReplay = Math.floor((end - REPLAY_DAYS * 86_400_000) / 86_400_000) * 86_400_000;
const need = { M1: ['1m', 60_000], M5: ['5m', 300_000], M15: ['15m', 900_000] };
const out = { made: 'real BTCUSDT candles, Binance public klines (data-api.binance.vision)', at: new Date().toISOString(), replayFrom: startReplay };
for (const [id, [iv, ms]] of Object.entries(need)) {
  const from = startReplay - 1000 * ms - 3_600_000;
  const byT = new Map();
  let to = end;
  while (to > from) {
    const url = `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=1000&endTime=${to}`;
    const page = JSON.parse(execFileSync('curl', ['-sSf', '--retry', '3', url], { maxBuffer: 1 << 28 }).toString());
    if (!page.length) break;
    for (const k of page) byT.set(k[0], parseKline(k));
    to = page[0][0] - 1;
  }
  // only finished candles (the running one is made of M1 candles by the mockup, as the app makes it of seconds)
  const all = [...byT.values()].filter((b) => b.t >= from && b.t + ms <= end).sort((a, b) => a.t - b.t);
  out[id] = all.map((b) => [b.t, b.o, b.h, b.l, b.c, b.v, b.n, b.bv]);
  const gaps = all.filter((b, i) => i && b.t - all[i - 1].t !== ms).length;
  console.log(id, all.length, new Date(all[0].t).toISOString(), '→', new Date(all.at(-1).t).toISOString(), 'gaps', gaps);
}
fs.writeFileSync(path.join(here, '../data/candles.json'), JSON.stringify(out));
