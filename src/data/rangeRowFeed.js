import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../analyzers/structure.js';
import { rangeStructure, atrSeries, FAIL_WINDOW } from '../analyzers/range.js';
import { TL_ROWS, runningCandle } from './trendlineRowFeed.js';
import { candleStart } from '../core/utils.js';

/*
 * The consolidation ranges of M1 and M15, for the two rows under the trendlines' (src/ui/rangeRow.js), read from what the page
 * already has: no request, no connection of its own. Found by the very M5 engine (src/analyzers/range.js, fed the way
 * src/session/context.js feeds it), its rules and limits as they are; nothing of M5's own ranges is read or changed here.
 *  - A timeframe's own finished candles (src/data/structureFeed.js keeps 999), worked out once per list of candles. The range that
 *    runs, how long, and the latest breakout come from them alone, so within a candle they never change and a reload says the same.
 *  - The running candle (runningCandle, as the trendlines' rows have it) says one thing more, and only of a range that runs: would
 *    this be its breakout, if the candle closed now? Not known (a second missing): nothing is said. Whether a range would BEGIN is
 *    not said before a close: half the time it does not come true.
 *  - A newest finished candle more than two candles old: null, not known (the rule of the trendlines' rows).
 * Only whole numbers go out, so a picture that says the same is not painted again.
 */

/** Once the running candle would break the range, it is told until the price is this far (ATR) back from where it began: it does not blink there. */
export const RANGE_ROW_HOLD = 0.1;

/** The engine's two lists of CHoCH candles (src/session/context.js gives it the same). */
const cutsOf = (list) => ({ external: fractalStructure(list, { strength: EXTERNAL_PIVOT }).chochs, internal: fractalStructure(list, { strength: INTERNAL_PIVOT }).chochs });

const failedIn = (R, t) => R.ranges.some((r) => r.failed.some((f) => f.t === t));

/**
 * Did the breakout of candle t fail? Its range says so as long as it is kept. An external CHoCH may have dropped the range since: then the
 * engine is asked again as it was right after each of the few candles a breakout can fail on, before that candle's own CHoCH.
 */
function failed(list, cuts, R, t) {
  if (failedIn(R, t)) return true;
  if (R.ranges.some((r) => r.out?.t === t)) return false;
  const i = list.findIndex((b) => b.t === t);
  for (let j = i + 1; j <= Math.min(i + FAIL_WINDOW, list.length - 1); j++) {
    const by = (ts) => ts.filter((x) => x < list[j].t);
    if (failedIn(rangeStructure(list.slice(0, j + 1), { external: by(cuts.external), internal: by(cuts.internal) }), t)) return true;
  }
  return false;
}

/**
 * What a timeframe's finished candles (length ms) say: { t (the newest one), a (its ATR), cuts, run: { n: the candles since its first
 * one, that one too } or null (none runs), out: the latest breakout { d (+1 up, −1 down), k (closed candles since: 0, the newest one
 * is it), failed } or null }.
 */
export function rangeNews(list, ms) {
  const cuts = cutsOf(list), R = rangeStructure(list, cuts), last = list.at(-1), r = R.ranges.at(-1), o = R.breakout;
  const age = (t) => Math.max(0, Math.round((last.t - t) / ms));
  return {
    t: last.t, a: atrSeries(list).at(-1), cuts,
    run: r && !r.out ? { n: age(r.start) + 1 } : null,
    out: o ? { d: o.dir, k: age(o.t), failed: failed(list, cuts, R, o.t) } : null,
  };
}

export class RangeRowFeed {
  /** structures: the E / I structure feed (its kept candles of M1 and M15); seconds: the store of 1-second bars. */
  constructor({ structures = null, seconds = null } = {}) {
    this.structures = structures;
    this.seconds = seconds;
    this.rows = Object.fromEntries(TL_ROWS.map(({ id }) => [id, { list: null, news: null, live: 0 }]));
  }

  #candles(id) {
    return this.structures?.state?.[id]?.candles ?? null;
  }

  /** The way the range would break if the running candle closed at c: +1, −1, or 0 (it would not). */
  #breaks({ list, news }, t, c) {
    const out = rangeStructure([...list, { t, o: c, h: c, l: c, c }], news.cuts).breakout;
    return out?.t === t ? out.dir : 0;
  }

  #row({ id, ms }, now) {
    const list = this.#candles(id), S = this.rows[id];
    if (S.list !== list) Object.assign(S, { list, news: list?.length ? rangeNews(list, ms) : null, live: 0 });
    const N = S.news;
    if (!N || !(N.t >= candleStart(now, ms) - 2 * ms)) return null;
    const t = N.t + ms, b = N.run ? runningCandle({ m1: this.#candles('M1'), bars: this.seconds?.bars, open: t, ms, now }) : null;
    const was = S.live;
    S.live = b ? this.#breaks(S, t, b.c) : 0;
    if (b && was && !S.live && this.#breaks(S, t, b.c + was * RANGE_ROW_HOLD * N.a) === was) S.live = was;
    return { run: N.run && { ...N.run }, out: N.out && { ...N.out }, live: S.live };
  }

  /**
   * The rows at the market's time `now`: { M1, M15 }, each { run, out (rangeNews), live (the way the running candle would break the range
   * that runs if it closed now: +1, −1; 0: it would not, or not known) }, or null: not known.
   */
  value({ now } = {}) {
    return Object.fromEntries(TL_ROWS.map((tf) => [tf.id, Number.isFinite(now) ? this.#row(tf, now) : null]));
  }
}
