import { SIGNAL } from '../config.js';
import { evaluateSignal, SignalState, HourCount, targetOf, LAYERS } from '../engine/m5Signal.js';
import { componentsOf, agreementOf } from '../engine/agreement.js';
import { signalRecord, finishSignal, candleRecord, fillCandle, candleLabel, M5_MS } from '../records/recordOf.js';
import { MOMENTS } from '../records/schema.js';
import { diag } from '../core/diag.js';

/**
 * The M5 signal at run time (README "M5 সিগনাল"), rule 4: while one M5 candle runs (the
 * decision candle) it tells how the NEXT one (the target) will close. Each look at the market
 * (every render, about twice a second, and a 1 s timer) it:
 *   - reads every directional component of the app (src/engine/agreement.js) and evaluates
 *     the rule (src/engine/m5Signal.js) for the target: every look for the progress the
 *     floating window shows, and once per SIGNAL.gridSec second inside the window, where the
 *     first firing for the target is kept (SignalState); the run of passing seconds (the
 *     hold layer) is carried from one grid second of the window to the next; the hour's
 *     signals (HourCount) stop it at SIGNAL.maxPerHour;
 *   - writes the signal once for all tabs (RecordStore.addSignal: the first tab wins; the key
 *     is the target's open) and plays its sound once for all tabs (RecordStore.claim('sound:<id>'),
 *     only a tab whose sound is on asks), notes in the record whether it really played
 *     (tech.sound: played, muted, locked, where), and tells the other tabs (BroadcastChannel);
 *   - looks exactly at each grid second of the window (a timer, besides the drawing), and a
 *     look that came late anyway (the page stood still) does not sound: at least
 *     SIGNAL.minLeadSec seconds must be left before the next candle opens;
 *   - follows the price of the target candle from its open (trade()), and at its close writes
 *     the result: from the live trades when they were continuous up to the close (aggregate
 *     trade ids without a gap), else from one 5m kline request ("filledLater");
 *   - writes a small record of every M5 candle it watched without a signal, with what the
 *     rule said about it during the candle before, and the look of the window where the fewest
 *     components were off the side (`closest`) (not for a candle decided before the last
 *     Reset: its decision, and a signal it may have had, belong to the records Reset deleted);
 *   - keeps the uptime log (live / syncing / stale / offline, and "paused" for a gap of the
 *     page's own clock).
 * Nothing here draws: the dashboard and the floating window read `shown()` and `waiting()`.
 *
 * look(): the market now, or null before the M5 candle exists:
 *   { openTime, open, price, high, low, sigma, atr, m5, m15, m1 (meter models), snap (M5
 *     snapshot), sr, level, live, state, missingSeconds,
 *     view: what agreement.js reads: { frames: { M15, M5, M1: { snap, model, sr, level,
 *     progress, live } }, futures: { on, M15, M5, M1 (FuturesFeed windows) } } }
 */

/** A signal older than this does not sound any more (a tab that hears of it late, a reload). */
export const SOUND_MAX_AGE_MS = 20_000;
/** The page's clock stood still this long: the page was paused (frozen or asleep). */
export const PAUSE_GAP_MS = 15_000;
/** The uptime log is written at most this often (and at every change of state). */
export const UPTIME_WRITE_MS = 10_000;
/** No new M5 candle this long after the close: the result is asked from the exchange. */
export const CLOSE_WAIT_MS = 10_000;
/** How long a result stays on screen after its candle closed; then the progress toward the next signal. */
export const RESULT_MS = 120_000;
/** How long the last signal stays on screen, from its target candle's open (it is shown from the moment it sounds). */
export const SHOW_MS = M5_MS + RESULT_MS;
/** While a result is still to be filled from the exchange, it is asked again at most this often. */
export const FILL_RETRY_MS = 15_000;
/** Two live looks further apart than this: the time between them is not counted as seen. */
export const LIVE_GAP_MS = 5_000;
/** The look timer fires this long after its grid second (the second has begun for sure). */
export const LOOK_TIMER_MS = 20;

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
/**
 * Seconds of the decision candle, from its first live look up to time t, that were not seen
 * live (stale, syncing, offline, or two live looks more than LIVE_GAP_MS apart), rounded.
 * 0 when every moment was live; null before the first live look.
 */
