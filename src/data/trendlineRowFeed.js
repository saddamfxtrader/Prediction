import { trendlineHistory } from '../analyzers/trendlines.js';
import { TrendlineFeed } from './trendlineFeed.js';
import { candleStart } from '../core/utils.js';

/*
 * The micro trendlines of M1 and M15, for the two rows of words under the volatility's row (src/ui/trendlineRow.js), read from what
 * the page already has: no request, no connection of its own. Found by the very M5 engine (src/analyzers/trendlines.js), its
 * rules and limits as they are (every measure there is in ATRs and candles), each timeframe with a TrendlineFeed of its own.
 *  - The history: a timeframe's own finished candles (src/data/structureFeed.js keeps 999), worked out once per list of candles.
 *    Births, touches, breaks and retests come from it alone, so they never change afterwards and a reload says the same.
 *  - The running candle: always the one right after the history's newest candle, made of the kept 1-second bars
 *    (src/store/secondStore.js); M15's of its finished M1 candles, then the seconds after them. A finished candle arrives a second
 *    or two after its close: until then this is still the candle that just closed, whole, so an old history never meets a candle
 *    two further on (its lines' prices would be one candle off) and the row keeps its last word.
 *  - A second not known in between: no guess, no running candle (no live mark; the distance is the last close's). A second
 *    without a trade carries the price before it: no price of this candle, left out as the exchange does.
 *  - A newest finished candle more than two candles old: null, not known (the rule of the E / I line and of the ADX).
 * Only words and rounded numbers go out, so a picture that says the same is not painted again.
 */

/** The rows, top to bottom. */
export const TL_ROWS = Object.freeze([Object.freeze({ id: 'M1', ms: 60_000 }), Object.freeze({ id: 'M15', ms: 900_000 })]);
/** The seconds must reach up to this close to now (a second is kept once a trade of a later one arrives). */
export const TL_ROW_LAG_MS = 6000;
/** A shown distance (steps of 0.1 ATR) changes once the price is this far (ATR) from it: a whole step, past the rounding's edge at half of one, so it does not flip there. */
export const TL_ROW_HOLD = 0.1;

const tenth = (x) => Math.round(x * 10) / 10 || 0; // (never −0)

/**
 * The candle of length ms that opened at `open`, up to now: { h, l, c }, or null (not known up to now, or no trade in it yet).
 * m1: the finished M1 candles (a longer candle is begun with them), bars: the kept 1-second bars.
 */
export function runningCandle({ m1, bars, open, ms, now }) {
  const end = Math.min(candleStart(now, 1000), open + ms);
  if (!bars || end <= open) return null;
  let t = open, h = -Infinity, l = Infinity, c = null;
  const add = (b) => { h = Math.max(h, b.h); l = Math.min(l, b.l); c = b.c; };
  if (ms > 60_000) for (const b of m1 ?? []) if (b.t === t && t + 60_000 <= end) { add(b); t += 60_000; }
  for (; t < end; t += 1000) {
    const b = bars.get(t);
    if (!b) break;
    if (!b.empty && b.n !== 0) add(b);
  }
  return c === null || t < end - TL_ROW_LAG_MS ? null : { h, l, c };
}

export class TrendlineRowFeed {
  /** structures: the E / I structure feed (its kept candles of M1 and M15); seconds: the store of 1-second bars; frames: the timeframes read ({ id, ms }; the meter's eight: src/data/timesFeed.js). */
  constructor({ structures = null, seconds = null, frames = TL_ROWS } = {}) {
    this.structures = structures;
    this.seconds = seconds;
    this.frames = frames;
    this.rows = Object.fromEntries(frames.map(({ id }) => [id, { list: null, history: null, feed: new TrendlineFeed(), t: null, shown: new Map() }]));
  }

  #candles(id) {
    return this.structures?.state?.[id]?.candles ?? null;
  }

  /** A timeframe's lines, worked out once per list of candles (a new candle: a new list). */
  #history(id) {
    const list = this.#candles(id), S = this.rows[id];
    if (S.list !== list) Object.assign(S, { list, history: list?.length ? trendlineHistory(list) : null });
    return S.history;
  }

  #row({ id, ms }, now) {
    const H = this.#history(id), S = this.rows[id];
    if (!H || !(H.t >= candleStart(now, ms) - 2 * ms)) return null;
    const running = runningCandle({ m1: this.#candles('M1'), bars: this.seconds?.bars, open: H.t + ms, ms, now }), R = S.feed.value({ history: H, running });
    if (!R || !(R.a > 0)) return null;
    if (S.t !== H.t) Object.assign(S, { t: H.t, shown: new Map() });
    return { lines: R.lines.map((L) => {
      const price = running ? running.c : H.c, away = (price - (L.p0 + L.s * (L.b0 + (running ? 1 : 0)))) / R.a, was = S.shown.get(L.id);
      let x = was !== undefined && Math.abs(away - was) < TL_ROW_HOLD ? was : tenth(away);
      if (L.live === 'pierce' || L.live === 'break') x = L.d > 0 ? Math.min(0, x) : Math.max(0, x); // beyond the line: never told as on its own side
      S.shown.set(L.id, x);
      return { d: L.d, st: L.st, n: L.touches.length, x, live: L.live, sure: L.sure, fails: L.fails.length };
    }) };
  }

  /**
   * The rows at the market's time `now`: { M1, M15 } (each of its frames), each { lines: [{ d (+1 a rising support, −1 a falling resistance), st, n
   * (touches), x (the price from the line in ATRs of that timeframe: + over it, − under it), live, sure, fails (failed breaks) }] },
   * the words of trendlineReading; no lines: none to show now; null: not known.
   */
  value({ now } = {}) {
    return Object.fromEntries(this.frames.map((tf) => [tf.id, Number.isFinite(now) ? this.#row(tf, now) : null]));
  }
}
