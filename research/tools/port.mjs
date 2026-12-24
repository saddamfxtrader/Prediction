/*
 * The app's engine (src/analyzers/structureScore.js) against the research's (lib/structureScore.js with lib/final.js): the same number at many real moments.
 *   node research/tools/port.mjs           the repository's December candles, every 7th minute (no download)
 *   SMC_DATA=… node research/tools/port.mjs all    also 1258 moments of the 560 days the numbers were chosen on
 */
import fs from 'node:fs'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
import { prepare, scoreAt as old } from '../lib/structureScore.js'; import { FINAL } from '../lib/final.js';
import { scoreHistory, scoreAt, SCORE_TFS as TFS, SCORE_MS as MS } from '../../src/analyzers/structureScore.js';
const PARTS = 4;
function compare(C, times, R) {
  const cut = (tf, asOf) => { const L = C[tf]; let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].t + MS[tf] <= asOf) lo = m + 1; else hi = m; } return L.slice(Math.max(0, lo - 999), lo); };
  for (const asOf of times) {
    const now = Object.fromEntries(TFS.map((tf) => [tf, cut(tf, asOf)])), a = old(prepare(now, FINAL), asOf, { detail: true }), b = scoreAt(Object.fromEntries(TFS.map((tf) => [tf, scoreHistory(now[tf], tf)])), asOf, { detail: true });
    R.n++; const gap = a.bull == null && b.bull == null ? 0 : Math.abs((a.bull ?? NaN) - (b.bull ?? NaN)), A = a.ledger.filter((q) => q.v > 0), Bs = b.ledger.filter((q) => q.value > 0);
    R.items += A.length; if (!(gap <= 1e-9) || a.status !== b.status || a.bullPct !== b.bullPct) { R.wrong++; R.first ??= { asOf: new Date(asOf).toISOString(), a: a.bull, b: b.bull }; } R.worst = Math.max(R.worst, gap);
    const by = new Map(Bs.map((q) => [q.id.replace('@', '#'), q])); if (A.length !== Bs.length) R.rows++;
    for (const q of A) { const p = by.get(q.id); if (!p || p.state !== q.state || ['q', 'm', 'u', 'c', 'd', 'n', 'base', 'final'].some((k) => Math.abs(p[k] - q[k]) > 1e-9)) { R.rows++; R.row ??= [q, p]; } }
  }
}
if (!isMainThread) {
  const { part, all } = workerData, R = { n: 0, items: 0, wrong: 0, rows: 0, worst: 0 };
  const D = JSON.parse(fs.readFileSync(new URL('../../mockups/trendlines/data/candles.json', import.meta.url))), C = Object.fromEntries(TFS.map((tf) => [tf, D[tf].map(([t, o, h, l, c, v, , bv]) => ({ t, o, h, l, c, v, bv }))]));
  const times = []; for (let t = C.M1[0].t + 500 * 60_000, k = 0; t < C.M15.at(-1).t; t += 7 * 60_000, k++) if (k % PARTS === part) times.push(t); compare(C, times, R);
  if (all) { // each worker its own quarter of the tune + validate time (no outcome is read: only the two engines)
    const { load } = await import('../lib/data.mjs'), { PERIODS } = await import('../lib/periods.mjs'), { from, to } = PERIODS.seen, w = (to - from) / PARTS, a = from + part * w;
    const M = load({ from: a - 12 * 864e5, to: a + w }), more = []; for (let t = Math.ceil(a / 6e4) * 6e4; t < a + w; t += 641 * 60_000) more.push(t); compare(M, more, R);
  }
  parentPort.postMessage(R);
} else {
  const rs = await Promise.all(Array.from({ length: PARTS }, (_, part) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part, all: process.argv[2] === 'all' } }); w.on('message', ok); w.on('error', no); })));
  const s = (k) => rs.reduce((a, r) => a + r[k], 0); console.log(`${s('n')} moments, ${s('items')} items: ${s('wrong')} percents and ${s('rows')} ledger rows differ, the largest difference ${Math.max(...rs.map((r) => r.worst)).toExponential(1)}`);
  const f = rs.find((r) => r.first || r.row); if (f) { console.log(JSON.stringify(f.first), JSON.stringify(f.row)); process.exitCode = 1; }
}
