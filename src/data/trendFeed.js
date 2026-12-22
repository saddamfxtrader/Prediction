import * as rest from './rest.js';
import { candleStart } from '../core/utils.js';
import { trendStrength, TREND_HISTORY, TREND_MIN_CANDLES } from '../analyzers/trend.js';

/**
 * The trend-strength engine's own candles (src/analyzers/trend.js): M1, M5 and M15, apart from
 * the M5 engine of the chart, which it never touches. One REST request per timeframe, just
 * after each of its candles closes (M1 once a minute, M5 every 5, M15 every 15: about 76 an
 * hour, far under Binance's limits), each the newest TREND_CANDLES candles: the windows (at most
 * 14 + the ATR before them) and the history every length's ADX is ranked in. Only finished
 * candles are measured. A failed request is asked again soon (after a rate limit: a minute
 * later); until then the last numbers stay, and once they are two candles old they are not
 * shown any more (null).
 */
export const TREND_TIMEFRAMES = Object.freeze([
  Object.freeze({ id: 'M1', interval: '1m', ms: 60_000 }),
  Object.freeze({ id: 'M5', interval: '5m', ms: 300_000 }),
  Object.freeze({ id: 'M15', interval: '15m', ms: 900_000 }),
]);
/** Candles asked for per timeframe. */
export const TREND_CANDLES = TREND_HISTORY + TREND_MIN_CANDLES + 20;
/** Asked this long after a close: the exchange has the finished candle by then. */
export const TREND_AFTER_CLOSE_MS = 1500;
/** A failed request is asked again after this (a rate limit: TREND_LIMITED_MS). */
export const TREND_RETRY_MS = 10_000;
export const TREND_LIMITED_MS = 60_000;

export class TrendFeed {
  /** now(): the exchange's clock (ms). exchange: the REST module (tests). onChange: new numbers. */
  constructor({ now, exchange = rest, onChange = () => {} }) {
    this.now = now;
    this.rest = exchange;
    this.onChange = onChange;
    this.state = Object.fromEntries(TREND_TIMEFRAMES.map((tf) => [tf.id, { last: null, strength: null, due: 0, busy: false }]));
  }

  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  /** Once a second: each timeframe whose candle closed (or whose retry is due) is asked. */
  tick() {
    const now = this.now();
    for (const tf of TREND_TIMEFRAMES) {
      const s = this.state[tf.id];
      const wanted = candleStart(now - TREND_AFTER_CLOSE_MS, tf.ms) - tf.ms; // the newest finished candle
      if (s.busy || (s.last != null && s.last >= wanted) || now < s.due) continue;
      this.#load(tf, s);
    }
  }

  async #load(tf, s) {
    s.busy = true;
    try {
      const open = candleStart(this.now(), tf.ms);
      const candles = (await this.rest.klines(tf.interval, { limit: TREND_CANDLES })).filter((b) => b.t < open);
      const last = candles.at(-1)?.t ?? null;
      if (last == null || last < open - tf.ms) throw new Error('no finished candle yet');
      s.strength = trendStrength(candles);
      s.last = last;
      s.due = 0;
      this.onChange();
    } catch (e) {
      s.due = this.now() + (e?.rateLimited ? TREND_LIMITED_MS : TREND_RETRY_MS);
    } finally {
      s.busy = false;
    }
  }

  /**
   * { M1, M5, M15 }: each { micro, middle, main } (src/analyzers/trend.js trendStrength), or null
   * when not known yet or more than two candles old.
   */
  value() {
    const now = this.now();
    return Object.fromEntries(TREND_TIMEFRAMES.map((tf) => {
      const s = this.state[tf.id];
      const fresh = s.last != null && s.last >= candleStart(now, tf.ms) - 2 * tf.ms;
      return [tf.id, fresh ? s.strength : null];
    }));
  }

  /**
   * The open time of the newest finished candle that value()[id] was measured at (the chart draws the M5
   * reading's windows ending there), null exactly when that value is null.
   */
  at(id) {
    return this.value()[id] ? this.state[id].last : null;
  }
}
