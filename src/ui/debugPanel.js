import { diag } from '../core/diag.js';

const el = (tag, css, text) => {
  const n = document.createElement(tag);
  if (css) n.style.cssText = css;
  if (text != null) n.textContent = text;
  return n;
};

/**
 * The diagnostics panel, shown only with ?debug in the address (nothing in the PIP):
 * counters, the clock offset and latency, the longest gap between two drawings in the last
 * hour, every timeframe's sync state, and the last entries of the log. "Save JSON" downloads
 * everything (src/core/diag.js report()) with the engines' state.
 */
export class DebugPanel {
  constructor(parent, { market }) {
    this.market = market;
    this.box = el('div', 'position:fixed;left:8px;right:8px;bottom:8px;max-height:45vh;overflow:auto;z-index:9999;'
      + 'background:rgba(10,14,20,.94);color:#cfd8e3;font:11px/1.45 ui-monospace,monospace;padding:8px 10px;'
      + 'border:1px solid #3a4656;border-radius:8px;white-space:pre-wrap');
    this.box.setAttribute('role', 'log');
    const bar = el('div', 'display:flex;gap:8px;margin-bottom:6px');
    const title = el('strong', 'flex:1', 'Diagnostics');
    const save = el('button', '', 'Save JSON');
    save.type = 'button';
    save.addEventListener('click', () => this.save());
    const close = el('button', '', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => { clearInterval(this.timer); this.box.remove(); });
    bar.append(title, save, close);
    this.text = el('div');
    this.box.append(bar, this.text);
    parent.append(this.box);
  }

  start() {
    this.draw();
    this.timer = setInterval(() => this.draw(), 2000);
    return this;
  }

  /** The report with the engines' state. */
  report() {
    const r = diag.report();
    r.engines = Object.fromEntries(this.market.list().map((e) => [e.tf.id, {
      synced: e.synced, error: e.error, calibration: e.calibration,
      openTime: e.session?.openTime ?? null, prefetched: !!e.ctx?.local,
      volumeBase: e.session?.context.volumeBase ?? null, levels: e.session?.levels.length ?? 0,
    }]));
    r.feed = { ...this.market.status, offset: Math.round(this.market.offset), futures: this.market.futures.on };
    return r;
  }

  draw() {
    const r = this.report();
    const lines = [];
    lines.push(`clock offset ${r.feed.offset} ms · latency ${r.feed.latency ?? '—'} ms · gaps ${r.feed.gaps} · ${r.feed.connection}`);
    for (const [k, f] of Object.entries(r.frames)) lines.push(`${k}: ${f.count} drawings, longest gap last hour ${(f.maxGapLastHour / 1000).toFixed(1)} s`);
    for (const [id, e] of Object.entries(r.engines)) {
      lines.push(`${id}: ${e.synced ? 'synced' : 'not synced'}${e.error ? ` (${e.error})` : ''} · calibration ${e.calibration}`
        + ` · levels ${e.levels}${e.prefetched ? ' · prefetched' : ''}${e.volumeBase ? ` · volume base ${e.volumeBase.used}` : ''}`);
    }
    lines.push(`counts ${JSON.stringify(r.counts)}`);
    for (const e of r.entries.slice(-30).reverse()) lines.push(`${new Date(e.t).toISOString().slice(11, 19)} ${e.kind} ${e.msg}`);
    this.text.textContent = lines.join('\n');
  }

  save() {
    const blob = new Blob([JSON.stringify(this.report(), null, 1)], { type: 'application/json' });
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = `btc-candle-diagnostics-${Date.now()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
}
