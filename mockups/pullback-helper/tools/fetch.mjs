/*
 * The candles of the pictures, BTCUSDT spot, from Binance's public market data (data-api.binance.vision): → data/candles.json: { M1, M5, M15: finished
 * candles [t, o, h, l, c, v, bv] up to the last moment, S: { id: the 1-second candles of the running M5 candle, for the moments that show one } }.
 *   node tools/fetch.mjs
 */
import fs from 'node:fs';
import { MOMENTS, DATA } from '../lib/moments.mjs';
const MIN = 60_000, MS = { M1: MIN, M5: 5 * MIN, M15: 15 * MIN }, NAME = { M1: '1m', M5: '5m', M15: '15m' };
const at = MOMENTS.map((m) => Date.parse(m.at)), first = Math.min(...at), last = Math.max(...at);
async function klines(interval, ms, from, to) {
  const out = [];
  for (let t = from; t < to;) {
    const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${interval}&startTime=${t}&endTime=${to - 1}&limit=1000`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const k = await r.json();
    if (!k.length) break;
    for (const x of k) if (x[6] < to) out.push([x[0], +x[1], +x[2], +x[3], +x[4], +x[5], +x[9]]);
    t = k.at(-1)[0] + ms;
  }
  for (let i = 1; i < out.length; i++) if (out[i][0] - out[i - 1][0] !== ms) throw new Error(`a hole in ${interval}`);
  return out;
}
const D = { S: {} };
for (const [id, ms] of Object.entries(MS)) D[id] = await klines(NAME[id], ms, Math.floor(first / ms) * ms - 1000 * ms, Math.floor(last / ms) * ms);
for (const m of MOMENTS) { const now = Date.parse(m.at), T = Math.floor(now / MS.M5) * MS.M5; if (now - T >= 2000) D.S[m.id] = await klines('1s', 1000, T, now); }
fs.writeFileSync(DATA, JSON.stringify(D));
console.log(Object.entries(MS).map(([id]) => `${id} ${D[id].length}`).join(' · '), '| seconds', Object.values(D.S).map((x) => x.length).join(' '), '|', (fs.statSync(DATA).size / 1024).toFixed(0), 'KB');
