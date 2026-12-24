import { atrSeries } from './range.js';
import { addFractalCandle, fractalStructure, EXTERNAL_PIVOT } from './structure.js';
import { trendHistory, trendAhead } from './trend.js';
import { trendBias } from './trendBias.js';

/*
 * The RSI engine: M5 pullbacks inside an agreed direction, and the candle that ends one of them. RSI 3, 7 and 14 are
 * Wilder's. How it was chosen and what it is worth is in README.md, "RSI Pullback": among about 46,300 tries no rule won
 * clearly; this one, the best of the learning years, was right 58.7 % of the time there and 52.6 % on two years it had
 * never seen. A description, not a forecast: no probability is given, and its score is never shown as a number.
 *
 * An entry needs three gates and the score, all at one finished M5 candle:
 *   side     the trend card (trendBias of M5 and M15) and the M5 E structure (its latest CHoCH's direction, else its
 *            BOS's) say the same side, dir. Both are worked out here again for every past close, so a reload remembers
 *            what the page before it knew
 *   dip      since the best price X of this direction (the highest high of a BUY; a SELL is the same, mirrored) the
 *            price went back at least SETUP.dip ATR: the ATR now or the one at X, whichever is larger, so that a market
 *            gone quiet alone never makes a dip deeper
 *   candle   it closed on dir's side, its body at least SETUP.body ATR, and not beyond X
 *   score    at least SCORE.least of SCORE.most points (scoreOf). No part of it is enough or missing alone
 * A setup is the same three gates with fewer points, SCORE.setup and more: "look at the chart yourself", not an entry. On
 * its own it was right about every second time (mockups/pullback-helper). It uses up nothing, and may be said again.
 * One X gives at most one entry. The memory of a direction starts at the first close that agrees and ends when E turns,
 * the card says the other side, the dip is deeper than SETUP.deep ATR or older than SETUP.long candles. The card's WAIT
 * is part of a normal dip (most of them have one): it is waited through, never entered in.
 *
 * Parts, as the project's other engines:
 *  - rsiHistory(candles, ms): M5's RSI and ATR at every finished candle, once per candle.
 *  - pullbackHistory(H, m15): every close judged with what was finished then, once per new candle of M5 or M15. The same
 *    candles give the same rows: nothing is remembered outside them, nothing is drawn again. M15's candle comes a moment
 *    after M5's: a close it is still missing for is counted in `waiting`, and is not confirmed until it is there.
 *  - rsiModel(P, running): every half second, those rows and one small step for the running candle, as the picture's
 *    whole numbers and words. What the running candle says is marked `dev`: it holds only if the candle closes so.
 */

/** The RSI periods, fastest first. */
export const RSI_PERIODS = Object.freeze([3, 7, 14]);
/** Fewer finished candles: unknown. RSI 14 from 200 candles is within 0.0001 of the value from 1000. */
export const RSI_MIN_CANDLES = 200;
/** ATR length (Wilder), the yardstick of every distance. */
export const RSI_ATR = 14;

/* The swing rules of the volume engine's divergence (src/analyzers/volume.js reads them here); this engine has no divergence. */
/** Candles on each side of a swing point. */
export const RSI_PIVOT = 2;
/** Two swings' distance in candles, the counter-move between them and the least difference of their prices in ATR, the least of the RSI by period. */
export const RSI_DIV = Object.freeze({ minSep: 4, maxSep: 40, swing: 0.8, eps: 0.1, delta: Object.freeze({ 3: 5, 7: 3, 14: 2 }) });
/** Candles a confirmed or voided divergence is shown for. */
export const RSI_FRESH = 6;

const M5 = 300_000, M15 = 900_000;
/** The setup's rules: the dip, the body and the deepest dip in ATR, the oldest dip in candles, the finished candles before the first close judged. */
export const SETUP = Object.freeze({ dip: 1, body: 0.1, deep: 4, long: 24, warm: 160 });
/**
 * The score's parts: a point value for each step reached (scoreOf). setup: a setup's least; least: the entry's; most: all of them together.
 * leg, highs, usual: how many candles before X the leg up to it and an older, better price are looked for in, and the ATR's usual size.
 */
