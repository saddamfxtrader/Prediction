import { MarketSocket } from './socket.js';
import { CONFIG, TIMEFRAMES } from '../config.js';

/** localStorage key of the dashboard's Futures switch ('1' = on). Off by default. */
export const FUTURES_KEY = 'btc-futures-feed-v1';
export const FUTURES_HOSTS = ['wss://fstream.binance.com'];
/** Kept as long as the longest shown candle (M15). */
export const FUTURES_RETAIN_MS = Math.max(...Object.values(TIMEFRAMES).map((tf) => tf.ms));
/** Liquidations in the last minute at least this large (USD) = a "burst". */
export const LIQ_BURST_USD = 1_000_000;

export function futuresWanted() {
  try { return globalThis.localStorage?.getItem(FUTURES_KEY) === '1'; } catch { return false; }
}

export function setFuturesWanted(on) {
  try { globalThis.localStorage?.setItem(FUTURES_KEY, on ? '1' : '0'); } catch { /* optional */ }
}

/**
 * The perpetual futures flow (ক৮), SHOWN ONLY: none of it goes into the meter, the Close
 * Estimate or the PIP. A second WebSocket (fstream.binance.com) with the perp's aggTrade and
 * forceOrder (liquidations), on only when the dashboard's Futures switch is on (a phone pays
 * for it in battery). Some networks block this host; then the cards stay N/A.
 * forceOrder sends at most one liquidation per second, so the sums are a lower bound.
 * Per second: taker buy / sell volume (BTC) and liquidated longs / shorts (USD).
 */
export class FuturesFeed {
  constructor({ onChange = () => {}, hosts = FUTURES_HOSTS, symbol = CONFIG.symbol, Socket = MarketSocket } = {}) {
    this.onChange = onChange;
    this.secs = new Map(); // second -> { buy, sell, liqLong, liqShort, n }
    this.connected = false;
    this.on = false;
    this.lastAt = 0;
    const s = symbol.toLowerCase();
    this.socket = new Socket({
      hosts, path: `${s}@aggTrade/${s}@forceOrder`,
      onOpen: () => { this.connected = true; this.onChange(); },
      onClose: () => { this.connected = false; this.onChange(); },
      onMessage: (stream, d) => this.message(stream, d),
    });
  }

  start() { if (!this.on) { this.on = true; this.socket.connect(); } }
  stop() { if (this.on) { this.on = false; this.socket.stop(); this.connected = false; } }
  wake() { if (this.on) this.socket.wake(); }
  checkAlive() { if (this.on) this.socket.checkAlive(); }

  #sec(t) {
    const k = Math.floor(t / 1000) * 1000;
    let b = this.secs.get(k);
    if (!b) { b = { buy: 0, sell: 0, liqLong: 0, liqShort: 0, n: 0 }; this.secs.set(k, b); }
    return b;
  }

  message(stream, d) {
    if (stream === 'aggTrade') {
      const b = this.#sec(d.T);
      if (d.m) b.sell += +d.q; else b.buy += +d.q;
      this.lastAt = d.T;
    } else if (stream === 'forceOrder') {
      const o = d.o ?? {};
      const qty = +(o.z || o.q || 0), price = +(o.ap || o.p || 0);
      if (!(qty > 0 && price > 0)) return;
      const b = this.#sec(o.T ?? d.E);
      // a SELL order closes a long; a BUY order closes a short
      if (o.S === 'SELL') b.liqLong += qty * price; else b.liqShort += qty * price;
      b.n++;
    }
  }

  prune(now) {
    for (const k of this.secs.keys()) {
      if (k >= now - FUTURES_RETAIN_MS) break;
      this.secs.delete(k);
    }
  }

  /**
   * Totals of [from, to): perp delta (BTC, taker buy − sell), its recent part (the last
   * `recentSec` seconds), the liquidations (USD) and whether the last minute was a burst.
   */
  window(from, to, recentSec = 300) {
    if (!this.on) return { on: false };
    let buy = 0, sell = 0, liqLong = 0, liqShort = 0, liqCount = 0, recent = 0, minuteLiq = 0;
    for (const [k, b] of this.secs) {
      if (k < from || k >= to) continue;
      buy += b.buy; sell += b.sell; liqLong += b.liqLong; liqShort += b.liqShort; liqCount += b.n;
      if (k >= to - recentSec * 1000) recent += b.buy - b.sell;
      if (k >= to - 60_000) minuteLiq += b.liqLong + b.liqShort;
    }
    const volume = buy + sell;
    return {
      on: true, connected: this.connected, hasData: volume > 0,
      delta: buy - sell, recentDelta: recent, buyShare: volume ? (buy / volume) * 100 : null,
      liqLong, liqShort, liqCount, burst: minuteLiq >= LIQ_BURST_USD, minuteLiq,
    };
  }
}
