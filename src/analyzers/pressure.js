import { safeDiv } from '../core/utils.js';

/**
 * Recent aggressive flow, resting order-book imbalance, and how price treats the levels
 * around it: sweep or acceptance.
 *
 * Levels: the PREVIOUS candle's high and low (same timeframe), plus the context levels the
 * session passes (swing highs/lows and equal highs/lows of recent candles, the previous and
 * the current UTC day's high/low, the Asia / London / New York session highs and lows, the
 * running opens of the larger timeframes; src/session/levels.js). A level above the open is
 * resistance (dir +1), one below is support (dir -1); the previous high and low keep their roles.
 *
 * One rule for every level (the same as the old breakout rule, now with time):
 *  - a close beyond the level by more than `tol` starts an attempt;
 *  - back inside before it held = a SWEEP (stops taken, then rejected): counts for the other side;
 *  - still beyond after `hold` seconds (the mid window, 30 s on M15) = HELD (accepted):
 *    counts for its own side;
 *  - opening already beyond a level is not an attempt.
 * The old per-candle counts (breakoutAttempts / failedBreakouts vs the previous high, and the
 * same for the low) are still reported for those two levels.
 */
export class PressureAnalyzer {
  constructor(prevHigh, prevLow, tol, { levels = [], hold = 60 } = {}) {
    this.tol = tol;
    this.holdMs = hold * 1000;
    const level = (price, dir, label) => ({ price, dir, label, outside: false, attempts: 0, failed: 0, since: null, held: false });
    this.up = prevHigh != null ? level(prevHigh, 1, 'prev high') : null;
    this.down = prevLow != null ? level(prevLow, -1, 'prev low') : null;
    this.extra = levels.filter((l) => Number.isFinite(l?.price)).map((l) => level(l.price, l.dir ?? 1, l.label ?? ''));
    this.started = false;
    this.heldUp = 0; this.heldDown = 0; this.sweptHigh = 0; this.sweptLow = 0;
    this.lastEvent = null; // { kind: 'held' | 'sweep', dir, label, t }
  }

  /** Every level this analyzer watches. */
  get levels() { return [this.up, this.down, ...this.extra].filter(Boolean); }

  /** Levels from the session once the candle has started (opening beyond them = no attempt). */
  addLevels(list) {
    for (const l of list ?? []) {
      if (!Number.isFinite(l?.price)) continue;
      this.extra.push({ price: l.price, dir: l.dir ?? 1, label: l.label ?? '', outside: null, attempts: 0, failed: 0, since: null, held: false });
    }
  }

  update(bar) {
    for (const L of this.levels) {
      const beyond = (bar.c - L.price) * L.dir;
      if (!this.started || L.outside === null) { L.outside = beyond > 0; continue; } // starting beyond is not an attempt
      if (!L.outside && beyond > this.tol) {
        L.outside = true;
        L.attempts++;
        L.since = bar.t;
        L.held = false;
      } else if (L.outside && beyond < -this.tol) {
        L.outside = false;
        if (L.attempts > 0) L.failed++;
        if (L.since != null && !L.held) {
          // back inside before it held: a sweep of that level
          if (L.dir > 0) this.sweptHigh++; else this.sweptLow++;
          this.lastEvent = { kind: 'sweep', dir: L.dir, label: L.label, t: bar.t };
        }
        L.since = null;
      }
      if (L.outside && L.since != null && !L.held && bar.t - L.since >= this.holdMs) {
        L.held = true;
        if (L.dir > 0) this.heldUp++; else this.heldDown++;
        this.lastEvent = { kind: 'held', dir: L.dir, label: L.label, t: bar.t };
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
    const any = this.levels.length > 0;
    return {
      buying1m: buyShare(flow60), buying5m: buyShare(flow300),
      selling1m: flow60.v ? 100 - buyShare(flow60) : null,
      selling5m: flow300.v ? 100 - buyShare(flow300) : null,
      bookImbalance: bookTotal ? ((book.bid - book.ask) / bookTotal) * 100 : null,
      recoveryFromLow: recovery,
      pullbackFromHigh: recovery == null ? null : 100 - recovery,
      breakoutAttempts: this.up?.attempts ?? null, failedBreakouts: this.up?.failed ?? null,
      breakdownAttempts: this.down?.attempts ?? null, failedBreakdowns: this.down?.failed ?? null,
      // every level: held breaks and sweeps (N/A without any level)
      breakoutsHeld: any ? this.heldUp : null, breakdownsHeld: any ? this.heldDown : null,
      highSweeps: any ? this.sweptHigh : null, lowSweeps: any ? this.sweptLow : null,
      levelCount: this.levels.length,
      lastLevelEvent: this.lastEvent,
      prevHigh: this.up?.price ?? null, prevLow: this.down?.price ?? null,
      // flow60 / flow300 = the timeframe's mid / long windows (30 s / 3 min on M15)
      // how large the dominant rejection is relative to the long-window directional move
      rejectionToMomentum: momentum.m300 != null && range
        ? safeDiv(rejectionSize / range, Math.abs(momentum.m300)) : null,
    };
  }
}