export const notLiveSec = (c, t) => (finite(c?.firstLiveAt) && finite(t)
  ? Math.max(0, Math.round((t - c.firstLiveAt - c.liveMs) / 1000)) : null);
const randomTab = () => Math.random().toString(36).slice(2, 8);
/** Components not on the side (against, Balanced, N/A) plus cautions on, of a rule result; null without one. */
export const offCount = (rule) => {
  const a = rule?.agreement;
  return a ? a.against.length + a.balanced.length + a.missing.length + a.gatesOn.length : null;
};
/** Is rule result r nearer a signal than q: more layers passed, then fewer components off the side. */
export const nearer = (r, q) => {
  if (!q) return r?.progress != null;
  if (r?.progress == null) return false;
  if (r.progress !== q.progress) return r.progress > q.progress;
  const a = offCount(r), b = offCount(q);
  return a != null && (b == null || a < b);
};
const moveSigmaOf = (m) => (finite(m?.sigma) && m.sigma > 0 && m.price > 0 && m.open > 0 ? Math.log(m.price / m.open) / (m.sigma * Math.sqrt(5)) : null);

export class SignalFeed {
  /**
   * store: RecordStore. chime: { ready, play(direction) }. rest: { klines(interval, opts) }.
   * ranIn(): 'pip' | 'dashboard' | 'both'. onChange(): something shown changed.
   * channel: a BroadcastChannel (or a stand-in); now(): the market clock (ms). rule: the
   * rule's numbers (SIGNAL of src/config.js; tests hand their own). setTimer(fn, ms): the
   * timer of the looks at the grid seconds (the page: setTimeout; null: only the ticks it is given).
   * agree(view): the agreement of every component at a look (look().view; tests hand their own).
   */
  constructor({ look, store, chime = null, rest = null, now = () => Date.now(), ranIn = () => 'dashboard',
    onChange = () => {}, channel = SignalFeed.channel(), tab = randomTab(), rule = SIGNAL, setTimer = null,
    agree = (view) => agreementOf(componentsOf(view ?? {})) }) {
    Object.assign(this, { look, store, chime, rest, now, ranIn, onChange, channel, tab, rule, setTimer, agree });
    this.lookDue = null;    // the time the look timer is set for
    this.state = new SignalState(); // one signal per target candle
    this.hour = new HourCount();    // the signals of each clock hour (the hour's maximum)
    this.cur = null;        // the running M5 candle: { openTime, open, plan (what the rule said about it), next (the decision for the next one), … }
    this.lastSignal = null; // the newest signal record (mine or another tab's)
    this.progress = null;   // the rule's latest look at the next candle (waiting())
    this.paths = new Map(); // M5 open → { last, closeExact, signal: { price, dir, fav, adv, broken } }
    this.lastId = null;
    this.uptimeSeg = null;
    this.lastBeat = null;
    this.lastWrite = -Infinity;
    this.filling = null;
    this.pendingFill = false;  // a result is still to be filled from the exchange
    this.lastFill = -Infinity;
    this.unfillable = new Set(); // records the exchange had no bar for (this session): not asked again
    this.channel?.addEventListener?.('message', (e) => this.#heard(e.data));
  }

  static channel() {
    try { return typeof BroadcastChannel === 'function' ? new BroadcastChannel('btc-m5-signal') : null; } catch { return null; }
  }

  /**
   * Reads what the records already hold: the signal for the next candle (a reload), this
   * hour's signals (the hour's maximum), and results to fill.
   */
  async start() {
    try {
      const t = this.now();
      const open = Math.floor(t / M5_MS) * M5_MS;
      const signals = await this.store.signals();
      const newest = signals[signals.length - 1] ?? null;
      if (newest && t - newest.id < SHOW_MS) this.lastSignal = newest;
      const mine = signals.find((s) => s.id === targetOf(open));
      if (mine) this.state.markFired(mine.id, mine);
      // the hour's maximum: this hour's signals
      for (const s of signals) if (s.id >= open - 2 * 3_600_000) this.hour.add(s.id);
      this.onChange();
      await this.fillLater();
    } catch (e) { diag.log('warn', `signal start: ${e.message}`); }
  }

  /**
   * A live trade (from the feed, after duplicates were dropped): its id tells whether the
   * trades are continuous. Keeps each M5 candle's last price, and for a signal's target
   * candle the best and worst price from its open on.
   */
  trade({ price, time }, id = null) {
    const cont = id != null && this.lastId != null && id === this.lastId + 1;
    if (id != null) this.lastId = id;
    const k = Math.floor(time / M5_MS) * M5_MS;
    const p = this.#path(k);
    if (p.last == null) {
      // the first trade of a candle: the last one's close is exact when no trade came between
      const prev = this.paths.get(k - M5_MS);
      if (prev) prev.closeExact = cont && prev.last != null;
      for (const key of this.paths.keys()) if (key < k - 2 * M5_MS) this.paths.delete(key);
    }
    p.last = price;
    if (price > p.high) p.high = price;
    if (price < p.low) p.low = price;
    const s = p.signal;
    if (s) {
      if (s.price == null) s.price = price; // the target's first trade: its open
      else if (!cont) s.broken = true;
      const move = s.dir === 'Up' ? price - s.price : s.price - price;
      s.fav = Math.max(s.fav, move);
      s.adv = Math.max(s.adv, -move);
    }
  }

  /** One look at the market: the uptime log, the candle's close, the progress and the rule on the grid. */
  tick() {
    const t = this.now();
    let m = null;
    try { m = this.look(); } catch (e) { diag.log('warn', `signal look: ${e.message}`); }
    this.#uptime(t, m?.state ?? 'offline');
    if (this.pendingFill && t - this.lastFill >= FILL_RETRY_MS) this.fillLater().catch((e) => diag.log('warn', `fill later: ${e.message}`));
    const cur = this.cur;
    // the candle closed: a new M5 candle, or none long after the close
    let plan = null;
    if (cur && ((m && m.openTime !== cur.openTime) || t >= cur.openTime + M5_MS + CLOSE_WAIT_MS)) {
      this.cur = null;
      if (cur.next && m && cur.next.id === m.openTime) plan = cur.next;
      this.#close(cur).catch((e) => diag.log('warn', `signal close: ${e.message}`));
    }
    if (!m || !finite(m.openTime) || t >= m.openTime + M5_MS) { this.progress = null; return; }
    this.#nextLook(m.openTime, t);
    if (!this.cur) this.cur = this.#candle(m, plan);
    const c = this.cur;
    const sec = Math.floor((t - m.openTime) / 1000);
    c.snap = m.snap ?? c.snap;
    if (finite(m.high)) c.high = Math.max(c.high, m.high);
    if (finite(m.low)) c.low = Math.min(c.low, m.low);
    // how much of the candle was seen with Live data: the time between two live looks (up to LIVE_GAP_MS)
    if (m.live) {
      if (c.liveAt != null && t - c.liveAt <= LIVE_GAP_MS) c.liveMs += t - c.liveAt;
      c.liveAt = t;
      c.firstLiveAt ??= t;
      c.seenLive = true;
    } else {
      c.liveAt = null;
    }
    // the rule's look at the next candle now: the progress shown while no signal is
    const now = this.#moment(m, t, sec, c.next.streak);
    this.progress = { target: c.next.id, at: t, rule: now.rule };
    if (this.hour.signals.has(c.openTime)) c.last = now; // this candle is a signal's target: the values at its close
    const { gridSec, window } = this.rule;
    const g = Math.floor(sec / gridSec) * gridSec;
    if (g <= c.lastGrid || g < gridSec || g >= 300) return;
    c.lastGrid = g;
    // the look of this second was just made (the timer fires in its second): not read twice
    const moment = g === sec ? now : this.#moment(m, t, g, c.next.streak);
    for (const s of MOMENTS) if (g >= s && g < s + gridSec && !c.next.moments[s]) c.next.moments[s] = moment;
    if (g >= window.fromSec && g <= window.toSec) c.next.streak = m.live ? moment.rule.streak : null;
    if (m.live && g >= window.fromSec && g <= window.toSec) {
      c.next.decided = true;
      // the look nearest a signal: the most layers passed, then the fewest components off the side (the first of equals)
      if (nearer(moment.rule, c.next.closest?.rule)) c.next.closest = moment;
    }
    const hit = this.state.step(c.next.id, moment.rule);
    if (hit && !c.next.signal) this.#fire(c, moment, m).catch((e) => diag.log('warn', `signal: ${e.message}`));
  }

  /**
   * A new M5 candle: what the rule said about it during the candle before (plan), and its
   * own decision about the next one (already signalled after a reload or by another tab).
   */
  #candle(m, plan) {
    const target = targetOf(m.openTime);
    const c = {
      openTime: m.openTime, open: m.open, sigma: m.sigma ?? null, atr: m.atr ?? null,
      lastGrid: -1, liveMs: 0, liveAt: null, firstLiveAt: null, seenLive: false, last: null, snap: null, high: -Infinity, low: Infinity, plan,
      next: { id: target, moments: {}, closest: null, signal: null, decided: false, streak: null },
    };
    const known = this.state.target === target && this.state.fired?.id === target ? this.state.fired : null;
    if (known) {
      c.next.signal = known;
      this.#follow(known);
    }
    return c;
  }

