import { CONFIG, TIMEFRAMES, TIMEFRAME_ORDER } from '../config.js';

/** kline intervals of every timeframe (8h, 4h, 1h, 15m). */
export const KLINE_INTERVALS = TIMEFRAME_ORDER.map((id) => TIMEFRAMES[id].interval);

/** Combined stream path: one aggTrade, one kline per interval, one depth20 — on ONE connection. */
export function streamPath(symbol = CONFIG.symbol, intervals = KLINE_INTERVALS) {
  const s = symbol.toLowerCase();
  return [`${s}@aggTrade`, ...intervals.map((i) => `${s}@kline_${i}`), `${s}@depth20@1000ms`].join('/');
}

/**
 * Combined-stream WebSocket with exponential-backoff reconnect and host fallback.
 * Every timeframe shares this single connection: the trades and the book are the same
 * for all of them; only the kline stream differs (onMessage gets e.g. 'kline_4h').
 */
export class MarketSocket {
  constructor({ onMessage, onOpen, onClose, intervals = KLINE_INTERVALS }) {
    Object.assign(this, { onMessage, onOpen, onClose });
    this.path = streamPath(CONFIG.symbol, intervals);
    this.attempt = 0;
    this.lastMessageAt = 0;
    this.ws = null;
  }

  connect() {
    clearTimeout(this.retryTimer);
    const host = CONFIG.wsHosts[this.attempt % CONFIG.wsHosts.length];
    const ws = new WebSocket(`${host}/stream?streams=${this.path}`);
    this.ws = ws;
    this.lastMessageAt = Date.now();
    ws.onopen = () => { this.lastMessageAt = Date.now(); this.onOpen(); };
    ws.onmessage = (e) => {
      this.lastMessageAt = Date.now();
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.stream && msg.data) {
        this.attempt = 0;
        this.onMessage(msg.stream.split('@')[1], msg.data);
      }
    };
    ws.onclose = () => this.#dropped(ws);
    ws.onerror = () => ws.close();
  }

  /** Force a reconnect when the socket is open but silent. */
  checkAlive() {
    if (this.ws && Date.now() - this.lastMessageAt > 15_000) this.#dropped(this.ws);
  }

  #dropped(ws) {
    if (ws !== this.ws) return;
    this.ws = null;
    ws.onclose = ws.onmessage = ws.onopen = null;
    try { ws.close(); } catch { /* already closed */ }
    this.onClose();
    const delay = Math.min(30_000, 1000 * 2 ** this.attempt) + Math.random() * 500;
    this.attempt++;
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }
}