export const SCORE = Object.freeze({
  setup: 4, least: 8, most: 18, leg: 24, highs: 48, usual: 144,
  push: Object.freeze({ points: 1, at: Object.freeze([1.25, 1.5, 1.75, 2]) }),
  m15: Object.freeze({ points: 1, at: Object.freeze([65, 70]) }),
  m5: Object.freeze({ points: 2, at: Object.freeze([70, 75]) }),
  reset: Object.freeze({ points: 2, at: Object.freeze([45, 38]) }),
  back: Object.freeze({ points: 2, at: 0.5 }),
  room: Object.freeze({ points: 2 }),
});
/** Closes an entry and a setup (after their own) and a cancelled setup (its own among them) stay on the picture. */
export const ENTRY_STAYS = 3, SETUP_STAYS = 3, CANCEL_STAYS = 2;

const finite = (b) => b && Number.isFinite(b.t) && [b.o, b.h, b.l, b.c].every(Number.isFinite) && b.h >= b.l;
/** RSI from Wilder's averages of the gains and the losses; 50 when nothing moved. */
const rsiOf = (g, l) => (g + l > 0 ? (100 * g) / (g + l) : 50);
/** One step of Wilder's averages by the change d. */
const step = (s, n, d) => ({ g: (s.g * (n - 1) + Math.max(0, d)) / n, l: (s.l * (n - 1) + Math.max(0, -d)) / n });

/** Wilder's RSI at each close (NaN for the first n), and the averages after the last one. */
export function rsiSeries(closes, n) {
  const out = new Array(closes.length).fill(NaN);
  let s = { g: 0, l: 0 };
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (i <= n) {
      s = { g: s.g + Math.max(0, d), l: s.l + Math.max(0, -d) };
      if (i === n) { s = { g: s.g / n, l: s.l / n }; out[i] = rsiOf(s.g, s.l); }
    } else {
      s = step(s, n, d);
      out[i] = rsiOf(s.g, s.l);
    }
  }
  return { values: out, state: closes.length > n ? s : null };
}

/**
 * A timeframe's RSI from its finished candles ({ t, o, h, l, c }, oldest first, one every `ms`): { t (the newest's open
 * time), ms, bars, r: { 3, 7, 14: the RSI at each candle }, atr (at each), ends: { n: the averages after the newest } }.
 * null with fewer than RSI_MIN_CANDLES or out of order.
 */
export function rsiHistory(candles, ms) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite).map(({ t, o, h, l, c }) => ({ t, o, h, l, c }));
  if (bars.length < RSI_MIN_CANDLES || !(ms > 0)) return null;
  for (let i = 1; i < bars.length; i++) if (!(bars[i].t > bars[i - 1].t)) return null;
  const closes = bars.map((b) => b.c), r = {}, ends = {};
  for (const n of RSI_PERIODS) ({ values: r[n], state: ends[n] } = rsiSeries(closes, n));
  return { t: bars.at(-1).t, ms, bars, r, atr: atrSeries(bars, RSI_ATR), ends };
}

/** The history one candle longer (the running one as it stands), the given one left as it is; null when the candle does not follow it. */
export function rsiReading(H, bar) {
  if (!H || !finite(bar) || bar.t !== H.t + H.ms) return null;
  const pc = H.bars.at(-1).c, r = {}, ends = {};
  for (const n of RSI_PERIODS) {
    ends[n] = step(H.ends[n], n, bar.c - pc);
    r[n] = [...H.r[n], rsiOf(ends[n].g, ends[n].l)];
  }
  const range = Math.max(bar.h - bar.l, Math.abs(bar.h - pc), Math.abs(bar.l - pc));
  return { t: bar.t, ms: H.ms, bars: [...H.bars, bar], r, atr: [...H.atr, (H.atr.at(-1) * (RSI_ATR - 1) + range) / RSI_ATR], ends };
}

/** The M15 candle that closed last when the M5 candle opening at t closed (its open time). */
const dueAt = (t) => Math.floor((t + M5) / M15) * M15 - M15;
/** How many of the steps x has reached. */
const reached = (x, steps) => steps.filter((s) => x >= s).length;

