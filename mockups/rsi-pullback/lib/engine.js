/*
 * The proposed engine as the app would run it (a prototype for the pictures and the proofs; src/ is not touched): from the finished candles
 * of M5 and M15 the page already has (up to 999 each), every M5 close is judged with what was finished then, so the same candles always give the same setups:
 * nothing is remembered outside this list. Written on its own from README's words, not from lib/lab.js, so that the two check each other.
 */
import { trendHistory } from '../../../src/analyzers/trend.js';
import { trendBias } from '../../../src/analyzers/trendBias.js';
import { addFractalCandle, fractalStructure, EXTERNAL_PIVOT } from '../../../src/analyzers/structure.js';
import { atrSeries } from '../../../src/analyzers/range.js';
import { rsiSeries } from '../../../src/analyzers/rsi.js';

const M5 = 300_000, M15 = 900_000;
export const LIMITS = Object.freeze({ depth: 1, body: 0.1, deep: 4, long: 24, legCandles: 24, impulse: [1.25, 1.5, 1.75, 2], usual: 144, m15: [65, 70], kept: [70, 75], reset: [45, 38], back: 0.5, extreme: 48, score: 8, push: 1.75, entryStays: 3, cancelStays: 2 });
export const POINTS = Object.freeze({ impulse: 1, m15: 1, kept: 2, reset: 2, back: 2, room: 2 });
/** The most the score can be. */
export const MOST = 4 * POINTS.impulse + 2 * POINTS.m15 + 2 * POINTS.kept + 2 * POINTS.reset + POINTS.back + POINTS.room;
const reached = (v, list) => list.filter((x) => v >= x).length;

/** What both Direction Engines said at every M5 close: { side: the Trend card, E: the External structure }. */
export function directions(m5, m15) {
  const n = m5.length, side = new Int8Array(n), E = new Int8Array(n), why = Array(n).fill('NO DATA');
  const high = m15?.length ? trendHistory(m15, 'M15').rows : [], rows = m5.length ? trendHistory(m5, 'M5').rows : [], from = n - rows.length;
  let j = 0; const h14 = new Float64Array(n).fill(NaN), r = m15?.length ? rsiSeries(Float64Array.from(m15, (c) => c.c), 14).values : [];
  rows.forEach((row, q) => { const due = Math.floor((row.t + M5) / M15) * M15 - M15; while (j + 1 < high.length && high[j + 1].t <= due) j++; const h = high[j]?.t <= due && high[j].t >= due - M15 ? high[j] : null, b = trendBias({ M5: row, M15: h }); side[from + q] = b.side; why[from + q] = b.why; });
  let k = 0; for (let i = 0; i < n && r.length; i++) { const due = Math.floor((m5[i].t + M5) / M15) * M15 - M15; while (k + 1 < m15.length && m15[k + 1].t <= due) k++; if (m15[k].t <= due && m15[k].t >= due - M15) h14[i] = r[k]; }
  const st = fractalStructure([]); for (let i = 0; i < n; i++) { addFractalCandle(st, m5[i], EXTERNAL_PIVOT); E[i] = st.choch || st.bos; }
  return { side, E, h14, why };
}

/**
 * Every close as { t, state, dir, score, parts, depth, bars, entry }: state: NO DATA, NONE (no common direction), WAITING (agreed, no pullback yet),
 * PULLBACK (running, no entry yet), ENTRY (this close; by 'push': the ATR at least LIMITS.push times its 12-hour mean, the simple rule; by 'score': the six-part score of data/winner.json), RUNNING (after an entry), WEAK (after an entry, RSI 7 on the other side of 50), CANCELLED (this close ended an open pullback).
 */
