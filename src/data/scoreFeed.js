import { SCORE, SCORE_MS, SCORE_TFS, scoreHistory, scoreAt, sideAhead, strengthStep } from '../analyzers/structureScore.js';
import { candleStart } from '../core/utils.js';

/*
 * The structure score's data (src/analyzers/structureScore.js), read from what the page already has: no request, no connection of its own.
 * Only reads the other feeds, never changes them.
 *  - M1 and M15: the finished candles the E / I structure feed keeps (src/data/structureFeed.js).
 *  - M5: the finished candles of the M5 engine's context with their volumes (ctx.closed), the ones its structure is read from.
 * The score's time is the close of the newest M1 candle there, so it changes when a candle has closed and has come, never inside one:
 * an M5 or M15 candle that closed with it counts from the same moment on. Without fresh M1 candles (more than two behind, as on the
 * E / I line) it is the clock's last whole minute, and the engine judges what the other two still say.
 * A timeframe's history is worked out once per list of candles, the score once per time and lists.
 */
const NOTHING = Object.freeze({ bullPct: null, bearPct: null, step: 0, lit: 0 });

export class ScoreFeed {
  /** structures: the E / I structure feed (its kept candles of M1 and M15). */
  constructor({ structures = null } = {}) {
    this.structures = structures;
    this.histories = {};
    this.last = null;
  }

  /** A timeframe's history, worked out once per list of candles (a new candle: a new list). */
  #history(tf, list) {
    if (!list?.length) return null;
    if (this.histories[tf]?.list !== list) this.histories[tf] = { list, history: scoreHistory(list, tf) };
    return this.histories[tf].history;
  }

  /** The candles' own time for the score: see above. */
  #asOf(now, m1) {
    const ms = SCORE_MS.M1, last = m1?.at(-1)?.t;
    return Number.isFinite(last) && last >= candleStart(now, ms) - SCORE.lateMax * ms ? Math.min(last + ms, candleStart(now, ms)) : candleStart(now, ms);
  }

  /**
   * What the two cards show: { bullPct, bearPct (whole numbers, 100 together; both null: not known, never a made-up 50 / 50), step (the
   * evidence: 1 little, 2 middling, 3 much; 0 not known), lit (the side ahead: +1, −1, 0) }: only what is seen, so the picture is painted
   * again only when that changes. now: the market's clock; m5: the M5 engine's finished candles or null.
   */
  value({ now, m5 = null } = {}) {
    if (!Number.isFinite(now)) return NOTHING;
    const lists = { M1: this.structures?.state?.M1?.candles, M5: m5, M15: this.structures?.state?.M15?.candles }, asOf = this.#asOf(now, lists.M1);
    if (this.last?.asOf === asOf && SCORE_TFS.every((tf) => this.last.lists[tf] === lists[tf])) return this.last.shown;
    const H = Object.fromEntries(SCORE_TFS.map((tf) => [tf, this.#history(tf, lists[tf])])), s = scoreAt(H, asOf);
    const shown = s.status === 'ok' ? { bullPct: s.bullPct, bearPct: s.bearPct, step: strengthStep(s.strength), lit: sideAhead(H, asOf) } : NOTHING;
    this.last = { asOf, lists, shown };
    return shown;
  }

  /** The latest score with its ledger, every item and every factor: why the percent is what it is (null before the first). */
  explain() {
    if (!this.last) return null;
    return scoreAt(Object.fromEntries(SCORE_TFS.map((tf) => [tf, this.#history(tf, this.last.lists[tf])])), this.last.asOf, { detail: true });
  }
}
