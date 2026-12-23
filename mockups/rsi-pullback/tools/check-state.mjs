/*
 * Is a row of state.mjs what the app shows live? At random M5 closes the app's own path is walked: the newest 999 finished candles of M5
 * and M15, trendHistory → trendBias, fractalStructure → structureBias, rsiHistory. Counts every difference.   node check-state.mjs [work|sealed] [how many]
 */
import { load, objects, kept, placeOf, MS } from '../lib/candles.js';
import { trendHistory } from '../../../src/analyzers/trend.js';
import { trendBias } from '../../../src/analyzers/trendBias.js';
import { structureOf } from '../../../src/analyzers/structure.js';
import { structureBias } from '../../../src/data/rsiFeed.js';
import { rsiHistory } from '../../../src/analyzers/rsi.js';

const [set = 'work', many = '1200'] = process.argv.slice(2), s = kept(`${set}-state`), m5 = load('M5', set), m15 = load('M15', set);
let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const diff = {}, miss = (k, a, b, e = 0) => { if (Math.abs(a - b) > e) diff[k] = (diff[k] ?? 0) + 1; };
for (let q = 0; q < +many; q++) {
  const i = 4000 + Math.floor(rnd() * (s.n - 4100)), a = objects(m5, i - 998, i + 1), due = Math.floor((s.t[i] + MS.M5) / MS.M15) * MS.M15 - MS.M15, j = placeOf(m15.t, due + 1) - 1, b = objects(m15, j - 998, j + 1);
  const r = trendHistory(a, 'M5').rows.at(-1), h = trendHistory(b, 'M15').rows.at(-1), x = trendBias({ M5: r, M15: h.t >= due - MS.M15 ? h : null }), st = structureOf(a, MS.M5), R = rsiHistory(a, MS.M5), H = rsiHistory(b, MS.M15);
  miss('side', s.side[i], x.side); miss('sure', s.sure[i] || 0, x.sure || 0); miss('confirmed', s.confirmed[i], x.confirmed ? 1 : 0); miss('E', s.E[i], structureBias(st.external)); miss('I', s.I[i], structureBias(st.internal));
  for (const p of [3, 7, 14]) miss(`r${p}`, s[`r${p}`][i], R.rsi[p].v, 1e-3);
  miss('h14', s.h14[i], H.rsi[14].v, 1e-3); miss('atr', s.atr[i], R.atr, 1e-3 * R.atr); miss('k', s.k[i], R.stoch.k.at(-1), 1e-6); miss('d', s.d[i], R.stoch.d, 1e-6);
}
console.log('closes checked', many, 'differences', JSON.stringify(diff));
