import * as rest from './rest.js';
import { candleStart } from '../core/utils.js';
import { TIMEFRAMES } from '../config.js';
import { structureOf } from '../analyzers/structure.js';

/**
 * The E / I structure of M1 and M15 for the floating window's E / I line (M5 comes from the M5
 * engine, so its part of the line is exactly what the chart shows; this feed never touches that
 * engine). Each timeframe is read from its OWN finished candles, the newest 1000 candles asked
 * for with the running one among them (so 999 finished: the same history as M5 has; with much
 * fewer, a candle leaving the window could turn a CHoCH into a BOS), with the very same rules and
 * swing sizes as M5 (structureOf).
 *
 * The first request of a timeframe asks for the whole history. After that only the few candles
 * that are new are asked for, just after each candle closes (M1 once a minute, M15 every 15), with
 * the last STRUCTURE_OVERLAP candles of the history asked again so the new ones always join it.
 * A finished candle never changes, so history plus the new ones is exactly the whole download. If
 * they cannot join (too long away, a gap) the history is dropped and read whole again. Only
 * finished candles count, so a break shows when the candle that makes it closes and never changes
 * inside a candle. A failed request is asked again soon (after a rate limit: a minute later); until
 * then the last reading stays, and once it is two candles old it is not shown any more (null).
 */
export const STRUCTURE_TIMEFRAMES = Object.freeze([
  Object.freeze({ id: 'M1', interval: '1m', ms: 60_000 }),
  Object.freeze({ id: 'M15', interval: '15m', ms: 900_000 }),
]);
/** Candles asked for at first per timeframe (the exchange's newest ones, the running candle among them). */
export const STRUCTURE_CANDLES = TIMEFRAMES.M5.structureCandles;
/** Finished candles kept: what the first request gives, so reading on from them equals reading the whole again. */
export const STRUCTURE_KEPT = STRUCTURE_CANDLES - 1;
/** Asked this long after a close: the exchange has the finished candle by then. */
export const STRUCTURE_AFTER_CLOSE_MS = 1500;
/** Candles of the history asked for again with the new ones. */
export const STRUCTURE_OVERLAP = 3;
/** A failed request is asked again after this (a rate limit: STRUCTURE_LIMITED_MS). */
export const STRUCTURE_RETRY_MS = 10_000;
export const STRUCTURE_LIMITED_MS = 60_000;

/** The kept candles and the fresh ones (finished, { t, ... }): by open time, a fresh one replaces its old copy; the newest `keep`. */
export function mergeCandles(kept, fresh, keep = STRUCTURE_KEPT) {
  const byTime = new Map();
  for (const b of kept) byTime.set(b.t, b);
  for (const b of fresh) byTime.set(b.t, b);
  const all = [...byTime.values()].sort((a, b) => a.t - b.t);
  return all.length > keep ? all.slice(all.length - keep) : all;
}

/**
 * How many of the newest candles to ask for (the running one is among them): the whole history at
 * first or when most of it is missing, else the finished candles we lack, the overlap and the running one.
 * newest: the open time of our newest finished candle (null: none), open: the running candle's.
 */
export function candlesWanted(newest, open, ms) {
  if (newest == null) return STRUCTURE_CANDLES;
  const missing = Math.max(0, Math.round((open - ms - newest) / ms));
  return missing + STRUCTURE_OVERLAP + 1 >= STRUCTURE_CANDLES ? STRUCTURE_CANDLES : missing + STRUCTURE_OVERLAP + 1;
}

export class StructureFeed {
  /** now(): the exchange's clock (ms). exchange: the REST module (tests). onChange: a new reading. frames: the timeframes it keeps ({ id, interval, ms }; the meter's others: src/data/timesFeed.js). */
  constructor({ now, exchange = rest, onChange = () => {}, frames = STRUCTURE_TIMEFRAMES }) {
    this.now = now;
    this.frames = frames;
    this.rest = exchange;
    this.onChange = onChange;
    this.state = Object.fromEntries(frames.map((tf) => [tf.id, { candles: [], last: null, structure: null, due: 0, busy: false }]));
  }

  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  /** Once a second: each timeframe whose candle closed (or whose retry is due) is asked. */
  tick() {
    const now = this.now();
    for (const tf of this.frames) {
      const s = this.state[tf.id];
      const wanted = candleStart(now - STRUCTURE_AFTER_CLOSE_MS, tf.ms) - tf.ms; // the newest finished candle
      if (s.busy || (s.last != null && s.last >= wanted) || now < s.due) continue;
      this.#load(tf, s);
    }
  }

  async #load(tf, s) {
    s.busy = true;
    try {
      const open = candleStart(this.now(), tf.ms);
      const limit = candlesWanted(s.last, open, tf.ms);
      const fresh = (await this.rest.klines(tf.interval, { limit })).filter((b) => b.t < open);
      const whole = limit >= STRUCTURE_CANDLES; // the whole history asked for: it replaces ours
      if (!whole && s.candles.length && fresh.length && fresh[0].t > s.candles.at(-1).t + tf.ms) {
        // the new candles do not join the history: read it whole next time
        s.candles = [];
        s.last = null;
        s.due = 0;
        return;
      }
      const candles = whole ? mergeCandles([], fresh) : mergeCandles(s.candles, fresh);
      const last = candles.at(-1)?.t ?? null;
      if (last == null || last < open - tf.ms) throw new Error('no finished candle yet');
      s.candles = candles;
      s.last = last;
      s.structure = structureOf(candles, tf.ms);
      s.due = 0;
      this.onChange();
    } catch (e) {
      s.due = this.now() + (e?.rateLimited ? STRUCTURE_LIMITED_MS : STRUCTURE_RETRY_MS);
    } finally {
      s.busy = false;
    }
  }

  /**
   * { M1, M15 } (each of its frames): each { internal, external } (src/analyzers/structure.js structureOf), or null when
   * not known yet or more than two candles old.
   */
  value() {
    const now = this.now();
    return Object.fromEntries(this.frames.map((tf) => {
      const s = this.state[tf.id];
      const fresh = s.last != null && s.last >= candleStart(now, tf.ms) - 2 * tf.ms;
      return [tf.id, fresh ? s.structure : null];
    }));
  }
}