export function pullbackHistory(m5, m15, D = directions(m5, m15), { by = 'score' } = {}) {
  const n = m5.length, c = Float64Array.from(m5, (x) => x.c), atr = atrSeries(m5, 14), R = Object.fromEntries([3, 7, 14].map((p) => [p, rsiSeries(c, p).values])), out = [];
  let ctx = null;
  for (let i = 0; i < n; i++) {
    const row = { t: m5[i].t, state: 'NONE', dir: 0, why: D.why[i], side: D.side[i], E: D.E[i], score: null, parts: null, depth: 0, bars: 0, entry: false, r3: R[3][i], r7: R[7][i], r14: R[14][i] }; out.push(row);
    if (i < 160 || !(atr[i] > 0) || !Number.isFinite(R[14][i])) { row.state = 'NO DATA'; continue; }
    let sum = 0; for (let j = Math.max(0, i - LIMITS.usual); j < i; j++) sum += Number.isFinite(atr[j]) ? atr[j] : 0;
    const A = atr[i], agreed = D.side[i] !== 0 && D.side[i] === D.E[i] ? D.side[i] : 0, push = A / (sum / Math.min(LIMITS.usual, i)); row.push = push;
    if (ctx && (D.E[i] !== ctx.dir || D.side[i] === -ctx.dir)) { row.state = ctx.open ? 'CANCELLED' : 'NONE'; row.dir = ctx.dir; row.reason = D.E[i] !== ctx.dir ? 'E TURNED' : 'TREND TURNED'; ctx = null; if (!agreed) continue; if (row.state === 'CANCELLED') { ctx = fresh(agreed, i, row); continue; } }
    if (!ctx) { if (agreed) { ctx = fresh(agreed, i, row); row.dir = agreed; row.state = 'WAITING'; } continue; }
    const d = ctx.dir, up = (x) => (d > 0 ? x : 100 - x), hi = d > 0 ? m5[i].h : -m5[i].l, lo = d > 0 ? m5[i].l : -m5[i].h, cl = d * m5[i].c, op = d * m5[i].o;
    row.dir = d; ctx.low = Math.min(ctx.low, lo); ctx.min7 = Math.min(ctx.min7, up(R[7][i]));
    const depth = (ctx.X - ctx.low) / A, bars = i - ctx.x; row.depth = depth; row.bars = bars;
    if (depth > LIMITS.deep || bars > LIMITS.long) { row.state = ctx.open ? 'CANCELLED' : 'NONE'; row.reason = depth > LIMITS.deep ? 'TOO DEEP' : 'TOO LONG'; ctx = null; continue; }
    let legLow = Infinity; for (let j = Math.max(0, ctx.x - LIMITS.legCandles); j <= ctx.x; j++) legLow = Math.min(legLow, d > 0 ? m5[j].l : -m5[j].h);
    let room = false; for (let j = ctx.x - 1; j > ctx.x - LIMITS.extreme && j >= 0; j--) if ((d > 0 ? m5[j].h : -m5[j].l) > ctx.X) { room = true; break; }
    row.parts = { impulse: POINTS.impulse * reached(push, LIMITS.impulse), m15: POINTS.m15 * reached(up(D.h14[i]), LIMITS.m15), kept: POINTS.kept * reached(up(R[14][i]), LIMITS.kept), reset: POINTS.reset * LIMITS.reset.filter((x) => ctx.min7 <= x).length,
      back: ctx.X - ctx.low > LIMITS.back * Math.max(1e-9, ctx.X - legLow) ? POINTS.back : 0, room: room ? POINTS.room : 0 };
    row.score = Object.values(row.parts).reduce((a, x) => a + x, 0);
    if (depth >= LIMITS.depth) ctx.open = !ctx.used;
    const candle = cl > op && cl <= ctx.X && (cl - op) / A >= LIMITS.body;
    if (!ctx.used && depth >= LIMITS.depth && candle && agreed === d && (by === 'push' ? push >= LIMITS.push : row.score >= LIMITS.score)) { ctx.used = true; ctx.open = false; ctx.ran = true; row.entry = true; row.state = 'ENTRY'; }
    else if (ctx.used || (ctx.ran && depth < LIMITS.depth)) row.state = up(R[7][i]) < 50 ? 'WEAK' : 'RUNNING';
    else row.state = depth >= LIMITS.depth ? 'PULLBACK' : 'WAITING';
    if (hi > ctx.X) { const ran = ctx.ran; ctx = { ...fresh(d, i, row), ran }; }
  }
  return out;
  function fresh(dir, i, row) { return { dir, x: i, X: dir > 0 ? m5[i].h : -m5[i].l, low: Infinity, min7: 100, used: false, open: false, ran: false }; }
}

/**
 * What the line shows for close i of pullbackHistory's rows: an entry stays ENTRY for LIMITS.entryStays closes after its own (ago: how many), unless the
 * momentum is weak or the context ended; a cancelled setup is shown for LIMITS.cancelStays closes.
 */
export function shownAt(rows, i = rows.length - 1) {
  const r = rows[i]; if (!r) return { state: 'NO DATA', dir: 0, ago: 0 };
  if (r.state === 'RUNNING') for (let k = 1; k <= LIMITS.entryStays && rows[i - k]; k++) { if (rows[i - k].state === 'ENTRY') return { ...r, state: 'ENTRY', ago: k, entry: false }; if (rows[i - k].state !== 'RUNNING') break; }
  if (r.state === 'WAITING' || r.state === 'NONE') for (let k = 1; k < LIMITS.cancelStays && rows[i - k]; k++) if (rows[i - k].state === 'CANCELLED') return { ...rows[i - k], t: r.t, ago: k, r3: r.r3, r7: r.r7, r14: r.r14 };
  return { ...r, ago: 0 };
}
