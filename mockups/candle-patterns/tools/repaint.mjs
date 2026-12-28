/*
 * No repaint, what one candle costs, and how much of the time each kind is on the chart. The app's own window (the last 999 finished M5 candles) at every close of
 * the development data against one long run over all of it: every pattern the window holds must be the long run's, with the same life up to that close, and none
 * may be missing.   node mockups/candle-patterns/tools/repaint.mjs      four workers, under a minute → data/repaint.json
 */
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { candleHistory, candleReading, CD_KEEP } from '../../../src/analyzers/candlePatterns.js';
import { engulfHistory } from '../../../src/analyzers/engulfing.js';

const HERE = new URL('../', import.meta.url).pathname, JOBS = 4, KEYS = ['windows', 'compared', 'differ', 'missing', 'ms', 'eng', 'pin', 'star', 'in', 'two', 'any'];
if (isMainThread) {
  const parts = await Promise.all(Array.from({ length: JOBS }, (_, k) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: k }).on('message', ok).on('error', no))));
  const S = Object.fromEntries(KEYS.map((k) => [k, parts.reduce((a, p) => a + p[k], 0)])), share = (k) => +((100 * S[k]) / S.windows).toFixed(1);
  const out = { windows: S.windows, compared: S.compared, differ: S.differ, missing: S.missing, msPerCandle: +(S.ms / S.windows).toFixed(3), shownPercent: Object.fromEntries(['eng', 'pin', 'star', 'in', 'two', 'any'].map((k) => [k, share(k)])) };
  console.log(out); fs.writeFileSync(`${HERE}data/repaint.json`, JSON.stringify(out, null, 1));
} else {
  const raw = fs.readFileSync(`${HERE}../divergence-rows/.data/btc-m1.f64`), F = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), i0 = (Date.UTC(2025, 8, 1) - F[0]) / 6e4, i1 = (Date.UTC(2026, 6, 13) - F[0]) / 6e4, bars = [];
  for (let i = i0; i < i1; i += 5) { let h = -Infinity, l = Infinity; for (let q = i; q < i + 5; q++) { h = Math.max(h, F[7 * q + 2]); l = Math.min(l, F[7 * q + 3]); } bars.push({ t: F[7 * i], o: F[7 * i + 1], h, l, c: F[7 * i + 32] }); }
  const W = 999, long = candleHistory(bars, { all: true }).pats, byId = new Map(long.map((P) => [P.id, P])), R = Object.fromEntries(KEYS.map((k) => [k, 0]));
  let first = 0;
  for (let e = W + workerData; e <= bars.length; e += JOBS) {
    const base = e - W, last = e - 1, w = bars.slice(base, e), t0 = performance.now(), H = candleHistory(w);
    R.ms += performance.now() - t0; R.windows++;
    const seen = new Set();
    for (const P of H.pats) {
      const L = byId.get(P.id), ended = L?.end != null && L.end <= last; seen.add(P.id); R.compared++;
      const same = L && L.i === P.i + base && L.hi === P.hi && L.lo === P.lo && Math.abs(L.a - P.a) < 1e-6 * L.a && (P.end == null ? !ended : ended && L.end === P.end + base) && P.s === (L.kind === 'in' && !ended ? 0 : L.s) && P.st === (L.kind !== 'in' && ended ? 'failed' : 'fresh');
      if (!same) R.differ++;
    }
    while (first < long.length && last - long[first].i > CD_KEEP.fresh) first++;
    for (let q = first; q < long.length && long[q].i <= last; q++) if (!seen.has(long[q].id)) R.missing++;
    const { turn, inside } = candleReading(H, engulfHistory(w));
    if (turn.pat) R[turn.pat.kind]++;
    if (inside.pat) R.in++;
    if (turn.pat && inside.pat) R.two++;
    if (turn.pat || inside.pat) R.any++;
  }
  parentPort.postMessage(R);
}
