/*
 * The exit warnings of data/plan.json: data/exit.json. A warning = the first close after a new X (the context alive) at which its condition holds.
 * Right: 1 ATR against the main direction comes before a new X, within 24 candles; false: the new X comes first (a candle holding both counts as false).
 * Beside it: what every close of the same contexts at the same distance from X (steps of 0.25 ATR) shows.   node exit.mjs [set]
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { view, SPLIT, DAY } from '../lib/lab.js';
import { partOf, YEARS, draws, SPAN, r1, r2 } from '../lib/judge.js';

const set = process.argv[2] ?? 'work', V = [view(set, 1), view(set, -1)], AHEAD = 24;
export const WARN = {
  ...Object.fromEntries([10, 15, 20, 25].map((k) => [`RSI 7 fell ${k} from its best`, (V, i, x, m) => m.r7 - V.r7[i] >= k])),
  ...Object.fromEntries([50, 40, 30, 20].map((k) => [`RSI 3 under ${k} after 80`, (V, i, x, m) => m.r3 >= 80 && V.r3[i] < k])),
  'RSI 7 under 50': (V, i) => V.r7[i] < 50,
  ...Object.fromEntries([2, 3].map((k) => [`RSI 14 falling ${k} candles`, (V, i) => { for (let j = 0; j < k; j++) if (!(V.r14[i - j] < V.r14[i - j - 1])) return false; return true; }])),
  ...Object.fromEntries([3, 7, 14].flatMap((p) => [[`divergence RSI ${p} at X, at once`, (V, i, x, m) => i === x && m[`div${p}`]], [`divergence RSI ${p}, two candles without a new X`, (V, i, x, m) => i === x + 2 && m[`div${p}`]]])),
  ...Object.fromEntries([0.3, 0.5, 0.8].map((k) => [`candle against, body ≥ ${k} ATR`, (V, i) => (V.o[i] - V.c[i]) / V.atr[i] >= k])),
  'RSI 14 failing under 60': (V, i, x, m) => m.r14 < 60 && V.r14[i] < V.r14[i - 1],
  // not in the plan: added after none of the above said anything (2026-12-23)
  ...Object.fromEntries([1, 1.25].map((k) => [`+ impulse under ${k} after 1.5`, (V, i, x, m) => m.imp >= 1.5 && V.atr[i] / V.mean[i] < k])),
  '+ new 4 h extreme without an impulse': (V, i, x, m) => i === x && m.best >= 48 && m.imp < 1.25,
  '+ new 4 h extreme with an impulse ≥ 2': (V, i, x, m) => i === x && m.best >= 48 && m.imp >= 2,
  '+ M15 RSI 14 under 60 after 65': (V, i, x, m) => m.h14 >= 65 && V.h14[i] < 60,
  '+ inner structure turned': (V, i) => V.I[i] === -1,
  '+ candle against, body ≥ 1.5 ATR': (V, i) => (V.o[i] - V.c[i]) / V.atr[i] >= 1.5,
  '+ wick over X ≥ 0.8 ATR': (V, i, x) => i === x && (V.h[i] - Math.max(V.o[i], V.c[i])) / V.atr[i] >= 0.8,
  '+ RSI 3, 7 and 14 all under 50': (V, i) => V.r3[i] < 50 && V.r7[i] < 50 && V.r14[i] < 50,
  '+ RSI 7 falling faster (−10, then −15)': (V, i) => V.r7[i - 1] - V.r7[i] >= 15 && V.r7[i - 2] - V.r7[i - 1] >= 10,
  '+ no new X for 6 candles': (V, i, x) => i - x === 6,
  '+ no new X for 12 candles': (V, i, x) => i - x === 12,
};
const names = Object.keys(WARN), EV = names.map(() => []), base = {}; // events: [t, right, bucket]; base[part][bucket] = [right, false]
const bucket = (d) => Math.min(16, Math.floor(d / 0.25));
for (const v of V) {
  // the outcome of close i against X price p
  const after = (i, p) => { const floor = v.c[i] - v.atr[i]; for (let j = i + 1; j <= Math.min(v.n - 1, i + AHEAD); j++) { if (v.t[j] - v.t[j - 1] > 300000) return 0; if (v.h[j] > p) return -1; if (v.l[j] <= floor) return 1; } return 0; };
  const pivot = (j) => v.h[j] > v.h[j - 1] && v.h[j] > v.h[j - 2] && v.h[j] >= v.h[j + 1] && v.h[j] >= v.h[j + 2];
  let on = false, x = 0, m = null, done = null;
  const top = (i) => { x = i; done = new Uint8Array(names.length); m = { r3: 0, r7: 0, r14: 0, imp: v.atr[i] / v.mean[i], h14: v.h14[i], best: 1 }; while (m.best < 60 && v.h[i - m.best] <= v.h[i]) m.best++; for (let j = i - 2; j <= i; j++) for (const p of [3, 7, 14]) m[`r${p}`] = Math.max(m[`r${p}`], v[`r${p}`][j]);
    let q = -1; for (let j = i - 4; j > i - 40 && j > 5; j--) if (pivot(j)) { q = j; break; } const near = (r, j) => Math.max(r[j - 1], r[j], r[Math.min(j + 1, i)]);
    for (const [p, e] of [[3, 5], [7, 3], [14, 2]]) m[`div${p}`] = q > 0 && v.h[i] > v.h[q] && near(v[`r${p}`], i) < near(v[`r${p}`], q) - e; };
  for (let i = 1000; i < v.n; i++) {
    const ok = v.side[i] === 1 && v.E[i] === 1;
    if (!on) { if (!ok) continue; on = true; top(i); } else { if (v.E[i] !== 1 || v.side[i] === -1) { on = false; continue; } if (v.h[i] > v.h[x]) top(i); else if (i - x > 24) { on = false; continue; } else for (const p of [3, 7, 14]) m[`r${p}`] = Math.max(m[`r${p}`], v[`r${p}`][i]); }
    if (set === 'work' && v.t[i] < SPLIT.warm) continue;
    const r = after(i, v.h[x]), b = bucket((v.h[x] - v.c[i]) / v.atr[i]), part = partOf(v.t[i]);
    if (r) { const c = ((base[part] ??= {})[b] ??= [0, 0]); c[r > 0 ? 0 : 1]++; }
    for (let k = 0; k < names.length; k++) if (!done[k] && WARN[names[k]](v, i, x, m)) { done[k] = 1; if (r) EV[k].push([v.t[i], r > 0 ? 1 : 0, b]); }
  }
}
const parts = Object.keys(base).sort(), shareOf = (p, b) => { const c = base[p][b]; return c ? c[0] / (c[0] + c[1]) : 0; };
const learn = (p) => set === 'work' ? YEARS.includes(p) : true, D = draws(set === 'work' ? 'learn' : 'sealed'), out = [], most = new Float64Array(D.many).fill(-Infinity);
for (let k = 0; k < names.length; k++) {
  const by = {}, g = new Float64Array(D.n), n = new Float64Array(D.n); let ri = 0, N = 0;
  for (const [t, r, b] of EV[k]) { const p = partOf(t), e = r - shareOf(p, b), c = (by[p] ??= [0, 0, 0]); c[0]++; c[1] += r; c[2] += e; if (learn(p)) { const d = Math.floor(t / DAY) - D.from; g[d] += e; n[d]++; ri += r; N++; } }
  const at = g.reduce((a, x) => a + x, 0) / N, dr = new Float64Array(D.many); let v = 0; for (let q = 0; q < D.many; q++) { let a = 0, c = 0; const o = q * D.n; for (let d = 0; d < D.n; d++) { const w = D.W[o + d]; a += w * g[d]; c += w * n[d]; } dr[q] = a / c; v += (dr[q] - at) ** 2; }
  const sd = Math.sqrt(v / D.many); for (let q = 0; q < D.many; q++) most[q] = Math.max(most[q], Math.abs(dr[q] - at) / sd); const s = dr.sort();
  out.push({ name: names[k], n: N, day: r2(N / D.n), right: r1((100 * ri) / N), over: r2(100 * at), '95 %': [r2(100 * s[25]), r2(100 * s[974])], t: r2(at / sd), years: Object.fromEntries(parts.map((p) => [p, r1((100 * (by[p]?.[2] ?? 0)) / (by[p]?.[0] ?? 1))])) });
}
const need = most.sort()[949]; fs.writeFileSync(path.join(ROOT, `data/exit-${set}.json`), JSON.stringify({ note: 'right = 1 ATR against the main direction before a new X within 24 candles, % of the decided; over = points over every close of the same contexts at the same distance from X, in the same year', 't needed': r2(need), tries: out }).replaceAll('{"name"', '\n{"name"'));
console.log('t needed', need.toFixed(2)); for (const o of out) console.log(o.name.padEnd(46), String(o.n).padStart(6), String(o.day).padStart(6), String(o.right).padStart(5), 'over', String(o.over).padStart(6), JSON.stringify(o['95 %']), 't', String(o.t).padStart(6), Object.values(o.years).join(' '));
