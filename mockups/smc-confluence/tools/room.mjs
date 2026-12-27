/* node tools/room.mjs : where the candles leave room on the chart: how often a candle stands in each corner's box, over real M5 closes of a year (the floating window's 49 candles, 23.7 px each, 466 px high; line 79 px). → data/room.json */
import { writeFileSync } from 'node:fs'; import { candles, YEAR } from '../lib/data.mjs';
const { m5 } = candles(YEAR.from, YEAR.to), N = 49, SLOT = 23.7, H = 466, LINE = 79, boxes = { 'one line (270 x 28 px)': [270, 28], 'a tile (270 x 79 px)': [270, 79] }, out = {};
for (const [name, [w, h]] of Object.entries(boxes)) { const k = Math.ceil(w / SLOT), hit = { 'top left': 0, 'top middle': 0, 'top right': 0, 'bottom left': 0, 'bottom middle': 0, 'bottom right': 0 }; let n = 0;
  for (let q = N; q < m5.length; q += 97) { const list = m5.slice(q - N, q), hi = Math.max(...list.map((b) => b.h)), lo = Math.min(...list.map((b) => b.l)), d = ((hi - lo) * h) / H, at = { left: list.slice(0, k), middle: list.slice((N - k) >> 1, ((N - k) >> 1) + k), right: list.slice(-k) }; n++;
    for (const [side, part] of Object.entries(at)) { if (part.some((b) => b.h > hi - d)) hit[`top ${side}`]++; if (part.some((b) => b.l < lo + d)) hit[`bottom ${side}`]++; } }
  out[name] = Object.fromEntries(Object.entries(hit).map(([key, v]) => [key, `${((100 * v) / n).toFixed(0)} %`])); out[name].closes = n; }
console.table(out); writeFileSync(new URL('../data/room.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
