import { SIGNAL } from '../config.js';
import { FAMILIES } from './agreement.js';

/**
 * The M5 signal, rule 4: during the running M5 candle it tells how the NEXT M5 candle will
 * close (README "M5 সিগনাল"; the numbers in SIGNAL, src/config.js). Trend following, top
 * down, in layers; every layer must pass at the same second, and keep passing for
 * SIGNAL.holdSec seconds in a row:
 *   trend     the direction: the E and I structure (latest CHoCH / BOS) of every timeframe
 *             of SIGNAL.trend.tfs (M15 and M5) point the same way
 *   timing    the small timeframe's internal structure (M1 I) points that way too: its
 *             pull-back against the trend has ended
 *   families  no family of cards (agreement.js FAMILIES: each family votes once, so cards
 *             that measure the same thing are not counted many times) is against it on
 *             SIGNAL.families.tfs; Balanced, no event and N/A are no evidence, not against
 *   recent    the last seconds (agreement.js RECENT on M5) lean that way
 *   stretch   the running candle has not already run too far that way (its move from the
 *             open in σ of the minutes before, as the records' running.moveSigma)
 *   quality   the M5 path is efficient, not choppy (consistency, %)
 *   cautions  no caution (WAIT, TURN?, CONFLICT, VOL↑, EARLY) on SIGNAL.cautions.tfs
 *   hold      all of the above held for SIGNAL.holdSec seconds in a row of the window
 * Pure: no clock, no storage, no sound. The runtime (src/signal/signalFeed.js) calls
 * evaluateSignal() at every SIGNAL.gridSec second of the running candle and keeps the first
 * firing for each next candle; tools/research-trend.mjs runs the same function on the replay.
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

/** The layers of the market (every condition but the clock, the data and the hour's maximum), in order. */
export const LAYERS = Object.freeze(['trend', 'timing', 'families', 'recent', 'stretch', 'quality', 'cautions', 'hold']);

/** The trend: +1 / −1 when the E and I structure of every timeframe of `tfs` point that way, else 0. */
export function trendOf(a, tfs) {
  const dirs = tfs.flatMap((tf) => [a?.ei?.[tf]?.E ?? null, a?.ei?.[tf]?.I ?? null]);
  return dirs.length && dirs.every((d) => d === dirs[0]) && (dirs[0] === 1 || dirs[0] === -1) ? dirs[0] : 0;
}

/** The families against `dir` on the timeframes `tfs`: ['M5 flow', …]. */
export function familiesAgainst(a, dir, tfs) {
  const out = [];
  for (const tf of tfs) for (const f of FAMILIES) if (dir && a?.families?.[tf]?.[f]?.vote === -dir) out.push(`${tf} ${f}`);
  return out;
}

/**
 * The rule at one moment of the decision candle. x:
 *   off          seconds of the running candle covered
 *   live         the data is Live (false: no signal)
 *   leadSec      optional: the whole seconds really left before the next candle opens (the page
 *                passes it; a replay looks exactly on time and leaves it out)
 *   count        signals already given for earlier target candles of the target's clock hour
 *   agreement    agreementOf() of this moment (src/engine/agreement.js)
 *   moveSigma    the running candle's move from its open, ln(price / open) / (σ·√5), σ = the
 *                rms 1-minute return of the hour before it (records: running.moveSigma)
 *   consistency  the M5 snapshot's path efficiency, % (volatility.consistency)
 *   streak       the run of passing seconds before this one: { side, sec, off } (the last
 *                evaluateSignal()'s `streak`), or null
 * Returns everything a record needs: the side (the trend; without one, the side with more
 * weight), the agreement, its strength, how near a signal is (progress 0 … 1: the share of
 * the LAYERS passed), each condition with its value, threshold and margin (value − threshold,
 * ≥ 0 = passed), `streak` for the next second, and `fire`.
 */
