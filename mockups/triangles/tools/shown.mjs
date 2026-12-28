/*
 * What is on the chart, minute by minute: the double tops' and the other patterns' readings through the app's own feeds, the running candle read at each of its
 * five minutes, on every [step]th M5 candle of the development data. before: without the three new engines. Also how often the pattern shown changes within a
 * candle, and what one frame costs.
 *   node mockups/triangles/tools/shown.mjs [step=10]      four workers, about half a minute → data/shown.json
 */
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { doubleHistory } from '../../../src/analyzers/doubles.js';
import { hsHistory } from '../../../src/analyzers/headShoulders.js';
import { flagHistory } from '../../../src/analyzers/flags.js';
import { tripleHistory } from '../../../src/analyzers/triples.js';
import { triangleHistory } from '../../../src/analyzers/triangles.js';
import { pennantHistory } from '../../../src/analyzers/pennants.js';
import { DoubleFeed } from '../../../src/data/doubleFeed.js';
import { PatternFeed } from '../../../src/data/patternFeed.js';

const HERE = new URL('../', import.meta.url).pathname, JOBS = 4;
if (isMainThread) {
  const step = Number(process.argv[2] ?? 10), parts = await Promise.all(Array.from({ length: JOBS }, (_, k) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { k, step } }).on('message', ok).on('error', no))));
  const add = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = typeof v === 'number' ? (a[k] ?? 0) + v : add(a[k] ?? {}, v); return a; }, S = parts.reduce(add, {}), pc = (x) => +((100 * x) / S.minutes).toFixed(1), out = { minutes: S.minutes, msPerFrame: +(S.ms / S.minutes).toFixed(4) };
  for (const w of ['before', 'after']) out[w] = { shown: `${pc(Object.values(S[w].kind).reduce((a, b) => a + b, 0))} %`, ...Object.fromEntries(Object.entries(S[w].kind).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, `${pc(v)} %`])), changesACandle: +(S[w].changes / S.candles).toFixed(2) };
  console.log(out); fs.writeFileSync(`${HERE}data/shown.json`, JSON.stringify(out, null, 1));
} else {
  const raw = fs.readFileSync(`${HERE}../divergence-rows/.data/btc-m1.f64`), F = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), i0 = (Date.UTC(2025, 8, 1) - F[0]) / 6e4, i1 = (Date.UTC(2026, 6, 13) - F[0]) / 6e4;
  const merge = (i, m) => { let h = -Infinity, l = Infinity; for (let q = i; q < i + m; q++) { h = Math.max(h, F[7 * q + 2]); l = Math.min(l, F[7 * q + 3]); } return { t: F[7 * i], o: F[7 * i + 1], h, l, c: F[7 * (i + m - 1) + 4] }; };
  const out = { minutes: 0, candles: 0, ms: 0, before: { kind: {}, changes: 0 }, after: { kind: {}, changes: 0 } };
  for (let i = i0 + 5 * (400 + workerData.k * workerData.step); i + 5 <= i1; i += 5 * workerData.step * JOBS) {
    const w = []; for (let q = i - 5 * 400; q < i; q += 5) w.push(merge(q, 5));
    const db = doubleHistory(w), old = { hs: hsHistory(w), flag: flagHistory(w) }, all = { ...old, triple: tripleHistory(w), triangle: triangleHistory(w), pennant: pennantHistory(w) };
    const D = new DoubleFeed(), P = { before: new PatternFeed(), after: new PatternFeed() }, was = {}; out.candles++;
    for (let m = 1; m <= 5; m++) {
      const running = merge(i, m), doubles = D.value({ history: db, running }); out.minutes++;
      for (const [k, H] of [['before', old], ['after', all]]) {
        const t0 = performance.now(), cp = P[k].value({ ...H, running, doubles }); if (k === 'after') out.ms += performance.now() - t0;
        const pat = P[k].over || !doubles.pat ? cp?.pat : { kind: 'double', ...doubles.pat }, now = pat ? `${pat.kind} ${pat.id}` : '';
        if (pat) out[k].kind[pat.kind] = (out[k].kind[pat.kind] ?? 0) + 1;
        if (m > 1 && now !== was[k]) out[k].changes++;
        was[k] = now;
      }
    }
  }
  parentPort.postMessage(out);
}
