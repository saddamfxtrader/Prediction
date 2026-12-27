import { rangeStructure } from '../analyzers/range.js';
import { trendlineLean, rangeLean } from '../analyzers/rowLean.js';
import { TL_ROWS } from './trendlineRowFeed.js';

/*
 * The Bullish % of the four rows at the chart's top left (src/analyzers/rowLean.js), read from what the page already has: no request, no
 * connection, no clock of its own.
 *  - It speaks of the very rows of the same picture (value() is given them), so the % and the words beside it never differ.
 *  - A range's high and low, which its row does not carry, come from the ranges' own engine and the very candles and CHoCH the row was
 *    read from (src/data/rangeRowFeed.js keeps them; only read), once per list of candles.
 *  - Price is the last finished candle's close, M1's as a rule: a % moves once a minute at the most, besides when a row's words change.
 */

/** The box ({ hi, lo }) of the range a row tells of: the one that runs, or the one that broke last (as it was then, if a CHoCH has dropped it since); null: none. */
export function rangeBox(list, cuts) {
  const box = (r) => (r ? { hi: r.hi, lo: r.lo } : null), { ranges, breakout } = rangeStructure(list, cuts), last = ranges.at(-1);
  if (last && !last.out) return box(last);
  if (!breakout) return null;
  const { t } = breakout, kept = ranges.find((r) => r.out?.t === t);
  if (kept) return box(kept);
  const by = (ts) => ts.filter((x) => x < t), then = rangeStructure(list.slice(0, list.findIndex((b) => b.t === t) + 1), { external: by(cuts.external), internal: by(cuts.internal) });
  return box(then.ranges.find((r) => r.out?.t === t));
}

export class RowLeanFeed {
  /** structures: the E / I structure feed (its kept candles of M1 and M15); ranges: the ranges' rows (RangeRowFeed). */
  constructor({ structures = null, ranges = null } = {}) {
    this.structures = structures;
    this.ranges = ranges;
    this.boxes = Object.fromEntries(TL_ROWS.map(({ id }) => [id, { news: null, box: null }]));
  }

  #box(id) {
    const { list, news } = this.ranges?.rows?.[id] ?? {}, S = this.boxes[id];
    if (S.news !== news) Object.assign(S, { news, box: news ? rangeBox(list, news.cuts) : null });
    return S.box;
  }

  /** The newest close of a timeframe's finished candles and of M1's. */
  #price({ id, ms }) {
    const last = (tf, len) => { const b = this.structures?.state?.[tf]?.candles?.at(-1); return b ? { end: b.t + len, c: b.c } : { end: -Infinity }; };
    const own = last(id, ms), m1 = last('M1', TL_ROWS[0].ms);
    return m1.end >= own.end ? m1.c : own.c;
  }

  /** The picture's trendlineRows and rangeRows in, { trendline, range } out: each { M1, M15 }, a whole Bullish % or null (not known, or nothing in the row that speaks). */
  value({ trendlineRows, rangeRows } = {}) {
    const each = (f) => Object.fromEntries(TL_ROWS.map((tf) => [tf.id, f(tf)]));
    return { trendline: each(({ id }) => trendlineLean(trendlineRows?.[id])), range: each((tf) => (rangeRows?.[tf.id] ? rangeLean(rangeRows[tf.id], this.#box(tf.id), this.#price(tf)) : null)) };
  }
}
