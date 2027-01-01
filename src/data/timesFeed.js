import { trendHistory } from '../analyzers/trend.js';
import { trendlineLean, rangeLean } from '../analyzers/rowLean.js';
import { frameScore } from '../analyzers/structureScore.js';
import { readFrame } from '../analyzers/patternScore.js';
import { TrendlineRowFeed } from './trendlineRowFeed.js';
import { StructureFeed } from './structureFeed.js';
import { rangeNews } from './rangeRowFeed.js';
import { rangeBox } from './rowLeanFeed.js';
import { candleStart } from '../core/utils.js';

/*
 * What each timeframe from M1 to H4 says, for the meter's table (src/analyzers/lean.js, src/ui/meterDraw.js): the trend engine's Micro, Middle and Main, the I / E structure, the trendlines, the range and the pattern. Every one by the
 * engine the app has had for M1, M5 and M15, its rules and limits as they are; nothing is worked out here.
 *  - The candles: M1's and M15's from the E / I structure feed, M5's from the M5 engine (the very ones the chart draws), and M3, M30, H1, H2 and H4 asked for here, as that feed does it (src/data/structureFeed.js: 1000 at first, then only
 *    the new ones after each close). Only finished candles count, so a word changes when a candle closes and a reload says the same; only a trendline's running touch follows the running candle, as ever.
 *  - The trend engine knows the usual noise of M1, M5 and M15. Measured the same way (BTCUSDT, 2018 to July 2026, each candle turned up or down at random) M3's is M5's (1.01, 1.01, 0.99 against 1.01, 1.01, 0.97) and those of M30, H1, H2
 *    and H4 are 0.75 to 0.84, M15's by this measure 0.87 to 0.89: they are read with M15's, which makes their lines a trace slower to take a side and never quicker.
 *  - A timeframe is read once, when its candle has come; at most MOST of them in one drawing, the smallest first, so that the page does not stand still when it opens. One whose newest candle is more than two old says nothing.
 */
const MIN = 60_000;
export const TIMES = Object.freeze([['M1', 1], ['M3', 3], ['M5', 5], ['M15', 15], ['M30', 30], ['H1', 60], ['H2', 120], ['H4', 240]].map(([id, m]) => Object.freeze({ id, ms: m * MIN })));
/** What is asked for here, and by which name. */
export const TIMES_ASKED = Object.freeze({ M3: '3m', M30: '30m', H1: '1h', H2: '2h', H4: '4h' });
/** Whose noise a timeframe's trend is read with. */
export const TREND_LIKE = Object.freeze({ M1: 'M1', M3: 'M5', M5: 'M5', M15: 'M15', M30: 'M15', H1: 'M15', H2: 'M15', H4: 'M15' });
/** The Pattern Engine reads the other six itself (src/data/patternScoreFeed.js); these two are only shown, its score does not count them. */
const PATTERNS = Object.freeze(['M3', 'H2']);
/** So many timeframes are read anew in one drawing at the most. */
export const MOST = 2;

export class TimesFeed {
  /** structures: the E / I structure feed (its kept candles of M1 and M15); seconds: the store of 1-second bars; now(): exchange time; exchange: the REST module (tests); onChange: new candles have come. */
  constructor({ structures = null, seconds = null, now = Date.now, onChange = () => {}, exchange } = {}) {
    Object.assign(this, { structures, now, m5: null, reads: {} });
    this.asked = new StructureFeed({ now, onChange, frames: TIMES.filter((tf) => TIMES_ASKED[tf.id]).map((tf) => ({ ...tf, interval: TIMES_ASKED[tf.id] })), ...(exchange && { exchange }) });
    const list = (id) => this.#list(id);
    this.lines = new TrendlineRowFeed({ structures: { get state() { return Object.fromEntries(TIMES.map(({ id }) => [id, { candles: list(id) }])); } }, seconds, frames: TIMES });
  }

  start() { this.asked.start(); }

  /** A timeframe's finished candles, oldest first; a new candle: a new list. */
  #list(id) { return (id === 'M5' ? this.m5 : (TIMES_ASKED[id] ? this.asked : this.structures)?.state?.[id]?.candles) ?? []; }

  /** Everything of a timeframe that only its finished candles say. */
  #read({ id, ms }, list, trend) {
    const news = rangeNews(list, ms);
    return { list, trend: trend ?? trendHistory(list, TREND_LIKE[id])?.rows.at(-1) ?? null, score: frameScore(list, ms), news, box: rangeBox(list, news.cuts), pattern: PATTERNS.includes(id) ? readFrame(list, ms) : null };
  }

  /**
   * m5: M5's finished candles with their volumes, or null while they are being fetched (the last ones stay); smc: M5's structure as the chart has it; trend: { M1, M5, M15 }, the trend feed's rows of the same candles (src/data/trendFeed.js; not
   * given: worked out here). → { M1, M3, M5, M15, M30, H1, H2, H4 }, each null (not known) or
   *   { trend: { micro, middle, main } as the engine gives them or null, structure: { internal, external } or null, score: its own structure's Bullish % or null, line, range: a Bullish % or null (nothing there that speaks), pattern: readFrame's (M3 and H2 alone) or null }
   */
  value({ m5 = null, smc = null, trend = null } = {}) {
    if (m5?.length) this.m5 = m5;
    const now = this.now(), lines = this.lines.value({ now }), kept = { ...this.structures?.value?.(), ...this.asked.value(), M5: smc }, one = this.#list('M1').at(-1);
    let left = MOST;
    return Object.fromEntries(TIMES.map((tf) => {
      const { id, ms } = tf, list = this.#list(id), last = list.at(-1);
      if (!last || last.t < candleStart(now, ms) - 2 * ms) return [id, null];
      if (this.reads[id]?.list !== list && left > 0) { left--; this.reads[id] = this.#read(tf, list, trend?.[id]); }
      const R = this.reads[id]; if (!R) return [id, null];
      const price = one && one.t + MIN >= last.t + ms ? one.c : last.c;
      return [id, { trend: trend?.[id] ?? R.trend, structure: kept[id] ?? null, score: R.score, line: trendlineLean(lines[id]), range: rangeLean({ ...R.news, live: 0 }, R.box, price), pattern: R.pattern }];
    }));
  }
}
