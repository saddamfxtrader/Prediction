/*
 * The exhaustion hints of data/plan.json → data/exhaust-<set>.json. A hint = the first close after a new X (the setup alive) at which its condition holds.
 * Right: 1 ATR against the agreed direction before a new X, within 24 candles; false: the new X first (a candle holding both counts as false).
 * Beside it: what every close of the same setups at the same distance from X (steps of 0.25 ATR) in the same year shows; the same hint on the price twin.
 * "after an entry": the first time after each X within the 12 candles that follow a real RSI entry (the setup still alive).          node tools/exhaust.mjs <work|old|now>
 */
import { kept, writeJson, RSI_ROOT } from '../lib/candles.js';
import { market, real, twin, series, zeroFee, USUAL } from '../lib/flow.js';
import { view, SPLIT, DAY } from '../../rsi-pullback/lib/lab.js';

const set = process.argv[2] ?? 'work', AHEAD = 24, M = market(set), atr = kept(`${set}-state`, RSI_ROOT).atr, V = [view(set, 1), view(set, -1)], R = kept(`${set}-rows`);
const sum = (s, a, b) => s[b + 1] - s[a];
const HINT = {}; // name: (S, V, i, x, m, u) → holds at close i; u: the usual |delta|; every flow read as the agreed side's
const d3 = (S, V, i, k) => (V.d * sum(S.Snet, i - k + 1, i)) / sum(S.Sv, i - k + 1, i);
for (const k of [0.6, 0.8]) HINT[`the leg's second half on ≤ ${k} of the first half's volume, at X`] = (S, V, i, x, m) => i === x && m.fade <= k;
for (const k of [2.5, 4]) HINT[`volume at X ≥ ${k} times normal and twice the leg's`] = (S, V, i, x, m) => i === x && S.rv[i] >= k && S.rv[i] >= 2 * m.leg;
HINT["X's candle with delta against"] = (S, V, i, x) => i === x && V.d * S.d[i] < 0;
HINT["X's candle with delta ≤ −0.5 usual"] = (S, V, i, x, m, u) => i === x && V.d * S.d[i] <= -0.5 * u;
HINT['CVD lower at a higher X, at once'] = (S, V, i, x, m) => i === x && m.div;
HINT['CVD lower at a higher X, two candles without a new X'] = (S, V, i, x, m) => i === x + 2 && m.div;
for (const k of [0.5, 1, 1.5]) HINT[`delta of the last 3 ≤ −${k} usual`] = (S, V, i, x, m, u) => d3(S, V, i, 3) <= -k * u;
for (const k of [0.5, 1]) HINT[`delta of the last 6 ≤ −${k} usual`] = (S, V, i, x, m, u) => d3(S, V, i, 6) <= -k * u;
HINT['bought without result: last 3 delta ≥ +0.5 usual, no rise'] = (S, V, i, x, m, u) => d3(S, V, i, 3) >= 0.5 * u && V.c[i] <= V.c[i - 3];
for (const k of [1, 1.5]) HINT[`residual of the last 3 ≤ −${k} ATR`] = (S, V, i) => V.d * sum(S.Seq, i - 2, i) <= -k;
for (const k of [1.5, 2.5]) HINT[`a candle against, body ≥ 0.3 ATR, on ≥ ${k} times normal volume`] = (S, V, i) => (V.o[i] - V.c[i]) / V.atr[i] >= 0.3 && S.rv[i] >= k;
for (const k of [1, 1.5]) HINT[`candles against since X on ≥ ${k} times the leg's volume, 3 candles after X`] = (S, V, i, x, m) => { if (i !== x + 3) return false; let s = 0, n = 0; for (let j = x + 1; j <= i; j++) if (V.c[j] < V.o[j]) { s += S.rv[j]; n++; } return n > 0 && s / n >= k * m.leg; };
for (const k of [0.4, 0.6]) HINT[`nobody left: the last 3 on ≤ ${k} of normal`] = (S, V, i) => sum(S.Srv, i - 2, i) / 3 <= k;
HINT['all five M1 candles sold'] = (S, V, i) => { const j = M.one[i]; if (j < 0) return false; for (let q = j; q < j + 5; q++) if (!(V.d * S.d1[q] < 0)) return false; return true; };
HINT['trades ≥ 1.5 times the usual size and delta against, last 3'] = (S, V, i) => (sum(S.Sv, i - 2, i) / sum(S.Sn, i - 2, i)) / (sum(S.Sv, i - USUAL + 1, i) / sum(S.Sn, i - USUAL + 1, i)) >= 1.5 && d3(S, V, i, 3) < 0;
HINT['≥ 1.5 times normal volume over the last 3 and the price within 0.5 ATR'] = (S, V, i) => sum(S.Srv, i - 2, i) / 3 >= 1.5 && Math.abs(V.c[i] - V.c[i - 3]) <= 0.5 * V.atr[i];
const names = Object.keys(HINT), YEAR = (t) => (set !== 'work' ? String(new Date(t).getUTCFullYear()) : t >= SPLIT.check ? 'check' : zeroFee(t) ? 'zero fee' : String(new Date(t).getUTCFullYear()));
const base = {}, bucket = (q) => Math.min(16, Math.max(0, Math.floor(q / 0.25)));

