import { masterBias } from './masterBias.js';

/**
 * The memory of one timeframe's Master Meter, kept in the engine (not in a drawing class), so
 * the dashboard, the floating window and the tools read the same thing:
 *  - side       the side shown last time, for the hysteresis (consensus.js sideOf)
 *  - turnSince  the elapsed second from which the fast sections have pointed against the side;
 *               TURN? shows only after one short window of it (30 s on H1, 15 s on M15)
 * A new candle starts with an empty memory.
 */
export class MeterState {
  constructor(tf = null) {
    this.tf = tf;
    this.openTime = null;
    this.side = null;
    this.turnSince = null;
  }

  /** The model of snapshot s (null = no candle yet), updating the memory. */
  update(s) {
    if (!s || s.openTime !== this.openTime) {
      this.openTime = s?.openTime ?? null;
      this.side = null;
      this.turnSince = null;
    }
    const model = masterBias(s, { side: this.side, turnSince: this.turnSince }, this.tf);
    this.side = model.side;
    this.turnSince = model.turnRaw ? (this.turnSince ?? s.elapsedSec) : null;
    return model;
  }
}
