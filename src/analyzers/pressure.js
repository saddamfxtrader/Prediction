import { safeDiv } from '../core/utils.js';

/**
 * Recent aggressive flow, resting order-book imbalance, and breakout behaviour
 * versus the PREVIOUS candle's high and low (same timeframe).
 */
export class PressureAnalyzer {
  constructor(prevHigh, prevLow, tol, label = 'H1') {
    this.tol = tol;
    this.label = label;
    const level = (price, dir) => ({ price, dir, outside: false, attempts: 0, failed: 0 });
    this.up = prevHigh != null ? level(prevHigh, 1) : null;
    this.down = prevLow != null ? level(prevLow, -1) : null;
    this.started = false;
  }

  update(bar, emit) {
    for (const L of [this.up, this.down]) {
      if (!L) continue;
      const beyond = (bar.c - L.price) * L.dir;
      if (!this.started) { L.outside = beyond > 0; continue; } // opening already outside is not an attempt
      const name = L.dir > 0 ? 'BREAKOUT' : 'BREAKDOWN';
      if (!L.outside && beyond > this.tol) {
        L.outside = true;
        L.attempts++;
        emit(name, bar, L.dir, `prev ${this.label} ${L.dir > 0 ? 'high' : 'low'} $${L.price.toFixed(0)}`);
      } else if (L.outside && beyond < -this.tol) {
        L.outside = false;
        if (L.attempts > 0) {
          L.failed++;
          emit(`${name}_FAILED`, bar, -L.dir, `back inside #${L.failed}`);
        }
      }
    }
    this.started = true;
  }

  snapshot({ flow60, flow300, book, high, low, price, momentum }) {
    const buyShare = (f) => (f.v ? (f.bv / f.v) * 100 : null);
    const range = high - low;
    const recovery = range ? ((price - low) / range) * 100 : null;
    const bookTotal = book ? book.bid + book.ask : 0;
    const rejectionSize = Math.max(high - price, price - low);
    return {
      buying1m: buyShare(flow60), buying5m: buyShare(flow300),
      selling1m: flow60.v ? 100 - buyShare(flow60) : null,
      selling5m: flow300.v ? 100 - buyShare(flow300) : null,
      bookImbalance: bookTotal ? ((book.bid - book.ask) / bookTotal) * 100 : null,
      recoveryFromLow: recovery,
      pullbackFromHigh: recovery == null ? null : 100 - recovery,
      breakoutAttempts: this.up?.attempts ?? null, failedBreakouts: this.up?.failed ?? null,
      breakdownAttempts: this.down?.attempts ?? null, failedBreakdowns: this.down?.failed ?? null,
      prevHigh: this.up?.price ?? null, prevLow: this.down?.price ?? null,
      // flow60 / flow300 = the timeframe's mid / long windows (1m / 5m on H1)
      // how large the dominant rejection is relative to the long-window directional move
      rejectionToMomentum: momentum.m300 != null && range
        ? safeDiv(rejectionSize / range, Math.abs(momentum.m300)) : null,
    };
  }
}
