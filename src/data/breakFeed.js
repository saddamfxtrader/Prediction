import { breakWatch, BREAK_HOLDS } from '../analyzers/breaks.js';
import { buildBoard, holdLevel, REPLAY_CLOSES, M1_MS, M5_MS, M15_MS } from '../analyzers/levels.js';
import { buildContext } from '../session/context.js';
import { LATE_MS } from './absorbFeed.js';
import { TIMES } from './timesFeed.js';

/** The finished candles each past board is made of: always as many, so a board of a close is the same whenever it is made, also after a reload. A little fewer than are kept (999), to reach the oldest board. */
export const BREAK_CANDLES = Object.freeze({ M1: 840, M5: 968, M15: 985 });
/** So many boards are made in one reading at the most: after the page opened some thirty are missing, later one each M5 close. */
export const BOARDS_AT_ONCE = 3;
/** And of the levels of hours and days ago: some 420 are missing after the page opened (a second's work in all), later 12 at each M15 close. */
export const PAST_AT_ONCE = 6;
/** The same for the levels of hours and days ago (M15 to H4): M5's candles alone (as many as 840 M1 ones), which reach back further, and fewer of M15's. Over 1,299 closes of July 2026 the level was the very one of the boards above 99.7 % of the times. */
export const PAST_CANDLES = Object.freeze({ M5: 168, M15: 700 });
/** H4's candles looked at: the kept M5 candles do not reach 18 of them back. */
export const BREAK_HOLDS_H4 = 16;

/*
 * The data of the Break Watch (src/analyzers/breaks.js): which key level stood on the chart when each of the last candles opened. It is worked out again by the key level's own rules (src/analyzers/levels.js, only
 * read) from the finished candles the page already has: M1 and M15 of the E / I structure feed (src/data/structureFeed.js), M5 of the M5 engine, and that engine's range that ran then. Every board is made once and kept
 * while it is needed.
 *  - value(): M5's breaks (the meter's BRK, and M5's on the chart). The answer is new once an M5 candle. Until all the boards are there it is not known; at a close the reading before stands meanwhile, at most LATE_MS.
 *  - times(): those of M1, M3, M5, M15, M30, H1, H2 and H4, for the chart. M1's and M3's levels are of the very boards M5's are; the others' are of hours and days ago (PAST_CANDLES), made a few at a time, the newest first: after the page
 *    opened M15 is known after some ten seconds, H1 after 25 and H4 after 40. Until then that timeframe says nothing.
 * No request, no connection, no timer; after a reload the same candles give the same answer.
 */
export class BreakFeed {
  /** structures: the E / I structure feed (its kept candles); now(): exchange time. */
  constructor({ structures = null, now = Date.now } = {}) { Object.assign(this, { structures, now, boards: new Map(), last: null, past: new Map(), held: new Map(), reads: {}, all: null }); }

