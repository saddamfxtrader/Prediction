/*
 * The states of a real moment as the app would have them: each timeframe from its newest 1000 finished candles only,
 * the running M5 candle read as it stands (never kept). And the card made of them.
 */
import { atrSeries } from '../../../src/analyzers/range.js';
import { addFractalCandle, INTERNAL_PIVOT } from '../../../src/analyzers/structure.js';
import { next } from './state.js';

/** One ordinary noise of each number (data/chosen-*.json spread, from Train). */
export const NOISE = Object.freeze({ M1: { micro: 1.0737, middle: 1.0685, main: 1.0538 }, M5: { micro: 1.0118, middle: 1.0081, main: 0.9669 }, M15: { micro: 0.8716, middle: 0.8597, main: 0.8372 } });
export const LENGTH = Object.freeze({ micro: 4, middle: 13, main: 55 });
const DEPTHS = ['micro', 'middle', 'main'];

/** list: finished candles, oldest first; running: the one after them or null. → { rows: [{ t, micro, middle, main }], ahead: [the same for the running one] } */
export function statesOf(list, tf, running = null) {
  const atr = atrSeries(list, 14), e = Object.fromEntries(DEPTHS.map((d) => [d, list[0].c])), w = [], rows = [], P = {};
  const st = { high: null, low: null, trend: 0, bos: 0, choch: 0, chochT: null, bosT: null, chochs: null, run: 0, last: null, chochBreak: null, bosBreak: null, recent: [] };
  const step = (i, b, ref, inner, before) => {
    const out = { t: b.t }, E = {}; let lower = 0; const move = [0, 0];
    for (let j = 1; j <= 3 && i >= j; j++) { const q = (b.c - list[i - j].c) / ref; move[0] = Math.max(move[0], q); move[1] = Math.max(move[1], -q); }
    for (const d of DEPTHS) { const n = LENGTH[d], x = e[d] + (2 / (n + 1)) * (b.c - e[d]); E[d] = x; out[d] = next(before[d] ?? null, { v: ((x - e[d]) / ref) * Math.sqrt(n) / NOISE[tf][d], move, lower, inner }, d); lower = out[d].side; }
    return { out, E };
  };
  list.forEach((b, i) => {
    if (Number.isFinite(atr[i])) { w.push(atr[i]); if (w.length > 200) w.shift(); }
    addFractalCandle(st, b, INTERNAL_PIVOT); if (st.chochs?.length > 5) st.chochs.length = 0;
    if (w.length < 50) { for (const d of DEPTHS) e[d] += (2 / (LENGTH[d] + 1)) * (b.c - e[d]); return; }
    const ref = [...w].sort((p, q) => p - q)[w.length >> 1], { out, E } = step(i, b, ref, st.trend, P);
    Object.assign(e, E); for (const d of DEPTHS) P[d] = out[d]; rows.push(out); statesOf.ref = ref;
  });
  return { rows, ahead: running ? [step(list.length, running, statesOf.ref, st.trend, P).out] : [] };
}

/** One timeframe's reading: { word, side } for every one of the 27 combinations (tools/words.mjs measures them). */
export function reading(r) {
  if (!r) return null;
  const a = r.micro.side, b = r.middle.side, c = r.main.side;
  if (!c) return b ? { word: 'SWING', side: b } : { word: 'SIDEWAYS', side: 0 };
  if (b === -c) return { word: 'DEEP PULLBACK', side: c };
  if (a === -c) return { word: 'PULLBACK', side: c };
  return { word: b ? 'TREND' : 'PAUSE', side: c };
}
/** The card's answer from the newest finished candle of each timeframe: { side (0: WAIT), why }. */
export function decide({ M5, M15 }) {
  if (!M5 || !M15) return { side: 0, why: 'NO DATA' };
  const s = M5.main.side;
  if (!s) return { side: 0, why: 'M5 SIDEWAYS' };
  if (M15.main.side === -s) return { side: 0, why: 'M15 AGAINST' };
  if (M5.main.phase === 'ending') return { side: 0, why: M5.main.hit ? 'FAST CHANGE' : 'MAIN ENDING' };
  if (M5.middle.side === -s) return { side: 0, why: 'DEEP PULLBACK' };
  return { side: s, why: M15.main.side !== s ? 'M5 · M15 FLAT' : M15.main.phase === 'ending' ? 'M5 · M15 ENDING' : 'M5 + M15' };
}
