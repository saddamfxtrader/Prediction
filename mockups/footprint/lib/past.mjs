/* Every M5 close of a span with the app's key level near: what came at the level, read from the seconds and from the M1 candles the app keeps anyway. */
import fs from 'node:fs'; import { DIR, days, packed, barsOf } from './data.mjs'; import { absorption, ABSORB, M5 } from './foot.mjs'; import { flowNormals } from '../../../src/analyzers/volume.js';
const M1 = 6e4, M15 = 9e5; export const read = (n) => JSON.parse(fs.readFileSync(`${DIR}${n}.json`));
export function past(from, to, { K = ABSORB, seconds = false } = {}) {
  const bar = ([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv }), C = read('candles'), m1 = C.M1.map(bar), m5 = C.M5.map(bar), m15 = C.M15.map(bar), t0 = m5[0].t, logs = flowNormals(m15), out = []; let day = null, P = null;
  const secs = (a, b) => { const L = []; for (let t = a; t < b; t += M5) { const d = new Date(t).toISOString().slice(0, 10); if (d !== day) { day = d; P = packed(d); } L.push(...barsOf(P, Date.parse(d), (t - Date.parse(d)) / 1000, 300)); } return L; };
  for (const [T, level, a] of read('levels')) { if (T < from || T >= to || level == null) continue; const i = (T - t0) / M5, w = m5.slice(i - K.candles, i), before = m5[i - K.candles - 1].c, side = before >= level ? 1 : -1, usual = Math.exp(logs[Math.floor((T - 1 - t0) / M15)]) / 6, x = { level, a, side, usual, closes: w.map((b) => b.c) };
    const near = w.some((b) => b.l <= level + K.band * a && b.h >= level - K.band * a); const j = (T - t0) / M1; const byM1 = near ? absorption({ ...x, list: m1.slice(j - 5 * K.candles, j) }, K) : null;
    out.push({ T, i, level, a, side, near, m1: byM1, s: seconds && near ? absorption({ ...x, list: secs(T - K.candles * M5, T) }, K) : null }); }
  return { rows: out, m5 };
}