export function evaluateSignal(x, cfg = SIGNAL) {
  const off = x.off;
  const a = x.agreement ?? null;
  const count = finite(x.count) ? x.count : 0;
  const capped = count >= cfg.maxPerHour;
  const onGrid = finite(off) && off % cfg.gridSec === 0;
  const inWindow = finite(off) && off >= cfg.window.fromSec && off <= cfg.window.toSec;
  const cond = (name, value, thr, pass) => ({ name, value, threshold: thr, margin: finite(value) && finite(thr) ? value - thr : null, ok: !!pass });
  const tfs = cfg.trend.tfs;
  const dir = trendOf(a, tfs);
  // how many of the E/I structures point the way most of them do (all = a trend)
  const eiDirs = a ? tfs.flatMap((tf) => [a.ei?.[tf]?.E, a.ei?.[tf]?.I]) : [];
  const onTrend = a ? Math.max(eiDirs.filter((d) => d === 1).length, eiDirs.filter((d) => d === -1).length) : null;
  const timing = dir && a ? (a.ei?.[cfg.trend.timingTf]?.I ?? 0) * dir : null;
  const against = a ? familiesAgainst(a, dir, cfg.families.tfs) : null;
  const recent = dir && a ? (a.recent?.[cfg.recent.tf]?.net ?? 0) * dir : null;
  const stretch = dir && finite(x.moveSigma) ? x.moveSigma * dir : null;
  const cautions = a ? cfg.cautions.tfs.flatMap((tf) => a.cautions?.[tf] ?? []) : null;
  const market = [
    cond('trend', onTrend, 2 * tfs.length, dir !== 0),
    cond('timing', timing, 1, timing === 1),
    cond('families', against ? 0 - against.length : null, 0, Boolean(dir) && against?.length === 0),
    cond('recent', recent, cfg.recent.minNet, finite(recent) && recent >= cfg.recent.minNet),
    cond('stretch', finite(stretch) ? 0 - stretch : null, 0 - cfg.stretch.maxSigma, finite(stretch) && stretch <= cfg.stretch.maxSigma),
    cond('quality', finite(x.consistency) ? x.consistency : null, cfg.quality.minConsistency, finite(x.consistency) && x.consistency >= cfg.quality.minConsistency),
    cond('cautions', cautions ? 0 - cautions.length : null, 0, Boolean(a) && cautions.length === 0),
  ];
  const ready = inWindow && market.every((c) => c.ok);
  const side = dir === 1 ? 'Up' : dir === -1 ? 'Down' : a?.side ?? null;
  const prev = x.streak ?? null;
  const held = ready ? (prev && prev.side === side && prev.off === off - cfg.gridSec ? prev.sec + 1 : 1) : 0;
  const conditions = [
    cond('live', x.live === false ? 0 : 1, 1, x.live !== false),
    cond('fromSec', off, cfg.window.fromSec, finite(off) && off >= cfg.window.fromSec),
    cond('toSec', finite(off) ? 0 - off : null, 0 - cfg.window.toSec, finite(off) && off <= cfg.window.toSec),
    cond('grid', finite(off) ? off % cfg.gridSec : null, 0, onGrid),
    // a look that came late (the page stood still) leaves too little time to trade: no signal
    cond('lead', finite(x.leadSec) ? x.leadSec : null, cfg.minLeadSec ?? null, !finite(x.leadSec) || !finite(cfg.minLeadSec) || x.leadSec >= cfg.minLeadSec),
    cond('cap', 0 - count, 0 - (cfg.maxPerHour - 1), !capped),
    ...market,
    cond('hold', held, cfg.holdSec, held >= cfg.holdSec),
  ];
  const passed = LAYERS.filter((n) => conditions.find((c) => c.name === n)?.ok).length;
  return {
    ruleVersion: cfg.ruleVersion, off,
    side,
    trend: dir,
    pct: a?.pct ?? null,
    strength: a?.strength ?? null,
    progress: passed / LAYERS.length,
    familiesAgainst: against ?? [],
    agreement: a,
    count, capped, lastLook: finite(off) && off >= cfg.window.toSec,
    streak: ready ? { side, sec: held, off } : null,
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
