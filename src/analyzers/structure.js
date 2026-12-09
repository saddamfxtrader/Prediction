import { safeDiv } from '../core/utils.js';

/*
 * Two levels of market structure in the Smart Money Concepts (SMC) sense, shown in the phone's
 * floating window (rows E and I). Both are read from the timeframe's OWN finished candles (the
 * candles of its chart: 15m for M15, 1h for H1, 4h for H4, 8h for H8), as the chart shows them,
 * on two swing sizes. SHOWN ONLY: neither changes a card, the section bias or the Master Meter
 * (those keep the counts of StructureAnalyzer below: bosUp, chochUp …, from its own zig-zag
 * inside the candle).
 *
 *  Internal (I)   the small swings: fractal swing highs / lows of INTERNAL_PIVOT candles on
 *                 each side (a 5-candle fractal: a high above the 2 candles before and after it).
 *  External (E)   the large swings: fractals of EXTERNAL_PIVOT candles on each side (a 21-candle
 *                 fractal), the swings the internal ones move inside.
 *
 * A candle CLOSE beyond the latest swing high / low breaks it, once (a wick beyond it that closes
 * back inside is a sweep: the swing stays). A swing is known once its candles on the right have
 * closed. Only finished candles count, so a new swing or break shows when the candle that makes
 * it closes (the next candle's context), as on the chart, and never changes inside a candle.
 *
 * Every break is labelled as SMC does: a break AGAINST the trend of the previous break is a
 * CHoCH (Change of Character: the trend turns), a break WITH it, or the very first one, is a
 * BOS (Break of Structure: the trend goes on). So each break is either a BOS or a CHoCH, and
 * the window shows the direction of the latest of each (+1 bullish, −1 bearish, 0 none yet).
 */

/** Candles on each side of an internal swing (a 5-candle fractal, as in swingLevels()). */
export const INTERNAL_PIVOT = 2;
/** Candles on each side of an external swing (a 21-candle fractal). */
export const EXTERNAL_PIVOT = 10;

/** Labels one structure break (dir +1 up, −1 down) as SMC does and updates `state` in place. */
export function structureBreak(state, dir) {
  if (state.trend === -dir) state.choch = dir; else state.bos = dir;
  state.trend = dir;
  return state;
}

const finiteBar = (b) => Number.isFinite(b?.h) && Number.isFinite(b?.l) && Number.isFinite(b?.c);

/**
 * Adds one FINISHED candle ({ t, h, l, c }) to a fractal structure state (in place): the candle
 * `strength` back becomes a swing high / low when it is a fractal, then this candle's close may
 * break the latest swing (once). `st.recent` keeps the last 2·strength + 1 candles.
 */
export function addFractalCandle(st, bar, strength) {
  if (!finiteBar(bar)) return st;
  const k = Math.max(1, Math.round(strength));
  const r = st.recent;
  r.push({ t: bar.t, h: bar.h, l: bar.l, c: bar.c });
  if (r.length > 2 * k + 1) r.shift();
  if (r.length === 2 * k + 1) {
    const b = r[k];
    let high = true, low = true;
    for (let d = 1; d <= k; d++) {
      if (!(b.h > r[k - d].h && b.h >= r[k + d].h)) high = false;
      if (!(b.l < r[k - d].l && b.l <= r[k + d].l)) low = false;
    }
    if (high) st.high = { price: b.h, t: b.t, broken: false };
    if (low) st.low = { price: b.l, t: b.t, broken: false };
  }
  const close = bar.c;
  if (st.high && !st.high.broken && close > st.high.price) { st.high.broken = true; structureBreak(st, 1); }
  if (st.low && !st.low.broken && close < st.low.price) { st.low.broken = true; structureBreak(st, -1); }
  return st;
}