/**
 * The score of the setup at candle i (0 – SCORE.most), its price and RSI read as a BUY's (up: a SELL's RSI from 100):
 *   push   the ATR now against its mean of the 12 hours before: how much more the market moves than usual
 *   m15    RSI 14 of the newest finished M15 candle far on dir's side
 *   m5     RSI 14 of M5 still far on dir's side, through the dip
 *   reset  RSI 7 cooled down in the dip
 *   back   the dip gave back more than half of the leg up to X
 *   room   an older, better price stands before X
 */
function scoreOf(H, i, ctx, h14) {
  const d = ctx.dir, up = (x) => (d > 0 ? x : 100 - x), { bars, atr, r } = H;
  let sum = 0;
  for (let j = Math.max(0, i - SCORE.usual); j < i; j++) sum += Number.isFinite(atr[j]) ? atr[j] : 0;
  let low = Infinity, room = false;
  for (let j = Math.max(0, ctx.x - SCORE.leg); j <= ctx.x; j++) low = Math.min(low, d > 0 ? bars[j].l : -bars[j].h);
  for (let j = ctx.x - 1; j > ctx.x - SCORE.highs && j >= 0 && !room; j--) room = (d > 0 ? bars[j].h : -bars[j].l) > ctx.X;
  return SCORE.push.points * reached(atr[i] / (sum / Math.min(SCORE.usual, i)), SCORE.push.at)
    + SCORE.m15.points * reached(up(h14), SCORE.m15.at)
    + SCORE.m5.points * reached(up(r[14][i]), SCORE.m5.at)
    + SCORE.reset.points * SCORE.reset.at.filter((x) => ctx.min7 <= x).length
    + (ctx.X - ctx.low > SCORE.back.at * Math.max(1e-9, ctx.X - low) ? SCORE.back.points : 0)
    + (room ? SCORE.room.points : 0);
}

/**
 * Candle i judged: { row, ctx }. was: the memory of the direction before it ({ dir, x: X's candle, X, A: the ATR there, low: the
 * dip's end, min7: RSI 7's lowest in it, used: X has had its entry, open: a dip of SETUP.dip is running, ran: how deep the last
 * entry's dip was, or 0, setup: the candle of the setup still shown, or −1 }, prices and RSI as a BUY's) or null; it is not
 * changed. side, E: what the two direction engines said; h14: M15's RSI 14. row: { t, state: 'none' (no common side) |
 * 'waiting' (for a dip) | 'pullback' | 'setup' | 'entry' (these two: this very close) | 'running' | 'weak' (after an entry;
 * weak: RSI 7 on the other side of 50) | 'cancelled' (this close ended an open dip) | null (unknown), dir, side, E, reason (of
 * a cancelled one: 'deep' | 'long' | 'structure' | 'trend'), depth (ATR; after an entry the entry's), score, candle: in a dip
 * and closed well, whatever the other gates say, held: closes since the setup a pullback still shows (missing: none) }.
 */
