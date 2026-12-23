/*
 * The closes everything is measured at, one row each → .work/<set>-rows: price facts only, no volume.
 *   big   the first close of each setup that passes the RSI engine's three gates, its score not asked (the learning sample)
 *   ent   the RSI engine's own entry (its score too)
 * i: M5 candle, d: the agreed direction, x: X's candle, lo: the dip's end, g: where the leg up to X began; win: 1 / −1 / 0 (1 ATR first, 30 minutes).
 * The other columns are what the price and the RSI engine know already.      node tools/rows.mjs <work|old|now> [gates]
 * gates: every close that passes the three gates, not only a setup's first (→ .work/<set>-gates, for the own-entry role).
 */
import { view, table, entries } from '../../rsi-pullback/lib/lab.js';
import { signals, scoreOf } from '../../rsi-pullback/lib/rule.js';
import { WINNER as W } from '../../rsi-pullback/lib/winner.js';
import { keep } from '../lib/candles.js';

const [set = 'work', every] = process.argv.slice(2), V = [view(set, 1), view(set, -1)], T = table(V, W);
const big = new Set(entries(T, (i) => T.depth[i] >= W.depth && T.body[i] >= W.body)), ent = new Set(signals(T, W)), gate = (i) => T.strict[i] && T.depth[i] >= W.depth && T.body[i] >= W.body && !Number.isNaN(T.win[i]), all = every ? [...Array(T.n).keys()].filter(gate) : [...new Set([...big, ...ent])].sort((a, b) => a - b), n = all.length;
const same = ['i', 'd', 't', 'win', 'far', 'm3', 'm6', 'm12', 'hi12', 'lo12', 'setup', 'depth', 'bars', 'since', 'late', 'leg', 'back', 'body', 'cpos', 'imp', 'impx', 'r3', 'r7', 'r14', 'min7', 'h14', 'h7', 'best', 'nth', 'inner'];
const R = Object.fromEntries([...same, 'x', 'lo', 'g', 'big', 'ent', 'score'].map((k) => [k, new Float64Array(n)]));
all.forEach((q, k) => {
  for (const c of same) R[c][k] = T[c][q];
  const i = T.i[q], v = V[T.d[q] > 0 ? 0 : 1], x = i - T.bars[q];
  R.x[k] = x; R.lo[k] = i - T.since[q]; R.big[k] = +big.has(q); R.ent[k] = +ent.has(q); R.score[k] = scoreOf(T, q, W);
  let g = x; for (let j = Math.max(1, x - 24); j <= x; j++) if (v.l[j] <= v.l[g]) g = j; R.g[k] = g;
});
keep(`${set}-${every ? 'gates' : 'rows'}`, R); console.log(set, n, 'rows, big', big.size, 'entries', ent.size);
