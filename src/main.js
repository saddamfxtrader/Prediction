import { MarketDataManager } from './data/marketData.js';
import { FloatingWindow } from './ui/floatingWindow.js';
import { RenderLoop } from './ui/renderLoop.js';
import { SessionBar } from './ui/sessionBar.js';
import { ChartBoard } from './ui/chartBoard.js';
import { chartOf, statusOf, volOf } from './ui/pipDraw.js';
import { volatilityNow, elapsedShare } from './analyzers/volatility.js';
import { TrendFeed } from './data/trendFeed.js';
import { StructureFeed } from './data/structureFeed.js';
import { RsiFeed } from './data/rsiFeed.js';
import { VolumeFeed } from './data/volumeFeed.js';
import { FuturesFeed, FUTURES_REST } from './data/futuresFeed.js';
import { LevelFeed } from './data/levelFeed.js';
import { ScoreFeed } from './data/scoreFeed.js';
import { FiveFeed } from './data/fiveFeed.js';
import { TrendlineFeed } from './data/trendlineFeed.js';
import { TimesFeed } from './data/timesFeed.js';
import { DivergenceFeed } from './data/divergenceFeed.js';
import { DoubleFeed } from './data/doubleFeed.js';
import { PatternFeed } from './data/patternFeed.js';
import { TenFeed } from './data/tenFeed.js';
import { MidlineFeed } from './data/midlineFeed.js';
import { MoveFeed } from './data/moveFeed.js';
import { oddsNow } from './analyzers/closeOdds.js';
import { FootFeed } from './data/footFeed.js';
import { WhaleFeed } from './data/whaleFeed.js';
import { AbsorbFeed } from './data/absorbFeed.js';
import { TouchFeed } from './data/touchFeed.js';
import { LiquidityFeed } from './data/liquidityFeed.js';
import { OverheatFeed } from './data/overheatFeed.js';
import { StretchFeed, recentStretch } from './data/stretchFeed.js';
import { PatternScoreFeed } from './data/patternScoreFeed.js';
import { BreakFeed } from './data/breakFeed.js';
import { SmcFeed } from './data/smcFeed.js';
import { EventClock } from './analyzers/eventClock.js';
import { candleReading } from './analyzers/candlePatterns.js';
import { leanMeter } from './analyzers/lean.js';
import { CHART_CANDLES } from './config.js';
import { fiveScores } from './analyzers/five.js';
import { heatAt } from './analyzers/overheat.js';
import { Speaker, BreakoutSound, ConfirmedSound, FiveSound, CONFIRMED_SOUND } from './ui/sound.js';
import { SmcSound } from './ui/sound.js';

/*
 * One window: the trading sessions, under them the floating window's picture as the dashboard's chart
 * (scrolled and zoomed with a finger or the mouse, src/ui/chartBoard.js), and Pop out, on one market feed
 * (M5 for the chart and its ranges; the meter under it also reads M1 to H4). A range breakout plays its sound once,
 * and so do a new five-minute call and SMC Confluence's; the trend's CONFIRMED only when its switch is on (src/ui/sound.js).
 */
const win = document.getElementById('app-window');
const sessions = new SessionBar(win.querySelector('[data-ref="sessions"]'));
const board = new ChartBoard(win.querySelector('[data-ref="board"]'), { body: win.querySelector('.body') });

/** Live data: connected, rebuilt and trading. Otherwise the floating window is dimmed. */
const isLive = (e) => e.status.connection === 'live' && e.synced && !e.isStale() && Boolean(e.session);

/** The M5 engine's finished candles when they reach up to its running one, else null. */
const m5Candles = (e) => (e.session && e.ctx?.openTime === e.session.openTime ? { history: e.ctx.history } : null);

let floating = null;
const speaker = new Speaker(), breakoutSound = new BreakoutSound({ speaker }), confirmedSound = new ConfirmedSound({ speaker });
const fiveSound = new FiveSound({ speaker });
const smcSound = new SmcSound({ speaker });