/**
 * Fractal structure of finished candles ({ t, h, l, c }, oldest first): the latest swing high
 * and low ({ price, t, broken }), the SMC labels of the breaks so far ({ trend, bos, choch }:
 * +1 / −1, 0 = none yet) and the last candles (`recent`). A swing at candle j is known once
 * `strength` candles closed after it; a later close beyond it breaks it (once).
 */
export function fractalStructure(candles, { strength = INTERNAL_PIVOT } = {}) {
  const st = { high: null, low: null, trend: 0, bos: 0, choch: 0, recent: [] };
  for (const b of candles ?? []) addFractalCandle(st, b, strength);
  return st;
}

/** What the floating window shows of a structure state: { trend, bos, choch, high, low }, or null. */
const shownStructure = (x) => (x ? {
  trend: x.trend, bos: x.bos, choch: x.choch, high: x.high?.price ?? null, low: x.low?.price ?? null,
} : null);

/**
 * Market structure of this candle on two scales, all O(1) per bar:
 *  swings  : zig-zag on 1s closes; a leg ends after a counter-move of `rejectDist`
 *            (20% ATR, min $5), which confirms a swing high or low (pivot).
 *            HH/LH and HL/LL compare a pivot with the previous pivot of the same kind,
 *            with `touchTol` as the "equal" zone. BOS = a close beyond the last swing
 *            high/low (by `crossTol`) that HOLDS there for `hold` seconds (the mid window,
 *            1 minute on H1); back inside the swing before that = a failed BOS, which the
 *            meter counts for the other side (a sweep, not a break). CHoCH = a held BOS
 *            against the previous held BOS.
 *  delta divergence at swings: the candle's cumulative taker delta (CVD) is noted at every
 *            swing point. A lower swing low with a HIGHER CVD than at the previous swing low =
 *            selling is tiring (bullish); a higher swing high with a lower CVD = bearish.
 *  minutes : completed 1-minute blocks of this candle (open of the first bar, close of
 *            the last), compared with the previous completed minute.
 *  SMC     : the internal and external structure of the timeframe's finished candles (see
 *            the top of the file; from the context, fixed inside the candle), labelled BOS or
 *            CHoCH as SMC does. Shown only.
 * options.internal / options.external: fractalStructure() of this timeframe's finished candles
 *   with INTERNAL_PIVOT / EXTERNAL_PIVOT candles on each side (context), or null.
 */
export class StructureAnalyzer {
  constructor(openTime, open, { rejectDist, touchTol, crossTol }, { hold = 60, internal = null, external = null } = {}) {
    this.openTime = openTime;
    this.rev = rejectDist; this.eq = touchTol; this.tol = crossTol;
    this.holdMs = hold * 1000;
    this.bars = 0; this.lastT = openTime;
    this.cvd = 0;
    this.leg = { dir: 0, start: open, startT: openTime, extreme: open, extremeT: openTime, extremeCvd: 0 };
    this.lastHigh = null; this.lastLow = null; this.highBroken = true; this.lowBroken = true;
    this.lastHighCvd = null; this.lastLowCvd = null;
    this.highKind = null; this.lowKind = null; this.pivots = 0;
    this.hh = 0; this.lh = 0; this.hl = 0; this.ll = 0;
    this.bosUp = 0; this.bosDown = 0; this.chochUp = 0; this.chochDown = 0; this.lastBos = 0;
    this.failedBosUp = 0; this.failedBosDown = 0;
    this.pendingUp = null; this.pendingDown = null; // { level, t }: a break waiting to hold
    this.bullDiv = 0; this.bearDiv = 0;
    // SMC, shown only: the structure of the finished candles before this one
    this.smc = { internal: shownStructure(internal), external: shownStructure(external) };
    this.upLegs = { n: 0, sec: 0 }; this.downLegs = { n: 0, sec: 0 };
    this.lastUpSize = null; this.lastDownSize = null;
    this.pull = { n: 0, sum: 0 }; this.bounce = { n: 0, sum: 0 };
    this.minute = null; this.prevMinute = null; this.minutesDone = 0;
    this.rising = 0; this.falling = 0; this.green = 0; this.red = 0;
    this.streak = { side: 0, len: 0 }; this.maxGreen = 0; this.maxRed = 0;
  }

