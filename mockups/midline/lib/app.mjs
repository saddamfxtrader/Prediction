/*
 * The app at a moment (Node only): the finished candles and the running candle's seconds given to the app's own engines and feeds (src/, only read) as
 * src/main.js pipModel() does → the very model the app would draw. Without the futures' volume (not served here): FLOW reads the spot alone.
 */
import { buildContext } from '../../../src/session/context.js'; import { CandleSession, replay } from '../../../src/session/candleSession.js'; import { TIMEFRAMES, CHART_CANDLES } from '../../../src/config.js';
import { volatilityHistory, volatilityNow, elapsedShare } from '../../../src/analyzers/volatility.js'; import { rsiHistory } from '../../../src/analyzers/rsi.js'; import { trendlineHistory } from '../../../src/analyzers/trendlines.js'; import { doubleHistory } from '../../../src/analyzers/doubles.js';
import { hsHistory } from '../../../src/analyzers/headShoulders.js'; import { flagHistory } from '../../../src/analyzers/flags.js'; import { engulfHistory, engulfReading } from '../../../src/analyzers/engulfing.js'; import { structureOf } from '../../../src/analyzers/structure.js';
import { TrendFeed } from '../../../src/data/trendFeed.js'; import { ScoreFeed } from '../../../src/data/scoreFeed.js'; import { TrendlineFeed } from '../../../src/data/trendlineFeed.js'; import { TrendlineRowFeed } from '../../../src/data/trendlineRowFeed.js'; import { RangeRowFeed } from '../../../src/data/rangeRowFeed.js';
import { LevelFeed } from '../../../src/data/levelFeed.js'; import { RsiFeed } from '../../../src/data/rsiFeed.js'; import { VolumeFeed } from '../../../src/data/volumeFeed.js'; import { FiveFeed } from '../../../src/data/fiveFeed.js'; import { DipFeed } from '../../../src/data/dipFeed.js'; import { DoubleFeed } from '../../../src/data/doubleFeed.js';
import { PatternFeed } from '../../../src/data/patternFeed.js'; import { MarketScoreFeed } from '../../../src/data/marketScoreFeed.js'; import { chartOf, smcOf, trendOf, statusOf, volOf } from '../../../src/ui/pipDraw.js';
const MS = { M1: 6e4, M5: 3e5, M15: 9e5 }, KEPT = 999;

/** C: { M1, M5, M15 } the candles; secs: the running candle's 1-second candles; now: the moment. → { wide (the floating window's model), board (the dashboard's) } */
export function modelsAt(C, secs, now) {
  const done = (id) => C[id].filter((b) => b.t + MS[id] <= now).slice(-KEPT), T = Math.floor(now / MS.M5) * MS.M5, m5 = done('M5'), history = m5.map(({ t, o, h, l, c }) => ({ t, o, h, l, c })), recent = history.slice(-CHART_CANDLES);
  const S = { state: Object.fromEntries(['M1', 'M15'].map((id) => { const candles = done(id); return [id, { candles, last: candles.at(-1).t, structure: structureOf(candles, MS[id]) }]; })) }; S.value = () => ({ M1: S.state.M1.structure, M15: S.state.M15.structure });
  const bars = secs.filter((b) => b.t >= T && b.t + 1000 <= now).map((b) => ({ ...b, n: b.v > 0 ? 1 : 0 })), byT = new Map(bars.map((b) => [b.t, b])), seconds = { bars: { get: (t) => byT.get(t) } };
  const context = buildContext({ openTime: T, candles: m5 }), ctx = { openTime: T, context, history, closed: m5, vol: volatilityHistory(m5), rsi: rsiHistory(m5, MS.M5), tl: trendlineHistory(m5), dbl: doubleHistory(m5), hs: hsHistory(m5), flag: flagHistory(m5), eng: engulfHistory(m5) };
  const ses = new CandleSession(T, bars[0].o, context, TIMEFRAMES.M5); replay(ses, bars.filter((b) => b.n));
  const c = ses.current, running = { t: T, o: ses.open, h: Math.max(ses.high, c), l: Math.min(ses.low, c), c }, left = (T + MS.M5 - now) / 1000;
  const trends = new TrendFeed({ structures: S }), scores = new ScoreFeed({ structures: S }), rsi = new RsiFeed({ structures: S }), volume = new VolumeFeed({ structures: S, seconds, futures: null }), dips = new DipFeed({ structures: S }), fives = new FiveFeed({ structures: S }), levels = new LevelFeed({ structures: S });
  const trendlineRows = new TrendlineRowFeed({ structures: S, seconds }), rangeRows = new RangeRowFeed({ structures: S, seconds }), marketFeed = new MarketScoreFeed({ structures: S, trends, scores, trendlineRows, rangeRows, levels, rsi, volume, dips, fives });
  const score = scores.value({ now, m5: m5 }), r = rsi.value({ now, m5: { history: ctx.rsi, running } }), { rows, adx } = trends.value({ now, m5: { history, running } }), dip = dips.value({ now, m5: { history } }), doubles = new DoubleFeed().value({ history: ctx.dbl, running });
  const wide = { live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(recent, running, 'M5', ses.ranges, left, ses.smc), smc: smcOf({ ...S.value(), M5: ses.smc }), score,
    trend: trendOf(rows, trends.card({ now, m5: { history } }).hint), adx: adx && { ...adx, rows: adx.rows.slice(-recent.length) }, vol: volOf(volatilityNow(ctx.vol, running, elapsedShare(left * 1000, MS.M5))), rsi: r,
    flow: volume.value({ now, judged: r && rsi.last?.judged, rsi: r }), level: levels.value({ now, price: c, running, ranges: ses.ranges }), trendlines: new TrendlineFeed().value({ history: ctx.tl, running }),
    trendlineRows: trendlineRows.value({ now }), rangeRows: rangeRows.value({ now }), doubles, patterns: new PatternFeed().value({ hs: ctx.hs, flag: ctx.flag, running, doubles }), engulfing: engulfReading(ctx.eng), dip, five: fives.value({ now, m5: { history }, dip }) };
  wide.market = marketFeed.value({ now, live: true, ctx });
  return { wide, board: { ...wide, chart: chartOf(history, running, 'M5', ses.ranges, left, ses.smc), adx } };
}
