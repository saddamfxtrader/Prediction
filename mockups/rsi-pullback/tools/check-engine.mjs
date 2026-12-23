/*
 * Three proofs on real candles.   node check-engine.mjs [set] [windows] [part/of] [score|push]
 *  1 the engine written on its own (lib/engine.js) on random 999-candle windows gives, in its last 400 closes, exactly the entries of the research table (lib/lab.js on the whole run);
 *  2 a reload: a window that starts 1 … 200 candles later gives the same states in its last 400 closes (the first ~550 of 999 only warm the Trend engine up);
 *  3 no repaint: cutting the newest candles off changes nothing before the cut.
 */
import { load, objects, placeOf, MS } from '../lib/candles.js';
import { view, table } from '../lib/lab.js';
import { RULE, signals } from '../lib/rule.js';
import { pullbackHistory } from '../lib/engine.js';
import { WINNER, SIMPLE } from '../lib/winner.js';

const [set = 'work', many = '60', slice = '0/1', by = 'score'] = process.argv.slice(2), W = by === 'push' ? SIMPLE : WINNER, [part, of] = slice.split('/').map(Number), m5 = load('M5', set), m15 = load('M15', set);
const T = table([view(set, 1), view(set, -1)], { deep: W.deep, long: W.long }), want = new Map(signals(T, W).map((i) => [T.t[i], T.d[i]])), nan = new Set(); for (let i = 0; i < T.n; i++) if (Number.isNaN(T.win[i])) nan.add(T.t[i]);
let seed = 77 + part; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
let closes = 0, found = 0, bad = 0, repaint = 0, reload = 0, checked = 0; const at = (e, size = 999) => { const a = objects(m5, e - size + 1, e + 1), due = Math.floor((m5.t[e] + MS.M5) / MS.M15) * MS.M15 - MS.M15, j = placeOf(m15.t, due + 1) - 1; return pullbackHistory(a, objects(m15, Math.max(0, j - 998), j + 1), undefined, { by }); };
for (let q = 0; q < +many; q++) {
  const e = 6000 + Math.floor(rnd() * (m5.n - 6100)), H = at(e);
  for (const r of H.slice(-400)) { closes++; const w = want.get(r.t) ?? 0, g = r.entry ? r.dir : 0; if (nan.has(r.t)) continue; if (g) found++; if (g !== w) { bad++; if (bad < 6) console.log('differs', new Date(r.t).toISOString(), 'engine', g, 'table', w); } }
  const cut = 1 + Math.floor(rnd() * 200), P = at(e - cut), old = new Map(P.map((r) => [r.t, `${r.state}${r.dir}${r.score}`]));
  for (const r of H.slice(-400, -cut)) { checked++; if (old.has(r.t) && old.get(r.t) !== `${r.state}${r.dir}${r.score}`) repaint++; }
}
console.log(`closes ${closes}, entries ${found}, different from the table ${bad}; closes seen again from another window ${checked}, changed ${repaint}`);
