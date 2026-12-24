/*
 * The app's own code (src/) on the real archive, 2026-12-04 21:00 … 12-19 19:44 UTC → data/check-app.json     ROWS_DATA=… node tools/check-app.mjs   (four workers, about a minute)
 *  1. the M5 chart's trendlines at every M5 close of the archive, this app beside the one before it (commit BEFORE, taken from git), with the new rows read in between: the same, value for value;
 *  2. the M1 and M15 rows at every second against trendlineHistory and trendlineReading called directly, the running candle made here another way (carried on second by second);
 *  3. at every close a reload (a new feed): what the closed candles say is the same; and within a candle it never changes;
 *  4. the turn of a candle, before its finished candle is here (2 s): nothing changes;
 *  5. what it costs: a new M1 or M15 candle, and a look in between.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOT, REPO, C, MS, structuresAt, second, finished } from '../lib/market.mjs';
import { TrendlineRowFeed } from '../../../src/data/trendlineRowFeed.js';
import { TrendlineFeed } from '../../../src/data/trendlineFeed.js';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';
const BEFORE = '4236bc5', LATE = 2000, FROM = Date.parse('2026-12-04T21:00Z'), TO = Date.parse('2026-12-19T19:44Z'), IDS = ['M1', 'M15'];
if (!isMainThread) {
  const { from, to, old, i5, n5 } = workerData, out = { m5: { closes: 0, readings: 0, differs: 0, drawnDiffers: 0 }, rows: { seconds: 0, lines: 0, live: 0, wordsDiffer: 0, distanceDiffers: 0 }, reload: { closes: 0, differs: 0, changedInACandle: 0 }, turn: { turns: 0, changed: 0 }, ms: { m1: [], m15: [], look: [] } };
  // 1. every M5 close
  const load = (f) => import(pathToFileURL(path.join(old, 'src', f)).href), A = { ...await load('analyzers/trendlines.js'), ...await load('data/trendlineFeed.js'), ...await load('ui/trendDraw.js') }, B = await import('../../../src/ui/trendDraw.js'), was = new A.TrendlineFeed(), is = new TrendlineFeed(), beside = new TrendlineRowFeed({ seconds: { bars: new Map() } }), k5 = C.M5;
  for (let e = Math.max(60, Math.floor((i5 * k5.length) / n5)); e < Math.floor(((i5 + 1) * k5.length) / n5); e++) {
    const list = k5.slice(Math.max(0, e - 999), e), h0 = A.trendlineHistory(list), h1 = trendlineHistory(list), b = k5[e]; out.m5.closes++;
    if (e % 4 === 0) { beside.structures = structuresAt(b.t); beside.value({ now: b.t }); }
    for (const run of [null, { h: Math.max(b.o, b.c), l: b.o, c: b.c }, b]) { const x = was.value({ history: h0, running: run }), y = is.value({ history: h1, running: run }); out.m5.readings++; if (JSON.stringify(x) !== JSON.stringify(y)) out.m5.differs++; if (JSON.stringify(A.trendlinesOf(x)) !== JSON.stringify(B.trendlinesOf(y))) out.m5.drawnDiffers++; }
  }
  // 2 … 5. every second
  let now = from; const seconds = { bars: { get: (t) => (t + 1000 <= now && t >= now - 600_000 ? second(t) : undefined) } }, feed = new TrendlineRowFeed({ seconds }), own = { M1: {}, M15: {} };
  for (; now < to; now += 1000) {
    feed.structures = structuresAt(now, LATE); const turned = IDS.filter((id) => (now - LATE) % MS[id] < 1000), t0 = performance.now(), R = feed.value({ now }), took = performance.now() - t0; out.rows.seconds++;
    (turned.includes('M15') ? out.ms.m15 : turned.length ? out.ms.m1 : out.ms.look).push(took);
    const again = turned.length ? new TrendlineRowFeed({ seconds, structures: feed.structures }).value({ now }) : null; if (again) out.reload.closes += turned.length;
    for (const id of IDS) {
      const O = own[id], end = Math.floor((now - LATE - C[id][0].t) / MS[id]);
      if (O.end !== end) { const list = finished(id, now - LATE), H = trendlineHistory(list); Object.assign(O, { end, H, open: H.t + MS[id], at: H.t + MS[id], h: -Infinity, l: Infinity, c: null, prev: null, shown: null }); }
      for (; O.at < Math.min(now, O.open + MS[id]); O.at += 1000) { const b = second(O.at); if (b.n) { O.h = Math.max(O.h, b.h); O.l = Math.min(O.l, b.l); O.c = b.c; } }
      const run = O.c === null ? null : { h: O.h, l: O.l, c: O.c }, D = trendlineReading(O.H, run, O.prev), r = R[id]; O.prev = D;
      const words = r && JSON.stringify(r.lines.map((L) => [L.d, L.st, L.n, L.sure, L.fails, L.live])), closed = r && JSON.stringify(r.lines.map((L) => [L.d, L.st, L.n, L.sure, L.fails]));
      if (words !== JSON.stringify(D.lines.map((L) => [L.d, L.st, L.touches.length, L.sure, L.fails.length, L.live]))) out.rows.wordsDiffer++;
      else D.lines.forEach((L, i) => { out.rows.lines++; if (L.live) out.rows.live++; const x = ((run ? run.c : O.H.c) - (L.p0 + L.s * (L.b0 + (run ? 1 : 0)))) / D.a, y = r.lines[i].x, beyond = L.live === 'pierce' || L.live === 'break'; if (beyond ? L.d * y > 0 || Math.abs(x - y) > 0.2 : Math.abs(x - y) > 0.1 + 1e-9) out.rows.distanceDiffers++; });
      if (again && turned.includes(id) && closed !== JSON.stringify(again[id].lines.map((L) => [L.d, L.st, L.n, L.sure, L.fails]))) out.reload.differs++;
      if (O.shown !== null && O.shown !== closed) out.reload.changedInACandle++; O.shown = closed;
      const sig = JSON.stringify(r), c = now % MS[id]; if (c >= 1000 && c < LATE && O.sig !== undefined) { out.turn.turns++; if (O.sig !== sig) out.turn.changed++; } O.sig = sig;
    }
  }
  parentPort.postMessage(out);
} else {
  const n = 4, old = fs.mkdtempSync(path.join(os.tmpdir(), 'rows-was-')), t0 = performance.now(); execSync(`git archive ${BEFORE} src package.json | tar -x -C ${old}`, { cwd: REPO });
  const step = Math.ceil((TO - FROM) / n / 900_000) * 900_000, sum = {}, add = (a, b) => { for (const [k, v] of Object.entries(b)) if (Array.isArray(v)) a[k] = (a[k] ?? []).concat(v); else if (typeof v === 'object') add((a[k] ??= {}), v); else a[k] = (a[k] ?? 0) + v; };
  for (const r of await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { from: FROM + i * step, to: Math.min(TO, FROM + (i + 1) * step), old, i5: i, n5: n } }); w.on('message', ok); w.on('error', no); })))) add(sum, r);
  for (const [k, v] of Object.entries(sum.ms)) { v.sort((a, b) => a - b); sum.ms[k] = { times: v.length, median: +v[v.length >> 1].toFixed(3), p99: +v[Math.floor(0.99 * v.length)].toFixed(3) }; }
  fs.rmSync(old, { recursive: true }); fs.writeFileSync(path.join(ROOT, 'data/check-app.json'), JSON.stringify(sum, null, 1)); console.log(JSON.stringify(sum), ((performance.now() - t0) / 1000).toFixed(0), 's');
}
