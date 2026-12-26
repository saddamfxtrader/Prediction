/* node mockups/expected-move/tools/fetch.mjs : BTCUSDT M5 of 2024-12-25 … 2026-07-13 → .data/m5.json (not in git). Public address, no key. */
import fs from 'node:fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile), M5 = 3e5, A = Date.UTC(2024, 11, 25), B = Date.UTC(2026, 6, 14), at = []; for (let t = A; t < B; t += 1000 * M5) at.push(t);
const out = []; let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (next < at.length) { const i = next++, u = `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=5m&limit=1000&startTime=${at[i]}&endTime=${Math.min(B, at[i] + 1000 * M5) - 1}`; const { stdout } = await run('curl', ['-sS', '--retry', '3', '-m', '30', '--compressed', u], { maxBuffer: 1 << 26 }); out[i] = JSON.parse(stdout).map((k) => [k[0], +k[1], +k[2], +k[3], +k[4], +k[5]]); } }));
const all = out.flat(); let holes = 0; for (let i = 1; i < all.length; i++) if (all[i][0] - all[i - 1][0] !== M5) holes++;
fs.writeFileSync(new URL('../.data/m5.json', import.meta.url), JSON.stringify(all)); console.log(all.length, 'candles', new Date(all[0][0]).toISOString(), new Date(all.at(-1)[0]).toISOString(), 'holes', holes);