function judge(H, i, was, { side, E, h14 }) {
  const b = H.bars[i], A = H.atr[i], r7 = H.r[7][i], row = { t: b.t, state: null, dir: 0, side, E, reason: null, depth: 0, score: null };
  if (i < SETUP.warm || !(A > 0)) return { row, ctx: null };
  const agreed = side !== 0 && side === E ? side : 0;
  const start = (dir, ran = 0) => ({ dir, x: i, X: dir > 0 ? b.h : -b.l, A, low: Infinity, min7: 100, used: false, open: false, ran, setup: -1 });
  const plain = () => Object.assign(row, { state: agreed ? 'waiting' : 'none', dir: agreed });
  const cancelled = (reason) => Object.assign(row, { state: 'cancelled', dir: was.dir, reason });
  if (!was) return { row: plain(), ctx: agreed ? start(agreed) : null };
  const d = was.dir, buy = d > 0;
  row.depth = (was.X - Math.min(was.low, buy ? b.l : -b.h)) / Math.max(A, was.A);
  if (E !== d || side === -d) {
    return { row: was.open ? cancelled(E !== d ? 'structure' : 'trend') : plain(), ctx: agreed ? start(agreed) : null };
  }
  const high = buy ? b.h : -b.l, open = d * b.o, close = d * b.c, up7 = buy ? r7 : 100 - r7;
  const ctx = { ...was, low: Math.min(was.low, buy ? b.l : -b.h), min7: Math.min(was.min7, up7) };
  const depth = row.depth;
  if (depth > SETUP.deep || i - ctx.x > SETUP.long) return { row: was.open ? cancelled(depth > SETUP.deep ? 'deep' : 'long') : plain(), ctx: null };
  row.dir = d;
  row.score = scoreOf(H, i, ctx, h14);
  const dip = depth >= SETUP.dip, candle = close > open && close <= ctx.X && (close - open) / A >= SETUP.body;
  row.candle = dip && candle;
  if (!ctx.used && dip && candle && agreed === d && row.score >= SCORE.least) {
    Object.assign(ctx, { used: true, ran: depth, setup: -1 });
    row.state = 'entry';
  } else if (!ctx.used && dip && candle && agreed === d && row.score >= SCORE.setup) {
    ctx.setup = i;
    row.state = 'setup';
  } else if (ctx.used || (ctx.ran && !dip)) {
    row.state = up7 < 50 ? 'weak' : 'running';
    row.depth = ctx.ran;
  } else row.state = dip ? 'pullback' : 'waiting';
  // an earlier setup stays while its side agrees and the dip makes no new low (a new X starts a memory without one)
  if (ctx.setup < i && (i - ctx.setup > SETUP_STAYS || agreed !== d || ctx.low < was.low)) ctx.setup = -1;
  if (row.state === 'pullback' && ctx.setup >= 0) row.held = i - ctx.setup;
  if (dip) ctx.open = !ctx.used;
  return { row, ctx: high > ctx.X ? start(d, ctx.ran) : ctx };
}

/**
 * Every close of M5's history (rsiHistory) judged with the M15 candles ({ t, o, h, l, c }, finished, oldest first) that were
 * finished then, or, when that one is not there, the one before it (as the trend card does):
 * { H, rows (judge's, one per candle), waiting: how many of the newest closes still miss their M15 candle, and what the
 * running candle is read on from }. null without the candles both direction engines need.
 */
export function pullbackHistory(H, m15) {
  const five = H && trendHistory(H.bars, 'M5'), high = trendHistory(m15, 'M15');
  if (!five || !high) return null;
  const r14 = rsiSeries(m15.map((b) => b.c), RSI_PERIODS[2]).values, cards = high.rows, first = H.bars.length - five.rows.length, from = m15.length - cards.length;
  /** M15 at the close of the M5 candle opening at t: { card: its trend row, r14 }, each null / NaN when not known. */
  const upper = (t) => {
    const due = dueAt(t);
    let j = m15.length - 1;
    while (j >= 0 && m15[j].t > due) j--;
    return j >= 0 && m15[j].t >= due - M15 ? { card: cards[j - from] ?? null, r14: r14[j] } : { card: null, r14: NaN };
  };
  const st = fractalStructure([]), rows = [];
  let ctx = null;
  H.bars.forEach((b, i) => {
    addFractalCandle(st, b, EXTERNAL_PIVOT);
    if (i < first) { rows.push(judge(H, i, null, { side: 0, E: 0, h14: NaN }).row); return; }
    const M = upper(b.t), seen = { side: trendBias({ M5: five.rows[i - first], M15: M.card }).side, E: st.choch || st.bos, h14: M.r14 };
    const { row, ctx: next } = judge(H, i, ctx, seen);
    rows.push(row);
    ctx = next;
  });
  const newest = m15.at(-1).t;
  let waiting = 0;
  while (waiting < rows.length && dueAt(rows.at(-1 - waiting).t) > newest) waiting++;
  return { H, rows, waiting, next: { ctx, st, five, upper } };
}

