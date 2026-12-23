/*
 * What the app's own code knew at every M5 close, from finished candles only: one row per M5 candle.
 *   side why sure confirmed   the Trend card's answer (trendBias) from M5's row and the M15 candle finished at that close
 *   main mid mic phase        M5's three depths (their sides) and Main's phase; m15 the M15 Main side
 *   E I                       M5's External and Internal structure side (structureBias of the app)
 *   atr ref                   ATR(14) (Wilder, range.js) and the trend engine's usual ATR
 *   r3 r7 r14 k d             M5's RSI (Wilder) and stochastic 9,3,3;  h14 h7: RSI of the newest finished M15 candle; q3 q7 q14: of M1
 *   node state.mjs [work|sealed]
 */
import { load, objects, keep, placeOf, MS } from '../lib/candles.js';
import { trendHistory } from '../../../src/analyzers/trend.js';
import { trendBias } from '../../../src/analyzers/trendBias.js';
import { TREND_PHASES } from '../../../src/analyzers/trendLife.js';
import { addFractalCandle, fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../../../src/analyzers/structure.js';
import { atrSeries } from '../../../src/analyzers/range.js';
import { rsiSeries } from '../../../src/analyzers/rsi.js';

export const WHY = ['NO DATA', 'M5 SIDEWAYS', 'M15 AGAINST', 'FAST CHANGE', 'MAIN ENDING', 'DEEP PULLBACK', 'M5 · M15 FLAT', 'M5 · M15 ENDING', 'M5 + M15'];
const set = process.argv[2] ?? 'work', clock = Date.now(), say = (s) => console.log(((Date.now() - clock) / 1000).toFixed(0) + 's', s);
const m5 = load('M5', set), m15 = load('M15', set), m1 = load('M1', set), n = m5.n;
const cols = {}, col = (k) => (cols[k] ??= new Float64Array(n).fill(NaN));

const high = trendHistory(objects(m15), 'M15').rows, highT = Float64Array.from(high, (r) => r.t); say('M15 trend');
const list = objects(m5), rows = trendHistory(list, 'M5').rows, from = n - rows.length; say('M5 trend');
for (const k of ['side', 'why', 'sure', 'confirmed', 'main', 'mid', 'mic', 'phase', 'm15', 'hv', 'v']) col(k);
rows.forEach((r, q) => {
  const i = from + q, due = Math.floor((r.t + MS.M5) / MS.M15) * MS.M15 - MS.M15, j = placeOf(highT, due + 1) - 1;
  const h = j >= 0 && highT[j] >= due - MS.M15 ? high[j] : null, b = trendBias({ M5: r, M15: h });
  cols.side[i] = b.side; cols.why[i] = WHY.indexOf(b.why); cols.sure[i] = b.sure ?? NaN; cols.confirmed[i] = b.confirmed ? 1 : 0;
  cols.main[i] = r.main.side; cols.mid[i] = r.middle.side; cols.mic[i] = r.micro.side; cols.phase[i] = TREND_PHASES.indexOf(r.main.phase); cols.m15[i] = h ? h.main.side : 0;
  cols.hv[i] = h ? h.main.v : NaN; cols.v[i] = r.main.v;
});
for (const [k, strength] of [['E', EXTERNAL_PIVOT], ['I', INTERNAL_PIVOT]]) {
  const st = fractalStructure([]), x = col(k);
  for (let i = 0; i < n; i++) { addFractalCandle(st, list[i], strength); if (st.chochs.length > 8) st.chochs.splice(0, 4); x[i] = st.choch || st.bos; }
}
say('structure');
col('atr').set(atrSeries(list, 14));
for (const p of [3, 7, 14]) col(`r${p}`).set(rsiSeries(m5.c, p).values);
{ // the stochastic 9,3,3 as in rsi.js
  const raw = new Float64Array(n).fill(50), K = new Float64Array(n), D = col('d');
  for (let i = 8; i < n; i++) { let hh = -Infinity, ll = Infinity; for (let j = i - 8; j <= i; j++) { hh = Math.max(hh, m5.h[j]); ll = Math.min(ll, m5.l[j]); } raw[i] = hh > ll ? (100 * (m5.c[i] - ll)) / (hh - ll) : 50; }
  for (let i = 12; i < n; i++) K[i] = (raw[i] + raw[i - 1] + raw[i - 2]) / 3;
  for (let i = 14; i < n; i++) D[i] = (K[i] + K[i - 1] + K[i - 2]) / 3;
  col('k').set(K);
}
const other = (k, ms, p, name) => { // the RSI of another timeframe's newest candle finished at the M5 close
  const v = rsiSeries(k.c, p).values, x = col(name);
  for (let i = 0; i < n; i++) { const due = Math.floor((m5.t[i] + MS.M5) / ms) * ms - ms, j = placeOf(k.t, due + 1) - 1; if (j >= 0 && k.t[j] >= due - ms) x[i] = v[j]; }
};
for (const p of [7, 14]) other(m15, MS.M15, p, `h${p}`);
for (const p of [3, 7, 14]) other(m1, MS.M1, p, `q${p}`);
say('RSI');
keep(`${set}-state`, { t: m5.t, o: m5.o, h: m5.h, l: m5.l, c: m5.c, ...cols });
say(`${n} rows kept`);
