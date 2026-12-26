/* node tools/after.mjs : 14 and 33 as the app reads them now (SOURCES.accounts and .traders of src/data/midlineFeed.js, given the exchange's old numbers in the form of its answers) → data/after.json: how long they stay on a side, every M5, and what it does to the cards, every hour */
import fs from 'node:fs'; import { SOURCES } from '../../../src/data/midlineFeed.js'; import { voteOf } from '../../../src/analyzers/midline.js';
const HERE = new URL('../', import.meta.url).pathname, P = JSON.parse(fs.readFileSync(`${HERE}.data/packed.json`)), V = JSON.parse(fs.readFileSync(`${HERE}.data/votes.json`)), M5 = 3e5, out = {}, r = (x, n = 1) => +x.toFixed(n);
const answer = (L, i) => { const x = []; for (let k = i - 23; k <= i; k++) if (L[k] !== null) x.push({ longShortRatio: L[k].toFixed(4), timestamp: P.t0 + k * M5 }); return x; };
const voteAt = (name, no, L, i) => { const T = P.t0 + i * M5, k = SOURCES[name].read(answer(L, i), { T, now: T + 4000 }); return k ? voteOf(no, k.marks[no]) : null; };
for (const [y, a, b] of [[2025, Date.UTC(2025, 0, 1), Date.UTC(2026, 0, 1)], [2026, Date.UTC(2026, 0, 1), Date.UTC(2026, 6, 14)]]) {
  const i0 = (a - P.t0) / M5, i1 = (b - P.t0) / M5, W = {}; out[y] = {};
  for (const [name, no, L] of [['accounts', 14, P.people], ['traders', 33, P.top]]) {
    const v = W[no] = []; for (let i = i0; i <= i1; i++) v.push(voteAt(name, no, L, i)); let side = 0, runs = 0; for (const x of v) if (x && x !== side) { side = x; runs++; }
    out[y][no] = { 'BUY %': r((100 * v.filter((x) => x > 0).length) / v.filter((x) => x).length, 0), 'on one side, hours on the average': r(v.length / runs / 12), 'no data %': r((100 * v.filter((x) => x === null).length) / v.length, 2), 'on the middle %': r((100 * v.filter((x) => x === 0).length) / v.length, 2) };
  }
  const q = [14, 33].map((no) => V.nos.indexOf(no)), lead = (x) => x.reduce((s, z) => s + (z ?? 0), 0), was = V[y], now = was.map((x, h) => x.with(q[0], W[14][12 * (h + 1)]).with(q[1], W[33][12 * (h + 1)])), other = was.filter((x, h) => lead(x) * lead(now[h]) < 0).length;
  out[y].cards = { 'BUY less SELL on the average, before': r(was.reduce((s, x) => s + lead(x), 0) / was.length, 2), after: r(now.reduce((s, x) => s + lead(x), 0) / now.length, 2), 'another card leads %': r((100 * other) / was.length), 'the same or equal %': r(100 - (100 * other) / was.length) };
}
fs.writeFileSync(`${HERE}data/after.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
