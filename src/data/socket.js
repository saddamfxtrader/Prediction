import { CONFIG } from '../config.js';

/** Combined stream path: one aggTrade and one depth20, on ONE connection. */
export function streamPath(symbol = CONFIG.symbol) {
  const s = symbol.toLowerCase();
  return [`${s}@aggTrade`, `${s}@depth20@1000ms`].join('/');
}

/**
 * Combined-stream WebSocket with exponential-backoff reconnect and host fallback.
 * Every timeframe shares this single connection: the trades and the book are the same
 * for all of them (each timeframe builds its own candle from the trades).
 */
export class MarketSocket {
  /** hosts / path: another stream (the futures feed); default the spot trades and book. */
  constructor({ onMessage, onOpen, onClose, hosts = CONFIG.wsHosts, path = streamPath(CONFIG.symbol) }) {
    Object.assign(this, { onMessage, onOpen, onClose });
    this.hosts = hosts;
    this.path = path;
    this.stopped = false;
    this.attempt = 0;
    this.lastMessageAt = 0;
    this.ws = null;
  }

  connect() {
    clearTimeout(this.retryTimer);
    this.stopped = false;
    const host = this.hosts[this.attempt % this.hosts.length];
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

  /**
   * Back in the foreground or online again: a closed or silent connection is renewed
   * at once, without the backoff wait (a phone stops the page's network in the background).
   */
  wake() {
    if (this.stopped) return;
    if (this.ws && Date.now() - this.lastMessageAt < 3000) return;
    if (this.ws) this.#dropped(this.ws);
    this.attempt = 0;
    this.connect();
  }

  /** Force a reconnect when the socket is open but silent. */
  checkAlive() {
    if (this.ws && Date.now() - this.lastMessageAt > 15_000) this.#dropped(this.ws);
  }

  /** Closes for good (no reconnect) until connect() is called again. */
  stop() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    if (this.ws) this.#dropped(this.ws);
  }

  #dropped(ws) {
    if (ws !== this.ws) return;
    this.ws = null;
    ws.onclose = ws.onmessage = ws.onopen = null;
    try { ws.close(); } catch { /* already closed */ }
    this.onClose();
    if (this.stopped) return;
    const delay = Math.min(30_000, 1000 * 2 ** this.attempt) + Math.random() * 500;
    this.attempt++;
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }
}
