/* FROZEN COPY of src/data/trendFeed.js as it was before the trend engine v2 (git 7a5dabc): for the measurements and pictures of steps 1 – 3 only, never used by the app. */
import * as rest from '../../../src/data/rest.js';
import { candleStart } from '../../../src/core/utils.js';
import { trendStrength, trendTools, trendNets, trendAhead, trendNet, TREND_BEHIND, TREND_DEPTHS } from './trend.js';
import { lifeAt, lifeAhead } from './trendLife.js';

/**
 * The trend-strength engine's own candles (src/analyzers/trend.js): M1, M5 and M15, apart from
 * the M5 engine of the chart, which it never touches. One REST request per timeframe, just
 * after each of its candles closes (M1 once a minute, M5 every 5, M15 every 15: about 76 an
 * hour, far under Binance's limits), each the newest TREND_CANDLES candles: the windows (at most
 * 14 + the ATR before them) and the history every length's ADX is ranked in. Only finished
 * candles are measured. A failed request is asked again soon (after a rate limit: a minute
 * later); until then the last numbers stay, and once they are two candles old they are not
 * shown any more (null).
 *
 * For the lines on the M5 chart (depths(), src/ui/adxDraw.js) the feed also keeps M5's number of every depth at each
 * past candle, and the life read from them (src/analyzers/trendLife.js). The newest one is always the card's own; the
 * ones before the app was opened come from the same request: M5's first one asks for TREND_FIRST candles instead of
 * TREND_CANDLES (Binance counts both the same), and so does one after a gap. No request is added.
 */
export const TREND_TIMEFRAMES = Object.freeze([
  Object.freeze({ id: 'M1', interval: '1m', ms: 60_000 }),
  Object.freeze({ id: 'M5', interval: '5m', ms: 300_000 }),
  Object.freeze({ id: 'M15', interval: '15m', ms: 900_000 }),
]);
/** Candles asked for per timeframe: the newest one and those it is measured with. */
export const TREND_CANDLES = TREND_BEHIND + 1;
/** Candles asked for the first time on the timeframe with lines on the chart (the most Binance gives at once): its past numbers. */
export const TREND_FIRST = 1000;
const LINES = 'M5';
/** Past candles measured at once: the newest ones with the first answer, the older ones that many a second (no long pause on a phone). */
const FILL = 60;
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
    this.state = Object.fromEntries(TREND_TIMEFRAMES.map((tf) => [tf.id, { last: null, strength: null, due: 0, busy: false, tools: null, rows: [], fill: null, ahead: null }]));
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
    this.#fill(this.state[LINES]);
  }

  async #load(tf, s) {
    s.busy = true;
    try {
      const open = candleStart(this.now(), tf.ms);
      const follows = tf.id !== LINES || s.rows.at(-1)?.t === open - 2 * tf.ms; // else: the first time, or after a gap
      const all = (await this.rest.klines(tf.interval, { limit: follows ? TREND_CANDLES : TREND_FIRST })).filter((b) => b.t < open);
      const candles = all.slice(-TREND_CANDLES);
      const last = candles.at(-1)?.t ?? null;
      if (last == null || last < open - tf.ms) throw new Error('no finished candle yet');
      s.strength = trendStrength(candles);
      s.last = last;
      if (tf.id === LINES) this.#lines(s, all, tf.ms);
      s.due = 0;
      this.onChange();
    } catch (e) {
      s.due = this.now() + (e?.rateLimited ? TREND_LIMITED_MS : TREND_RETRY_MS);
    } finally {
      s.busy = false;
    }
  }

  /** After a new reading: the newest candle's numbers are the card's, those before it measured from the same candles (all) when they are not there yet. */
  #lines(s, all, ms) {
    s.tools = trendTools(all);
    s.ahead = null;
    const newest = { t: s.last, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, trendNet(s.strength[d])])) };
    if (s.rows.at(-1)?.t === s.last - ms) s.rows = live([...s.rows, newest], s.rows.length).slice(-TREND_FIRST);
    else {
      const from = s.last - FILL * ms;
      s.rows = live([...trendNets(s.tools, { from, to: s.last }), newest]);
      s.fill = s.rows.length > 1 ? { tools: s.tools, to: from } : null;
    }
  }

  /** The next older candles' numbers, until the ones asked for are all measured. */
  #fill(s) {
    if (!s.fill) return;
    const { tools, to } = s.fill, from = to - FILL * TREND_TIMEFRAMES.find((tf) => tf.id === LINES).ms;
    const older = trendNets(tools, { from, to });
    if (older.length) s.rows = live([...older, ...s.rows]);
    s.fill = older.length ? { tools, to: from } : null;
  }

  /**
   * M5's depths candle by candle, for the lines on its chart; null exactly when value().M5 is null:
   * { t: the newest candle measured (the card's reading), rows: [{ t, micro, middle, main }] up to it, oldest first,
   * each a depth's state (trendLife.js lifeAt; null unknown), ahead: the same for the chart's candles after it (the
   * running one, as it stands: lifeAhead; just after a close also the one the answer is still awaited for) }.
   * recent: the chart's finished candles, running: its running one ({ t, o, h, l, c }), or null.
   */
  depths({ recent = [], running = null } = {}) {
    if (!this.value()[LINES]) return null;
    const s = this.state[LINES], { ms } = TREND_TIMEFRAMES.find((tf) => tf.id === LINES);
    const next = [];
    for (const b of [...recent.slice(-3), ...(running ? [running] : [])]) if (b.t === s.last + (next.length + 1) * ms) next.push(b);
    const key = next.map((b) => [b.t, b.o, b.h, b.l, b.c].join()).join(';');
    if (s.ahead?.key !== key) {
      let prev = s.rows.at(-1);
      const list = trendAhead(s.tools, next).map((n) => {
        const step = n.t === running?.t ? lifeAhead : lifeAt;
        return (prev = { t: n.t, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, step(prev[d], n[d])])) });
      });
      s.ahead = { key, list };
    }
    return { t: s.last, rows: s.rows, ahead: s.ahead.list };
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
}

/** Rows of numbers (or of states, the ones before index `from`) with every depth's state instead: each from the row before it. */
function live(rows, from = 0) {
  const out = rows.slice(0, from);
  for (const row of rows.slice(from)) {
    const prev = out.at(-1);
    out.push({ t: row.t, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, lifeAt(prev?.[d] ?? null, typeof row[d] === 'object' ? row[d]?.v : row[d])])) });
  }
  return out;
}
