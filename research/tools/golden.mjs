/* node research/tools/golden.mjs: the instruction's worked example (7.13) and its tables, through the prototype's own numbers. */
import { START, weightOf, SLOTS, sideTotal } from '../lib/structureScore.js';
const c = START, W = Object.fromEntries(SLOTS.map((s) => [s.id, Math.round(weightOf(s, c))])), D = (age, half) => 2 ** (-age / half);
const row = (id, slot, side, bar15, parts) => ({ id, slot, side, bar15, v: parts.reduce((a, b) => a * b, 1) });
const items = [
  row('A', 'M15-E', 1, 1, [W['M15-E'], 1.2, 1.15, 1.1, D(10, 30)]), row('B', 'M15-I', -1, 2, [W['M15-I'] * 0.6, 1, 1, 0.8, D(3, 9)]),
  row('C', 'M5-E', -1, 3, [c.m.tau.quick, W['M5-E'], 0.9, 1.05, D(4, 30)]), row('D', 'M5-I', -1, 4, [W['M5-I'], 1.1, 1.15, 0.9, D(2, 12)]),
  row('E', 'M1-E', -1, 4, [W['M1-E'] * 0.6, 1, 1, 0.85, D(12, 22.5)]), row('F', 'M1-I', 1, 5, [W['M1-I'] * 0.6, 0.8, 1, 1.12, D(2, 9)])];
const B = sideTotal(items, 1, c, W).sum, R = sideTotal(items, -1, c, W).sum, bull = (100 * (B + c.K)) / (B + R + 2 * c.K);
for (const q of items) console.log(q.id, q.v.toFixed(2), 'after dedupe', (q.v * q.dedupe).toFixed(2));
console.log('W', JSON.stringify(W), 'sum', Object.values(W).reduce((a, b) => a + b)); console.log('B', B.toFixed(2), 'R', R.toFixed(2), 'bull', bull.toFixed(2), 'strength', ((100 * (B + R)) / (B + R + 2 * c.K)).toFixed(1));
const ok = [[B, 126.47], [R, 71.64], [bull, 59.86]].every(([a, b]) => Math.abs(a - b) < 0.006); console.log(ok ? 'GOLDEN OK' : 'GOLDEN DIFFERS'); if (!ok) process.exitCode = 1;
