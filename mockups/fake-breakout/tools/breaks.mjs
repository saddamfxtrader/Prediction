/*
 * node mockups/fake-breakout/tools/breaks.mjs [from month] [to month] : every M5 close that goes over to the other side of one of the app's own levels (src/analyzers/levels.js, the board as it was when that candle
 * opened, without the M5 ranges) → .data/breaks-<from>.json: [T, level, atr, held (the one on the chart: 1), importance, touches, sweeps, flips, born, kinds, broken before and now tested from its other side: 1, the level's side before: 1 above price, -1 below (a close beyond it on that side is a break, any other a return)]. Months count from January 2024 = 0.
 */
import fs from 'node:fs'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { buildBoard, holdLevel, readLevel, REPLAY_CLOSES } from '../../../src/analyzers/levels.js';
const DIR = new URL('../.data/', import.meta.url).pathname, M1 = 6e4, M5 = 3e5, M15 = 9e5, KEPT = 999, T0 = Date.UTC(2023, 11, 1);
if (isMainThread) {
  const [a, b] = process.argv.slice(2).map(Number), out = {}; let next = a; const one = (w) => { if (next >= b) { w.terminate(); return; } w.postMessage(next++); };
  await Promise.all(Array.from({ length: Math.min(4, b - a) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)); w.on('message', ({ m, r, ms }) => { fs.writeFileSync(`${DIR}breaks-${m}.json`, JSON.stringify(r)); console.log('month', m, r.length, 'crossings, on the chart', r.filter((x) => x[3]).length, (ms / 1000).toFixed(0), 's'); one(w); }); w.on('error', no); w.on('exit', ok); one(w); })));
} else {
  const raw = fs.readFileSync(`${DIR}spot.npy`), head = raw.readUInt16LE(8) + 10, X = new Float64Array(raw.buffer.slice(raw.byteOffset + head)), N = X.length / 7;
  const group = (k, ms) => { const n = Math.floor(N / k), out = new Array(n); for (let i = 0; i < n; i++) { let h = -Infinity, l = Infinity, v = 0, bv = 0; for (let j = i * k; j < (i + 1) * k; j++) { h = Math.max(h, X[7 * j + 1]); l = Math.min(l, X[7 * j + 2]); v += X[7 * j + 4]; bv += X[7 * j + 5]; } out[i] = { t: T0 + i * ms, o: X[7 * i * k], h, l, c: X[7 * ((i + 1) * k - 1) + 3], v, bv }; } return out; };
  const m1 = group(1, M1), m15 = group(15, M15);
  parentPort.on('message', (m) => {
    const at = performance.now(), from = Date.UTC(2024, m, 1), to = Math.min(Date.UTC(2024, m + 1, 1), T0 + N * M1), r = [], boards = [];
    for (let T = from - REPLAY_CLOSES * M5; T < to; T += M5) { // T: the opening of the candle that may go through
      const i = (T - T0) / M1, j = Math.floor((T - T0) / M15); boards.push(buildBoard({ m1: m1.slice(i - KEPT, i), m15: m15.slice(Math.max(0, j - KEPT), j) })); if (boards.length > REPLAY_CLOSES) boards.shift(); if (T < from) continue;
      const B = boards.at(-1), h = holdLevel(boards.filter(Boolean)), c = m1[i + 4]?.c; if (!B || c === undefined) continue;
      for (const lv of B.levels) { const L = lv.price, held = h && Math.abs(h.level.price - L) < 1e-9; if (!((B.close - L) * (c - L) < 0)) continue; const q = readLevel(lv, B); if (!held && (!q || q.st === 'BROKEN' || lv.str < 1 || lv.only)) continue;
        r.push([T + M5, L, B.atr, held ? 1 : 0, lv.str, lv.H.touches, lv.H.sweeps, lv.H.flips, lv.born, lv.classes.length, lv.H.brokenT != null ? 1 : 0, lv.H.side]); } }
    parentPort.postMessage({ m, r, ms: performance.now() - at });
  });
}
