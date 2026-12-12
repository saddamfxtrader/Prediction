/**
 * Replays the three dashboards (M15, M5, M1) second by second on past Binance 1s klines,
 * with the same code and the same inputs the page uses (no network, no DOM):
 *   - each candle's context from buildContext() on bars built from the 1s klines, as the
 *     engine downloads them (own candles, 1m bars, calibration blocks, range bars; M1's 5 s
 *     blocks and 15 s ranges from the seconds, as the page builds them from the kept seconds),
 *   - the volume baseline (addBaseline), the day's levels (dayLevels) and the larger
 *     timeframes' running opens (H8 / H4 / H1 / M15 / M5) in the candle's levels,
 *   - the Close Estimate from calibration bars of the last 30 days (M15, M5: 1m bars) or 2 days
 *     (M1: 5 s blocks), rebuilt every 6 hours as the page does,
 *   - MeterState per timeframe (the side's hysteresis and TURN? memory).
 * What cannot be replayed: the order book (Liquidity has no reading) and trades inside the
 * running second (the page also reads the live price between bars).
 *
 * Used by tools/measure-m5.mjs (the scoreboard) and tools/research-m5.mjs (the signal research).
 */
import { execFileSync } from 'node:child_process';
import { TIMEFRAMES, TIMEFRAME_ORDER, LEVEL_SOURCES } from '../src/config.js';
import { CandleSession } from '../src/session/candleSession.js';
import { buildContext, addBaseline } from '../src/session/context.js';
import { aggregateBars, dayLevels } from '../src/session/levels.js';
import { buildSamples, samplesBefore } from '../src/engine/probability.js';
import { MeterState } from '../src/engine/meterState.js';

export const DAY = 86_400_000;
const CAL_REFRESH_MS = 6 * 3_600_000;

/** Bars with t < time (sorted by t), the last `keep` of them. */
export function upTo(bars, time, keep) {
  let lo = 0, hi = bars.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (bars[mid].t < time) lo = mid + 1; else hi = mid; }
  return bars.slice(Math.max(0, lo - keep), lo);
}

/** The bar starting exactly at t, or null. */
function barAt(bars, t) {
  let lo = 0, hi = bars.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (bars[mid].t < t) lo = mid + 1; else hi = mid; }
  return bars[lo]?.t === t ? bars[lo] : null;
}

/** One day of Binance 1s klines from a data.binance.vision zip (microsecond or millisecond times). */
export function readDayZip(file) {
  const csv = execFileSync('unzip', ['-p', file], { maxBuffer: 256 << 20 }).toString();
  const out = [];
  for (const line of csv.split('\n')) {
    if (!line || line[0] < '0' || line[0] > '9') continue;
    const f = line.split(',');
    let t = +f[0];
    if (t > 1e14) t = Math.floor(t / 1000);
    out.push({ t, o: +f[1], h: +f[2], l: +f[3], c: +f[4], v: +f[5], bv: +f[9], n: +f[8] });
  }
  return out;
}

const STEPS = { s5: 5_000, s15: 15_000, m1: 60_000, m3: 180_000, m5: 300_000, m15: 900_000, h1: 3_600_000, h4: 14_400_000, h8: 28_800_000 };
const KEY_OF_MS = Object.fromEntries(Object.entries(STEPS).map(([k, v]) => [v, k]));

/**
 * The bar history of the replay: every length the contexts read, built from 1s klines.
 * addDay(bars) appends one day (days in time order, no gaps).
 */
export class History {
  constructor() {
    for (const k of Object.keys(STEPS)) this[k] = [];
  }

  addDay(seconds) {
    for (const [k, step] of Object.entries(STEPS)) {
      const list = this[k];
      for (const b of aggregateBars(seconds, step)) {
        const last = list[list.length - 1];
        if (last && last.t === b.t) { // a bar split over two days (only H8 / H4 never are)
          last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c;
          last.v += b.v; last.bv += b.bv; last.n += b.n;
        } else list.push(b);
      }
    }
  }

  /**
   * Appends bars of `ms` length that are already built (the exchange's klines of the warm-up
   * days, so no 1-second bars are needed there): time order, each after the last one kept.
   */
  addBars(ms, bars) {
    const list = this.of(ms);
    if (!list) throw new Error(`no history of ${ms} ms bars`);
    for (const b of bars) if (!list.length || b.t > list[list.length - 1].t) list.push(b);
  }

  /** Bars of `ms` length (a key of STEPS). */
  of(ms) { return this[KEY_OF_MS[ms]]; }
}

/** The exchange's interval name of each bar length History keeps that is a kline (1 minute and up). */
export const KLINE_OF_MS = Object.freeze({ 60_000: '1m', 180_000: '3m', 300_000: '5m', 900_000: '15m', 3_600_000: '1h', 14_400_000: '4h', 28_800_000: '8h' });

