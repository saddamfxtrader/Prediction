/*
 * node mockups/whale-mtf/tools/ways.mjs DIR : how the eight running candles can be joined into one row, compared on January to June 2025, every 10 seconds → ../data/ways.json. DIR: BTCUSDT-1s-2025-MM.zip (Binance's public data).
 * "holds": the big ones trade more on that side in the next 5 minutes too, in %, at the strongest quarter and the strongest tenth of the readings; "turns": how often an hour ▲ becomes ▼ or back.
 */
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
const F = [60, 180, 300, 900, 1800, 3600, 7200, 14400], STEP = 10, STARTS = [0, 5e5, 1e6, 2e6], sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0), BINS = 200;
const WAYS = [{ name: 'M15 alone (as it was)', m15: true }, { name: 'one sum of all eight (what H4 holds)', h4: true }, ...STARTS.map((start) => ({ name: `mean of eight, start ${start / 1e6} M$`, start, calm: 0 })), ...[60, 120, 180].map((calm) => ({ name: `mean of eight, start 1 M$, mean of ${calm} s`, start: 1e6, calm }))];

if (!isMainThread) {
  const { dir, m } = workerData, t0 = Date.UTC(2025, m - 1, 1) / 1000, n = Date.UTC(2025, m, 1) / 1000 - t0, P = new Float64Array(n + 1), Q = new Float64Array(n + 1), p = spawn('unzip', ['-p', path.join(dir, `BTCUSDT-1s-2025-${String(m).padStart(2, '0')}.zip`)]); let rest = '';
  for await (const chunk of p.stdout.setEncoding('latin1')) { const s = rest + chunk; let at = 0, e; while ((e = s.indexOf('\n', at)) >= 0) { const f = s.slice(at, e).split(','), i = Math.floor(+f[0] / 1e6) - t0, usd = +f[5] * +f[4]; at = e + 1; if (i >= 0 && i < n && usd >= 250_000) { P[i + 1] = +f[9] * +f[4]; Q[i + 1] = usd - P[i + 1]; } } rest = s.slice(at); }
  for (let i = 0; i < n; i++) { P[i + 1] += P[i]; Q[i + 1] += Q[i]; }
  const out = WAYS.map(() => ({ bins: Array.from({ length: BINS + 1 }, () => [0, 0]), n: 0, side: 0, turns: 0, last: 0, empty: 0 })), past = STARTS.map(() => []);
  for (let t = 14400; t + 300 <= n; t += STEP) {
    const T = F.map((f) => Math.floor((t - 1) / f) * f), sums = T.map((s) => [P[t] - P[s], Q[t] - Q[s]]), y = sign(P[t + 300] - P[t] - Q[t + 300] + Q[t]), lead = ([b, a], start) => (b + a > 0 ? (b - a) / (b + a + start) : 0);
    STARTS.forEach((start, i) => { if (t - STEP <= T[7]) past[i].length = 0; past[i].push(sums.reduce((s, x) => s + lead(x, start) / 8, 0)); if (past[i].length > 19) past[i].shift(); });
    WAYS.forEach((w, i) => { const r = out[i], L = w.start === undefined ? null : past[STARTS.indexOf(w.start)].slice(-(w.calm / STEP + 1)), v = w.m15 ? lead(sums[3], 0) : w.h4 ? lead(sums[7], 0) : L.reduce((s, x) => s + x, 0) / L.length, side = Math.abs(v) < 0.1 ? 0 : sign(v), of = sums[w.m15 ? 3 : 7];
      r.n++; if (!(of[0] + of[1])) r.empty++; if (side) { r.side++; if (r.last && side !== r.last) r.turns++; r.last = side; } if (y && v) { const b = r.bins[Math.min(BINS, Math.floor(BINS * Math.abs(v)))]; b[1]++; if (sign(v) === y) b[0]++; } });
  }
  parentPort.postMessage(out);
} else {
  const jobs = [1, 2, 3, 4, 5, 6], got = []; await Promise.all(Array.from({ length: 4 }, async () => { for (let m; (m = jobs.shift());) got.push(await new Promise((ok, no) => new Worker(fileURLToPath(import.meta.url), { workerData: { dir: process.argv[2], m } }).on('message', ok).on('error', no))); }));
  const r1 = (x) => +x.toFixed(1), rows = WAYS.map((w, i) => { const all = got.map((g) => g[i]), sum = (k) => all.reduce((s, r) => s + r[k], 0), bins = Array.from({ length: BINS + 1 }, (_, k) => [0, 1].map((j) => all.reduce((s, r) => s + r.bins[k][j], 0))), N = bins.reduce((s, x) => s + x[1], 0);
    const top = (part) => { let a = 0, b = 0; for (let k = BINS; k >= 0 && b < part * N; k--) { const take = Math.min(1, (part * N - b) / (bins[k][1] || 1)); a += take * bins[k][0]; b += take * bins[k][1]; } return r1((100 * a) / b); }; return { way: w.name, 'holds, strongest quarter': top(0.25), 'holds, strongest tenth': top(0.1), 'names a side %': r1((100 * sum('side')) / sum('n')), 'turns an hour': r1(sum('turns') / ((sum('n') * STEP) / 3600)), 'nobody big %': r1((100 * sum('empty')) / sum('n')) }; });
  console.table(rows); fs.writeFileSync(new URL('../data/ways.json', import.meta.url), JSON.stringify({ days: '2025-01-01 … 2025-06-30', rows }, null, 1));
}
