/* The winner's whole verdict on one set: data/verdict-<set>.json.   node verdict.mjs work|sealed */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { view, table, entries, SPLIT } from '../lib/lab.js';
import { signals, scoreOf, fires } from '../lib/rule.js';
import { WINNER as W } from '../lib/winner.js';
import { toBeat, facts, count, drawn, gap, limits, partOf, SPAN, WANT, YEARS, r1, r2 } from '../lib/judge.js';

const set = process.argv[2] ?? 'work', parts = set === 'work' ? ['learn', 'check'] : ['sealed'], V = [view(set, 1), view(set, -1)], T = table(V, W), TI = table(V, { ...W, need: 'EI' }), B = toBeat(set, V);
const years = set === 'work' ? [...YEARS, 'check'] : ['S2019', 'S2020'], mean = (T, idx, k, part) => { let a = 0, n = 0; for (const i of idx) if (WANT[part](partOf(T.t[i])) && Number.isFinite(T[k][i])) { a += T[k][i]; n++; } return r2(a / n); };
const tell = (F, part, extra = {}) => { const c = count(F, WANT[part]), d = drawn(F, part); return { signals: c.n, 'a day': r2(c.n / (SPAN[part][1] - SPAN[part][0])), 'right %': r1(c.right), '95 %': limits(d).map(r1), 'by year': Object.fromEntries(years.filter((y) => WANT[part](y)).map((y) => [y, r1(count(F, (p) => p === y).right)])), ...extra }; };
const help = (T, idx, part) => ({ 'mean move after 3, 6, 12 candles (ATR)': ['m3', 'm6', 'm12'].map((k) => mean(T, idx, k, part)), 'farthest for / against in 12 candles (ATR)': [mean(T, idx, 'hi12', part), mean(T, idx, 'lo12', part)], 'gone from the low at the entry (ATR)': mean(T, idx, 'late', part), 'candles from the low': mean(T, idx, 'since', part), 'candles from X': mean(T, idx, 'bars', part), 'depth (ATR)': mean(T, idx, 'depth', part) });
const out = {};
for (const part of parts) {
  const S = signals(T, W), F = facts(T, S), d = drawn(F, part), o = (out[part] = { rule: tell(F, part, help(T, S, part)) });
  o['to beat'] = Object.fromEntries(Object.entries(B).map(([k, f]) => { const g = gap(d, drawn(f, part)); return [k, { ...tell(f, part), 'the rule over it': r1(count(F, WANT[part]).right - count(f, WANT[part]).right), 'over it, 95 %': limits(g).map(r1) }]; }));
  // the same gates with a score under the limit, and by bands
  const band = {}; for (const i of entries(T, (i) => T.depth[i] >= W.depth && T.body[i] >= W.body)) { const s = scoreOf(T, i, W); (band[s >= W.limit ? 'high (8 …)' : s >= 4 ? 'middle (4 … 7)' : 'low (0 … 3)'] ??= []).push(i); }
  o['score at the first possible entry'] = Object.fromEntries(Object.entries(band).sort().map(([k, x]) => [k, tell(facts(T, x), part)]));
  o['three gates without a score'] = tell(facts(T, entries(T, (i) => T.depth[i] >= W.depth && T.body[i] >= W.body)), part);
  o['every agreeing close with the same impulse (≥ 1.5)'] = (() => { const x = V.map((v) => { const y = []; for (let i = 1000; i < v.n; i++) if ((set !== 'work' || v.t[i] >= SPLIT.warm) && v.side[i] === 1 && v.E[i] === 1 && !Number.isNaN(v.win[i]) && v.atr[i] / v.mean[i] >= 1.5) y.push(i); return facts(v, y); }); let w = 0, l = 0, n = 0; for (const f of x) for (let q = 0; q < f.n; q++) if (WANT[part](partOf(f.t[q]))) { n++; if (f.win[q] > 0) w++; else if (f.win[q] < 0) l++; } return { closes: n, 'right %': r1((100 * w) / (w + l)) }; })();
  // WAIT as an entry: the first row that passes, the card agreeing or only waiting
  const wait = signals(T, W, 'wait'), early = new Map(wait.map((i) => [T.setup[i], i])), later = new Map(S.map((i) => [T.setup[i], i])), inWait = wait.filter((i) => T.strict[i] === 0), never = inWait.filter((i) => !later.has(T.setup[i])), sooner = inWait.filter((i) => later.has(T.setup[i]));
  const gain = sooner.filter((i) => WANT[part](partOf(T.t[i]))).map((i) => T.i[later.get(T.setup[i])] - T.i[i]);
  o['WAIT is enough'] = { ...tell(facts(T, wait), part, help(T, wait, part)), 'against strict, 95 %': limits(gap(drawn(facts(T, wait), part), d)).map(r1), 'entries given while the card waits': tell(facts(T, inWait), part), 'of these the strict gate never gives': tell(facts(T, never), part), 'the others come earlier by (candles)': r1(gain.reduce((a, x) => a + x, 0) / Math.max(1, gain.length)), 'how many': gain.length };
  const both = entries(T, (i) => T.inner[i] && fires(T, W)(i)), all = entries(TI, (i) => TI.inner[i] && fires(TI, W)(i)), no = S.filter((i) => !T.inner[i]);
  o['E and I both agree at the entry'] = { ...tell(facts(T, both), part), 'against E alone, 95 %': limits(gap(drawn(facts(T, both), part), d)).map(r1) };
  o['E and I start the context and agree at the entry'] = tell(facts(TI, all), part); o['entries of the rule while I is against'] = tell(facts(T, no), part);
  o['the card CONFIRMED at the entry'] = tell(facts(T, S.filter((i) => T.confirmed[i])), part); o['not CONFIRMED'] = tell(facts(T, S.filter((i) => !T.confirmed[i])), part);
  o['first setup of a context'] = tell(facts(T, S.filter((i) => T.nth[i] === 0)), part); o['a later one'] = tell(facts(T, S.filter((i) => T.nth[i] > 0)), part);
  o.BUY = tell(facts(T, S.filter((i) => T.d[i] > 0)), part); o.SELL = tell(facts(T, S.filter((i) => T.d[i] < 0)), part);
}
fs.writeFileSync(path.join(ROOT, `data/verdict-${set}.json`), JSON.stringify(out, null, 1).replace(/\[\s+([^\][{}]*?)\s+\]/g, (m, x) => `[${x.replace(/\s+/g, ' ')}]`));
const print = (o, pad = '') => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !Array.isArray(v) && 'right %' in v) { console.log(`${pad}${k}: ${v.signals ?? v.closes} (${v['a day'] ?? '-'}/day) ${v['right %']} [${v['95 %'] ?? ''}] ${v['by year'] ? Object.values(v['by year']).join(' ') : ''}`, ...Object.entries(v).filter(([q, x]) => !['signals', 'closes', 'a day', 'right %', '95 %', 'by year'].includes(q) && typeof x !== 'object' || Array.isArray(x) && q !== '95 %').map(([q, x]) => `| ${q} ${x}`)); print(v, pad + '   '); } else if (v && typeof v === 'object' && !Array.isArray(v) && !['by year'].includes(k)) { console.log(pad + k); print(v, pad + '   '); } };
print(out);
