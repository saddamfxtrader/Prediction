import { diag } from '../core/diag.js';

/**
 * When the dashboards and the floating window are drawn (গ১):
 *  - data(): a live message arrived: draw at once if the last drawing is at least
 *    `minGapMs` old. A phone that slows or stops timers while another app is in front still
 *    delivers the WebSocket's messages, so the picture and the sounds keep up with them.
 *  - change(): something changed (the 1 s tick, a sync): draw within `delayMs` (the backup,
 *    and the only path when no trade arrives).
 * Every drawing is counted in the diagnostics (the longest gap between two drawings).
 */
export class RenderLoop {
  constructor(render, { minGapMs = 500, delayMs = 400, now = () => Date.now(), setTimer = (f, ms) => setTimeout(f, ms) } = {}) {
    this.render = render;
    this.minGapMs = minGapMs;
    this.delayMs = delayMs;
    this.now = now;
    this.setTimer = setTimer;
    this.last = -Infinity;
    this.pending = false;
  }

  data() {
    if (this.now() - this.last >= this.minGapMs) this.run();
  }

  change() {
    if (this.pending) return;
    this.pending = true;
    this.setTimer(() => { this.pending = false; this.run(); }, this.delayMs);
  }

  run() {
    this.last = this.now();
    diag.frame('render', this.last);
    this.render();
  }
}