// Draw about twice a second: on live messages when the last drawing is 500 ms old, and
// within 400 ms of any other change (the timer is the backup). The floating window follows.
const loop = new RenderLoop(() => {
  sessions.render(market.now());
  const m5 = market.engines.M5;
  breakoutSound.check(m5.session, m5.tf.ms);
  if (CONFIRMED_SOUND) confirmedSound.check(trends.card({ now: market.now(), m5: m5Candles(m5) }).sound);
  fiveSound.check(fiveNow(m5));
  board.refresh(boardModel);
  floating?.refreshPip();
  smcSound.check(smcNow(m5) && smcFeed.news(), market.now()); // after the pictures: the feeds it reads have then kept what is of the same candles
});

const market = new MarketDataManager({ onChange: () => loop.change(), onData: () => loop.data() });
/** The E / I structure of M1 and M15 (their own candles; M5's comes from the M5 engine above, as the chart shows it). */
const structures = new StructureFeed({ now: () => market.now(), onChange: () => loop.change() });
/** The trend engine (ADX v2) of M1, M5 and M15: the finished candles of the two above, asks for nothing. */
const trends = new TrendFeed({ structures });
/** The RSI engine (M5 pullbacks): reads the M5 engine's candles and the M15 ones above, asks for nothing. */
const rsiFeed = new RsiFeed({ structures });
/** The futures' volume, for the volume engine alone: two requests at the start, then one connection. */
const futures = new FuturesFeed({ now: () => market.now(), onChange: () => loop.change() });
/** The volume engine (FLOW): the same candles' volumes, the kept seconds and the futures' volume, inside the RSI engine's setup. */
const volumeFeed = new VolumeFeed({ structures, seconds: market.seconds, futures });
/** The structure score (Bearish % and Bullish %; SMC Confluence reads what it keeps, the meter has each timeframe's own): the same finished candles of M1 and M15 and the M5 engine's, asks for nothing. */
const scoreFeed = new ScoreFeed({ structures });
/** The five-minute call (its sound; the meter reads the model's bare sum): the finished candles of M1 and M15 above and the M5 engine's, asks for nothing. */
const fiveFeed = new FiveFeed({ structures });
/** What it says for this minute; nothing while the data is not live. */
const fiveNow = (e) => (isLive(e) ? fiveFeed.value({ now: market.now(), m5: m5Candles(e) }) : null);
/** The key-level engine: the same finished candles and the M5 ranges, asks for nothing. */
const levelFeed = new LevelFeed({ structures });
/** The micro-trendline engine: the M5 engine's finished candles (its context) and the running candle, asks for nothing. */
const trendlineFeed = new TrendlineFeed();
/** What each timeframe from M1 to H4 says, for the meter's table: the candles above, and those of M3, M30, H1, H2 and H4, asked for once and then after each of their closes. */
const timesFeed = new TimesFeed({ structures, seconds: market.seconds, now: () => market.now(), onChange: () => loop.change() });
/** The regular divergences of M1, M5 and M15 (the meter's DIV): the same finished M1 and M15 candles, the M5 engine's and the kept seconds, asks for nothing. */
const divergenceFeed = new DivergenceFeed({ structures, seconds: market.seconds });
/** The double top / bottom engine: the M5 engine's finished candles (its context) and the running candle, asks for nothing. */
const doubleFeed = new DoubleFeed();
/** The head & shoulders, flag, triple top, triangle / wedge and pennant engines: the same finished candles and the running candle, asks for nothing; a double top / bottom goes first. */
const patternFeed = new PatternFeed();
/** The two of them for the picture, ctx the M5 engine's context (null: not of the running candle): a double top that has become a triple top is the triple's alone. */
function patternsNow(ctx, running) {
  const doubles = doubleFeed.value({ history: ctx?.dbl ?? null, running });
  const patterns = patternFeed.value({ hs: ctx?.hs, flag: ctx?.flag, triple: ctx?.triple, triangle: ctx?.triangle, pennant: ctx?.pennant, running, doubles });
  return { doubles: patternFeed.over ? { ...doubles, pat: null } : doubles, patterns };
}
/** The ten snap-back engines (whether price has run too far, the meter's TEN): the closed candles of M1, M5 and M15 above and the kept seconds; asks once for the seconds before the page was opened, and the futures three small things an M5 candle. */
const tenFeed = new TenFeed({ structures, seconds: market.seconds, ask: (from, to) => market.rest.klineRange('1s', 1000, from, to), futures: FUTURES_REST, now: () => market.now(), onChange: () => loop.change() });
/** What they say of the last closed M5 candle; not known while the data is not live. */
const tenNow = (e) => tenFeed.value({ live: isLive(e), ctx: e.ctx?.openTime === e.session?.openTime ? e.ctx : null });
/** The Midline engine (how many of its indicators say BUY and how many SELL, the meter's VOTE): the M5 engine's finished candles and a few free addresses, asked at most once a candle. */
const midlineFeed = new MidlineFeed({ futures: FUTURES_REST, onChange: () => loop.change() });
/** What it says for the last closed M5 candle; not known while the data is not live. */
const midlineNow = (e) => midlineFeed.value({ now: market.now(), live: isLive(e), ctx: e.ctx?.openTime === e.session?.openTime ? e.ctx : null });
/** The Expected Move (how far price is likely to go in 15 minutes, the ±% on the chart's top line): the M5 engine's finished candles, asks for nothing. */
const moveFeed = new MoveFeed();
/** The Footprint (who presses in the running candles of M1 to H4, the meter's row FOOT): the E / I structure's M1 candles and the kept seconds of the running M15 candle; asks once for those before the running M5 candle when they are not there. */
const footFeed = new FootFeed({ seconds: market.seconds, structures, now: () => market.now() });
/** The Whale Tracker (whether the big traders bought or sold more in the same eight candles, the meter's WHAL): the kept seconds; asks once for those of the running H4 candle that were before the page was opened. */
const whaleFeed = new WhaleFeed({ seconds: market.seconds, ask: (from, to) => market.rest.klineRange('1s', 1000, from, to), now: () => market.now() });
/** The Level Absorption (how much came at the key level and whether it held, on M1 to H4: the wall and the eight tiles at the level's label, and the meter's HITS): the finished candles of M1 and M15 above and the other timeframes' below, asks for nothing. */
const absorbFeed = new AbsorbFeed({ structures, times: timesFeed, now: () => market.now() });
/** The Touch Probability (the chance that price touches the key level within 30 minutes, the ring in the meter's PLACE): the same finished M1 candles, the Expected Move's size and the kept seconds, asks for nothing. */
const touchFeed = new TouchFeed({ structures, seconds: market.seconds, now: () => market.now() });
/** The Break Watch (what became of the last breaks of the key level, on M1 to H4: the dotted lines on the chart, and the meter's BRK): the same finished M1 and M15 candles and the M5 engine's, asks for nothing. */
const breakFeed = new BreakFeed({ structures, now: () => market.now() });
/** Draw on Liquidity (which of the two nearest untouched M15 swings price reaches first, the meter's LIQ): the same finished M15 candles and the M5 engine's, asks for nothing. */
const liquidityFeed = new LiquidityFeed({ structures, now: () => market.now() });
/** Overheat (price has run one way on M1 until it is hot, and is said to go back in the next five minutes; the meter's HEAT is how hot it is at any time): the same finished M1 candles, asks for nothing. */
const overheatFeed = new OverheatFeed({ structures, now: () => market.now() });
/** The four Stretch Channels (how far price has run from its usual place, by AVG, RSI, HEAT and FAIR: the strip right under the candles): the M5 engine's finished candles, the same finished M1 ones and the kept seconds; asks once for the M1 candles before those. */
const stretchFeed = new StretchFeed({ structures, seconds: market.seconds, ask: (from, to) => market.rest.klineRange('1m', 60_000, from, to), now: () => market.now(), onChange: () => loop.change() });
/** The Pattern Engine (the patterns of H4, H1, M30, M15, M5 and M1 and what they say together: the meter's rows PATTERN and ALSO): the finished M1 and M15 candles the others read and the M5 engine's; asks for the M30, H1 and H4 ones once, then after each of their closes. */
const patternScoreFeed = new PatternScoreFeed({ structures, now: () => market.now(), onChange: () => loop.change() });
/** SMC Confluence (the order of events by the rules of Smart Money Concepts, ten layers of it, and one answer: the strip left of the candles, the gap under them and, while a signal is new, the plate): the same finished candles and what the feeds above keep of them; asks for ETH's M5 candles once an M5 candle and for BTC's daily ones once a day. */
const smcFeed = new SmcFeed({ structures, scores: scoreFeed, levels: levelFeed, liquidity: liquidityFeed, now: () => market.now(), onChange: () => loop.change() });
/** What it says now, for its sound; nothing while the data is not live. */
const smcNow = (e) => smcFeed.value({ live: isLive(e), ctx: e.ctx?.openTime === e.session?.openTime ? e.ctx : null });
/** The Event Risk Clock (an event of known time that is near, on the chart's top line): the exchange's time and its own list of days, asks for nothing. */
const eventClock = new EventClock({ now: () => market.now() });