function run(S, first) {
  const EV = names.map(() => []), AE = names.map(() => []);
  for (const v of V) {
    const entry = new Map(); for (let k = 0; k < R.n; k++) if (R.ent[k] && R.d[k] === v.d) entry.set(R.i[k], 1);
    const after = (i, p) => { const floor = v.c[i] - v.atr[i]; for (let j = i + 1; j <= Math.min(v.n - 1, i + AHEAD); j++) { if (v.t[j] - v.t[j - 1] > 300000) return 0; if (v.h[j] > p) return -1; if (v.l[j] <= floor) return 1; } return 0; };
    const pivot = (j) => v.h[j] > v.h[j - 1] && v.h[j] > v.h[j - 2] && v.h[j] >= v.h[j + 1] && v.h[j] >= v.h[j + 2];
    let on = false, x = 0, m = null, done = null, late = null, from = -99;
    const top = (i) => { x = i; done = new Uint8Array(names.length); late = i - from <= 12 ? new Uint8Array(names.length) : null; let g = i; for (let j = Math.max(1, i - 24); j <= i; j++) if (v.l[j] <= v.l[g]) g = j; if (g >= i) g = i - 1; const mid = (g + 1 + i) >> 1;
      let q = -1; for (let j = i - 4; j > i - 40 && j > 5; j--) if (pivot(j)) { q = j; break; }
      m = { leg: sum(S.Srv, g + 1, i) / (i - g), fade: i - g >= 4 ? sum(S.Srv, mid + 1, i) / (i - mid) / (sum(S.Srv, g + 1, mid) / (mid - g)) : NaN, div: q > 0 && v.h[i] > v.h[q] && v.d * sum(S.Snet, q + 1, i) < 0 }; };
    for (let i = 1000; i < v.n; i++) {
      const ok = v.side[i] === 1 && v.E[i] === 1;
      if (!on) { if (!ok) continue; on = true; top(i); } else { if (v.E[i] !== 1 || v.side[i] === -1) { on = false; from = -99; continue; } if (v.h[i] > v.h[x]) top(i); else if (i - x > 24) { on = false; from = -99; continue; } }
      if (set === 'work' ? v.t[i] < SPLIT.warm : set === 'now' && v.t[i] < Date.UTC(2026, 5, 1)) continue;
      const r = after(i, v.h[x]), b = bucket((v.h[x] - v.c[i]) / v.atr[i]), y = YEAR(v.t[i]), u = sum(S.Sad, i - USUAL + 1, i) / USUAL;
      if (first && r) { const c = ((base[y] ??= {})[b] ??= [0, 0]); c[r > 0 ? 0 : 1]++; }
      for (let k = 0; k < names.length; k++) { const need = !done[k], l = late && i > from && i - from <= 12 && !late[k]; if (!need && !l) continue; if (!HINT[names[k]](S, v, i, x, m, u)) continue; if (need) { done[k] = 1; if (r) EV[k].push([v.t[i], +(r > 0), b, y]); } if (l) { late[k] = 1; if (r) AE[k].push([v.t[i], +(r > 0), b, y]); } }
      if (entry.has(i)) { late = new Uint8Array(names.length); from = i; }
    }
  }
  return { EV, AE };
}
const S = series(M, real(M), atr), A = run(S, true), T = run(series(M, twin(M), atr), false), years = Object.keys(base).sort(), learn = (y) => (set === 'work' ? !['check', 'zero fee'].includes(y) : true);
const shareOf = (y, b) => { const c = base[y]?.[b]; return c ? c[0] / (c[0] + c[1]) : 0; };
const day0 = Math.floor(V[0].t[0] / DAY), days = Math.floor(V[0].t[V[0].n - 1] / DAY) - day0 + 1, many = 1000, rnd = ((a) => () => { a = (a * 48271) % 2147483647; return a / 2147483647; })(11);
const live = []; for (let d = 0; d < days; d++) if (learn(YEAR((d + day0) * DAY)) && (set !== 'work' || (d + day0) * DAY >= SPLIT.warm)) live.push(d); const W = new Uint8Array(many * days); for (let q = 0; q < many; q++) for (let k = 0; k < live.length; k++) W[q * days + live[Math.floor(rnd() * live.length)]]++;
const over = (E) => { const by = {}; let n = 0, e = 0, r = 0; const g = new Float64Array(days), c = new Float64Array(days); for (const [t, w, b, y] of E) { const z = w - shareOf(y, b), p = (by[y] ??= [0, 0]); p[0]++; p[1] += z; if (learn(y)) { n++; e += z; r += w; const d = Math.floor(t / DAY) - day0; g[d] += z; c[d]++; } } return { n, over: (100 * e) / n, right: (100 * r) / n, by, g, c }; };
const drawn = (o) => { const x = new Float64Array(many); for (let q = 0; q < many; q++) { let a = 0, b = 0; for (let d = 0; d < days; d++) { const w = W[q * days + d]; if (w) { a += w * o.g[d]; b += w * o.c[d]; } } x[q] = (100 * a) / b; } return x; };
const most = new Float64Array(many), out = names.map((name, k) => { const o = over(A.EV[k]), t = over(T.EV[k]), l = over(A.AE[k]), x = drawn(o), m = o.over, sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / many); for (let q = 0; q < many; q++) most[q] = Math.max(most[q], Math.abs(x[q] - m) / sd); const s = Float64Array.from(x).sort();
  const r2 = (z) => (Number.isFinite(z) ? Math.round(100 * z) / 100 : null); return { name, n: o.n, 'a day': r2(o.n / live.length), right: r2(o.right), over: r2(m), '95 %': [r2(s[25]), r2(s[974])], t: r2(m / sd), twin: r2(t.over), years: Object.fromEntries(years.map((y) => [y, r2((100 * (o.by[y]?.[1] ?? 0)) / (o.by[y]?.[0] || 1))])), 'after an entry': { n: l.n, over: r2(l.over), right: r2(l.right) } }; });
const need = most.sort()[Math.floor(0.95 * many)];
writeJson(`exhaust-${set}.json`, { note: 'over = points over every close of the same setups at the same distance from X in the same year', tries: names.length, 't needed (the largest of all the hints by chance, 95 %)': Math.round(100 * need) / 100, hints: out });
console.log('t needed', need.toFixed(2)); for (const o of out) console.log(o.name.padEnd(76), o.n, o.right, 'over', o.over, o['95 %'].join('..'), 't', o.t, 'twin', o.twin, JSON.stringify(o.years), JSON.stringify(o['after an entry']));
