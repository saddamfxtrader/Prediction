/*
 * After the verdict (the sealed years are open now, so nothing here can win any more): how other rules stand in all three periods. data/opened.json
 * node opened.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { view, table, entries, SPLIT } from '../lib/lab.js';
import { RULE, signals } from '../lib/rule.js';
import { WINNER } from '../lib/winner.js';
import { toBeat, facts, count, drawn, gap, limits, partOf, WANT, SPAN, YEARS, r1, r2, join } from '../lib/judge.js';
const out = {}, zero = { impulse: 0, m15: 0, kept: 0, reset: 0, back: 0, extreme: 0 };
const only = (k, limit, more = {}) => ({ ...WINNER, points: { ...zero, [k]: 1 }, limit, ...more });
const rules = {
  'the chosen rule (score ≥ 8)': WINNER, 'finalist A': RULE, 'finalist B': { ...RULE, depth: 1, by: 'g7', reset: [0.8, 0.5], points: { ...RULE.points, back: 0 } },
  'three gates only': only('impulse', 0), 'gates + impulse ≥ 1.25': only('impulse', 1), 'gates + impulse ≥ 1.5': only('impulse', 2), 'gates + impulse ≥ 1.75': only('impulse', 3), 'gates + impulse ≥ 2': only('impulse', 4),
  'gates + M15 RSI 14 ≥ 70': only('m15', 2), 'gates + RSI 14 still ≥ 70': only('kept', 1), 'gates + RSI 7 fell to 45': only('reset', 1), 'gates + half the leg taken back': only('back', 1), 'gates + room': only('extreme', 1),
  'gates + impulse ≥ 1.5 + RSI 7 fell to 45': { ...WINNER, points: { ...zero, impulse: 1, reset: 4 }, limit: 6 },
};
for (const set of ['work', 'sealed']) {
  const V = [view(set, 1), view(set, -1)], T = table(V, WINNER), B = toBeat(set, V), parts = set === 'work' ? ['learn', 'check'] : ['sealed'];
  const agree = (lim) => { const p = V.map((v) => { const y = []; for (let i = 1000; i < v.n; i++) if ((set !== 'work' || v.t[i] >= SPLIT.warm) && v.side[i] === 1 && v.E[i] === 1 && !Number.isNaN(v.win[i]) && v.atr[i] / v.mean[i] >= lim && !(v.atr[i - 1] / v.mean[i - 1] >= lim && v.side[i - 1] === 1 && v.E[i - 1] === 1)) y.push(i); return facts(v, y); }); return join(p[0], p[1]); };
  const F = { ...Object.fromEntries(Object.entries(rules).map(([k, R]) => [k, facts(T, signals(T, R))])), 'no pullback: the close at which an agreeing impulse passes 1.5': agree(1.5), 'no pullback: … passes 1.75': agree(1.75), 'no pullback: … passes 2': agree(2), ...B };
  for (const [k, f] of Object.entries(F)) for (const part of parts) { const c = count(f, WANT[part]), d = drawn(f, part); (out[k] ??= {})[part] = { n: c.n, day: r2(c.n / (SPAN[part][1] - SPAN[part][0])), right: r1(c.right), '95 %': limits(d).map(r1), 'over B1, 95 %': limits(gap(d, drawn(B.B1, part))).map(r1) }; }
}
fs.writeFileSync(path.join(ROOT, 'data/opened.json'), JSON.stringify(out, null, 0).replaceAll('}},"', '}},\n"'));
for (const [k, x] of Object.entries(out)) console.log(k.padEnd(62), ['learn', 'check', 'sealed'].map((p) => `${String(x[p].n).padStart(6)} ${String(x[p].right).padStart(5)} [${x[p]['over B1, 95 %'].join('…')}]`.padEnd(30)).join('| '));
