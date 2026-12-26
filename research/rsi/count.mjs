/*
 * The five-minute bet at every ENTRY of the RSI line, once (PLAN.md):   node research/rsi/count.mjs <the folder of fetch.mjs>     two to three minutes
 *  1 the whole time in long stretches: every close the app's own engine (src/analyzers/rsi.js) calls an entry or a setup
 *  2 each of those, and 4,000 closes more at random, again with what the page holds: the newest 999 finished candles of M5 and of M15. What this one says counts
 *  3 a bet at each entry, at once and a minute late, by research/paper/rule.mjs → bets.csv, run.txt
 */
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { rsiHistory, pullbackHistory } from '../../src/analyzers/rsi.js';
import { moved, won, MS } from '../paper/rule.mjs';

const FROM = Date.UTC(2019, 0, 1), END = Date.UTC(2026, 6, 14), KEPT = 999, WARM = 1500, LONG = 12_000, dir = isMainThread ? process.argv[2] : workerData.dir;
if (!dir) throw new Error('usage: node research/rsi/count.mjs <the folder of fetch.mjs>');
const columns = (id) => { const b = fs.readFileSync(path.join(dir, `${id}.f64`)); return new Float64Array(b.buffer, b.byteOffset, b.byteLength / 8); };
const candle = (x, i) => ({ t: x[5 * i], o: x[5 * i + 1], h: x[5 * i + 2], l: x[5 * i + 3], c: x[5 * i + 4] }), some = (x, a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => candle(x, a + i));
/** The first candle opening at t or later. */
const place = (x, t) => { let lo = 0, hi = x.length / 5; while (lo < hi) { const m = (lo + hi) >> 1; if (x[5 * m] < t) lo = m + 1; else hi = m; } return lo; };
/** The M15 candle that has just finished when the M5 candle opening at t has. */
const due = (t) => Math.floor((t + MS.M5) / MS.M15) * MS.M15 - MS.M15;

if (!isMainThread) {
  const five = columns('M5'), high = columns('M15'), n = five.length / 5;
  parentPort.on('message', ({ stretch, close }) => {
    if (stretch !== undefined) { // closes [stretch, stretch + LONG)
      const a = stretch - WARM, b = Math.min(n, stretch + LONG), list = some(five, a, b), P = pullbackHistory(rsiHistory(list, MS.M5), some(high, place(high, list[0].t) - KEPT, place(high, list.at(-1).t + MS.M5 - MS.M15 + 1)));
      parentPort.postMessage(P.rows.slice(WARM).flatMap((r, i) => (r.state === 'entry' || r.state === 'setup' ? [[stretch + i, r.state === 'entry' ? r.dir : 0]] : [])));
    } else {
      const t = five[5 * close], j = place(high, due(t) + 1), m15 = some(high, j - KEPT, j), P = pullbackHistory(rsiHistory(some(five, close - KEPT + 1, close + 1), MS.M5), m15), r = P?.rows.at(-1);
      parentPort.postMessage([close, m15.at(-1).t === due(t) && r?.state === 'entry' ? r.dir : 0]);
    }
  });
} else {
  const lines = [], say = (s = '') => { console.log(s); lines.push(s); }, iso = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  const workers = Array.from({ length: 4 }, () => new Worker(new URL(import.meta.url), { workerData: { dir } }));
  const all = (jobs) => { const out = []; let next = 0; return Promise.all(workers.map((w) => new Promise((ok, no) => {
    const go = () => (next < jobs.length ? w.postMessage(jobs[next++]) : ok());
    w.removeAllListeners('message'); w.on('error', no); w.on('message', (x) => { out.push(x); go(); }); go();
  }))).then(() => out); };
  const five = columns('M5'), n = five.length / 5, first = place(five, FROM - MS.M5), last = place(five, END - MS.M5);
  const long = new Map((await all(Array.from({ length: Math.ceil((last - first) / LONG) }, (_, k) => ({ stretch: first + k * LONG })))).flat().filter(([i]) => i < last));
  let seed = 20261225; const more = new Set(), rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  while (more.size < 4000) { const i = first + Math.floor(rnd() * (last - first)); if (!long.has(i)) more.add(i); }
  const page = new Map(await all([...long.keys(), ...more].map((close) => ({ close }))));
  workers.forEach((w) => w.terminate());
  const M1 = columns('M1'), m1 = { get: (t) => { const i = place(M1, t); return M1[5 * i] === t && t < END ? candle(M1, i) : undefined; } };
  const differ = [...page].filter(([i, d]) => d !== (long.get(i) ?? 0)), found = [...page].filter(([, d]) => d).sort((a, b) => a[0] - b[0]);
  const bets = [], none = [];
  for (const [i, side] of found) { const T = five[5 * i] + MS.M5, move = moved(m1, T), late = moved(m1, T, 1); (move === null || late === null ? none : bets).push({ T, side, move, late }); }
  say(`closes ${last - first}, ${iso(five[5 * first] + MS.M5)} → ${iso(five[5 * (last - 1)] + MS.M5)} UTC; the last minute opened: ${iso(M1[M1.length - 5])}`);
  say(`entries in long stretches ${[...long.values()].filter(Boolean).length}, setups ${[...long.values()].filter((d) => !d).length}; read again as the page does: ${page.size} closes, not the same: ${differ.length}${differ.length ? ` (${differ.map(([i, d]) => `${iso(five[5 * i] + MS.M5)} ${long.get(i) ?? 0} → ${d}`).join('; ')})` : ''}`);
  say(`entries that count ${found.length}; without a price at their start or end ${none.length}; bets ${bets.length}`);
  const D = (y, m = 0, d = 1) => Date.UTC(y, m, d), pc = (x) => (100 * x).toFixed(2);
  const learned = (T) => T >= D(2021) && T < D(2025, 11), chosen = (T) => T >= D(2025, 11) && T < D(2026, 5), unseen = (T) => !learned(T) && !chosen(T);
  const rows = [['NOT LEARNED', unseen], ['  2019 – 2020', (T) => T < D(2021)], ['  2026-06-01 → 07-13', (T) => T >= D(2026, 5)], ['LEARNED', learned], ['CHOSEN ON', chosen], ['all', () => true],
    ...[2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => [`year ${y}`, (T) => T >= D(y) && T < D(y + 1)])];
  for (const [name, take] of rows) {
    const l = bets.filter((b) => take(b.T)), at = ['move', 'late'].map((k) => { const r = won(l, 1, k); return `${pc(r.p)} % (${pc(r.low)} – ${pc(r.high)}) of ${r.n}, ${l.length - r.n} even`; });
    say(`${name.padEnd(22)} bets ${String(l.length).padStart(4)} on ${new Set(l.map((b) => Math.floor(b.T / 864e5))).size} days | at once ${at[0]} | a minute late ${at[1]}`);
  }
  const main = won(bets.filter((b) => unseen(b.T)), 1, 'late');
  say(`PASS needs the whole 95 % interval of NOT LEARNED, a minute late, over 50 %: ${pc(main.low)} – ${pc(main.high)} → ${main.low > 0.5 ? 'PASS' : 'NOT PASSED'}`);
  const here = path.dirname(new URL(import.meta.url).pathname);
  fs.writeFileSync(path.join(here, 'bets.csv'), `close (UTC),side,at once,a minute late\n${bets.map((b) => `${iso(b.T)},${b.side},${b.move},${b.late}`).join('\n')}\n`);
  fs.writeFileSync(path.join(here, 'run.txt'), `$ node research/rsi/count.mjs <folder>\n${lines.join('\n')}\n`);
}
