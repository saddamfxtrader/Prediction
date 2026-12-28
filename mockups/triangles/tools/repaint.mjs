/*
 * No repaint, and what one candle costs. The app's own window (the last 999 finished M5 candles) at every [step]th close of the development data against one long
 * run over all of it: every pattern the window holds must be the long run's, point for point, with the same life up to that close, and none may be missing.
 *   node mockups/triangles/tools/repaint.mjs [step=4]      four workers, under a minute → data/repaint.json
 */
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { triangleHistory, TR_KEEP } from '../../../src/analyzers/triangles.js';
import { pennantHistory, PN_KEEP } from '../../../src/analyzers/pennants.js';
import { tripleHistory, TP_KEEP } from '../../../src/analyzers/triples.js';

const HERE = new URL('../', import.meta.url).pathname, JOBS = 4;
if (isMainThread) {
  const step = Number(process.argv[2] ?? 4), parts = await Promise.all(Array.from({ length: JOBS }, (_, k) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { k, step } }).on('message', ok).on('error', no)))), out = {};
  for (const name of Object.keys(parts[0])) { const s = (f) => parts.reduce((a, p) => a + p[name][f], 0); out[name] = { windows: s('windows'), compared: s('compared'), differ: s('differ'), missing: s('missing'), msPerCandle: +(s('ms') / s('windows')).toFixed(2) }; }
  console.log(out); fs.writeFileSync(`${HERE}data/repaint.json`, JSON.stringify(out, null, 1));
} else {
  const raw = fs.readFileSync(`${HERE}../divergence-rows/.data/btc-m1.f64`), F = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), i0 = (Date.UTC(2025, 8, 1) - F[0]) / 6e4, i1 = (Date.UTC(2026, 6, 13) - F[0]) / 6e4, bars = [], out = {};
  for (let i = i0; i < i1; i += 5) { let h = -Infinity, l = Infinity; for (let q = i; q < i + 5; q++) { h = Math.max(h, F[7 * q + 2]); l = Math.min(l, F[7 * q + 3]); } bars.push({ t: F[7 * i], o: F[7 * i + 1], h, l, c: F[7 * i + 32] }); }
  const W = 999, INDEX = ['fi', 'ti', 'bi', 'di', 'ei', 'x', 'x0', 'x1', 'i1', 'm1', 'i2', 'm2', 'i3', 'born'], LIFE = new Set(['st', 'why', 'ci', 'end', 'np', 'tp', 's', 'tip', 'up', 'lo', ...INDEX]);
  const near = (a, b) => a === b || Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a));
  for (const [name, run, KEEP] of [['triangles', triangleHistory, TR_KEEP], ['pennants', pennantHistory, PN_KEEP], ['triples', tripleHistory, TP_KEEP]]) {
    const long = run(bars, { all: true }).pats, byId = new Map(long.map((P) => [P.id, P])), R = (out[name] = { windows: 0, compared: 0, differ: 0, missing: 0, ms: 0 });
    let first = 0;
    for (let e = W + workerData.k * workerData.step; e <= bars.length; e += workerData.step * JOBS) {
      const base = e - W, last = e - 1, w = bars.slice(base, e), t0 = performance.now(), pats = run(w).pats;
      R.ms += performance.now() - t0; R.windows++;
      const seen = new Set();
      for (const P of pats) {
        const L = byId.get(P.id); seen.add(P.id); R.compared++;
        const ended = L?.end != null && L.end <= last, broke = L?.ci != null && L.ci <= last;
        const same = L && INDEX.every((k) => P[k] === undefined || L[k] === P[k] + base) && Object.keys(P).every((k) => LIFE.has(k) || (typeof P[k] === 'number' ? near(P[k], L[k]) : P[k] === L[k]))
          && (P.tip === undefined || near(P.tip + base, L.tip)) && (!P.up || (near(P.up.p, L.up.p) && near(P.up.k, L.up.k) && P.up.i + base === L.up.i && near(P.lo.p, L.lo.p) && near(P.lo.k, L.lo.k) && P.lo.i + base === L.lo.i))
          && (P.end == null ? !ended : ended && P.end + base === L.end && P.st === L.st && P.why === L.why) && (P.ci == null ? !broke : broke && P.ci + base === L.ci && P.s === L.s && near(P.np, L.np) && near(P.tp, L.tp));
        if (!same) R.differ++;
      }
      while (first < long.length && (long[first].end ?? 1e9) < last - 10) first++;
      for (let q = first; q < long.length && long[q].born <= last; q++) { const L = long[q], ended = L.end != null && L.end <= last; if (!seen.has(L.id) && (!ended || last - L.end <= (L.st === 'void' ? KEEP.void : KEEP.end))) R.missing++; }
    }
  }
  parentPort.postMessage(out);
}
