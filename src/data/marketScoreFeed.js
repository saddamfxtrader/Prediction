import { trendHistory } from '../analyzers/trend.js';
import { trendBias } from '../analyzers/trendBias.js';
import { structureOf } from '../analyzers/structure.js';
import { scoreHistory, scoreAt, strengthStep } from '../analyzers/structureScore.js';
import { trendlineHistory, trendlineReading } from '../analyzers/trendlines.js';
import { groupCandles, boardsOf, holdLevel, readLevel } from '../analyzers/levels.js';
import { pullbackHistory, rsiModel } from '../analyzers/rsi.js';
import { dipReading } from '../analyzers/dip.js';
import { fiveReading } from '../analyzers/five.js';
import { flowHistory, flowModel } from '../analyzers/volume.js';
import { doubleReading } from '../analyzers/doubles.js';
import { hsReading } from '../analyzers/headShoulders.js';
import { flagReading } from '../analyzers/flags.js';
import { engulfReading } from '../analyzers/engulfing.js';
import { marketScore } from '../analyzers/marketScore.js';
import { rangeNews } from './rangeRowFeed.js';
import { FLOW_FUTURES_MS } from './volumeFeed.js';
import { candleStart } from '../core/utils.js';

/*
 * The market score's data (src/analyzers/marketScore.js), read from what the page already has: no request, no connection of its own.
 *  - Closed candles only. A score belongs to one minute T, the close of the newest M1 candle there, with the M5 and the M15 candles that were the last
 *    finished at T. It is worked out once, when all three have come (a second or two after the minute), and never moves inside the minute.
 *  - What another feed has already worked out of the very same candles is read, not worked out again: only its kept result, and only when it was made of
 *    these lists. No other feed's value() is called: some of them remember what they said last (src/data/doubleFeed.js, patternFeed.js,
 *    trendlineFeed.js), and a second caller would change what the chart shows. Whatever is not kept is worked out here by the same pure functions:
 *    the numbers are the same either way, and the same after a reload.
 *  - Of the running candle nothing is read: every engine is asked with null in its place.
 *  - Until the next minute's candles have come the last score stays; when it is more than a minute behind, or the data is not live: not known.
 */
const M1 = 60_000, M5 = 300_000, M15 = 900_000, H1 = 3_600_000, TFS = Object.freeze({ M1, M5, M15 });
/** H1's two averages, the closed hours their gap is measured against, and the fewest hours that say anything. */
const HOUR = Object.freeze({ fast: 9, slow: 21, usual: 20, least: 60 });
const NOTHING = Object.freeze({ bull: null, bear: null, neutral: null, lit: null });
/** What the picture shows of a score. main: the main trend's side; back: the points of Neutral that are a pullback's, 0 when none runs. */
const shownOf = (s) => Object.freeze({ bull: s.bull, bear: s.bear, neutral: s.neutral, lit: s.lit, main: s.main, back: s.pullback ? Math.round(s.back) : 0 });

const emaLast = (closes, n) => { let e = closes[0]; for (const c of closes) e += (2 / (n + 1)) * (c - e); return e; };

/** H1's EMA 9 over its EMA 21 in ordinary hours' moves (from whole hours of M15 candles), or null: too few hours. */
export function hourGap(m15) {
  const c = groupCandles(m15, M15, H1).map((b) => b.c), n = c.length;
  if (n < HOUR.least) return null;
  let v = 0;
  for (let i = n - HOUR.usual; i < n; i++) v += (c[i] - c[i - 1]) ** 2 / HOUR.usual;
  return v > 0 ? (emaLast(c, HOUR.fast) - emaLast(c, HOUR.slow)) / Math.sqrt(v) : null;
}

/** The main trend, by DIP's own rule (src/analyzers/dip.js): H1's two averages, when neither M15's Main nor the trend card (trendBias) is against them; 0: none. */
export function mainTrend(hour, rows, card) {
  const side = Math.sign(hour ?? 0);
  return side && rows.M5 && rows.M15 && rows.M15.main.side !== -side && card.side !== -side ? side : 0;
}

/** The newest break of each structure of a timeframe (structureOf). */
const breaksOf = (S) => [['E', S?.external], ['I', S?.internal]].flatMap(([scope, x]) => {
  if (!x || (!x.bos && !x.choch)) return [];
  const bos = (x.bosT ?? -1) > (x.chochT ?? -1);
  return [{ scope, kind: bos ? 'BOS' : 'CHoCH', side: bos ? x.bos : x.choch, age: bos ? x.bosAge : x.chochAge, run: x.run }];
});

