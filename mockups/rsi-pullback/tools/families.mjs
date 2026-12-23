/*
 * Every variant of data/plan.json's gates and fifteen families, one at a time, on the learning years: data/tries-1.json.
 * Beside each one: its gain over B1 (every agreeing close) and over the same gates without it, and the limits that hold for the best of all variants
 * tried (the largest of all per bootstrap draw).   node families.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { view, table, entries } from '../lib/lab.js';
import { toBeat, facts, line, drawn, gap, limits, count, LEARN, YEARS, r2 } from '../lib/judge.js';

const views = [view('work', 1), view('work', -1)], B = toBeat('work', views), T = table(views, {}), tables = { '4 24': T };
const tableOf = (deep, long, need = 'E', fresh = false) => (tables[`${deep} ${long}${need === 'E' ? '' : ' ' + need}${fresh ? ' fresh' : ''}`] ??= table(views, { deep, long, need, fresh }));
const list = [], add = (family, name, test, { t = T, depth = 1, bars = 1, body = 0.1, gate = 'strict' } = {}) => {
  const f = facts(t, entries(t, (i) => t.depth[i] >= depth && t.bars[i] >= bars && t.body[i] >= body && test(i), gate));
  list.push({ family, name, F: f });
};
const yes = () => true;
// the gates
for (const depth of [0.5, 0.75, 1, 1.5, 2]) add('gates', `pullback ≥ ${depth} ATR`, yes, { depth });
for (const bars of [2, 3]) add('gates', `≥ ${bars} candles`, yes, { bars });
for (const body of [0, 0.2, 0.3]) add('gates', `body ≥ ${body} ATR`, yes, { body });
for (const [deep, long] of [[3, 24], [6, 24], [4, 12], [4, 36]]) add('gates', `cancelled over ${deep} ATR / ${long} candles`, yes, { t: tableOf(deep, long) });
add('gates', 'after a cancel only a new agreement', yes, { t: tableOf(4, 24, 'E', true) });
// the direction gate's other readings
add('direction', 'E and I must agree at the entry', (i) => T.inner[i]);
{ const t = tableOf(4, 24, 'EI'); add('direction', 'E and I start the context and agree at the entry', (i) => t.inner[i], { t }); add('direction', 'E and I start the context, E at the entry', yes, { t }); }
add('direction', 'WAIT is enough at the entry (measured only)', yes, { gate: 'wait' });
add('direction', 'only while the card waits (measured only)', (i) => T.wait[i], { gate: 'wait' });
// F1 … F15
for (const x of [5, 10, 15, 20, 25, 30, 35]) add('F1', `RSI 3 ≤ ${x}`, (i) => T.min3[i] <= x);
for (const x of [10, 15, 20, 25]) add('F1', `mean of two RSI 3 ≤ ${x}`, (i) => T.cum3[i] <= x);
for (const x of [25, 30, 35, 40, 45]) add('F1', `RSI 7 ≤ ${x}`, (i) => T.min7[i] <= x);
for (const x of [35, 40, 45, 50]) add('F2', `RSI 14 held ${x}`, (i) => T.min14[i] >= x);
for (const x of [60, 65, 70]) add('F2', `RSI 14 at X ≥ ${x}`, (i) => T.top14[i] >= x);
for (const x of [40, 45]) for (const y of [60, 65]) add('F2', `held ${x}, X ≥ ${y}`, (i) => T.min14[i] >= x && T.top14[i] >= y);
for (const p of [3, 7, 14]) for (const x of [5, 10]) add('F3', `failure swing RSI ${p}, bounce ${x}`, (i) => T[`f${p}`][i] >= x);
for (const x of [5, 8, 12]) add('F4', `RSI 7 up ${x}`, (i) => T.d7[i] >= x);
for (const x of [10, 15, 20]) add('F4', `RSI 7 acceleration ${x}`, (i) => T.a7[i] >= x);
for (const x of [40, 50, 60, 70]) { add('F4', `RSI 3 back over ${x}`, (i) => T.r3[i] >= x); add('F4', `RSI 3 still under ${x}`, (i) => T.r3[i] < x); }
for (const p of [3, 7, 14]) for (const x of [2, 5, 10, 15, 20]) add('F5', `RSI ${p} under its ${x}. percentile`, (i) => T[`pc${p}`][i] <= x);
for (const g of [5, 6, 7, 8]) for (const x of [0.15, 0.25]) add('F6', `Laguerre 0.${g} under ${x} and back`, (i) => T[`g${g}`][i] <= x && T[`g${g}n`][i] > x);
for (const x of [50, 55, 60]) { add('F7', `M15 RSI 14 ≥ ${x}`, (i) => T.h14[i] >= x); add('F7', `M15 RSI 7 ≥ ${x}`, (i) => T.h7[i] >= x); }
for (const x of [45, 50, 55]) add('F7', `M1 RSI 14 ≥ ${x}`, (i) => T.q14[i] >= x);
for (const x of [80, 90]) add('F7', `M1 RSI 3 ≤ ${x}`, (i) => T.q3[i] <= x);
for (const [a, b] of [[0.5, 1], [1, 1.5], [1.5, 2], [2, 3], [3, 4]]) add('F8', `depth ${a}–${b} ATR`, (i) => T.depth[i] >= a && T.depth[i] < b, { depth: 0.5 });
for (const [a, b] of [[1, 2], [3, 5], [6, 10], [11, 20]]) add('F8', `${a}–${b} candles`, (i) => T.bars[i] >= a && T.bars[i] <= b);
for (const x of [0.38, 0.5, 0.62]) add('F8', `took back ≤ ${x * 100} % of the leg`, (i) => T.back[i] <= x);
for (const x of [0.5, 0.75, 1, 1.25, 1.5]) add('F8', `entry ≤ ${x} ATR from the low`, (i) => T.late[i] <= x);
for (const x of [10, 15, 20, 25, 30]) add('F9', `ConnorsRSI ≤ ${x}`, (i) => T.crsi[i] <= x);
for (const p of [3, 7, 14]) { add('F10', `hidden divergence RSI ${p}`, (i) => T[`hid${p}`][i]); add('F10', `regular divergence in the pullback RSI ${p}`, (i) => T[`reg${p}`][i]); }
for (const x of [0.4, 0.5]) add('F11', `body ≥ ${x} ATR`, (i) => T.body[i] >= x);
add('F11', 'body ≤ 0.3 ATR', (i) => T.body[i] <= 0.3); add('F11', 'close in the best 30 %', (i) => T.cpos[i] >= 0.7); add('F11', 'close beyond the candle before', (i) => T.over[i]); add('F11', 'second attempt', (i) => T.over[i] && T.tries[i] >= 2);
for (const x of [2, 3, 4]) add('F12', `leg ≥ ${x} ATR`, (i) => T.leg[i] >= x);
for (const x of [24, 48, 96]) add('F12', `X the best of ${x} candles`, (i) => T.best[i] >= x);
add('F12', 'first pullback', (i) => T.nth[i] === 0); add('F12', 'a later pullback', (i) => T.nth[i] > 0); add('F12', 'third or later', (i) => T.nth[i] > 1);
for (const x of [20, 30]) add('F13', `%K under ${x}, hook`, (i) => T.kmin[i] <= x && T.hook[i]);
for (const p of [7, 14]) for (const x of [40, 50]) add('F14', `smoothed RSI ${p} under ${x}, turning`, (i) => T[`s${p}`][i] <= x && T[`s${p}up`][i]);
for (const x of [0.7, 0.85, 1]) add('F15', `quiet: ≤ ${x} of the leg's candles`, (i) => T.calm[i] <= x);
add('F15', 'violent: > 1.15 of the leg\'s candles', (i) => T.calm[i] > 1.15);
for (const x of [0.5, 0.75, 1]) add('F15', `largest candle against ≤ ${x} ATR`, (i) => T.hit[i] <= x);
add('F15', 'a candle against of 1 ATR or more', (i) => T.hit[i] >= 1); add('F15', 'a candle against of 1.5 ATR or more', (i) => T.hit[i] >= 1.5);

const dB1 = drawn(B.B1, 'learn'), dB2 = drawn(B.B2, 'learn'), b1 = count(B.B1, LEARN).right, b2 = count(B.B2, LEARN).right;
const max1 = new Float64Array(1000).fill(-Infinity), out = [];
for (const x of list) {
  const l = line(x.F, B.B1); if (l.n < 200) { out.push({ family: x.family, name: x.name, ...l, note: 'too few' }); continue; }
  const d = drawn(x.F, 'learn'), g = gap(d, dB1), z = l.right - b1, sd = Math.sqrt(g.reduce((a, v) => a + (v - z) ** 2, 0) / g.length);
  g.forEach((v, k) => { max1[k] = Math.max(max1[k], (v - z) / sd); });
  out.push({ family: x.family, name: x.name, ...l, 'over 95%': limits(g).map(r2), 'over B2': r2(l.right - b2), t: r2(z / sd), 'years over B1': YEARS.filter((y, k) => l.years[k] > count(B.B1, (p) => p === y).right).length });
}
const need = Float64Array.from(max1).sort()[949];
out.forEach((x) => { x.stands = x.t >= need; });
fs.writeFileSync(path.join(ROOT, 'data/tries-1.json'), JSON.stringify({ note: 'learning years; right % = +1 ATR first against −1 ATR first in 30 minutes, gross; over = points over every agreeing close (B1); t = gain ÷ its bootstrap spread; stands = beyond what the best of all these would show by luck (95 %)',
  variants: out.length, 't needed': r2(need), B1: line(B.B1), B2: line(B.B2, B.B1), 'B2 literal': line(B.B2lit, B.B1), 'B3 bounce': line(B['B3 bounce'], B.B1), 'B3 watch': line(B['B3 watch'], B.B1), tries: out }, null, 0).replaceAll('{"family"', '\n{"family"'));
console.log('variants', out.length, 't needed', need.toFixed(2));
for (const x of out) console.log(x.family.padEnd(10), x.name.padEnd(48), String(x.n).padStart(6), String(x.day).padStart(6), String(x.right).padStart(6), 'over', String(x.over).padStart(6), 't', String(x.t ?? '').padStart(5), JSON.stringify(x.years), 'chk', x.check, x.checkN);
