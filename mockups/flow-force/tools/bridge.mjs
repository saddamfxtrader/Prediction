/*
 * Hands this work's candles to the RSI work's bench without touching it: writes the five price columns where its lib/candles.js reads them
 * (its .data / .sealed, not in git), so its own state.mjs and after.mjs run as they are.   node tools/bridge.mjs <work|old|now>
 * 'old' (2018 .. 2020) and 'now' go through its 'sealed' folder one after the other; tools/state.mjs then renames what they keep.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DIR, ROOT, RSI_ROOT, floats } from '../lib/candles.js';

const set = process.argv[2] ?? 'work', to = path.join(RSI_ROOT, set === 'work' ? '.data' : '.sealed');
fs.mkdirSync(to, { recursive: true });
const known = set === 'work' ? JSON.parse(fs.readFileSync(path.join(RSI_ROOT, 'data/candles.json'))) : {};
for (const id of ['M1', 'M5', 'M15']) {
  const x = floats(path.join(ROOT, DIR[set], `${id}.f64`)), n = x.length / 8, y = new Float64Array(5 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) y[5 * i + k] = x[8 * i + k];
  const body = Buffer.from(y.buffer); fs.writeFileSync(path.join(to, `${id}.f64`), body);
  const sum = crypto.createHash('sha256').update(body).digest('hex');
  console.log(id, n, known[id] ? (known[id].sha256 === sum ? 'the very candles of the RSI work' : 'NOT the same candles') : sum.slice(0, 12));
}