  update(bar) {
    this.bars++;
    this.lastT = bar.t;
    if (bar.v > 0) this.cvd += 2 * bar.bv - bar.v;
    const p = bar.c;
    // break of structure: a close beyond the last confirmed swing, then it must hold
    if (!this.highBroken && p > this.lastHigh + this.tol) {
      this.highBroken = true;
      this.pendingUp = { level: this.lastHigh, t: bar.t };
    }
    if (!this.lowBroken && p < this.lastLow - this.tol) {
      this.lowBroken = true;
      this.pendingDown = { level: this.lastLow, t: bar.t };
    }
    this.#settle(p, bar.t);
    const L = this.leg;
    if (L.dir === 0) {
      if (Math.abs(p - L.start) >= this.rev) Object.assign(L, { dir: Math.sign(p - L.start), extreme: p, extremeT: bar.t, extremeCvd: this.cvd });
    } else if ((p - L.extreme) * L.dir > 0) {
      L.extreme = p; L.extremeT = bar.t; L.extremeCvd = this.cvd;
    } else if ((L.extreme - p) * L.dir >= this.rev) {
      this.#pivot(L);
      this.leg = { dir: -L.dir, start: L.extreme, startT: L.extremeT, extreme: p, extremeT: bar.t, extremeCvd: this.cvd };
    }
    this.#minute(bar);
  }

