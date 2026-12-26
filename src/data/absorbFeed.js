import { absorption } from '../analyzers/absorption.js';
import { M1_MS, M5_MS } from '../analyzers/levels.js';

/*
 * The data of the Level Absorption (src/analyzers/absorption.js): the finished M1 and M15 candles the E / I structure feed keeps (src/data/structureFeed.js) and the key level as the picture has it
 * (src/data/levelFeed.js), only read. Worked out once an M5 close, and again only when the level itself is another one. No request, no connection, no timer; after a reload the same candles give the
 * same answer.
 */
export class AbsorbFeed {
  /** structures: the E / I structure feed (its kept candles). */
  constructor({ structures = null } = {}) { this.structures = structures; this.last = null; }

  /** live: the data is live; level: the level feed's value, or null. → absorption's value, or null: nobody came at it, no level, or not known. */
  value({ live = false, level = null } = {}) {
    const m1 = this.structures?.state?.M1, m15 = this.structures?.state?.M15;
    if (!live || !level || m1?.last == null || m15?.last == null) return null;
    const T = Math.floor((m1.last + M1_MS) / M5_MS) * M5_MS, key = `${T}|${m15.last}|${level.price}|${level.a}`; // (the close the level itself is read at)
    if (this.last?.key !== key) this.last = { key, out: absorption({ m1: m1.candles, m15: m15.candles, T, level }) };
    return this.last.out;
  }
}
