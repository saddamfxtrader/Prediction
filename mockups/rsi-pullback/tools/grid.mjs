/*
 * Every whole-number score of six kinds of evidence (weights 0, 1, 2 and every entry limit), for several ways to measure the impulse and the RSI
 * reset: data/tries-2.json. For each family: the best rule of four learning years on the fifth (left out), and the best of all five; at the end the
 * largest gain luck alone would show among ALL rules tried here (per bootstrap draw).   node grid.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../lib/candles.js';
import { view, table, DAY } from '../lib/lab.js';
import { partOf, YEARS, toBeat, draws, SPAN, daily, LEARN, count, r1, r2 } from '../lib/judge.js';

const DAYS = [353, 365, 365, 366, 334], ALL = 1783;
export const KINDS = {
  impulse: { imp: (T, i) => T.imp[i], impx: (T, i) => T.impx[i], vol: (T, i) => T.vol[i] },
  reset: {
    s7: (T, i) => (T.s7up[i] ? (T.s7[i] <= 45) + (T.s7[i] <= 40) : 0), min7: (T, i) => (T.min7[i] <= 45) + (T.min7[i] <= 38), min3: (T, i) => (T.min3[i] <= 30) + (T.min3[i] <= 18),
    g7: (T, i) => (T.g7[i] <= 0.8) + (T.g7[i] <= 0.5), none: () => 0 },
};
export const partsOf = (T, impulse, reset) => {
  const col = (f) => { const y = new Uint8Array(T.n); for (let i = 0; i < T.n; i++) y[i] = f(i); return y; }, m = KINDS.impulse[impulse], z = KINDS.reset[reset];
  return { I: col((i) => { const v = m(T, i); return (v >= 1.25) + (v >= 1.5) + (v >= 1.75) + (v >= 2); }), M: col((i) => (T.h14[i] >= 65) + (T.h14[i] >= 70)), K: col((i) => (T.r14[i] >= 70) + (T.r14[i] >= 75)),
    R: col((i) => z(T, i)), B: col((i) => T.back[i] > 0.5), N: col((i) => T.best[i] < 48) };
};
if (!isMainThread) {
  const views = [view('work', 1), view('work', -1)], T = table(views, {}), part = Int8Array.from(T.t, (t) => { const p = partOf(t); return p === 'check' ? 5 : YEARS.indexOf(p); }), D = draws('learn'), day0 = D.from;
  const B1 = daily(toBeat('work', views).B1, LEARN, day0, D.n), base = new Float64Array(D.many); let b1 = 0;
  { let a = 0, b = 0; for (let q = 0; q < D.n; q++) { a += B1.w[q]; b += B1.l[q]; } b1 = (100 * a) / (a + b); for (let k = 0; k < D.many; k++) { a = b = 0; for (let q = 0; q < D.n; q++) { const m = D.W[k * D.n + q]; a += m * B1.w[q]; b += m * B1.l[q]; } base[k] = (100 * a) / (a + b); } }
  for (const { impulse, reset, depth } of workerData.jobs) {
    const P = partsOf(T, impulse, reset), rows = []; for (let i = 0; i < T.n; i++) if (T.strict[i] && T.depth[i] >= depth && T.body[i] >= 0.1 && !Number.isNaN(T.win[i])) rows.push(i);
    const n = rows.length, day = Int32Array.from(rows, (i) => Math.floor(T.t[i] / DAY) - day0), pr = Int8Array.from(rows, (i) => part[i]), win = Int8Array.from(rows, (i) => T.win[i]), set = Int32Array.from(rows, (i) => T.setup[i]), X = Object.values(P).map((c) => Uint8Array.from(rows, (i) => c[i]));
    const s = new Uint8Array(n), seen = new Int32Array(Math.max(...set) + 1), rules = [], most = new Float64Array(D.many).fill(-Infinity); let mark = 0;
    const w = [0, 0, 0, 0, 0, 0], total = 3 ** 6;
    for (let code = 1; code < total; code++) {
      let c = code; for (let k = 0; k < 6; k++) { w[k] = c % 3; c = Math.floor(c / 3); }
      if (!w.includes(1)) continue; if (reset === 'none' && w[3]) continue;
      s.fill(0); let max = 0; for (let k = 0; k < 6; k++) if (w[k]) { const x = X[k]; for (let q = 0; q < n; q++) s[q] += w[k] * x[q]; } for (let q = 0; q < n; q++) if (s[q] > max) max = s[q];
      for (let lim = 1; lim <= max; lim++) {
        mark++; const W = [0, 0, 0, 0, 0, 0], L = [0, 0, 0, 0, 0, 0], N = [0, 0, 0, 0, 0, 0], hits = [];
        for (let q = 0; q < n; q++) { if (s[q] < lim || seen[set[q]] === mark) continue; seen[set[q]] = mark; const p = pr[q]; N[p]++; if (win[q] > 0) W[p]++; else if (win[q] < 0) L[p]++; if (p < 5 && win[q]) hits.push(q); }
        const all = N[0] + N[1] + N[2] + N[3] + N[4]; if (all < 0.8 * ALL) break; if (all > 5 * ALL) continue;
        // its gain over B1, drawn again by day
        const a = new Float64Array(D.many), b = new Float64Array(D.many), byDay = new Map(); for (const q of hits) { const v = byDay.get(day[q]) ?? [0, 0]; v[win[q] > 0 ? 0 : 1]++; byDay.set(day[q], v); }
        for (const [d, [x, y]] of byDay) for (let k = 0; k < D.many; k++) { const m = D.W[k * D.n + d]; if (m) { a[k] += m * x; b[k] += m * y; } }
        const ws = W[0] + W[1] + W[2] + W[3] + W[4], ls = L[0] + L[1] + L[2] + L[3] + L[4], z = (100 * ws) / (ws + ls) - b1; let v = 0; for (let k = 0; k < D.many; k++) { a[k] = (100 * a[k]) / (a[k] + b[k]) - base[k] - z; v += a[k] * a[k]; }
        const sd = Math.sqrt(v / D.many); for (let k = 0; k < D.many; k++) most[k] = Math.max(most[k], a[k] / sd);
        rules.push({ w: w.join(''), lim, W, L, N, t: z / sd });
      }
    }
    parentPort.postMessage({ impulse, reset, depth, rules, most, b1 });
  }
} else {
  const jobs = []; for (const impulse of ['imp', 'impx', 'vol']) for (const reset of ['s7', 'min7', 'min3', 'g7']) jobs.push({ impulse, reset, depth: 1 }); for (const depth of [0.5, 1.5]) for (const reset of ['s7', 'min7']) jobs.push({ impulse: 'imp', reset, depth });
  const out = []; await Promise.all([0, 1, 2, 3].map((k) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: jobs.filter((_, q) => q % 4 === k) } }); w.on('message', (m) => out.push(m)); w.on('error', no); w.on('exit', ok); })));
  out.sort((a, b) => jobs.findIndex((j) => j.impulse === a.impulse && j.reset === a.reset && j.depth === a.depth) - jobs.findIndex((j) => j.impulse === b.impulse && j.reset === b.reset && j.depth === b.depth));
  const sum = (x, k) => k.reduce((a, q) => a + x[q], 0), right = (r, k) => (100 * sum(r.W, k)) / (sum(r.W, k) + sum(r.L, k)), five = [0, 1, 2, 3, 4], most = new Float64Array(1000).fill(-Infinity), families = [];
  let tried = 0; const kept = [];
  for (const f of out) {
    tried += f.rules.length; f.most.forEach((v, k) => { most[k] = Math.max(most[k], v); });
    for (const per of [1, 1.5, 2]) {
      const pick = (k) => { let b = null, D = k.reduce((a, q) => a + DAYS[q], 0); for (const r of f.rules) if (sum(r.N, k) / D >= per) { const v = right(r, k); if (!b || v > b.v) b = { r, v }; } return b.r; };
      const left = five.map((q) => { const r = pick(five.filter((x) => x !== q)); return { r, q }; }), W = left.reduce((a, x) => a + x.r.W[x.q], 0), L = left.reduce((a, x) => a + x.r.L[x.q], 0), N = left.reduce((a, x) => a + x.r.N[x.q], 0), best = pick(five);
      const F = { impulse: f.impulse, reset: f.reset, depth: f.depth, per, 'left out': r2((100 * W) / (W + L)), 'left out years': left.map((x) => r1(right(x.r, [x.q]))), 'a day': r2(N / ALL), best: `${best.w} ≥ ${best.lim}`, right: r2(right(best, five)), years: five.map((q) => r1(right(best, [q]))), 'best a day': r2(sum(best.N, five) / ALL), t: r2(best.t) };
      families.push(F); console.log(Object.values(F).map((x) => (Array.isArray(x) ? x.join(' ') : x)).join(' | '));
    }
    kept.push(...f.rules.map((r) => [`${f.impulse} ${f.reset} ${f.depth}`, r.w, r.lim, sum(r.N, five), r2(right(r, five)), five.map((q) => r1(right(r, [q]))), r2(r.t)]));
  }
  const need = Float64Array.from(most).sort()[949]; console.log('rules tried', tried, 't needed for the best of all', need.toFixed(2), 'rules over it', kept.filter((r) => r[6] >= need).length);
  fs.writeFileSync(path.join(ROOT, 'data/tries-2.json'), JSON.stringify({ note: 'whole-number scores: w = weights of impulse, M15 RSI, RSI kept, RSI reset, half the leg taken back, X not a 4-hour extreme; [family, w, limit, signals, right %, by year, t over B1]; learning years only', 'rules tried': tried, 't needed': r2(need), families, 'every rule': kept }).replaceAll('],["', '],\n["'));
}
