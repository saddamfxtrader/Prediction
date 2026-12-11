import { summarize } from '../records/summary.js';
import { exportText, exportName } from '../records/exportFile.js';
import { CATEGORIES } from '../records/schema.js';
import { SIGNAL } from '../config.js';
import { diag } from '../core/diag.js';

/**
 * The M5 signal on the dashboard, the same under every tab (README "M5 সিগনাল", "রেকর্ড"):
 *   - the signal line under the tabs: the newest signal's direction, the M5 candle it is for
 *     ("14:35") and the seconds since it sounded; its result once that candle closed;
 *   - the sound button: on / off / "tap for sound" (a browser plays sound only after a tap);
 *   - the Records panel: the summary of every record kept, Export (one Markdown file that
 *     starts with the instructions for an AI) and Reset (records only, after a reminder to
 *     Export first).
 */

const SOUND_KEY = 'btc-m5-sound';
/** Live uptime (hours) before the panel shows signals per hour (the Export always has it). */
export const MIN_RATE_HOURS = 1;
const fmt = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '—');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/** "12 s" / "3 min 05 s": the time since the signal sounded. */
export function sinceText(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '';
  if (sec < 60) return `${Math.floor(sec)} s`;
  return `${Math.floor(sec / 60)} min ${String(Math.floor(sec % 60)).padStart(2, '0')} s`;
}

/**
 * The signal line's texts from SignalFeed.shown(): { dir, tone, meta } (no signal: waiting).
 * dir: "▲ UP" / "▼ DOWN"; meta: "14:35 candle · 12 s ago" and, after the close, "✓ for" /
 * "✗ against" / "= tie".
 */
export function signalLine(shown) {
  if (!shown) return { dir: 'waiting', tone: 'na', meta: `checks ${SIGNAL.window.fromSec}–${SIGNAL.window.toSec} s into each M5 candle` };
  const up = shown.direction === 'Up';
  const res = shown.outcome === 'for' ? ' · ✓ for' : shown.outcome === 'against' ? ' · ✗ against' : shown.outcome === 'tie' ? ` · = tie (${shown.won ? 'won' : 'lost'})` : '';
  return {
    dir: up ? '▲ UP' : '▼ DOWN',
    tone: up ? 'bull' : 'bear',
    meta: `${shown.candle} candle · ${sinceText(shown.ageSec)} ago${res}`,
  };
}

/** The sound button's state: 'on', 'off' (turned off here) or 'tap' (on, waiting for a tap). */
export const soundState = (chime) => (chime.muted ? 'off' : chime.ready ? 'on' : 'tap');
const SOUND_TEXT = { on: '🔔 Sound on', off: '🔇 Sound off', tap: '🔇 Tap for sound' };