/** A chart pattern's reading as a fact; up: the side its s = +1 stands for (a top is bearish, a flag and an engulfing bullish). */
const patternOf = (name, reading, up) => {
  const P = reading?.pat;
  if (!P) return [];
  return [{ name, side: up * P.s, st: P.st, why: P.why ?? null, age: ['failed', 'done', 'void'].includes(P.st) ? P.end : P.ci ?? P.at ?? 0 }];
};

/**
 * What every engine says at T, of candles closed by then (see marketEvidence for the shape), or null: the lists do not all end at T.
 * m1, m15: the E / I structure feed's finished candles; ctx: the M5 engine's context of the candle that is open at T (src/data/timeframeEngine.js);
 * kept: what is worked out already, each a function of (name, list) that gives it or undefined (KEPT below); flow: the volume's word when it
 * is settled elsewhere (undefined: read here, spot alone).
 */
export function marketFacts({ T, m1, m15, ctx, kept = {}, flow }) {
  const T5 = candleStart(T, M5), L = { M1: m1, M5: ctx?.closed, M15: m15 };
  if (ctx?.openTime !== T5 || !Object.entries(TFS).every(([tf, ms]) => L[tf]?.at(-1)?.t === candleStart(T, ms) - ms)) return null;
  const each = (f) => Object.fromEntries(Object.keys(TFS).map((tf) => [tf, f(tf)])), of = (what, tf, make) => kept[what]?.(tf, tf === 'M5' && what === 'trend' ? ctx.history : L[tf]) ?? make();
  const rows = each((tf) => of('trend', tf, () => trendHistory(L[tf], tf))?.rows.at(-1) ?? null);
  const lines = (H) => (trendlineReading(H, null)?.lines ?? []).map((l) => ({ side: l.d, st: l.st, age: l.brk, sure: l.sure }));
  const score = scoreAt(each((tf) => of('score', tf, () => scoreHistory(L[tf], tf))), T);
  const card = trendBias({ M5: rows.M5, M15: rows.M15 }), hour = hourGap(m15);
  const range = (N) => ({ runs: Boolean(N.run), out: N.out && { side: N.out.d, age: N.out.k, failed: N.out.failed } });
  const held = kept.level?.(T5, m15) ?? { held: holdLevel(boardsOf({ m1, m15, ranges: ctx.context.range?.ranges ?? [] })) };
  const key = held.held ? readLevel(held.held.level, held.held.board, null, null) : null;
  const judged = kept.rsi?.(ctx.rsi, m15) ?? pullbackHistory(ctx.rsi, m15), rsi = rsiModel(judged, null);
  const { out: dip } = kept.dip?.(T5, m15, ctx.history) ?? { out: dipReading(ctx.history, m15, T5) }, five = kept.five?.(T, m1, m15, ctx.history) ?? { out: fiveReading(m1, m15, ctx.history, T) };
  const said = five.out && dip?.kind !== 'chase' && dip?.side !== -five.out.side ? five.out : null; // (DIP and DON'T CHASE go first: src/data/fiveFeed.js)
  const F = flowModel(flow === undefined ? flowHistory({ m1, m15, P: judged }) : flow, rsi, null);
  return {
    T, main: mainTrend(hour, rows, card), hour, fast: card.why === 'FAST CHANGE',
    trend: each((tf) => rows[tf] && { micro: rows[tf].micro, middle: rows[tf].middle, main: rows[tf].main }),
    score: score.status === 'ok' ? { bull: score.bull, step: strengthStep(score.strength) } : null,
    breaks: each((tf) => breaksOf(of('structure', tf, () => structureOf(L[tf], TFS[tf])))),
    range: each((tf) => range(of('range', tf, () => rangeNews(L[tf], TFS[tf])))),
    lines: each((tf) => lines(tf === 'M5' ? ctx.tl : of('lines', tf, () => trendlineHistory(L[tf])))),
    key: key && { role: key.role, st: key.st, d: key.d, str: key.str }, rsi: rsi && { state: rsi.state, side: rsi.dir },
    dip: dip && { side: dip.side, kind: dip.kind, strong: dip.strong }, five: said && { side: said.side, grade: said.grade },
    flow: F.kind === 'none' || F.kind === 'wait' ? null : { kind: F.kind, word: F.word, side: F.dir, src: F.src },
    patterns: [...patternOf('Double', doubleReading(ctx.dbl, null), -1), ...patternOf('Head & Shoulders', hsReading(ctx.hs, null), -1),
      ...patternOf('Flag', flagReading(ctx.flag, null), 1), ...patternOf('Engulfing', engulfReading(ctx.eng), 1)],
    vol: ctx.vol?.level ?? null,
  };
}