/** The row the running candle ({ t, o, h, l, c }) would be were it closed now, with its RSI (r: { 3, 7, 14 }): read on from P, which it does not change. null when it does not follow it. */
export function pullbackAhead(P, running) {
  const H = P && rsiReading(P.H, running);
  if (!H) return null;
  const { ctx, st, five, upper } = P.next, i = H.bars.length - 1, M = upper(running.t);
  const now = addFractalCandle({ ...st, high: st.high && { ...st.high }, low: st.low && { ...st.low }, chochs: [...st.chochs], recent: [...st.recent] }, running, EXTERNAL_PIVOT);
  const { row } = judge(H, i, ctx, { side: trendBias({ M5: trendAhead(five, running), M15: M.card }).side, E: now.choch || now.bos, h14: M.r14 });
  return { ...row, r: Object.fromEntries(RSI_PERIODS.map((n) => [n, H.r[n][i]])) };
}

/**
 * What the picture shows for row i of rows, with ago (closes since it happened): an entry stays for ENTRY_STAYS closes after
 * its own, unless the momentum is weak or its direction ended; a setup as long as judge holds it, with what it was made on
 * and the sides of now; a cancelled setup for CANCEL_STAYS closes.
 */
export function shownAt(rows, i = rows.length - 1) {
  const now = rows[i];
  if (now?.held && rows[i - now.held]) return { ...rows[i - now.held], t: now.t, side: now.side, E: now.E, ago: now.held };
  if (now?.state === 'running') {
    for (let k = 1; k <= ENTRY_STAYS && rows[i - k]; k++) {
      if (rows[i - k].state === 'entry') return { ...now, state: 'entry', ago: k };
      if (rows[i - k].state !== 'running') break;
    }
  } else if (now?.state === 'waiting' || now?.state === 'none') {
    for (let k = 1; k < CANCEL_STAYS && rows[i - k]; k++) if (rows[i - k].state === 'cancelled') return { ...rows[i - k], t: now.t, side: now.side, E: now.E, ago: k };
  }
  return now ? { ...now, ago: 0 } : null;
}

/** What needs its close: the running candle may announce only these. */
const NEEDS_CLOSE = new Set(['entry', 'setup', 'cancelled', 'weak']);
/** Rows shownAt looks back at. */
const BACK = Math.max(ENTRY_STAYS, SETUP_STAYS, CANCEL_STAYS) + 1;

/**
 * The picture's values (whole numbers and words) from pullbackHistory's rows and the running candle ({ t, o, h, l, c } or
 * null): { state (judge's), dir, dev: it holds only if the running candle closes so, wait: that candle has closed and its M15
 * candle is not there yet (a second or two each quarter hour), ago (closes since the entry, the setup or the cancel), reason, depth
 * (tenths of an ATR), power: the score's step, 0 low, 1 a setup's, 2 an entry's (null: not counted), candle (judge's), side, E (the two direction engines), r: [RSI 3, 7, 14] now }.
 * null: unknown, also when M15 is more than one close late.
 */
export function rsiModel(P, running = null) {
  if (!P?.rows || P.waiting > 1) return null;
  const { rows, waiting, H } = P, ahead = pullbackAhead(P, running), done = shownAt(rows, rows.length - 1 - waiting);
  if (!done?.state) return null;
  const now = waiting ? shownAt(rows) : ahead && shownAt([...rows.slice(-BACK), ahead]);
  const dev = Boolean(now) && now.state !== done.state && now.ago === 0 && NEEDS_CLOSE.has(now.state), s = dev ? now : done;
  const r = ahead?.r ?? Object.fromEntries(RSI_PERIODS.map((n) => [n, H.r[n].at(-1)]));
  return {
    state: s.state, dir: s.dir, dev, wait: dev && waiting > 0, ago: s.ago, reason: s.reason, depth: Math.min(99, Math.round(10 * s.depth)),
    power: s.score == null ? null : s.score >= SCORE.least ? 2 : s.score >= SCORE.setup ? 1 : 0, candle: s.candle === true,
    side: s.side, E: s.E, r: RSI_PERIODS.map((n) => Math.min(99, Math.max(0, Math.round(r[n])))),
  };
}
