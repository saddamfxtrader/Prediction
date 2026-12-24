/*
 * Every second of the archive (2026-12-04 21:00 … 12-19 19:44 UTC) through the row's prototype, the finished candles arriving 2 s after their close as in the app:
 * how often each state is there, how long the pictures stand still, and the real moments of the mockups. → data/scan.json, data/moments.json
 *   ROWS_DATA=<folder of the 1-second days> node tools/scan.mjs      (four workers, about half a minute)
 */
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOT, structuresAt, secondsAt, second, DAY } from '../lib/market.mjs';
import { TrendlineRowFeed, ROWS } from '../lib/rowFeed.js';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';

const LATE = 2000, FROM = Date.parse('2026-12-04T21:00Z'), TO = Date.parse('2026-12-19T19:44Z');
/** What a timeframe's row says, without what only the tiny picture needs. */
const say = (r) => (r ? r.lines.map((L) => [L.d, L.st, L.n, L.x, L.live, L.sure, L.fails].join()).join('|') : 'na');
const has = (r, f) => r?.lines.some(f), calm = (r) => r && !has(r, (L) => L.live), only = (r, f) => r?.lines.length === 1 && f(r.lines[0]);
const main = (L) => L.main && !L.live && !L.fails;
/** The moments: a = the timeframe it is about, b = the other one. */
const WANT = {
  forming: (a, b) => only(a, (L) => L.st === 'forming' && !L.live) && calm(b) && b.lines.length === 1,
  strong: (a, b) => only(a, (L) => L.d > 0 && L.st === 'strong' && main(L)) && calm(b) && b.lines.length === 1,
  both: (a, b) => a?.lines.length === 2 && a.lines.every(main) && calm(b),
  touch: (a, b) => a?.lines.length <= 2 && has(a, (L) => L.live === 'touch' && L.n >= 3 && L.d > 0) && calm(b) && b.lines.length,
  pierce: (a, b) => a?.lines.length <= 2 && has(a, (L) => L.live === 'pierce' && L.n >= 3 && Math.abs(L.x) >= 0.1) && calm(b) && b.lines.length,
  breaking: (a, b) => a?.lines.length <= 2 && has(a, (L) => L.live === 'break' && L.n >= 3) && calm(b) && b.lines.length,
  fresh: (a, b) => a?.lines.length <= 2 && has(a, (L) => L.st === 'broken' && !L.sure && !L.fails) && calm(a) && calm(b) && b.lines.length,
  real: (a, b) => only(a, (L) => L.st === 'broken' && L.sure && !L.live && !L.fails) && calm(b) && b.lines.length === 1,
  retest: (a, b) => a?.lines.length <= 2 && has(a, (L) => L.st === 'retest') && calm(a) && calm(b) && b.lines.length,
  retesting: (a, b) => a?.lines.length <= 2 && has(a, (L) => L.live === 'retest') && calm(b) && b.lines.length,
  falsebreak: (a, b) => a?.lines.length <= 2 && has(a, (L) => L.fails && !gone(L)) && calm(a) && calm(b) && b.lines.length,
  three: (a, b) => a?.lines.length === 3 && calm(a) && calm(b) && b.lines.length,
  against: (a, b) => a?.lines.length === 1 && b?.lines.length === 1 && calm(a) && calm(b) && gone(a.lines[0]) && gone(b.lines[0]) && a.lines[0].sure && b.lines[0].sure && a.lines[0].d === 1 && b.lines[0].d === -1,
  none: (a, b) => a?.lines.length === 0 && b?.lines.length === 0,
};
const gone = (L) => L.st === 'broken' || L.st === 'retest';

