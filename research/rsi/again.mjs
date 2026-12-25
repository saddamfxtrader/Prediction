/*
 * The numbers of README.md once more, by code of its own (nothing of count.mjs or research/paper/rule.mjs):   node research/rsi/again.mjs
 * From bets.csv alone: how often each part was right, and its 95 % limits by drawing whole days again 4,000 times.
 * With the folder of fetch.mjs behind it, every bet's outcome is also read again from the one-minute prices.
 */
import fs from 'node:fs';

const bets = fs.readFileSync(new URL('bets.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((line) => {
  const [at, side, once, late] = line.split(',');
  return { at, t: Date.parse(`${at.replace(' ', 'T')}:00Z`), side: +side, once: +once, late: +late };
});
const parts = {
  'NOT LEARNED': (d) => d < '2021' || d >= '2026-06', '  2019 – 2020': (d) => d < '2021', '  2026-06-01 → 07-13': (d) => d >= '2026-06',
  LEARNED: (d) => d >= '2021' && d < '2025-12', 'CHOSEN ON': (d) => d >= '2025-12' && d < '2026-06',
  ...Object.fromEntries(['2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'].map((y) => [`year ${y}`, (d) => d.startsWith(y)])),
};
let s = 7;
const draw = (n) => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return Math.floor(((s >>> 0) / 4294967296) * n); };
for (const [name, take] of Object.entries(parts)) {
  const list = bets.filter((b) => take(b.at)), out = [];
  for (const k of ['once', 'late']) {
    const days = {};
    for (const b of list) if (b[k]) { const d = (days[b.at.slice(0, 10)] ??= [0, 0]); d[b[k] === b.side ? 0 : 1]++; }
    const D = Object.values(days), won = D.reduce((q, d) => q + d[0], 0), lost = D.reduce((q, d) => q + d[1], 0), seen = [];
    for (let i = 0; i < 4000; i++) { let w = 0, l = 0; for (let j = 0; j < D.length; j++) { const d = D[draw(D.length)]; w += d[0]; l += d[1]; } seen.push(w / (w + l)); }
    seen.sort((x, y) => x - y);
    out.push(`${won} right, ${lost} wrong, ${list.length - won - lost} even: ${((100 * won) / (won + lost)).toFixed(2)} % (${(100 * seen[100]).toFixed(1)} – ${(100 * seen[3899]).toFixed(1)})`);
  }
  console.log(`${name.padEnd(22)} at once ${out[0]} | a minute late ${out[1]}`);
}
if (process.argv[2]) {
  const raw = fs.readFileSync(`${process.argv[2]}/M1.f64`), row = new Map();
  for (let i = 0; i < raw.length; i += 40) row.set(raw.readDoubleLE(i), i);
  let wrong = 0;
  for (const b of bets) for (const [k, wait] of [['once', 0], ['late', 60_000]]) {
    const start = raw.readDoubleLE(row.get(b.t + wait) + 8), end = raw.readDoubleLE(row.get(b.t + wait + 240_000) + 32);
    if (Math.sign(end - start) !== b[k]) wrong++;
  }
  console.log(`outcomes read again from the prices: ${2 * bets.length}, not the same: ${wrong}`);
}
