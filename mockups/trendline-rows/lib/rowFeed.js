/*
 * Prototype of the row's data: the micro trendlines of M1 and M15, found by the very M5 engine (src/analyzers/trendlines.js, untouched)
 * in the finished candles the page already keeps (structures.state: src/data/structureFeed.js), read against the running candle made
 * of the kept 1-second bars (src/store/secondStore.js). No request, no connection.
 *  - The history: trendlineHistory of a timeframe's finished candles, once per list of candles. Births, touches, breaks and retests come from it alone.
 *  - The running candle: always the one right after the history's newest candle. After a close the finished candle takes a second or two to
 *    arrive; until then this is still the candle that just closed, whole, so the row keeps its last word and never mixes an old history with a
 *    candle that is two further on. M15's: its finished M1 candles, then the seconds after them.
 *  - A second not known in between: no running candle (no live mark, the distance is the last close's). A second without a trade (n 0) carries the
 *    price before it and is no price of this candle: left out, as the exchange does (22,785 minutes compared: the official M1 candle every time).
 *  - A newest finished candle more than two candles old: null, not known (the rule of the E / I line and of the ADX).
 * Only words and rounded numbers go out, so a picture that says the same is the same.
 */
import { trendlineHistory } from '../../../src/analyzers/trendlines.js';
import { TrendlineFeed } from '../../../src/data/trendlineFeed.js';
import { candleStart } from '../../../src/core/utils.js';

export const ROWS = Object.freeze([Object.freeze({ id: 'M1', ms: 60_000 }), Object.freeze({ id: 'M15', ms: 900_000 })]);
/** The seconds must reach up to this close to now. */
export const SECONDS_LAG_MS = 6000;
/** A shown distance (0.1 ATR steps) changes only once the price is this far (ATR) from it, one whole step: past the rounding's edge at 0.05, so it does not flip there. */
export const HOLD = 0.1;

const round = (x, k) => Math.round(x * k) / k || 0; // (never −0)

export class TrendlineRowFeed {
  constructor({ structures = null, seconds = null, hold = HOLD } = {}) {
    Object.assign(this, { structures, seconds, hold });
    this.tf = Object.fromEntries(ROWS.map(({ id }) => [id, { list: null, history: null, feed: new TrendlineFeed(), shown: new Map(), plain: new Map(), t: null }]));
  }

  #history(id, list) {
    const S = this.tf[id];
    if (S.list !== list) Object.assign(S, { list, history: list?.length ? trendlineHistory(list) : null });
    return S.history;
  }

  /** The candle opening at `open` so far ({ h, l, c }), or null: not known up to now, or no trade in it yet. */
  #running(open, ms, now) {
    const end = Math.min(candleStart(now, 1000), open + ms), bars = this.seconds?.bars;
    if (!bars || end <= open) return null;
    let t = open, h = -Infinity, l = Infinity, c = null;
    const add = (b) => { h = Math.max(h, b.h); l = Math.min(l, b.l); c = b.c; };
    if (ms > 60_000) for (const b of this.structures?.state?.M1?.candles ?? []) if (b.t === t && t + 60_000 <= end) { add(b); t += 60_000; }
    for (; t < end; t += 1000) {
      const b = bars.get(t);
      if (!b) break;
      if (!b.empty && b.n !== 0) add(b);
    }
    return c === null || t < end - SECONDS_LAG_MS ? null : { h, l, c };
  }

  /** One timeframe: { lines: [{ d, st, n (touches), x (price − line, ATR), live, sure, fails, main, k, b0, at, brk, rt, bad }] } or null: not known. */
  #row({ id, ms }, now) {
    const H = this.#history(id, this.structures?.state?.[id]?.candles), S = this.tf[id];
    if (!H || !(H.t >= candleStart(now, ms) - 2 * ms) || !(H.atr > 0)) return null;
    const running = this.#running(H.t + ms, ms, now), R = S.feed.value({ history: H, running });
    if (!R) return null;
    if (S.t !== H.t) { S.shown = new Map(); S.plain = new Map(); S.t = H.t; }
    return { lines: R.lines.map((L) => {
      const raw = ((running ? running.c : H.c) - (L.p0 + L.s * (L.b0 + (running ? 1 : 0)))) / R.a, was = S.shown.get(L.id);
      let x = was != null && Math.abs(raw - was) < this.hold ? was : round(raw, 10);
      if (L.live === 'pierce' || L.live === 'break') x = L.d > 0 ? Math.min(0, x) : Math.max(0, x); // beyond the line: never told as on its side
      S.shown.set(L.id, x); S.plain.set(L.id, round(raw, 10)); // (plain: only for tools/calm.mjs)
      return { d: L.d, st: L.st, n: L.touches.length, x, live: L.live, sure: L.sure, fails: L.fails.length, main: L.main,
        k: round(L.s / R.a, 100), b0: L.b0, at: L.touches, brk: L.brk, rt: L.rt, bad: L.fails };
    }) };
  }

  /** { M1, M15 } at the market's time `now`. */
  value({ now }) {
    return Object.fromEntries(ROWS.map((tf) => [tf.id, Number.isFinite(now) ? this.#row(tf, now) : null]));
  }
}
