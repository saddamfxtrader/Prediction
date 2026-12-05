import { CONFIG } from '../config.js';

/** Combined-stream WebSocket with exponential-backoff reconnect and host fallback. */
export class MarketSocket {
  constructor({ onMessage, onOpen, onClose }) {
    Object.assign(this, { onMessage, onOpen, onClose });
    this.attempt = 0;
    this.lastMessageAt = 0;
    this.ws = null;
  }

  connect() {
    clearTimeout(this.retryTimer);
    const s = CONFIG.symbol.toLowerCase();
    const host = CONFIG.wsHosts[this.attempt % CONFIG.wsHosts.length];
    const ws = new WebSocket(`${host}/stream?streams=${s}@aggTrade/${s}@kline_1h/${s}@depth20@1000ms`);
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