export class SignalPanel {
  /**
   * win: the app window (the signal line goes under its tabs, the panel under its header).
   * feed: SignalFeed. store: RecordStore. chime: the shared Chime. storage: localStorage.
   */
  constructor(win, { feed, store, chime, storage = globalThis.localStorage, now = () => Date.now() }) {
    Object.assign(this, { win, feed, store, chime, storage, now });
    this.line = win.querySelector('[data-ref="signal"]');
    this.dir = this.line.querySelector('[data-ref="sigDir"]');
    this.meta = this.line.querySelector('[data-ref="sigMeta"]');
    this.soundBtn = this.line.querySelector('[data-ref="sound"]');
    this.recBtn = this.line.querySelector('[data-ref="recordsBtn"]');
    this.panel = win.querySelector('[data-ref="records"]');
    this.summary = null;
    this.lastLoad = -Infinity;
    let pref = 'on';
    try { pref = storage?.getItem(SOUND_KEY) ?? 'on'; } catch { /* optional */ }
    chime.muted = pref === 'off';
    // the sound is on by default: the first tap anywhere on the page unlocks it
    const first = () => { if (!chime.muted) chime.unlock(); this.render(); };
    globalThis.document?.addEventListener('pointerdown', first, { once: true, capture: true });
    this.soundBtn.addEventListener('click', () => this.#toggleSound());
    this.recBtn.addEventListener('click', () => this.toggle());
    this.panel.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.rec;
      if (act === 'export') this.export();
      else if (act === 'reset') this.reset();
      else if (act === 'close') this.toggle(false);
    });
  }

  #toggleSound() {
    const st = soundState(this.chime);
    if (st === 'on') this.chime.muted = true;
    else { this.chime.muted = false; this.chime.unlock(); }
    try { this.storage?.setItem(SOUND_KEY, this.chime.muted ? 'off' : 'on'); } catch { /* optional */ }
    this.render();
    // the context starts a moment after the tap
    setTimeout(() => this.render(), 300);
  }

  /** Redraws the signal line (every render) and the panel when it is open. */
  render(recordsChanged = false) {
    const l = signalLine(this.feed.shown());
    this.dir.textContent = l.dir;
    this.dir.dataset.tone = l.tone;
    this.meta.textContent = l.meta;
    const st = soundState(this.chime);
    if (this.soundBtn.dataset.state !== st) {
      this.soundBtn.dataset.state = st;
      this.soundBtn.textContent = SOUND_TEXT[st];
      this.soundBtn.title = st === 'on' ? 'Signal sound is on: tap to turn it off' : 'Signal sound is off: tap to turn it on';
      this.soundBtn.setAttribute('aria-pressed', String(st === 'on'));
    }
    if (!this.panel.hidden && (recordsChanged || this.now() - this.lastLoad > 30_000)) this.load();
  }

  toggle(open = this.panel.hidden) {
    this.panel.hidden = !open;
    this.recBtn.setAttribute('aria-expanded', String(open));
    if (open) this.load();
  }

  /** All records, as Export and the summary read them. */
  async data() {
    const s = this.store;
    const [signals, candles, uptime, lastReset, trimmed] = await Promise.all([s.signals(), s.candles(), s.uptime(), s.meta('lastReset'), s.meta('trimmedCandles')]);
    return { signals, candles, uptime, lastReset, trimmed: trimmed ?? 0 };
  }

  async load() {
    this.lastLoad = this.now();
    try {
      const { summary } = summarize(await this.data());
      this.summary = summary;
      this.#draw(summary);
    } catch (e) { diag.log('warn', `records: ${e.message}`); }
  }

  #draw(s) {
    const box = this.panel.querySelector('[data-ref="recBody"]');
    const stat = (label, value, tone) => {
      const d = el('div', 'rec-stat');
      d.append(el('span', 'label', label));
      const b = el('b', null, value);
      if (tone) b.dataset.tone = tone;
      d.append(b);
      return d;
    };
    const grid = el('div', 'rec-grid');
    const win = s.winRatePct;
    grid.append(
      stat('Signals', String(s.signals + s.pending)),
      stat('For · against · tie', `${s.for} · ${s.against} · ${s.tie}`),
      stat('Win rate (95%)', win == null ? '—' : `${fmt(win)}% (${fmt(s.winRateLowPct)}–${fmt(s.winRateHighPct)})`, win == null ? 'na' : win >= 50 ? 'bull' : 'bear'),
      stat('Fair price · edge', s.fairPct == null ? '—' : `${fmt(s.fairPct)}% · ${s.edgePct >= 0 ? '+' : ''}${fmt(s.edgePct)} pt`),
      stat('Uptime (Live)', `${fmt(s.uptimeHours, 2)} h`),
      // per hour only after an hour of Live uptime: earlier one signal reads as dozens an hour
      stat('Signals / hour', s.signalsPerHour == null || s.uptimeHours < MIN_RATE_HOURS ? `— (after ${MIN_RATE_HOURS} h)` : fmt(s.signalsPerHour, 2)),
    );
    const cats = el('div', 'rec-cats');
    for (const [k, label] of Object.entries(CATEGORIES)) {
      const row = el('div', 'rec-cat');
      row.dataset.cat = k;
      row.append(el('span', null, label), el('b', null, String(s.categories?.[k] ?? 0)));
      cats.append(row);
    }
    const notes = [];
    if (this.store.warning) notes.push(el('p', 'note warn', 'Storage is nearly full: Export now. Signal records are never deleted by the app; only the oldest records of candles without a signal are trimmed.'));
    if (s.pending) notes.push(el('p', 'note', `${s.pending} signal(s) still waiting for their candle to close.`));
    notes.push(el('p', 'note', `Records from ${s.periodFrom ?? '—'} · last reset ${s.lastReset ?? 'never'}${s.trimmedCandles ? ` · ${s.trimmedCandles} old non-signal candle records trimmed` : ''}`));
    notes.push(el('p', 'note', s.tieRule));
    box.replaceChildren(grid, cats, ...notes);
  }

  /** Export: the whole file, saved through the browser. */
  async export() {
    try {
      const now = this.now();
      const text = exportText(await this.data(), now);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = exportName(now);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return text;
    } catch (e) { diag.log('warn', `export: ${e.message}`); alert(`Export failed: ${e.message}`); return null; }
  }

  /** Reset, after a reminder to Export first: records only (the instructions and settings stay). */
  async reset(confirmFn = (msg) => globalThis.confirm(msg)) {
    const ok = confirmFn('Export first!\n\nReset deletes every M5 signal record, the summary numbers, the records of candles without a signal and the uptime log. The AI instructions and your settings (tab, level order, sound) stay.\n\nReset now?');
    if (!ok) return false;
    await this.feed.reset();
    await this.load();
    return true;
  }
}