  /** A pending break held for `hold` seconds = BOS; back inside the swing first = failed BOS. */
  #settle(p, t) {
    const up = this.pendingUp;
    if (up) {
      if (p < up.level) { this.failedBosUp++; this.pendingUp = null; }
      else if (t - up.t >= this.holdMs) {
        this.bosUp++;
        if (this.lastBos < 0) this.chochUp++;
        this.lastBos = 1;
        this.pendingUp = null;
      }
    }
    const down = this.pendingDown;
    if (down) {
      if (p > down.level) { this.failedBosDown++; this.pendingDown = null; }
      else if (t - down.t >= this.holdMs) {
        this.bosDown++;
        if (this.lastBos > 0) this.chochDown++;
        this.lastBos = -1;
        this.pendingDown = null;
      }
    }
  }

  #pivot(L) {
    this.pivots++;
    const size = Math.abs(L.extreme - L.start);
    const sec = (L.extremeT - L.startT) / 1000;
    if (L.dir > 0) {
      this.upLegs.n++; this.upLegs.sec += sec;
      if (this.lastDownSize) { this.bounce.n++; this.bounce.sum += (size / this.lastDownSize) * 100; }
      this.lastUpSize = size;
      const prev = this.lastHigh;
      if (prev != null) {
        if (L.extreme > prev + this.eq) {
          this.hh++; this.highKind = 'HH';
          if (L.extremeCvd < this.lastHighCvd) this.bearDiv++; // higher high on less buying
        } else if (L.extreme < prev - this.eq) { this.lh++; this.highKind = 'LH'; }
        else this.highKind = 'EH';
      }
      this.lastHigh = L.extreme; this.highBroken = false; this.lastHighCvd = L.extremeCvd;
    } else {
      this.downLegs.n++; this.downLegs.sec += sec;
      if (this.lastUpSize) { this.pull.n++; this.pull.sum += (size / this.lastUpSize) * 100; }
      this.lastDownSize = size;
      const prev = this.lastLow;
      if (prev != null) {
        if (L.extreme > prev + this.eq) { this.hl++; this.lowKind = 'HL'; }
        else if (L.extreme < prev - this.eq) {
          this.ll++; this.lowKind = 'LL';
          if (L.extremeCvd > this.lastLowCvd) this.bullDiv++; // lower low on less selling
        } else this.lowKind = 'EL';
      }
      this.lastLow = L.extreme; this.lowBroken = false; this.lastLowCvd = L.extremeCvd;
    }
  }

  #minute(bar) {
    const i = Math.floor((bar.t - this.openTime) / 60_000);
    if (this.minute && this.minute.i !== i) { this.#closeMinute(this.minute); this.minute = null; }
    if (!this.minute) this.minute = { i, o: bar.o, h: bar.h, l: bar.l, c: bar.c };
    const m = this.minute;
    m.h = Math.max(m.h, bar.h); m.l = Math.min(m.l, bar.l); m.c = bar.c;
  }

  #closeMinute(m) {
    this.minutesDone++;
    const p = this.prevMinute;
    if (p) {
      if (m.h > p.h && m.l > p.l) this.rising++;
      else if (m.h < p.h && m.l < p.l) this.falling++;
    }
    this.prevMinute = m;
    const side = m.c > m.o ? 1 : m.c < m.o ? -1 : 0;
    if (side > 0) this.green++; else if (side < 0) this.red++;
    this.streak = !side ? { side: 0, len: 0 }
      : this.streak.side === side ? { side, len: this.streak.len + 1 } : { side, len: 1 };
    if (side > 0) this.maxGreen = Math.max(this.maxGreen, this.streak.len);
    if (side < 0) this.maxRed = Math.max(this.maxRed, this.streak.len);
  }

  snapshot(price) {
    const has = this.bars > 0;
    const seen = (x) => (has ? x : null);
    const minutes = (x) => (this.minutesDone ? x : null);
    let trend = null;
    if (has) {
      if (!this.highKind || !this.lowKind) trend = 'Forming';
      else if (this.highKind === 'HH' && this.lowKind === 'HL') trend = 'Uptrend';
      else if (this.highKind === 'LH' && this.lowKind === 'LL') trend = 'Downtrend';
      else trend = 'Range';
    }
    return {
      higherHighs: seen(this.hh), lowerHighs: seen(this.lh), higherLows: seen(this.hl), lowerLows: seen(this.ll),
      bosUp: seen(this.bosUp), bosDown: seen(this.bosDown), chochUp: seen(this.chochUp), chochDown: seen(this.chochDown),
      failedBosUp: seen(this.failedBosUp), failedBosDown: seen(this.failedBosDown),
      // delta divergence at swings (shown in Order Flow): before the first pair of swings, N/A
      bullDiv: this.pivots >= 3 ? this.bullDiv : null, bearDiv: this.pivots >= 3 ? this.bearDiv : null,
      swingHigh: this.lastHigh, swingLow: this.lastLow,
      trend,
      fromSwingLow: this.lastLow == null ? null : price - this.lastLow,
      toSwingHigh: this.lastHigh == null ? null : this.lastHigh - price,
      avgUpLeg: safeDiv(this.upLegs.sec, this.upLegs.n), avgDownLeg: safeDiv(this.downLegs.sec, this.downLegs.n),
      pullbackDepth: safeDiv(this.pull.sum, this.pull.n), bounceDepth: safeDiv(this.bounce.sum, this.bounce.n),
      // before the first pivot the leg would only repeat "Current vs Open"
      activeLeg: this.pivots ? price - this.leg.start : null,
      activeLegSec: this.pivots ? Math.max(0, (this.lastT - this.leg.startT) / 1000) : null,
      // SMC structure of the finished candles (shown only): direction of the latest BOS and
      // CHoCH, +1 / −1, 0 = none yet; null without finished candles in the context
      internal: this.smc.internal && { ...this.smc.internal },
      external: this.smc.external && { ...this.smc.external },
      risingMinutes: minutes(this.rising), fallingMinutes: minutes(this.falling),
      greenMinutes: minutes(this.green), redMinutes: minutes(this.red),
      maxGreenRun: minutes(this.maxGreen), maxRedRun: minutes(this.maxRed),
    };
  }
}