/** The bars the page downloads (or builds from the kept seconds) for a candle of tf opening at openTime. */
export function contextFor(tf, openTime, hist, calBars) {
  const cal = tf.calibration;
  const own = hist.of(tf.ms);
  const candles = upTo(own, openTime, Math.max(tf.contextCandles, tf.structureCandles) + 1);
  const minutes = upTo(hist.m1, openTime, tf.contextMinutes + 1);
  const blocks = upTo(hist.of(cal.blockMs), openTime, Math.min(1000, cal.lookback + 1));
  const ranges = tf.rangeInterval === cal.interval ? blocks : upTo(hist.of(tf.windows.long * 1000), openTime, 49);
  const context = buildContext({ openTime, candles: candles.slice(-tf.contextCandles), structure: candles, minutes, blocks, ranges }, tf);
  if (context.priorDayDelta == null) { // M1: the day's delta from the 1m bars (the page: 5m bars + kept seconds)
    const dayStart = Math.floor(openTime / DAY) * DAY;
    const today = upTo(hist.m1, openTime, 1440).filter((b) => b.t >= dayStart);
    context.priorDayDelta = today.reduce((s, b) => s + (2 * b.bv - b.v), 0);
  }
  addBaseline(context, tf, calBars, openTime);
  const larger = [...Object.values(LEVEL_SOURCES), ...TIMEFRAME_ORDER.map((id) => TIMEFRAMES[id])]
    .filter((x) => x.ms > tf.ms)
    .map((x) => ({ x, bar: barAt(hist.of(x.ms), Math.floor(openTime / x.ms) * x.ms) }))
    .filter(({ bar }) => bar)
    .map(({ x, bar }) => ({ price: bar.o, label: `${x.label} Open`, kind: 'htf' }));
  context.levels = [...context.levels, ...dayLevels(upTo(hist.h1, openTime, 72), upTo(hist.m5, openTime, 600), openTime), ...larger];
  return context;
}

/**
 * The replay. tfs: timeframe ids (default M15, M5, M1). onSample(at): called every `everySec`
 * seconds of every M5 candle (at = { tau, m5, off, price, frames: { id: { session, snap, model } } }),
 * after the meters of all timeframes were updated at tau; the models are MeterState.update()
 * results (null before a timeframe's first candle).
 */
export class Replayer {
  constructor({ tfs = TIMEFRAME_ORDER, everySec = 5, hist = new History(), estimate = true } = {}) {
    this.tfs = tfs.map((id) => TIMEFRAMES[id]);
    this.everyMs = everySec * 1000;
    this.hist = hist;
    this.estimate = estimate;
    this.state = Object.fromEntries(this.tfs.map((tf) => [tf.id, { end: -Infinity, session: null, meter: null, model: null }]));
    this.cal = {}; // calibration per cache key: { at, bars, samples per tf }
  }

  #calibration(tf, t) {
    const cal = tf.calibration;
    let c = this.cal[cal.cacheKey];
    const at = Math.floor(t / CAL_REFRESH_MS) * CAL_REFRESH_MS;
    if (!c || c.at !== at) {
      const bars = upTo(this.hist.of(cal.blockMs), at, Math.round((cal.days * DAY) / cal.blockMs));
      c = this.cal[cal.cacheKey] = { at, bars, samples: {} };
    }
    if (this.estimate && !(tf.id in c.samples)) c.samples[tf.id] = c.bars.length ? buildSamples(c.bars, undefined, tf) : null;
    return c;
  }

  #open(tf, openTime) {
    const bar = barAt(this.hist.of(tf.ms), openTime);
    if (!bar) return null;
    const c = this.#calibration(tf, openTime);
    const samples = this.estimate ? samplesBefore(c.samples[tf.id], openTime) : null;
    return new CandleSession(openTime, bar.o, contextFor(tf, openTime, this.hist, c.bars), () => samples, tf);
  }

  /**
   * Replays the seconds of one day (already added to the history with hist.addDay).
   * Moments before `from` are not sampled (warm-up).
   */
  day(seconds, onSample, from = -Infinity) {
    let price = null;
    let i = 0;
    const first = seconds[0]?.t, last = seconds[seconds.length - 1]?.t;
    if (first == null) return;
    for (let tau = Math.ceil(first / this.everyMs) * this.everyMs; tau <= last + 1000; tau += this.everyMs) {
      while (i < seconds.length && seconds[i].t < tau) {
        const bar = seconds[i];
        for (const tf of this.tfs) {
          const st = this.state[tf.id];
          if (bar.t >= st.end) {
            const open = Math.floor(bar.t / tf.ms) * tf.ms;
            st.end = open + tf.ms;
            st.session = this.#open(tf, open);
            st.meter = new MeterState(tf.id);
            st.model = null;
          }
          st.session?.addBar(bar);
        }
        price = bar.c;
        i++;
      }
      if (tau < from || price == null) continue;
      const frames = {};
      for (const tf of this.tfs) {
        const st = this.state[tf.id];
        const live = st.session && tau < st.end && tau - st.session.openTime >= 1000;
        const snap = live ? st.session.snapshot() : null;
        st.model = live ? st.meter.update(snap) : null;
        frames[tf.id] = { session: live ? st.session : null, snap, model: st.model };
      }
      const m5 = Math.floor((tau - 1) / 300_000) * 300_000;
      onSample({ tau, m5, off: (tau - m5) / 1000, price, frames });
    }
  }
}

/**
 * Rule 3 of the M5 signal on the replay: the components a replay cannot rebuild, left out of
 * the count (src/engine/agreement.js agreementOf skip). The order book has no history (the
 * Liquidity cards, their total and square, Book Imbalance), and the dashboard's Levels list is
 * not rebuilt (the S/R badges and the level triangle). Leaving a component out only removes a
 * blocker: a replay gives at most the signals the page would on the same data.
 */
export const REPLAY_SKIPPED = (c) => c.section === 'liquidity' || / (Book Imbalance|liquidity square|S\/R badges|Level triangle)$/.test(c.id);

/** What agreement.js reads (componentsOf view) at a Replayer sample: every frame live, no levels, Futures off. */
export function replayView(at) {
  const frames = {};
  for (const [id, f] of Object.entries(at.frames)) {
    const progress = f.session ? (at.tau - f.session.openTime) / f.session.tf.ms : null;
    frames[id] = { snap: f.snap, model: f.model, sr: null, level: null, progress, live: true };
  }
  return { frames, futures: { on: false } };
}
