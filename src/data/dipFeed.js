import { candleStart } from '../core/utils.js';
import { dipReading } from '../analyzers/dip.js';

/*
 * The data of DIP and DON'T CHASE (src/analyzers/dip.js), read from what the page already has: no request, no connection of its own. Only
 * reads the other feeds, never changes them.
 *  - M5: the finished candles of the M5 engine's context (ctx.history, the ones the chart draws).
 *  - M15 (and H1, put together from it): the finished candles the E / I structure feed keeps (src/data/structureFeed.js).
 * A reading belongs to one running M5 candle, the one that opened at the close it was read from: worked out once then, the same after a
 * reload, gone with the next candle's own. At a quarter of an hour it waits for the M15 candle that closed with it (a second or two).
 */
const MS = 300_000;
/** From this long after the close on the mark is late: what was measured is a look within the first minute (research/dip/README.md). */
export const DIP_LATE_MS = 60_000;

export class DipFeed {
  /** structures: the E / I structure feed (its kept candles of M15). */
  constructor({ structures = null } = {}) {
    this.structures = structures;
    this.last = null;
  }

  /** now: the market's clock; m5: { history: the M5 engine's finished candles } or null. → { t, side, kind, strong, late } or null: nothing now. */
  value({ now, m5 = null } = {}) {
    const list = m5?.history, m15 = this.structures?.state?.M15?.candles, T = candleStart(now, MS);
    if (!Number.isFinite(now) || !list?.length || !m15?.length) return null;
    const c = this.last;
    if (c?.T !== T || c.list !== list || c.m15 !== m15) this.last = { T, list, m15, out: dipReading(list, m15, T) };
    const { out } = this.last;
    return out && { ...out, late: now - T >= DIP_LATE_MS };
  }
}