  /** live: the data is live; ctx: the M5 engine's context of its running candle, or null. → breakWatch's value: the breaks to show; or null: none, or not known. */
  value({ live = false, ctx = null } = {}) {
    const m1 = this.structures?.state?.M1, m15 = this.structures?.state?.M15, m5 = ctx?.closed, T = ctx?.openTime;
    if (!live || !m5?.length || m1?.last == null || m15?.last == null) return null;
    if (this.last?.list === m5 && this.last.T === T) return this.last.out;
    if (!this.#fill(T, m1.candles, m5, m15.candles)) return this.last && T - this.last.T === M5_MS && this.now() < T + LATE_MS ? this.last.out : null;
    const holds = [], close = new Map(m5.map((b) => [b.t, b.c]));
    for (let t = T - BREAK_HOLDS * M5_MS; t < T; t += M5_MS) holds.push({ T: t, ...this.#near(t) });
    this.last = { list: m5, T, close, out: breakWatch({ holds, closeOf: (t) => close.get(t), now: T }) };
    return this.last.out;
  }

  /**
   * The same arguments. → the breaks of every timeframe to show, M1's first and of each the newest first: [{ tf, t, price, side, n, word }]; or null: none, or nothing known yet. The same array while nothing changes.
   * (At a close the reading before stands until the new candle is there, each timeframe's at most LATE_MS after its own close.)
   */
  times({ live = false, ctx = null } = {}) {
    const five = this.value({ live, ctx }), L = this.last, T = ctx?.openTime, now = this.now();
    if (!live || !L || L.T !== T || L.list !== ctx.closed) return null; // (M5's own are not known)
    const { M1, M15 } = this.structures.state;
    this.#running(T, M1.candles, L.list, M15.candles); this.#old(T, L.list, M15.candles);
    const out = TIMES.flatMap(({ id, ms }) => {
      if (id === 'M5') return tagged(id, five);
      const small = ms < M5_MS, at = Math.floor((small ? M1.last + M1_MS : T) / ms) * ms; // the opening of its running candle
      if (this.reads[id]?.at !== at) { const holds = this.#holds(id, ms, at); if (holds) this.reads[id] = { at, out: breakWatch({ holds, closeOf: small ? closer(M1.candles, M1_MS, ms) : (t) => L.close.get(t + ms - M5_MS), now: at, ms }) }; }
      const R = this.reads[id]; return R && now < R.at + ms + LATE_MS ? tagged(id, R.out) : [];
    }), same = JSON.stringify(out);
    if (this.all?.same !== same) this.all = { same, out: out.length ? out : null };
    return this.all.out;
  }

  /** breakWatch's holds of a timeframe whose running candle opened at `at`; or null: a level of then is not known yet. */
  #holds(id, ms, at) {
    const holds = [];
    for (let t = at - holdsOf(id) * ms; t < at; t += ms) { const h = ms < M5_MS ? this.#near(Math.floor(t / M5_MS) * M5_MS) : this.held.get(t); if (!h) return null; holds.push({ T: t, ...h }); }
    return holds;
  }

  /** The level that stood when the M5 candle t opened, of the boards kept for M5: { price, side, atr } (price null: none), or null: a board is missing. */
  #near(t) { return holdOf((q) => this.boards.get(q), t); }

  /** Makes the boards that are missing for the running candle opened at T, a few at a time; true: all are there. */
  #fill(T, m1, m5, m15) {
    const from = T - (BREAK_HOLDS + REPLAY_CLOSES - 1) * M5_MS; let left = BOARDS_AT_ONCE;
    for (const t of this.boards.keys()) if (t < from || t > T) this.boards.delete(t);
    for (let t = T - M5_MS; t >= from; t -= M5_MS) {
      if (this.boards.has(t)) continue; if (!left--) return false;
      if (!this.#make(t, m1, m5, m15)) return false;
    }
    return true;
  }

  /** The board the running M5 candle opened with, for M1 and M3 inside it. */
  #running(T, m1, m5, m15) { if (!this.boards.has(T)) this.#make(T, m1, m5, m15); }

  /** Makes the board of the candles closed at t and keeps it; true: it could be made. */
  #make(t, m1, m5, m15) {
    const board = boardAt(t, before(m1, t, M1_MS, BREAK_CANDLES.M1), before(m5, t, M5_MS, BREAK_CANDLES.M5), before(m15, t, M15_MS, BREAK_CANDLES.M15)); if (board) this.boards.set(t, board);
    return Boolean(board);
  }

  /** The levels M15, M30, H1, H2 and H4 opened with, a few boards at a time, the smallest timeframe's first and of each the newest. */
  #old(T, m5, m15) {
    const want = new Set(); let left = PAST_AT_ONCE;
    for (const { id, ms } of TIMES) if (ms > M5_MS) for (let k = 1, end = Math.floor(T / ms) * ms; k <= holdsOf(id); k++) want.add(end - k * ms);
    for (const t of this.held.keys()) if (!want.has(t)) this.held.delete(t);
    for (const t of want) {
      if (this.held.has(t)) continue;
      for (let k = 0; k < REPLAY_CLOSES; k++) {
        const q = t - k * M5_MS; if (this.past.has(q)) continue; if (!left--) return;
        const five = before(m5, q, M5_MS, PAST_CANDLES.M5), board = boardAt(q, five && minutesOf(five), five, before(m15, q, M15_MS, PAST_CANDLES.M15));
        if (!board) return;
        this.past.set(q, board);
      }
      this.held.set(t, holdOf((q) => this.past.get(q), t));
    }
    this.past.clear(); // (all of them are known: the next one begins anew)
  }
}

const tagged = (tf, list) => (list ?? []).map((w) => ({ tf, ...w })), holdsOf = (id) => (id === 'H4' ? BREAK_HOLDS_H4 : BREAK_HOLDS);

/** The close of a candle of ms opened at t, out of smaller ones (each `one` long). */
function closer(candles, one, ms) { const close = new Map(candles.map((b) => [b.t, b.c])); return (t) => close.get(t + ms - one); }

/** The level held at t, replayed over the boards of the closes up to it (boardOf(their time)). */
function holdOf(boardOf, t) {
  const list = Array.from({ length: REPLAY_CLOSES }, (_, k) => boardOf(t - (REPLAY_CLOSES - 1 - k) * M5_MS)); if (!list.every(Boolean)) return null;
  const h = holdLevel(list); return { price: h ? h.level.price : null, side: h ? h.level.H.side : 0, atr: h ? h.board.atr : 0 };
}

/** The key level's board of the candles closed at t, or null: some are missing. */
const boardAt = (t, m1, m5, m15) => (m1 && m5 && m15 ? buildBoard({ m1, m15, ranges: buildContext({ openTime: t, candles: m5 }).range?.ranges ?? [] }) : null);

/** M5 candles as M1 ones, each five of which make the same M5 candle again (the board reads M1 ones by whole fives alone). */
const minutesOf = (m5) => m5.flatMap(({ t, o, h, l, c, v }) => [{ t, o, h, l, c, v }, ...[1, 2, 3, 4].map((k) => ({ t: t + k * M1_MS, o: c, h: c, l: c, c, v: 0 }))]);

/** The last `n` candles closed at t (their openings, all of them by the clock), or null: the kept ones do not reach so far back, or not yet up to t. */
function before(candles, t, ms, n) {
  const end = Math.floor(t / ms) * ms, from = end - n * ms;
  return candles.length && candles[0].t <= from && candles.at(-1).t >= end - ms ? candles.filter((b) => b.t >= from && b.t < end) : null;
}