  /** Follows the target candle of a signal from its open (its first trade). */
  #follow(rec) {
    this.#path(rec.id).signal ??= { price: null, dir: rec.direction, fav: 0, adv: 0, broken: false };
  }

  /** The trade path of the M5 candle opening at k: its last price, extremes and signal. */
  #path(k) {
    let p = this.paths.get(k);
    if (!p) { p = { last: null, closeExact: false, signal: null, high: -Infinity, low: Infinity }; this.paths.set(k, p); }
    return p;
  }

  /**
   * Sets the timer for the next grid second of the window (of this candle, or the next
   * candle's first), so the look happens at its second and not up to a drawing later.
   */
  #nextLook(openTime, t) {
    if (!this.setTimer) return;
    const { gridSec, window } = this.rule;
    const sec = (t - openTime) / 1000;
    const g = Math.max(window.fromSec, (Math.floor(sec / gridSec) + 1) * gridSec);
    const due = (g <= window.toSec ? openTime + g * 1000 : openTime + M5_MS + window.fromSec * 1000) + LOOK_TIMER_MS;
    if (this.lookDue != null && this.lookDue > t && this.lookDue <= due) return; // an earlier one is set: it sets the next
    this.lookDue = due;
    this.setTimer(() => { if (this.lookDue === due) this.lookDue = null; this.tick(); }, Math.max(0, due - t));
  }

  #moment(m, t, off, streak = null) {
    const target = targetOf(m.openTime);
    let agreement = null;
    try { agreement = this.agree(m.view); } catch (e) { diag.log('warn', `agreement: ${e.message}`); }
    const rule = evaluateSignal({
      off, live: !!m.live, count: this.hour.count(target), leadSec: Math.round((target - t) / 1000), agreement,
      moveSigma: moveSigmaOf(m), consistency: m.snap?.volatility?.consistency ?? null, streak,
    }, this.rule);
    return { t, off, target, price: m.price, open: m.open, sigma: m.sigma, m5: m.m5, m15: m.m15, m1: m.m1, snap: m.snap, atr: m.atr, sr: m.sr, level: m.level, rule };
  }

  async #fire(c, moment, m) {
    const next = c.next;
    next.signal = { pending: true };
    // a gap is a second really missing from the candle's bars; a moment the data was not live
    // (a late trade message, the new candle's sync, the page standing still) is counted apart
    const missing = m.missingSeconds ?? 0;
    const rec = signalRecord(next.id, moment, {
      live: !!m.live, ranIn: this.ranIn(), dataGap: missing > 0, missingSeconds: missing,
      notLiveSec: notLiveSec(c, moment.t), tab: this.tab,
    });
    this.hour.add(next.id);
    const added = await this.store.addSignal(rec);
    const kept = added ? rec : (await this.store.getSignal(rec.id)) ?? rec;
    next.signal = kept;
    this.#follow(kept);
    this.lastSignal = kept;
    this.onChange();
    // the sound here first, and noted in the record (the tab that wrote it notes even a sound it
    // could not play), before the other tabs hear of it: one of them may play it, and that wins
    const sound = await this.#sound(kept);
    if (sound && (added || sound.played)) await this.#noteSound(kept.id, sound);
    if (added) this.channel?.postMessage?.({ type: 'signal', rec: kept });
  }

  /**
   * The sound of a signal: once over every tab and the floating window, only while it is new.
   * Returns what happened here, for the record (tech.sound): { played, muted (turned off on
   * the dashboard), locked (no tap has unlocked the sound yet, or the browser stopped it),
   * where (ranIn) }, or null when it is not this tab's to tell (too old, or another tab
   * already took it).
   */
  async #sound(rec) {
    const c = this.chime;
    const where = this.ranIn();
    if (c?.muted) return { played: false, muted: true, locked: false, where };
    if (!c?.ready) return { played: false, muted: false, locked: true, where };
    if (this.now() - Date.parse(rec.signalAtUtc) > SOUND_MAX_AGE_MS) return null;
    if (!(await this.store.claim(`sound:${rec.id}`))) return null;
    const played = !!c.play(rec.direction);
    return { played, muted: false, locked: !played, where };
  }

  /** Notes the sound in the signal's record; a sound that played is never written over. */
  async #noteSound(id, s) {
    try {
      const rec = await this.store.getSignal(id);
      if (!rec || (rec.tech?.sound?.played === true && !s.played)) return;
      const out = structuredClone(rec);
      out.tech ??= {};
      out.tech.sound = { played: s.played, muted: s.muted, locked: s.locked, where: s.where };
      await this.store.putSignal(out);
    } catch (e) { diag.log('warn', `sound note: ${e.message}`); }
  }

  /** A message from another tab. */
  #heard(msg) {
    if (msg?.type === 'signal' && msg.rec) {
      const rec = msg.rec;
      this.state.markFired(rec.id, rec);
      this.hour.add(rec.id);
      if (this.cur?.next.id === rec.id && (!this.cur.next.signal || this.cur.next.signal.pending)) this.cur.next.signal = rec;
      this.#follow(rec);
      if (!this.lastSignal || rec.id >= this.lastSignal.id) this.lastSignal = rec;
      this.onChange();
      this.#sound(rec).then((s) => (s?.played ? this.#noteSound(rec.id, s) : null)).catch(() => {});
    } else if (msg?.type === 'records') {
      if (msg.reset) { this.lastSignal = null; this.hour = new HourCount(); this.#restartUptime(this.now()); }
      this.onChange(true);
    }
  }

  /** The candle closed: the result of its signal, or its own record without a signal. */
  async #close(c) {
    const p = this.paths.get(c.openTime);
    const close = p?.closeExact ? p.last : null;
    const own = await this.store.getSignal(c.openTime);
    if (own) {
      if (own.result?.source) return; // another tab already wrote the result
      if (close == null || !finite(c.open)) { this.pendingFill = true; await this.fillLater(); return; }
      const path = p?.signal && !p.signal.broken && p.signal.price != null ? p.signal : null;
      const done = finishSignal(own, { open: c.open, close, source: 'live', favorable: path?.fav ?? null, adverse: path?.adv ?? null, atClose: c.last });
      await this.store.putSignal(done);
      if (this.lastSignal?.id === done.id) this.lastSignal = done;
      this.#told();
      return;
    }
    if (!c.seenLive) return;
    // decided before the last Reset (its decision candle opened before it): not a record of the new period
    const reset = await this.store.meta('lastReset');
    if (finite(reset) && c.openTime - M5_MS < reset) return;
    // no signal for it in any tab: the candle's own small record (once, whichever tab is first)
    const hi = Math.max(c.high, p?.high ?? -Infinity), lo = Math.min(c.low, p?.low ?? Infinity);
    const seen = Object.values(c.plan?.moments ?? {});
    const rec = candleRecord({
      openTime: c.openTime,
      ohlc: close != null && finite(c.open) ? { open: c.open, high: finite(hi) ? Math.max(hi, close) : null, low: finite(lo) ? Math.min(lo, close) : null, close } : null,
      sigma: c.sigma ?? seen[0]?.sigma ?? null,
      atr: c.atr ?? seen[0]?.atr ?? null,
      snap: c.snap, regime: seen[seen.length - 1]?.m5?.regime ?? null,
      moments: c.plan?.moments ?? {},
      closest: c.plan?.closest ?? null,
      decided: !!c.plan?.decided,
      coveragePct: Math.min(100, (c.liveMs / M5_MS) * 100),
      live: c.seenLive,
      source: close != null ? 'live' : null,
    });
    if (await this.store.getSignal(c.openTime)) return; // a signal arrived meanwhile
    if (await this.store.addCandle(rec)) this.#told();
    if (close == null) { this.pendingFill = true; await this.fillLater(); }
  }

  /**
   * Results the app could not see (it was closed, or the trades were not continuous at the
   * close): one light request for the 5m klines from the oldest open record on, then each
   * record gets its open and close ("filledLater"); what cannot be measured afterwards (the
   * best and worst move, the values at the close) stays null. A candle not over yet waits;
   * while any is left it is asked again at most every FILL_RETRY_MS (tick). A record inside
   * the answer's span without a bar of its own is not asked for again this session.
   * Returns { filled, left }.
   */
  async fillLater() {
    if (this.filling) return this.filling;
    if (!this.rest) return { filled: 0, left: 0 };
    this.lastFill = this.now();
    this.filling = (async () => {
      const t = this.now();
      const open = (r) => !r.result?.source && !this.unfillable.has(r.id);
      const ended = (r) => r.id + M5_MS <= t - 2000;
      const sig = (await this.store.signals()).filter(open), can = (await this.store.candles()).filter(open);
      const due = [...sig, ...can].filter(ended);
      if (!due.length) {
        this.pendingFill = sig.length + can.length > 0;
        return { filled: 0, left: sig.length + can.length };
      }
      const from = Math.min(...due.map((r) => r.id));
      let bars;
      try { bars = await this.rest.klines('5m', { startTime: from, limit: 1000 }); } catch (e) {
        diag.log('warn', `fill later: ${e.message}`);
        this.pendingFill = true;
        return { filled: 0, left: sig.length + can.length };
      }
      const byT = new Map(bars.filter((b) => b.t + M5_MS <= t).map((b) => [b.t, b]));
      const last = bars.length ? bars[bars.length - 1].t : -Infinity;
      let n = 0;
      for (const r of due) {
        const b = byT.get(r.id);
        // no bar for it in a whole answer (not cut at the limit): the exchange has none
        if (!b) { if (r.id <= last || bars.length < 1000) this.unfillable.add(r.id); continue; }
        if (sig.includes(r)) {
          const now = await this.store.getSignal(r.id);
          if (!now || now.result?.source) continue;
          await this.store.putSignal(finishSignal(now, { open: b.o, close: b.c, source: 'filledLater', favorable: null, adverse: null, atClose: null }));
          if (this.lastSignal?.id === r.id) this.lastSignal = await this.store.getSignal(r.id);
        } else await this.store.putCandle(fillCandle(r, b));
        n++;
      }
      if (n) this.#told();
      const left = sig.length + can.length - n - due.filter((r) => this.unfillable.has(r.id)).length;
      this.pendingFill = left > 0;
      return { filled: n, left };
    })().finally(() => { this.filling = null; });
    return this.filling;
  }

  #told() {
    this.channel?.postMessage?.({ type: 'records' });
    this.onChange(true);
  }

  /**
   * Reset (src/ui/signalPanel.js): the records are gone; the other tabs are told. The uptime
   * log goes on from the Reset's moment, in the state it was in (no gap, nothing from before).
   */
  async reset() {
    const t = this.now();
    this.#restartUptime(t);
    await this.store.reset(t);
    this.lastSignal = null;
    this.hour = new HourCount();
    this.lastWrite = -Infinity; // the new part is written again at the next look (the Reset cleared it)
    this.channel?.postMessage?.({ type: 'records', reset: true });
    this.onChange(true);
  }

  /** The uptime part of this tab starts again at t (a Reset): the time before it is not kept. */
  #restartUptime(t) {
    const seg = this.uptimeSeg;
    this.uptimeSeg = seg ? { key: `${this.tab}:${t}`, tab: this.tab, start: t, end: t, state: seg.state } : null;
    this.lastWrite = -Infinity;
  }

  /** Writes this tab's uptime segment now (the page is being hidden or closed). */
  flush() {
    if (!this.uptimeSeg) return;
    this.uptimeSeg.end = this.now();
    this.lastWrite = this.uptimeSeg.end;
    this.store.putUptime({ ...this.uptimeSeg }).catch((e) => diag.log('warn', `uptime: ${e.message}`));
  }

  /**
   * The uptime log: one segment per state of this tab ({ key: tab:start, tab, start, end,
   * state }); a gap of the page's own clock longer than PAUSE_GAP_MS is a "paused" segment.
   */
  #uptime(t, state) {
    const last = this.lastBeat;
    this.lastBeat = t;
    let seg = this.uptimeSeg;
    const write = (s) => this.store.putUptime({ ...s }).catch((e) => diag.log('warn', `uptime: ${e.message}`));
    if (seg && last != null && t - last > PAUSE_GAP_MS) {
      seg.end = last; write(seg);
      write({ key: `${this.tab}:${last}`, tab: this.tab, start: last, end: t, state: 'paused' });
      seg = null;
    }
    if (seg && seg.state !== state) { seg.end = t; write(seg); seg = null; }
    if (!seg) {
      seg = { key: `${this.tab}:${t}`, tab: this.tab, start: t, end: t, state };
      this.lastWrite = -Infinity;
    }
    seg.end = t;
    this.uptimeSeg = seg;
    if (t - this.lastWrite >= UPTIME_WRITE_MS) { this.lastWrite = t; write(seg); }
  }

  /**
   * What the dashboard and the floating window show: the newest signal from the moment it
   * sounded until RESULT_MS after its target candle closed: its direction, its target candle
   * ("14:40"), the seconds until that candle opens (`startsInSec`, while it has not), the
   * seconds since it sounded, whether the target runs, and its result once it closed.
   * null: no recent signal (then waiting() tells how near the next one is).
   */
  shown(t = this.now()) {
    const s = this.lastSignal;
    if (!s || t - s.id >= SHOW_MS) return null;
    const at = Date.parse(s.signalAtUtc);
    return {
      id: s.id, direction: s.direction, candle: candleLabel(s.id), second: s.second,
      ageSec: Math.max(0, Math.floor((t - at) / 1000)),
      startsInSec: t < s.id ? Math.ceil((s.id - t) / 1000) : null,
      ahead: t < s.id,
      running: t >= s.id && t < s.id + M5_MS,
      strength: s.strength ?? null,
      outcome: s.result?.outcome ?? null, won: s.result?.won ?? null,
    };
  }

  /**
   * While no signal is shown: how near the rule is to a signal for the next candle, for the
   * floating window and the dashboard. { waiting: true, target, candle ("14:40"), lean ('Up' /
   * 'Down' / null: the trend, or without one the side with more weight), pct (0 … 99: the
   * share of the rule's LAYERS passed; 100 = all, which fires), layersLeft, capped (the hour
   * already had its maximum), skipped (the last look passed without a signal for it),
   * inWindow, off (the components not on that side, cautions included) }. null without a look.
   */
  waiting(t = this.now()) {
    const p = this.progress;
    if (!p || t - p.at > 5_000 || !p.rule) return null;
    const r = p.rule;
    const pct = r.progress == null ? null : Math.min(99, Math.floor(r.progress * 100));
    return {
      waiting: true, target: p.target, candle: candleLabel(p.target), lean: r.side, pct,
      capped: !!r.capped, skipped: r.off > this.rule.window.toSec,
      inWindow: r.off >= this.rule.window.fromSec && r.off <= this.rule.window.toSec,
      layersLeft: r.progress == null ? null : LAYERS.length - Math.round(r.progress * LAYERS.length),
      off: offCount(r),
    };
  }
}
