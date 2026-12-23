/*
 * Which "normal volume" misses the next M5 candle's volume least. No trade outcome is looked at. Only the learning years and the check half-year.
 *   app      what FLOW has now: the median M15 volume of the hour over 7 days × the median level of the last 24 hours
 *   geo L    the mean of ln(volume) of the hour over 7 days + its mean excess over the last L M15 candles (sums only: cheap)
 *   flat     the mean of ln(volume) of the last 96 M15 candles, no hour of the day
 * Error: the median of |log2(volume ÷ expected)| after taking out each method's own constant, and the share of candles more than 4 times off.
 *   node tools/baseline.mjs   → data/baseline.json
 */
import { load, writeJson } from '../lib/candles.js';
import { geoLevel } from '../lib/flow.js';
import { flowBaseline } from '../../../src/analyzers/volume.js';

const m15 = load('M15'), m5 = load('M5'), H = 3_600_000, Q = 900_000;
const at = new Map(); m15.t.forEach((t, j) => at.set(t, j));
const picks = []; for (let i = 5000; i < m5.n; i += 37) if (m5.v[i] > 0 && at.has(Math.floor(m5.t[i] / Q) * Q)) picks.push(i);
const list = Array.from({ length: m15.n }, (_, j) => ({ t: m15.t[j], v: m15.v[j] }));
const E = { app: picks.map((i) => { const q = Math.floor(m5.t[i] / Q) * Q, j = at.get(q); if (j < 700) return NaN; const B = flowBaseline(list.slice(j - 672, j), q); return B ? Math.log2(B.profile[Math.floor(q / H) % 24] * B.level) : NaN; }) };
for (const L of [8, 16, 32, 48, 96, 192]) { const g = geoLevel(m15, m15.v, L); E[`geo ${L}`] = picks.map((i) => g[at.get(Math.floor(m5.t[i] / Q) * Q)] / Math.LN2); }
{ const g = new Float64Array(m15.n).fill(NaN); let s = 0; for (let j = 0; j < m15.n; j++) { if (j >= 96) g[j] = s / 96; s += Math.log(Math.max(1e-6, m15.v[j])); if (j >= 96) s -= Math.log(Math.max(1e-6, m15.v[j - 96])); } E.flat = picks.map((i) => g[at.get(Math.floor(m5.t[i] / Q) * Q)] / Math.LN2); }
const med = (x) => { const s = Float64Array.from(x).sort(); return s[s.length >> 1]; }, D = (s) => Date.parse(s + 'T00:00:00Z');
const parts = { 'all': [0, 1e15], 'zero-fee months': [D('2022-07-10'), D('2023-03-22')], 'first 3 days of zero fee': [D('2022-07-08'), D('2022-07-11')], 'first 3 days after it': [D('2023-03-22'), D('2023-03-25')], 'check': [D('2025-12-01'), D('2026-06-01')] };
const out = {};
for (const [k, e] of Object.entries(E)) {
  const err = picks.map((i, q) => Math.log2(m5.v[i]) - e[q]), mid = med(err.filter(Number.isFinite)); out[k] = {};
  for (const [p, [a, b]] of Object.entries(parts)) { const x = err.filter((v, q) => Number.isFinite(v) && m5.t[picks[q]] >= a && m5.t[picks[q]] < b).map((v) => Math.abs(v - mid)); out[k][p] = { error: +med(x).toFixed(3), 'over 4 times off %': +(100 * x.filter((v) => v > 2).length / x.length).toFixed(1), n: x.length }; }
}
writeJson('baseline.json', out); console.table(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([p, x]) => [p, `${x.error} / ${x['over 4 times off %']}%`]))])));
