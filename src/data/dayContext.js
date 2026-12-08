import { dayLevels, vwapOf } from '../session/levels.js';
import { diag } from '../core/diag.js';

const DAY = 86_400_000;
const FIVE = 300_000;
/** Downloaded again this often (two small requests). */
export const DAY_REFRESH_MS = 5 * 60_000;

/**
 * The day around every timeframe, shared by all of them (src/session/levels.js):
 *  - 1h klines of the last 3 days: yesterday's high / low, today's, the Asia / London /
 *    New York session highs and lows;
 *  - 5m klines of the last ~2 days: yesterday's volume POC / value area, today's VWAP.
 * Today's VWAP is kept running with the live trades after the newest downloaded 5m bar,
 * so it is current between downloads. The levels go into each candle's level list (sweep or
 * held, absorption at a level) and into the dashboard's Levels list; none adds weight.
 */
export class DayContext {
  constructor(rest) {
    this.rest = rest;
    this.hours = [];
    this.fives = [];
    this.fetchedAt = 0;
    this.loading = null;
    this.live = new Map(); // 5m bucket -> { pv, v } of live trades
  }

  /** Downloads again when older than DAY_REFRESH_MS (or `force`); never throws. */
  refresh(now, force = false) {
    if (this.loading) return this.loading;
    if (!force && now - this.fetchedAt < DAY_REFRESH_MS) return Promise.resolve(this);
    this.loading = (async () => {
      try {
        const [hours, fives] = await Promise.all([
          this.rest.klines('1h', { limit: 72 }),
          this.rest.klines('5m', { limit: 600 }),
        ]);
        this.hours = hours;
        this.fives = fives;
        this.fetchedAt = now;
        const last = fives[fives.length - 1]?.t ?? 0;
        for (const t of this.live.keys()) if (t < last) this.live.delete(t);
      } catch (e) {
        diag.log('warn', `day levels: ${e.message}`);
      } finally {
        this.loading = null;
      }
      return this;
    })();
    return this.loading;
  }

  /** A live trade: today's VWAP between downloads. */
  trade(trade) {
    const b = Math.floor(trade.time / FIVE) * FIVE;
    const last = this.fives[this.fives.length - 1]?.t ?? -Infinity;
    if (b <= last) return;
    const x = this.live.get(b) ?? { pv: 0, v: 0 };
    x.pv += trade.price * trade.qty;
    x.v += trade.qty;
    this.live.set(b, x);
    if (this.live.size > 400) this.live.delete(this.live.keys().next().value);
  }

  /** Static levels known at a candle's open (bars that ended by then only). */
  levels(openTime) {
    if (!this.hours.length) return [];
    return dayLevels(this.hours, this.fives, openTime);
  }

  /** Today's (UTC) VWAP at time t: finished 5m bars of today + live trades since. */
  vwap(t) {
    const day = Math.floor(t / DAY) * DAY;
    const lastDownloaded = this.fives[this.fives.length - 1]?.t ?? -Infinity;
    const today = this.fives.filter((b) => b.t >= day && b.t < lastDownloaded);
    let v = 0, pv = 0;
    const base = vwapOf(today);
    if (base != null) { v = today.reduce((s, b) => s + (b.v > 0 ? b.v : 0), 0); pv = base * v; }
    // the newest downloaded bar was still running when downloaded: the live trades replace it
    for (const [b, x] of this.live) if (b >= day && b >= lastDownloaded) { v += x.v; pv += x.pv; }
    return v ? pv / v : null;
  }

  /** Levels for the dashboard's list at time t: the static ones and today's VWAP. */
  dashboardLevels(t, openTime) {
    const out = this.levels(openTime);
    const vwap = this.vwap(t);
    if (vwap != null) out.push({ price: vwap, label: 'Day VWAP', kind: 'day', live: true });
    return out;
  }
}

