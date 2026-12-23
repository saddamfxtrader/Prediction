/* A rule under every test of data/plan.json that needs no sealed year.   node final.mjs '<json over RULE>' [check] */
import { view, table, entries } from '../lib/lab.js';
import { RULE, signals, scoreOf, fires } from '../lib/rule.js';
import { toBeat, facts, line, count, drawn, gap, limits, LEARN, CHECK, YEARS, r1, r2 } from '../lib/judge.js';

const over = JSON.parse(process.argv[2] ?? '{}'), withCheck = process.argv.includes('check'), R = { ...RULE, ...over, points: { ...RULE.points, ...(over.points ?? {}) } };
const V = [view('work', 1), view('work', -1)], tables = {}, tab = (deep, long, need = 'E') => (tables[`${deep}${long}${need}`] ??= table(V, { deep, long, need })), T = tab(R.deep, R.long), B = toBeat('work', V), F = facts(T, signals(T, R));
const row = (name, f) => { const l = line(f, B.B1); console.log(name.padEnd(44), String(l.n).padStart(6), String(l.day).padStart(5), String(l.right).padStart(6), l.years.map((x) => String(x).padStart(5)).join(''), withCheck ? `  check ${l.check} (${l.checkN})` : ''); return l; };
console.log(JSON.stringify(R)); const me = row('the rule', F); for (const [k, f] of Object.entries(B)) row(k, f);
const d = drawn(F, 'learn'); console.log('95 %', limits(d).map(r2).join(' … '), '| over', Object.entries(B).map(([k, f]) => `${k} ${limits(gap(d, drawn(f, 'learn'))).map(r1).join('…')}`).join(' | '));
if (withCheck) { const c = drawn(F, 'check'); console.log('check 95 %', limits(c).map(r2).join(' … '), '| over', Object.entries(B).map(([k, f]) => `${k} ${limits(gap(c, drawn(f, 'check'))).map(r1).join('…')}`).join(' | ')); }
console.log('— without one part (limit lowered so that the count stays at least the same)');
for (const k of Object.keys(R.points)) if (R.points[k]) { let best; for (let lim = R.limit; lim > 0; lim--) { const f = facts(T, signals(T, { ...R, points: { ...R.points, [k]: 0 }, limit: lim })); if (count(f, LEARN).n >= 0.9 * me.n || lim === 1) { best = [f, lim]; break; } } row(`   without ${k} (limit ${best[1]})`, best[0]); }
console.log('— every limit ±20 %');
const near = (x, k, base = 0) => r2(base + (x - base) * k);
for (const k of [0.8, 1.2]) {
  row(`   impulse × ${k}`, facts(T, signals(T, { ...R, impulse: R.impulse.map((x) => near(x, k)) }))); row(`   impulse over 1 × ${k}`, facts(T, signals(T, { ...R, impulse: R.impulse.map((x) => near(x, k, 1)) })));
  row(`   M15 RSI from 50 × ${k}`, facts(T, signals(T, { ...R, m15: R.m15.map((x) => near(x, k, 50)) }))); row(`   RSI 14 kept from 50 × ${k}`, facts(T, signals(T, { ...R, kept: R.kept.map((x) => near(x, k, 50)) })));
  row(`   reset × ${k}`, facts(T, signals(T, { ...R, reset: R.reset.map((x) => near(x, k)) }))); row(`   half the leg × ${k}`, facts(T, signals(T, { ...R, back: R.back * k }))); row(`   extreme of ${Math.round(R.extreme * k)}`, facts(T, signals(T, { ...R, extreme: Math.round(R.extreme * k) })));
  row(`   depth × ${k}`, facts(T, signals(T, { ...R, depth: R.depth * k }))); row(`   body × ${k}`, facts(T, signals(T, { ...R, body: R.body * k }))); const deep = R.deep * k, long = Math.round(R.long * k); row(`   cancel deeper than ${r2(deep)}`, facts(tab(deep, R.long), signals(tab(deep, R.long), R))); row(`   cancel after ${long}`, facts(tab(R.deep, long), signals(tab(R.deep, long), R)));
}
for (const l of [R.limit - 2, R.limit - 1, R.limit + 1, R.limit + 2]) row(`   limit ${l}`, facts(T, signals(T, { ...R, limit: l })));
console.log('— gates'); for (const depth of [0.5, 0.75, 1, 1.5]) row(`   depth ≥ ${depth}`, facts(T, signals(T, { ...R, depth }))); for (const bars of [2, 3]) row(`   ≥ ${bars} candles`, facts(T, signals(T, { ...R, bars }))); for (const body of [0, 0.2, 0.3, 0.5]) row(`   body ≥ ${body}`, facts(T, signals(T, { ...R, body })));
console.log('— the score alone: first row of a setup at each score'); { const s = {}; for (const i of entries(T, (i) => T.depth[i] >= R.depth && T.body[i] >= R.body)) (s[scoreOf(T, i, R)] ??= []).push(i); for (const k of Object.keys(s).map(Number).sort((a, b) => a - b)) row(`   ${k}`, facts(T, s[k])); }