export class MarketScoreFeed {
  /**
   * structures: the E / I structure feed (its kept candles). The rest are the feeds whose kept results are read when they are there: trends, scores,
   * trendlineRows, rangeRows, levels, rsi, volume, dips, fives (src/data/, one of each name).
   */
  constructor({ structures = null, trends = null, scores = null, trendlineRows = null, rangeRows = null, levels = null, rsi = null, volume = null, dips = null, fives = null } = {}) {
    Object.assign(this, { structures, volume });
    const mine = (x, list) => (x && x.list === list ? x : undefined);
    const own = {}, once = (what, list, make) => (mine(own[what], list) ?? (own[what] = { list, out: make() })).out; // M5's own two that no feed keeps: once a candle
    this.kept = {
      trend: (tf, list) => mine(trends?.cache?.[tf], list)?.history,
      score: (tf, list) => mine(scores?.histories?.[tf], list)?.history,
      structure: (tf, list) => (tf === 'M5' ? once(tf, list, () => structureOf(list, M5)) : structures?.state?.[tf]?.candles === list ? structures.state[tf].structure : null) ?? undefined,
      range: (tf, list) => (tf === 'M5' ? once('range', list, () => rangeNews(list, M5)) : mine(rangeRows?.rows?.[tf], list)?.news) ?? undefined,
      lines: (tf, list) => mine(trendlineRows?.rows?.[tf], list)?.history ?? undefined,
      level: (T5, m15) => (levels?.cache?.closeT === T5 && levels.cache.key.startsWith(`${T5}|${m15.at(-1).t}|`) ? levels.cache : undefined),
      rsi: (history, m15) => (rsi?.last?.history === history && rsi.last.m15 === m15 ? rsi.last.judged : undefined),
      dip: (T5, m15, m5) => (dips?.last?.T === T5 && dips.last.list === m5 && dips.last.m15 === m15 ? dips.last : undefined),
      five: (T, m1, m15, m5) => fives?.kept?.find((x) => x.T === T && x.m1 === m1 && x.m15 === m15 && x.m5 === m5),
    };
    this.last = null;
  }

  /**
   * The volume engine's history as its line reads it, each close from the source settled for it (src/data/volumeFeed.js): undefined without that feed (the spot
   * alone then), null while it is not settled for the newest close: the futures' candle is on its way.
   */
  #flow(T5, judged) {
    const V = this.volume, of = (src) => (V.read[src]?.of[0] === judged ? V.read[src].H : null);
    if (!V) return undefined;
    const src = V.sources.get(T5 - M5), H = src && judged ? of(src) : null;
    if (!H) return null;
    const from = judged.rows.slice(-H.rows.length).map((r) => V.sources.get(r.t)), other = src === 'both' ? 'spot' : 'both';
    return from.every((x) => x === src) ? H : { ...H, rows: from.map((x, k) => of(x === src ? src : other)?.rows[k] ?? null) };
  }

  /**
   * What the picture shows: { bull, bear, neutral (whole numbers, 100 in all; null: not known), lit, main, back }, the same object until a new minute's score is there.
   * now: the market's clock; live: the data is live; ctx: the M5 engine's context of its running candle, or null.
   */
  value({ now, live = false, ctx = null } = {}) {
    if (!live || !Number.isFinite(now)) return NOTHING;
    const m1 = this.structures?.state?.M1?.candles, m15 = this.structures?.state?.M15?.candles, T = m1?.length ? m1.at(-1).t + M1 : null;
    if (T !== null && T <= now && this.last?.T !== T && ctx?.openTime === candleStart(T, M5) && m15?.length) {
      const T5 = candleStart(T, M5), flow = this.#flow(T5, this.kept.rsi(ctx.rsi, m15));
      // (the futures' volume comes a few seconds after a close, and once after the page opens: the last score stays until it is there)
      const wait = flow === null && (now < T5 + FLOW_FUTURES_MS || this.volume.futures?.loading), facts = wait ? null : marketFacts({ T, m1, m15, ctx, kept: this.kept, flow });
      if (facts) {
        const s = marketScore(facts);
        this.last = { T, facts, score: s, shown: shownOf(s) };
      }
    }
    return this.last && this.last.T >= candleStart(now, M1) - M1 ? this.last.shown : NOTHING;
  }

  /** The latest score with every engine's part in it (marketPercents' ledger) and the facts it was made of: why the numbers are what they are; null before the first. */
  explain() {
    return this.last && { T: this.last.T, ...this.last.score, facts: this.last.facts };
  }
}
