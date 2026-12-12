import { SIGNAL } from '../config.js';

/**
 * The M5 signal, rule 3: during the running M5 candle it tells how the NEXT M5 candle will
 * close (README "M5 সিগনাল"; the numbers in SIGNAL, src/config.js). Trend following, and only
 * when every directional component of the app points the same way (src/engine/agreement.js
 * lists them and reads each one). Pure: no clock, no storage, no sound. The runtime
 * (src/signal/signalFeed.js) calls evaluateSignal() at every SIGNAL.gridSec second of the
 * running candle and keeps the first firing for each next candle; tools/research-agree.mjs
 * runs the same agreement on the 1-second replay.
 *
 * The decision candle is the running one (`off`: its seconds covered); the target is the
 * candle that opens when it closes.
 */

export const M5_SEC = 300;
export const M5_MS = 300_000;
export const HOUR_MS = 3_600_000;
/** Target candles in one clock hour. */
export const SLOTS = HOUR_MS / M5_MS;

const finite = (x) => typeof x === 'number' && Number.isFinite(x);

/** σ: RMS of the 1-minute log returns (close to close) of the bars, or null (fewer than 20 returns). */
export function sigmaOf(bars) {
  const r = [];
  for (let i = 1; i < (bars?.length ?? 0); i++) {
    const a = bars[i - 1].c, b = bars[i].c;
    if (finite(a) && finite(b) && a > 0 && b > 0) r.push(Math.log(b / a));
  }
  if (r.length < 20) return null;
  return Math.sqrt(r.reduce((s, x) => s + x * x, 0) / r.length);
}

/** The target candle (open, ms) of a decision candle opening at `openTime`. */
export const targetOf = (openTime) => openTime + M5_MS;
/** The clock hour (UTC, ms) a target candle belongs to, and its place in it (0 … 11). */
export const hourOf = (target) => Math.floor(target / HOUR_MS) * HOUR_MS;
export const slotOf = (target) => Math.round((target - hourOf(target)) / M5_MS);

/**
 * The rule at one moment of the decision candle. x:
 *   off        seconds of the running candle covered
 *   live       the data is Live (false: no signal)
 *   leadSec    optional: the whole seconds really left before the next candle opens (the page
 *              passes it; a replay looks exactly on time and leaves it out)
 *   count      signals already given for earlier target candles of the target's clock hour
 *   agreement  agreementOf() of this moment (src/engine/agreement.js)
 * Returns everything a record needs: the side every component points to (or the side with
 * more weight), the agreement, its strength, how near a signal is (progress 0 … 1: the
 * weighted share on that side), each condition with its value, threshold and margin
 * (value − threshold, ≥ 0 = passed), and `fire`.
 */
export function evaluateSignal(x, cfg = SIGNAL) {
  const off = x.off;
  const a = x.agreement ?? null;
  const count = finite(x.count) ? x.count : 0;
  const capped = count >= cfg.maxPerHour;
  const onGrid = finite(off) && off % cfg.gridSec === 0;
  const cond = (name, value, thr, pass) => ({ name, value, threshold: thr, margin: finite(value) && finite(thr) ? value - thr : null, ok: !!pass });
  const notOn = a ? a.against.length + a.balanced.length + a.missing.length : null;
  const conditions = [
    cond('live', x.live === false ? 0 : 1, 1, x.live !== false),
    cond('fromSec', off, cfg.window.fromSec, finite(off) && off >= cfg.window.fromSec),
    cond('toSec', finite(off) ? -off : null, -cfg.window.toSec, finite(off) && off <= cfg.window.toSec),
    cond('grid', finite(off) ? off % cfg.gridSec : null, 0, onGrid),
    // a look that came late (the page stood still) leaves too little time to trade: no signal
    cond('lead', finite(x.leadSec) ? x.leadSec : null, cfg.minLeadSec ?? null, !finite(x.leadSec) || !finite(cfg.minLeadSec) || x.leadSec >= cfg.minLeadSec),
    cond('cap', 0 - count, -(cfg.maxPerHour - 1), !capped),
    // every component on one side: the count of the others (against, Balanced, N/A) must be 0
    cond('allAgree', finite(notOn) ? 0 - notOn : null, 0, Boolean(a?.side) && notOn === 0),
    // and no caution on any meter
    cond('cautions', a ? 0 - a.gatesOn.length : null, 0, Boolean(a) && a.gatesOn.length === 0),
  ];
  return {
    ruleVersion: cfg.ruleVersion, off,
    side: a?.side ?? null,
    pct: a?.pct ?? null,
    strength: a?.strength ?? null,
    progress: a && finite(a.pct) ? a.pct / 100 : null,
    agreement: a,
    count, capped, lastLook: finite(off) && off >= cfg.window.toSec,
    conditions, fire: conditions.every((c) => c.ok),
  };
}

/**
 * At most one signal for each target candle: step() with each moment's evaluateSignal()
 * result; it returns the result only the first time the target fires, else null.
 */
export class SignalState {
  constructor() { this.target = null; this.fired = null; }

  /** target: the target candle's open (ms). */
  step(target, result) {
    if (target !== this.target) { this.target = target; this.fired = null; }
    if (this.fired || !result?.fire) return null;
    this.fired = result;
    return result;
  }

  /** Another tab (or a reload) already signalled this target. */
  markFired(target, result = true) {
    if (target !== this.target) this.target = target;
    this.fired = result;
  }
}

/**
 * The signals of each clock hour (UTC, of the target candle), for the hour's maximum:
 * add(target) for each signal; count(target) = the signals for earlier targets of its hour.
 */
export class HourCount {
  constructor() { this.signals = new Set(); }

  add(target) { this.signals.add(target); this.#trim(target); }

  count(target) {
    const h = hourOf(target);
    let n = 0;
    for (const t of this.signals) if (t >= h && t < target) n++;
    return n;
  }

  #trim(target) {
    const keep = hourOf(target) - HOUR_MS;
    for (const t of this.signals) if (t < keep) this.signals.delete(t);
  }
}
