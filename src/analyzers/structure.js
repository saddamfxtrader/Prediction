import { safeDiv } from '../core/utils.js';

/*
 * Two levels of MICRO market structure in the Smart Money Concepts (SMC) sense, shown in the
 * phone's floating window (rows E and I). Both are read from very small swings: the swings of
 * the timeframe's micro candles (its calibration interval: H8 30m, H4 15m, H1 5m, M15 1m, the
 * usual lower timeframe of each), not of its own candles. SHOWN ONLY: neither changes a card,
 * the section bias or the Master Meter (those keep the counts of StructureAnalyzer below:
 * bosUp, chochUp …, from its own, larger zig-zag).
 *
 *  Internal (micro)    the tiny swings INSIDE the running candle: a zig-zag of its own
 *                      (MicroSwings) whose legs end after a counter-move of `micro.rejectDist`
 *                      (20% of the micro candles' ATR, about a quarter of the meter's zig-zag).
 *                      Its breaks are held breaks: a 1-second close beyond the last micro swing
 *                      high / low by `micro.crossTol`, held for `micro.hold` seconds (the
 *                      timeframe's short window); back inside first = no break. It starts again
 *                      at every candle.
 *  External (micro)    the swings of the micro candles: fractal swing highs / lows of FINISHED
 *                      micro candles (a high above the EXTERNAL_PIVOT candles on each side, a
 *                      low below them). A micro candle CLOSE beyond the latest swing high / low
 *                      breaks it (a wick beyond that closes back inside is a sweep: the swing
 *                      stays). The day before the candle comes from the context (externalStructure
 *                      of its micro candles); inside the running candle the micro candles are
 *                      built from the 1-second bars, so a new swing or break shows at the close
 *                      of the micro candle that makes it. At the next candle the state is rebuilt
 *                      from the exchange's micro candles, which are the same candles.
 *
 * Every break is labelled as SMC does: a break AGAINST the trend of the previous break is a
 * CHoCH (Change of Character: the trend turns), a break WITH it, or the very first one, is a
 * BOS (Break of Structure: the trend goes on). So each break is either a BOS or a CHoCH, and
 * the window shows the direction of the latest of each (+1 bullish, −1 bearish, 0 none yet).
 */

/** Candles on each side of an external swing (a 5-candle fractal, as in swingLevels()). */
export const EXTERNAL_PIVOT = 2;

/** Labels one structure break (dir +1 up, −1 down) as SMC does and updates `state` in place. */
export function structureBreak(state, dir) {
  if (state.trend === -dir) state.choch = dir; else state.bos = dir;
  state.trend = dir;
  return state;
}

const finiteBar = (b) => Number.isFinite(b?.h) && Number.isFinite(b?.l) && Number.isFinite(b?.c);

/**
 * Adds one FINISHED candle ({ t, h, l, c }) to an external structure state (in place): the
 * candle `strength` back becomes a swing high / low when it is a fractal, then this candle's
 * close may break the latest swing (once). `st.recent` keeps the last 2·strength + 1 candles,
 * so the state can go on with the next candle (live, inside the running candle).
 */
