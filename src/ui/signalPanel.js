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
 *     Export first); and the backup file's line (src/records/backup.js): where the records
 *     are kept outside the browser, with its buttons. "Records ⚠" while the records have no
 *     up-to-date backup file.
 */

const SOUND_KEY = 'btc-m5-sound';
/** Live uptime (hours) before the panel shows signals per hour (the Export always has it). */
export const MIN_RATE_HOURS = 1;
const fmt = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '—');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/** "12 s" / "3 min 05 s": the time since the signal sounded (or until its candle opens). */
export function sinceText(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '';
  if (sec < 60) return `${Math.floor(sec)} s`;
  return `${Math.floor(sec / 60)} min ${String(Math.floor(sec % 60)).padStart(2, '0')} s`;
}

/**
 * The signal line's texts from SignalFeed.shown() or, without a signal, SignalFeed.waiting():
 * { dir, tone, meta }. A signal is about the NEXT M5 candle: dir "▲ UP" / "▼ DOWN"; meta
 * "for the 14:40 candle · trend · strength 74 · opens in 25 s", then "14:40 candle · 40 s
 * ago" while it runs and, after the close, "✓ for" / "✗ against" / "= tie". Without a signal:
 * dir "▲ 62%" (62% of the rule's eight layers pass, the trend Up; 100% = all, a signal),
 * "SKIP" (no signal for that candle), "MAX" (the hour had its most signals) or "--%" (no data yet).
 */
export function signalLine(shown) {
  const when = `decides ${SIGNAL.window.fromSec}–${SIGNAL.window.toSec} s into each M5 candle`;
  if (!shown) return { dir: '--%', tone: 'na', meta: `next-candle signal · ${when}` };
  if (shown.waiting) {
    if (shown.capped) return { dir: 'MAX', tone: 'na', meta: `${SIGNAL.maxPerHour} signals this hour (the most) · more from the next hour` };
    if (shown.skipped) return { dir: 'SKIP', tone: 'na', meta: `no signal for the ${shown.candle} candle` };
    if (!Number.isFinite(shown.pct)) return { dir: '--%', tone: 'na', meta: `next: ${shown.candle} candle · ${when}` };
    const arrow = shown.lean === 'Up' ? '▲ ' : shown.lean === 'Down' ? '▼ ' : '';
    const left = Number.isFinite(shown.layersLeft) ? ` · ${shown.layersLeft} of 8 layers left` : '';
    return { dir: `${arrow}${shown.pct}%`, tone: 'na', meta: `rule for the ${shown.candle} candle${left} · ${shown.inWindow ? 'deciding now' : when}` };
  }
  const up = shown.direction === 'Up';
  const res = shown.outcome === 'for' ? ' · ✓ for' : shown.outcome === 'against' ? ' · ✗ against' : shown.outcome === 'tie' ? ` · = tie (${shown.won ? 'won' : 'lost'})` : '';
  // every layer passed; its strength: how clearly the components lean, by the order of importance
  const agreed = Number.isFinite(shown.strength) ? ` · trend · strength ${shown.strength}` : '';
  const meta = shown.ahead && Number.isFinite(shown.startsInSec)
    ? `for the ${shown.candle} candle${agreed} · opens in ${sinceText(shown.startsInSec)}`
    : `${shown.candle} candle${agreed} · ${sinceText(shown.ageSec)} ago${res}`;
  return { dir: up ? '▲ UP' : '▼ DOWN', tone: up ? 'bull' : 'bear', meta };
}

/** The sound button's state: 'on', 'off' (turned off here) or 'tap' (on, waiting for a tap). */
export const soundState = (chime) => (chime.muted ? 'off' : chime.ready ? 'on' : 'tap');
const SOUND_TEXT = { on: '🔔 Sound on', off: '🔇 Sound off', tap: '🔇 Tap for sound' };

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const sizeText = (b) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);
/** Backup states that need the user: the Records button shows ⚠. */
export const BACKUP_WARN = Object.freeze(['off', 'paused', 'error']);