/** Two bare numbers the meter reads: the five-minute model's sum at the last whole minute and how hot the run is (its engines above only say when it is much); new once a minute, when the minute's M1 candle has come. */
let bare = { m1: null, m15: null, five: null, heat: null };
function bareNow(live) {
  const m1 = overheatFeed.candles({ live }), m15 = structures.state.M15?.candles;
  if (!m1?.length) return {};
  if (bare.m1 !== m1 || bare.m15 !== m15) bare = { m1, m15, five: fiveScores(m1, m15 ?? [], m1.at(-1).t + 60_000)?.[0]?.score ?? null, heat: heatAt(m1) };
  return bare;
}

/**
 * The picture: the M5 chart with its running candle, the ranges of the trend now, the lines of the latest I and E CHoCH and BOS, the micro trendlines, the key level (its line, its label and the
 * Level Absorption's tiles of M1 to H4), what became of its last breaks (the Break Watch's dotted lines, M1 to H4), SMC Confluence and the time left until that candle closes (on the market's
 * clock); right under the candles the four Stretch Channels (src/data/stretchFeed.js); and under it the meter (src/analyzers/lean.js), where every other signal is: which way it leans and how much, and for M1 to H4 what each timeframe says. On its top line the status badge (the data's state, also without a
 * candle yet). What the meter is made of:
 *  - of each timeframe from M1 to H4 (src/data/timesFeed.js): the trend's Micro, Middle and Main, I and E CHoCH and BOS, the trendlines, the range, the pattern and the Footprint (src/data/footFeed.js, new once a second);
 *  - MONEY: the Whale Tracker (src/data/whaleFeed.js), the volume engine (src/data/volumeFeed.js), the Level Absorption (src/data/absorbFeed.js) and the Close Odds (src/analyzers/closeOdds.js);
 *  - POWER: RSI 3, 7 and 14 and the M5 pullback (src/data/rsiFeed.js), the Midline's indicators (src/data/midlineFeed.js) and the newest candle pattern (src/analyzers/candlePatterns.js);
 *  - PLACE: the key level (src/data/levelFeed.js) with the Touch Probability (src/data/touchFeed.js), the Break Watch (src/data/breakFeed.js) and Draw on Liquidity (src/data/liquidityFeed.js);
 *  - RETURN: the ten snap-back engines (src/data/tenFeed.js), Overheat, the five-minute model and the divergences of M1, M5 and M15 (src/data/divergenceFeed.js);
 *  - without a side: the volatility (the level of the finished candles lifted by how far the running one has gone), the Expected Move (src/data/moveFeed.js) and the Event Risk Clock (src/analyzers/eventClock.js);
 *  - the patterns of M1 to H4 by their codes, and a second one of each: the Pattern Engine's (src/data/patternScoreFeed.js; M3 and H2: src/data/timesFeed.js), M5's second from its own engines (the double top / bottom's, the other shapes' and the candle patterns').
 * Whatever is not known, or while the data is not live, says nothing. Only discrete values go in, so a picture that did not change is not painted again.
 */