export function addExternalCandle(st, bar, strength = EXTERNAL_PIVOT) {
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
 * External structure of finished candles ({ t, h, l, c }, oldest first; the micro candles in
 * the candle context): the latest swing high and low ({ price, t, broken }), the SMC labels of
 * the breaks so far ({ trend, bos, choch }: +1 / −1, 0 = none yet) and the last candles
 * (`recent`, to go on live). A swing at candle j is known once `strength` candles closed after
 * it; a later close beyond it breaks it (once).
 */
export function externalStructure(candles, { strength = EXTERNAL_PIVOT } = {}) {
  const st = { high: null, low: null, trend: 0, bos: 0, choch: 0, recent: [] };
  for (const b of candles ?? []) addExternalCandle(st, b, strength);
  return st;
}

/** A copy the running candle may change (the context is shared by every rebuild of the candle). */
const copyExternal = (x) => (x ? {
  ...x, high: x.high && { ...x.high }, low: x.low && { ...x.low }, recent: (x.recent ?? []).map((b) => ({ ...b })),
} : null);

/**
 * The internal micro structure: a zig-zag on 1-second closes of its own (legs end after a
 * counter-move of `rejectDist`), and its held breaks labelled as SMC does (structureBreak).
 * Kept apart from StructureAnalyzer's zig-zag, whose swings and counts feed the meter.
 */
export class MicroSwings {
  constructor(open, { rejectDist, crossTol }, holdMs) {
    this.rev = rejectDist; this.tol = crossTol; this.holdMs = holdMs;
    this.leg = { dir: 0, start: open, extreme: open };
    this.high = null; this.low = null; this.highBroken = true; this.lowBroken = true;
    this.up = null; this.down = null; // { level, t }: a break waiting to hold
    this.st = { trend: 0, bos: 0, choch: 0 };
  }

  update(p, t) {
    if (!this.highBroken && p > this.high + this.tol) { this.highBroken = true; this.up = { level: this.high, t }; }
    if (!this.lowBroken && p < this.low - this.tol) { this.lowBroken = true; this.down = { level: this.low, t }; }
    if (this.up) {
      if (p < this.up.level) this.up = null;
      else if (t - this.up.t >= this.holdMs) { structureBreak(this.st, 1); this.up = null; }
    }
    if (this.down) {
      if (p > this.down.level) this.down = null;
      else if (t - this.down.t >= this.holdMs) { structureBreak(this.st, -1); this.down = null; }
    }
    const L = this.leg;
    if (L.dir === 0) {
      if (Math.abs(p - L.start) >= this.rev) Object.assign(L, { dir: Math.sign(p - L.start), extreme: p });
    } else if ((p - L.extreme) * L.dir > 0) {
      L.extreme = p;
    } else if ((L.extreme - p) * L.dir >= this.rev) {
      if (L.dir > 0) { this.high = L.extreme; this.highBroken = false; } else { this.low = L.extreme; this.lowBroken = false; }
      this.leg = { dir: -L.dir, start: L.extreme, extreme: p };
    }
  }

  /** { trend, bos, choch }: +1 / −1, 0 = none yet. */
  state() { return { ...this.st }; }
}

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
 *  SMC     : the micro structure (see the top of the file), internal and external, labelled
 *            BOS or CHoCH as SMC does. Shown only.
 * options.external: externalStructure() of this timeframe's finished micro candles (context), or null.
 * options.micro: the micro scale { rejectDist, crossTol, hold (seconds), blockMs (micro candle
 *   length) }; without it the internal micro zig-zag uses this analyzer's own scale and the
 *   external structure is not carried on inside the candle.
 */
export class StructureAnalyzer {
  constructor(openTime, open, { rejectDist, touchTol, crossTol }, { hold = 60, external = null, micro = null } = {}) {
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
    // SMC, shown only: the internal micro zig-zag and the external structure of the micro candles
    const m = micro ?? {};
    this.int = new MicroSwings(open, { rejectDist: m.rejectDist ?? rejectDist, crossTol: m.crossTol ?? crossTol }, (m.hold ?? hold) * 1000);
    this.ext = copyExternal(external);           // external micro structure, carried on live
    this.blockMs = m.blockMs > 0 ? m.blockMs : null;
    this.block = null;                           // the running micro candle { t, h, l, c, last }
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
    this.int.update(p, bar.t);
    this.#external(bar);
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

  /**
   * The micro candles of the running candle, built from its 1-second bars: one is finished at
   * its last second, or when a bar of a later micro candle arrives (a second without trades),
   * and is then added to the external micro structure (new swing, close beyond a swing).
   */
  #external(bar) {
    if (!this.ext || !this.blockMs) return;
    const start = Math.floor(bar.t / this.blockMs) * this.blockMs;
    if (this.block && this.block.t !== start) this.#closeBlock();
    if (!this.block) this.block = { t: start, h: bar.h, l: bar.l, c: bar.c };
    const b = this.block;
    b.h = Math.max(b.h, bar.h); b.l = Math.min(b.l, bar.l); b.c = bar.c;
    if (bar.t + 1000 >= start + this.blockMs) this.#closeBlock();
  }

  #closeBlock() {
    addExternalCandle(this.ext, this.block);
    this.block = null;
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
      // SMC micro structure (shown only): direction of the latest BOS and CHoCH, +1 / −1,
      // 0 = none yet; external is null without finished micro candles in the context
      internal: this.int.state(),
      external: this.ext ? {
        trend: this.ext.trend, bos: this.ext.bos, choch: this.ext.choch,
        high: this.ext.high?.price ?? null, low: this.ext.low?.price ?? null,
      } : null,
      risingMinutes: minutes(this.rising), fallingMinutes: minutes(this.falling),
      greenMinutes: minutes(this.green), redMinutes: minutes(this.red),
      maxGreenRun: minutes(this.maxGreen), maxRedRun: minutes(this.maxRed),
    };
  }
}