/**
 * The backup file's line in the Records panel from RecordBackup.status: { tone ('ok' |
 * 'warn'), text, buttons: [[action, label], ...] } (action: create, open, resume, restore).
 */
export function backupLine(st, time = clock) {
  const name = st?.name ? ` (${st.name})` : '';
  switch (st?.state) {
    case 'unsupported': return {
      tone: 'warn',
      text: 'Backup file: this browser cannot keep a file up to date (Chrome 132 or newer can, on Android and on a computer). The records are only in this browser: Export often. Restore from file brings an Export back.',
      buttons: [['restore', 'Restore from file']],
    };
    case 'off': return {
      tone: 'warn',
      text: 'Backup file: off. The records are only in this browser, and clearing its data deletes them. Create a backup file (on the phone, e.g. in Documents): the app keeps it up to date until Reset, and it is a full Export file itself. After the browser\'s data was cleared, Use existing file brings the records back.',
      buttons: [['create', 'Create backup file'], ['open', 'Use existing file']],
    };
    case 'paused': return {
      tone: 'warn',
      text: `Backup file${name}: paused. The browser needs your OK to write it again: tap anywhere, or Resume backup.`,
      buttons: [['resume', 'Resume backup'], ['open', 'Use another file']],
    };
    case 'error': return {
      tone: 'warn',
      text: `Backup file${name}: not saved: ${st.error}.`,
      buttons: [['resume', 'Try again'], ['open', 'Use existing file'], ['create', 'Create backup file']],
    };
    case 'checking': return { tone: 'ok', text: 'Backup file: checking…', buttons: [] };
    case 'saving':
    case 'ok': return {
      tone: 'ok',
      text: st.state === 'saving' || st.savedAt == null
        ? `Backup file${name}: saving…`
        : `Backup file${name}: saved ${time(st.savedAt)}${st.bytes ? ` · ${sizeText(st.bytes)}` : ''}. Every record stays in it until Reset.`,
      buttons: [['open', 'Change file']],
    };
    default: return { tone: 'ok', text: '', buttons: [] };
  }
}

