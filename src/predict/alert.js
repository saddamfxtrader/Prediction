import { PREDICT } from '../config.js';

/**
 * When the floating window makes a sound (src/ui/chime.js plays it):
 *  - only for a CONFIRMED UP or DOWN (SignalTracker), never for NO TRADE or STALE;
 *  - only when the edge is at least soundEdge (stricter than the edge needed to show it);
 *  - only while there is still time to trade: elapsed ≤ entry.toSec − soundLeadSec;
 *  - at most soundsPerCandle sounds per 5-minute candle, never twice for the same side;
 *  - UP and DOWN have different sounds (rising / falling notes).
 * Returns 'UP' | 'DOWN' when the sound should play now, else null.
 */
export class SignalAlert {
  constructor(P = PREDICT) {
    this.P = P;
    this.openTime = null;
    this.count = 0;
    this.sides = new Set();
  }

  update(display, { openTime, elapsedSec, live, entry = this.P.entry }) {
    if (openTime !== this.openTime) { this.openTime = openTime; this.count = 0; this.sides.clear(); }
    const P = this.P;
    if (!live || !display) return null;
    if (display.state !== 'UP' && display.state !== 'DOWN') return null;
    if (!(display.edge >= P.soundEdge)) return null;
    if (elapsedSec > entry.toSec - P.soundLeadSec) return null;
    if (this.count >= P.soundsPerCandle || this.sides.has(display.state)) return null;
    this.count++;
    this.sides.add(display.state);
    return display.state;
  }
}
