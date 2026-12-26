import { breakWatch, BREAK_HOLDS } from '../analyzers/breaks.js';
import { buildBoard, holdLevel, REPLAY_CLOSES, M1_MS, M5_MS, M15_MS } from '../analyzers/levels.js';
import { buildContext } from '../session/context.js';
import { LATE_MS } from './absorbFeed.js';

/** The finished candles each past board is made of: always as many, so a board of a close is the same whenever it is made, also after a reload. A little fewer than are kept (999), to reach the oldest board. */
export const BREAK_CANDLES = Object.freeze({ M1: 840, M5: 968, M15: 985 });
/** So many boards are made in one reading at the most: after the page opened some thirty are missing, later one each M5 close. */
export const BOARDS_AT_ONCE = 3;

/*
 * The data of the Break Watch (src/analyzers/breaks.js): which key level stood on the chart when each of the last M5 candles opened. It is worked out again by the key level's own rules (src/analyzers/levels.js, only
 * read) from the finished candles the page already has: M1 and M15 of the E / I structure feed (src/data/structureFeed.js), M5 of the M5 engine, and that engine's range that ran then. Every board is made once and kept
 * while it is needed. The answer is new once an M5 candle. Until all the boards are there it is not known; at a close the reading before stands meanwhile, at most LATE_MS.
 * No request, no connection, no timer; after a reload the same candles give the same answer.
 */
export class BreakFeed {
  /** structures: the E / I structure feed (its kept candles); now(): exchange time. */
  constructor({ structures = null, now = Date.now } = {}) { Object.assign(this, { structures, now, boards: new Map(), last: null }); }

  /** live: the data is live; ctx: the M5 engine's context of its running candle, or null. → breakWatch's value: the breaks to show; or null: none, or not known. */
  value({ live = false, ctx = null } = {}) {
    const m1 = this.structures?.state?.M1, m15 = this.structures?.state?.M15, m5 = ctx?.closed, T = ctx?.openTime;
    if (!live || !m5?.length || m1?.last == null || m15?.last == null) return null;
    if (this.last?.list === m5 && this.last.T === T) return this.last.out;
    if (!this.#fill(T, m1.candles, m5, m15.candles)) return this.last && T - this.last.T === M5_MS && this.now() < T + LATE_MS ? this.last.out : null;
    const holds = [], close = new Map(m5.map((b) => [b.t, b.c]));
    for (let t = T - BREAK_HOLDS * M5_MS; t < T; t += M5_MS) {
      const h = holdLevel(Array.from({ length: REPLAY_CLOSES }, (_, k) => this.boards.get(t - (REPLAY_CLOSES - 1 - k) * M5_MS)));
      holds.push({ T: t, price: h ? h.level.price : null, side: h ? h.level.H.side : 0, atr: h ? h.board.atr : 0 });
    }
    this.last = { list: m5, T, out: breakWatch({ holds, closeOf: (t) => close.get(t), now: T }) };
    return this.last.out;
  }

  /** Makes the boards that are missing for the running candle opened at T, a few at a time; true: all are there. */
  #fill(T, m1, m5, m15) {
    const from = T - (BREAK_HOLDS + REPLAY_CLOSES - 1) * M5_MS; let left = BOARDS_AT_ONCE;
    for (const t of this.boards.keys()) if (t < from || t >= T) this.boards.delete(t);
    for (let t = T - M5_MS; t >= from; t -= M5_MS) {
      if (this.boards.has(t)) continue; if (!left--) return false;
      const a = before(m1, t, M1_MS, BREAK_CANDLES.M1), b = before(m5, t, M5_MS, BREAK_CANDLES.M5), c = before(m15, t, M15_MS, BREAK_CANDLES.M15), board = a && b && c && buildBoard({ m1: a, m15: c, ranges: buildContext({ openTime: t, candles: b }).range?.ranges ?? [] });
      if (!board) return false;
      this.boards.set(t, board);
    }
    return true;
  }
}

/** The last `n` candles closed at t (their openings, all of them by the clock), or null: the kept ones do not reach so far back, or not yet up to t. */
function before(candles, t, ms, n) {
  const end = Math.floor(t / ms) * ms, from = end - n * ms;
  return candles.length && candles[0].t <= from && candles.at(-1).t >= end - ms ? candles.filter((b) => b.t >= from && b.t < end) : null;
}