function pipModel() {
  const e = market.engines.M5, ses = e.session, live = isLive(e);
  const status = statusOf({ connection: e.status.connection, session: Boolean(ses), synced: e.synced, stale: e.isStale() });
  boardChart = null;
  scoreFeed.value({ now: market.now(), m5: e.ctx?.closed ?? null }); // (SMC Confluence reads what it keeps)
  if (!ses) return { live: false, status, smcSignal: null, stretch: null, meter: leanMeter({ live: false }) };
  const c = live ? e.price : ses.current;
  const running = { t: ses.openTime, o: ses.open, h: Math.max(ses.high, c), l: Math.min(ses.low, c), c };
  const fresh = e.ctx?.openTime === ses.openTime, ctx = fresh ? e.ctx : null, now = market.now();
  const left = (ses.openTime + e.tf.ms - now) / 1000;
  const rsi = rsiFeed.value({ now, m5: ctx ? { history: ctx.rsi, running } : null });
  const { rows } = trends.value({ now, m5: ctx ? { history: ctx.history, running } : null });
  const level = levelFeed.value({ now, price: c, running, ranges: ses.ranges });
  const candle = ctx ? candleReading(ctx.cand, ctx.eng) : null; // the candle patterns: the newest engulfing, pin bar or star, and the inside bar
  const move = moveFeed.value({ live, ctx, running }), foot = footFeed.value({ live, openTime: ses.openTime }), liquidity = liquidityFeed.value({ live, ctx, running });
  const said = {
    live, rsi, flow: volumeFeed.value({ now, judged: rsi && rsiFeed.last?.judged, rsi }), level, move, foot, liquidity, ...patternsNow(ctx, running), engulfing: candle?.turn ?? null, inside: candle?.inside ?? null,
    divRows: divergenceFeed.value({ now, m5: ctx?.closed ?? null }), ten: tenNow(e), midline: midlineNow(e), whale: whaleFeed.value({ live }), absorb: absorbFeed.value({ live, level }), touch: touchFeed.value({ live, level, move }), breaks: breakFeed.value({ live, ctx }),
    event: eventClock.value({ live }), odds: oddsNow({ live, move, running, left }), patternScore: patternScoreFeed.value({ live, ctx, running }), vol: live ? volOf(volatilityNow(ctx?.vol ?? null, running, elapsedShare(left * 1000, e.tf.ms))) : null,
  };
  const times = timesFeed.value({ m5: ctx?.closed ?? null, smc: ses.smc, trend: rows });
  const stretch = stretchFeed.value({ closed: ctx?.closed ?? null, price: c, live });
  boardChart = { history: ctx?.history ?? [], running, ranges: ses.ranges, left, stretch, structure: ses.smc };
  return { live, status, chart: chartOf(ctx?.recent ?? [], running, 'M5', ses.ranges, left, ses.smc), level, touch: said.touch, absorb: said.absorb, breaks: breakFeed.times({ live, ctx }), trendlines: trendlineFeed.value({ history: ctx?.tl ?? null, running }), smcSignal: smcNow(e), stretch: recentStretch(stretch, CHART_CANDLES + 1), meter: leanMeter(said, times, bareNow(live)) };
}

/** The dashboard chart's own candles (every finished one of the download, to scroll back), from the latest picture model. */
let boardChart = null;
/**
 * The picture model, made once for the floating window and the dashboard when both draw at about the same
 * time (within 150 ms): the engines' feeds keep their last reading, so they are read once per drawing.
 */
let shared = { at: -Infinity, model: null };
function sharedModel() {
  const t = performance.now();
  if (!shared.model || t - shared.at > 150) shared = { at: t, model: pipModel() };
  return shared.model;
}
/** The dashboard's picture: the floating window's model, its chart and its Stretch Channels with every finished candle (chartBoard scrolls it). */
function boardModel() {
  const m = sharedModel(), b = boardChart;
  return m.chart && b ? { ...m, stretch: b.stretch, chart: chartOf(b.history, b.running, 'M5', b.ranges, b.left, b.structure) } : m;
}

floating = new FloatingWindow(win, { pipSource: sharedModel });
market.start();
structures.start();
timesFeed.start();
market.ready.finally(() => futures.start()); // on the market's clock

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