if (!isMainThread) {
  const { from, to } = workerData, out = { seconds: 0, states: {}, live: {}, lines: {}, changes: {}, words: {}, gapNull: 0, holes: 0, runs: {}, most: 0 };
  let now = from; const seconds = secondsAt(0); seconds.bars.get = (t) => (t + 1000 <= now && t >= now - 600_000 ? second(t) : undefined);
  const feed = new TrendlineRowFeed({ structures: null, seconds }), last = {}, open = {}, add = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };
  for (; now < to; now += 1000) {
    feed.structures = structuresAt(now, LATE);
    const R = feed.value({ now }); out.seconds++;
    for (const { id, ms } of ROWS) {
      const r = R[id], S = say(r); if (!r) { out.gapNull++; continue; }
      add(out.lines, `${id} ${r.lines.length}`);
      for (const L of r.lines) { add(out.states, `${id} ${L.st}${L.st === 'broken' ? (L.sure ? ' real' : ' may fail') : ''}`); if (L.live) add(out.live, `${id} ${L.live}`); if (L.fails) add(out.states, `${id} (failed break)`); out.most = Math.max(out.most, Math.abs(L.x)); }
      const c = now % ms, turn = c < 1000 || (c >= LATE && c < LATE + 1000); // (a new candle, or its finished one arriving)
      if (last[id] !== undefined && last[id].S !== S) add(out.changes, `${id} ${turn ? 'at a close' : 'within a candle'}`);
      const W = r.lines.map((L) => [L.d, L.st, L.live, L.sure]).join('|'); if (last[id] !== undefined && last[id].W !== W) add(out.words, `${id} ${turn ? 'at a close' : 'within a candle'}`);
      // the same distances, only rounded: what the hold saves
      const raw = r.lines.map((L) => L.x).join(); last[id] = { S, W, raw };
    }
    for (const [k, f] of Object.entries(WANT)) for (const [a, b] of [['M1', 'M15'], ['M15', 'M1']]) {
      const key = `${k} ${a}`, yes = f(R[a], R[b]), run = open[key];
      if (yes && !run) open[key] = now;
      else if (!yes && run) { const n = (now - run) / 1000; (out.runs[key] ??= []).push([run, n]); out.runs[key].sort((p, q) => q[1] - p[1]); out.runs[key].length = Math.min(12, out.runs[key].length); add(out.runs, `# ${key}`); delete open[key]; }
    }
  }
  parentPort.postMessage(out);
} else {
  const parts = 4, step = Math.ceil((TO - FROM) / parts / 900_000) * 900_000, t0 = performance.now();
  const res = await Promise.all(Array.from({ length: parts }, (_, i) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { from: FROM + i * step, to: Math.min(TO, FROM + (i + 1) * step) } }); w.on('message', ok); w.on('error', no); })));
  const sum = {}; for (const r of res) for (const [k, v] of Object.entries(r)) { if (k === 'runs') continue; if (k === 'most') sum[k] = Math.max(sum[k] ?? 0, v); else if (typeof v === 'number') sum[k] = (sum[k] ?? 0) + v; else { sum[k] ??= {}; for (const [q, n] of Object.entries(v)) sum[k][q] = (sum[k][q] ?? 0) + n; } }
  const runs = {}, times = {}; for (const r of res) for (const [k, v] of Object.entries(r.runs)) { if (k.startsWith('#')) times[k.slice(2)] = (times[k.slice(2)] ?? 0) + v; else runs[k] = [...(runs[k] ?? []), ...v].sort((a, b) => b[1] - a[1]).slice(0, 12); }
  console.log(JSON.stringify(sum, null, 1)); console.log(times);
  fs.writeFileSync(path.join(ROOT, 'data/scan.json'), JSON.stringify({ from: FROM, to: TO, ...sum, momentsFound: times }, null, 1));
  fs.writeFileSync(path.join(process.env.ROWS_DATA ?? ROOT, 'runs.json'), JSON.stringify(runs));
  for (const [k, v] of Object.entries(runs)) console.log(k.padEnd(16), v.slice(0, 4).map(([t, n]) => `${new Date(t).toISOString().slice(5, 19)} ${n}s`).join('  '));
  console.log(((performance.now() - t0) / 1000).toFixed(0), 's');
}