export class SignalPanel {
  /**
   * win: the app window (the signal line goes under its tabs, the panel under its header).
   * feed: SignalFeed. store: RecordStore. chime: the shared Chime. backup: RecordBackup
   * (or null). storage: localStorage.
   */
  constructor(win, { feed, store, chime, backup = null, storage = globalThis.localStorage, now = () => Date.now() }) {
    Object.assign(this, { win, feed, store, chime, backup, storage, now });
    this.line = win.querySelector('[data-ref="signal"]');
    this.dir = this.line.querySelector('[data-ref="sigDir"]');
    this.meta = this.line.querySelector('[data-ref="sigMeta"]');
    this.soundBtn = this.line.querySelector('[data-ref="sound"]');
    this.recBtn = this.line.querySelector('[data-ref="recordsBtn"]');
    this.panel = win.querySelector('[data-ref="records"]');
    this.backupBox = this.panel.querySelector('[data-ref="recBackup"]');
    this.summary = null;
    this.retry = null;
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
      const b = e.target.closest('button');
      const act = b?.dataset.rec, bk = b?.dataset.bk;
      if (act === 'export') this.export();
      else if (act === 'reset') this.reset();
      else if (act === 'close') this.toggle(false);
      else if (bk) this.#backupAction(bk);
    });
    // records that came back from a file, or the browser deleted them: the panel reads them again
    store.on?.((kind) => { if (kind === 'import' || kind === 'cleared') this.render(true); });
    backup?.on((st) => this.#drawBackup(st));
  }

  #backupAction(act) {
    const b = this.backup;
    if (!b) return;
    const after = (p) => p.then(() => this.load()).catch((e) => diag.log('warn', `backup: ${e.message}`));
    if (act === 'create') after(b.create());
    else if (act === 'open') after(b.open());
    else if (act === 'resume') after(b.resume());
    else if (act === 'restore') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.md,text/markdown,text/plain';
      input.addEventListener('change', () => { const f = input.files?.[0]; if (f) after(b.restoreFile(f)); });
      input.click();
    }
  }

  #drawBackup(st) {
    const warn = BACKUP_WARN.includes(st.state);
    this.recBtn.textContent = warn ? 'Records ⚠' : 'Records';
    this.recBtn.title = warn ? 'The records have no up-to-date backup file: open Records' : 'M5 signal records';
    if (!this.backupBox) return;
    const l = backupLine(st);
    const parts = [el('p', `note${l.tone === 'warn' ? ' warn' : ''}`, l.text)];
    if (l.buttons.length) {
      const row = el('div', 'rec-bk-buttons');
      for (const [act, label] of l.buttons) {
        const btn = el('button', null, label);
        btn.type = 'button';
        btn.dataset.bk = act;
        row.append(btn);
      }
      parts.push(row);
    }
    if (st.message) parts.push(el('p', 'note', st.message));
    this.backupBox.replaceChildren(...parts);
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
    const l = signalLine(this.feed.shown() ?? this.feed.waiting?.() ?? null);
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
  data() { return this.store.allData(); }

  async load() {
    this.lastLoad = this.now();
    try {
      const { summary } = summarize(await this.data());
      this.summary = summary;
      this.#draw(summary);
    } catch (e) {
      // never "Loading…" for ever: what went wrong, and one more try in a moment
      diag.log('warn', `records: ${e.message}`);
      this.panel.querySelector('[data-ref="recBody"]')?.replaceChildren(el('p', 'note warn', `The records could not be read (${e.message}). Trying again…`));
      clearTimeout(this.retry);
      this.retry = setTimeout(() => { if (!this.panel.hidden) this.load(); }, 3000);
    }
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
      stat('Fair chance · edge', s.fairPct == null ? '—' : `${fmt(s.fairPct)}% · ${s.edgePct >= 0 ? '+' : ''}${fmt(s.edgePct)} pt`),
      stat('Uptime (Live)', `${fmt(s.uptimeHours, 2)} h`),
      // per hour only after an hour of Live uptime: earlier one signal reads as dozens an hour
      stat('Signals / hour', s.signalsPerHour == null || s.uptimeHours < MIN_RATE_HOURS ? `— (after ${MIN_RATE_HOURS} h)` : fmt(s.signalsPerHour, 2)),
      // candles without a signal: how many of the rule's eight layers passed at their closest look
      stat('Layers at the closest look · max / median', s.closest?.candles ? `${s.closest.max} / ${s.closest.median} of 8` : '—'),
    );
    const cats = el('div', 'rec-cats');
    for (const [k, label] of Object.entries(CATEGORIES)) {
      const row = el('div', 'rec-cat');
      row.dataset.cat = k;
      row.append(el('span', null, label), el('b', null, String(s.categories?.[k] ?? 0)));
      cats.append(row);
    }
    const notes = [];
    // nothing here and never reset: the browser's data may have been cleared (not shown after a Reset or with a working backup)
    if (!s.signals && !s.pending && !s.nonSignalCandles && !s.lastReset && !['ok', 'saving'].includes(this.backup?.status?.state)) {
      notes.push(el('p', 'note warn', this.backup?.supported
        ? 'No records in this browser. If its data was cleared, choose the backup file (or an Export) with the buttons above: the records come back.'
        : 'No records in this browser. If its data was cleared, tap Restore from file and choose an Export: the records come back.'));
    }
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
    const ok = confirmFn('Export first!\n\nReset deletes every M5 signal record, the summary numbers, the records of candles without a signal and the uptime log, here and in the backup file. The AI instructions, your settings (tab, level order, sound) and the backup file itself stay.\n\nReset now?');
    if (!ok) return false;
    await this.feed.reset();
    await this.load();
    return true;
  }
}
