import { MarketDataManager } from './data/marketData.js';
import { FloatingWindow } from './ui/floatingWindow.js';
import { RenderLoop } from './ui/renderLoop.js';
import { SessionBar } from './ui/sessionBar.js';
import { ChartBoard } from './ui/chartBoard.js';
import { chartOf, smcOf, trendOf, statusOf, volOf } from './ui/pipDraw.js';
import { volatilityNow, elapsedShare } from './analyzers/volatility.js';
import { TrendFeed } from './data/trendFeed.js';
import { StructureFeed } from './data/structureFeed.js';
import { RsiFeed } from './data/rsiFeed.js';
import { VolumeFeed } from './data/volumeFeed.js';
import { FuturesFeed, FUTURES_REST } from './data/futuresFeed.js';
import { LevelFeed } from './data/levelFeed.js';
import { ScoreFeed } from './data/scoreFeed.js';
import { DipFeed } from './data/dipFeed.js';
import { FiveFeed } from './data/fiveFeed.js';
import { TrendlineFeed } from './data/trendlineFeed.js';
import { TrendlineRowFeed } from './data/trendlineRowFeed.js';
import { RangeRowFeed } from './data/rangeRowFeed.js';
import { RowLeanFeed } from './data/rowLeanFeed.js';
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
import { PatternScoreFeed } from './data/patternScoreFeed.js';
import { BreakFeed } from './data/breakFeed.js';
import { SmcFeed } from './data/smcFeed.js';
import { EventClock } from './analyzers/eventClock.js';
import { candleReading } from './analyzers/candlePatterns.js';
import { Speaker, BreakoutSound, ConfirmedSound, DipSound, FiveSound, chaseNow, CONFIRMED_SOUND } from './ui/sound.js';
import { SmcSound } from './ui/sound.js';

/*
 * One window: the trading sessions, under them the floating window's picture as the dashboard's chart
 * (scrolled and zoomed with a finger or the mouse, src/ui/chartBoard.js), and Pop out, on one market feed
 * (M5 for the chart and its ranges; its E / I line also shows M1 and M15). A range breakout plays its sound once (not in
 * DON'T CHASE), and so do a DIP and a new five-minute call; the trend card's CONFIRMED only when its switch is on (src/ui/sound.js).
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
const dipSound = new DipSound({ speaker });
const fiveSound = new FiveSound({ speaker });
const smcSound = new SmcSound({ speaker });

// Draw about twice a second: on live messages when the last drawing is 500 ms old, and
// within 400 ms of any other change (the timer is the backup). The floating window follows.
const loop = new RenderLoop(() => {
  sessions.render(market.now());
  const m5 = market.engines.M5;
  breakoutSound.check(m5.session, m5.tf.ms, chaseNow({ now: market.now(), live: isLive(m5), m5: m5Candles(m5), m15: structures.state.M15?.candles, dip: dipNow(m5) }));
  if (CONFIRMED_SOUND) confirmedSound.check(trends.card({ now: market.now(), m5: m5Candles(m5) }).sound);
  dipSound.check(dipNow(m5));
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
/** The structure score (Bearish % and Bullish % beside the E / I line): the same finished candles of M1 and M15 and the M5 engine's, asks for nothing. */
const scoreFeed = new ScoreFeed({ structures });
/** DIP and DON'T CHASE: the M5 engine's finished candles and the M15 ones above, asks for nothing. */
const dipFeed = new DipFeed({ structures });
/** What it says now; nothing while the data is not live. */
const dipNow = (e) => (isLive(e) ? dipFeed.value({ now: market.now(), m5: m5Candles(e) }) : null);
/** The five-minute call: the finished candles of M1 and M15 above and the M5 engine's, asks for nothing. */
const fiveFeed = new FiveFeed({ structures });
/** What it says for this minute; nothing while the data is not live. */
const fiveNow = (e) => (isLive(e) ? fiveFeed.value({ now: market.now(), m5: m5Candles(e), dip: dipNow(e) }) : null);
/** The key-level engine: the same finished candles and the M5 ranges, asks for nothing. */
const levelFeed = new LevelFeed({ structures });
/** The micro-trendline engine: the M5 engine's finished candles (its context) and the running candle, asks for nothing. */
const trendlineFeed = new TrendlineFeed();
/**
 * The micro trendlines of M1 and M15 for the two rows of words under the volatility's row (with the ranges' rows the only thing of M1 and
 * M15 in the chart's box, and never among its candles): the same candles and the kept seconds, asks for nothing.
 */
const trendlineRowFeed = new TrendlineRowFeed({ structures, seconds: market.seconds });
/** The ranges of M1 and M15 for the two rows under those, by the M5 ranges' own engine: the same candles and the kept seconds, asks for nothing. */
const rangeRowFeed = new RangeRowFeed({ structures, seconds: market.seconds });
/** Which way each of those four rows leans (the arrow and the % right before its M1 / M15): read from the rows themselves, asks for nothing. */
const rowLeanFeed = new RowLeanFeed({ structures, ranges: rangeRowFeed });
/** The regular divergences of M1, M5 and M15 for the three rows under those four: the same finished M1 and M15 candles, the M5 engine's and the kept seconds, asks for nothing. */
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
/** The ten snap-back engines (whether price has run too far, on the chart's top line): the closed candles of M1, M5 and M15 above and the kept seconds; asks once for the seconds before the page was opened, and the futures three small things an M5 candle. */
const tenFeed = new TenFeed({ structures, seconds: market.seconds, ask: (from, to) => market.rest.klineRange('1s', 1000, from, to), futures: FUTURES_REST, now: () => market.now(), onChange: () => loop.change() });
/** What they say of the last closed M5 candle; not known while the data is not live. */
const tenNow = (e) => tenFeed.value({ live: isLive(e), ctx: e.ctx?.openTime === e.session?.openTime ? e.ctx : null });
/** The Midline engine (the BUY and SELL cards on the chart's top line): the M5 engine's finished candles and a few free addresses, asked at most once a candle. */
const midlineFeed = new MidlineFeed({ futures: FUTURES_REST, onChange: () => loop.change() });
/** What it says for the last closed M5 candle; not known while the data is not live. */
const midlineNow = (e) => midlineFeed.value({ now: market.now(), live: isLive(e), ctx: e.ctx?.openTime === e.session?.openTime ? e.ctx : null });
/** The Expected Move (how far price is likely to go in 15 minutes, the bar right of the candles): the M5 engine's finished candles, asks for nothing. */
const moveFeed = new MoveFeed();
/** The Footprint (who presses in the running candles of M1 to H4, the column left of the candles): the E / I structure's M1 candles and the kept seconds of the running M15 candle; asks once for those before the running M5 candle when they are not there. */
const footFeed = new FootFeed({ seconds: market.seconds, structures, now: () => market.now() });
/** The Whale Tracker (whether the big traders bought or sold more in the same eight candles, the row under that column): the kept seconds; asks once for those of the running H4 candle that were before the page was opened. */
const whaleFeed = new WhaleFeed({ seconds: market.seconds, ask: (from, to) => market.rest.klineRange('1s', 1000, from, to), now: () => market.now() });
/** The Level Absorption (how much came at the key level and whether it held, on M1, M5 and M15: the wall on its line and the row at its label): the finished candles of M1 and M15 above, asks for nothing. */
const absorbFeed = new AbsorbFeed({ structures, now: () => market.now() });
/** The Touch Probability (the chance that price touches the key level within 30 minutes, in the level's label): the same finished M1 candles, the Expected Move's size and the kept seconds, asks for nothing. */
const touchFeed = new TouchFeed({ structures, seconds: market.seconds, now: () => market.now() });
/** The Break Watch (what became of the last breaks of the key level, the beads and the word at the broken price): the same finished M1 and M15 candles and the M5 engine's, asks for nothing. */
const breakFeed = new BreakFeed({ structures, now: () => market.now() });
/** Draw on Liquidity (which of the two nearest untouched M15 swings price reaches first, the tile left of the Close Odds, and the arrow heads right of the candles): the same finished M15 candles and the M5 engine's, asks for nothing. */
const liquidityFeed = new LiquidityFeed({ structures, now: () => market.now() });
/** Overheat (price has run one way on M1 until it is hot, and is said to go back in the next five minutes: the tile with the flame left of the other two, and the glow behind the run's candles): the same finished M1 candles, asks for nothing. */
const overheatFeed = new OverheatFeed({ structures, now: () => market.now() });
/** The Pattern Engine (the patterns of H4, H1, M30, M15, M5 and M1 and what they say together: the line right under the chart): the finished M1 and M15 candles the others read and the M5 engine's; asks for the M30, H1 and H4 ones once, then after each of their closes. */
const patternScoreFeed = new PatternScoreFeed({ structures, now: () => market.now(), onChange: () => loop.change() });
/** SMC Confluence (the order of events by the rules of Smart Money Concepts, ten layers of it, and one answer: the strip left of the candles, the gap under them and, while a signal is new, the plate): the same finished candles and what the feeds above keep of them; asks for ETH's M5 candles once an M5 candle and for BTC's daily ones once a day. */
const smcFeed = new SmcFeed({ structures, scores: scoreFeed, levels: levelFeed, liquidity: liquidityFeed, now: () => market.now(), onChange: () => loop.change() });
/** What it says now, for its sound; nothing while the data is not live. */
const smcNow = (e) => smcFeed.value({ live: isLive(e), ctx: e.ctx?.openTime === e.session?.openTime ? e.ctx : null });
/** The Event Risk Clock (an event of known time that is near, the small tile under the Footprint's column): the exchange's time and its own list of days, asks for nothing. */
const eventClock = new EventClock({ now: () => market.now() });

/**
 * The floating window's picture: the M5 chart with its running candle, the ranges of the trend
 * now, the lines of the latest I and E CHoCH and BOS and the time left until that candle closes (on the
 * market's clock), the E / I structure of M1, M5 and M15 on one line, and right above that line the
 * trend of M1, M5 and M15 (src/data/trendFeed.js) with its one answer. The chart shows the M5 cards of those two lines
 * and nothing of M1 or M15: its structure is the very ses.smc the card is made of, its ADX lines (`adx`) end in the very
 * M5 row of `trend`. Also the status badge (the data's state, also without a candle
 * yet) and the market's volatility under the chart: the level of the finished candles (computed
 * once per candle, in the engine's context) lifted by how far the running candle has gone so far.
 * Above the trend line, the RSI engine's M5 pullback (src/data/rsiFeed.js; unknown while
 * there is no candle, so the picture keeps its shape from the start), and above it the volume
 * engine's line (src/data/volumeFeed.js, the same way). The key level (src/data/levelFeed.js): the one
 * level that matters now, null when there is none; it is drawn as one line in the chart. The micro
 * trendlines (src/data/trendlineFeed.js): short diagonal lines of the small legs, null when there are none.
 * The double top / bottom (src/data/doubleFeed.js): at most one M or W on the chart, null when there is none.
 * The head & shoulders, flag, triple top / bottom, triangle, wedge or pennant (src/data/patternFeed.js): at most one, only when no double top / bottom is shown.
 * The engulfing candle (src/analyzers/engulfing.js): the newest one of the last hour, null when there is none.
 * The structure score (src/data/scoreFeed.js): the two cards beside the E / I line, new at most once a closed candle, dashes while it is not known.
 * DIP or DON'T CHASE (src/data/dipFeed.js): for the running candle, null when there is nothing or the data is not live.
 * The five-minute call (src/data/fiveFeed.js): for the running minute, null when there is nothing or the data is not live.
 * The ten snap-back engines (src/data/tenFeed.js): which of them say that price comes back, how near the others are and how many more say one side, new once an M5 candle.
 * The Midline (src/data/midlineFeed.js): how many of its indicators say BUY and how many SELL, the two cards before the badge, new once an M5 candle.
 * The regular divergences of M1, M5 and M15 (src/data/divergenceFeed.js): the newest of each, new at its own candle's close, and what the running candle makes of it; {} when there is none, null while not known.
 * The Expected Move (src/data/moveFeed.js): two distances from the last M5 close, new once an M5 candle; null while they are not known or the data is not live.
 * The Footprint (src/data/footFeed.js): of the running candles from M1 to H4, new once a second; the Level Absorption (src/data/absorbFeed.js): of the last three closed candles of M1, of M5 and of M15, each new once at its own close; null while they are not known or the data is not live.
 * The Whale Tracker (src/data/whaleFeed.js): of the same eight running candles, new once a second; null while it is not known or the data is not live (its row stands there all the same, with --).
 * The Touch Probability (src/data/touchFeed.js): the chance in whole % that price touches the key level within 30 minutes, new once a minute; null while it is not known, price is at the level or the data is not live.
 * The Break Watch (src/data/breakFeed.js): how many M5 closes the last breaks of the key level have stayed and whether price came back, new once an M5 candle; null while there is none, it is not known or the data is not live.
 * The Event Risk Clock (src/analyzers/eventClock.js): the event that is near and the minutes to it, new once a minute; null while none is near or the data is not live.
 * The Close Odds (src/analyzers/closeOdds.js): the chance in whole % that the running M5 candle closes on the side it is on now, out of its opening, the price, the seconds left and the Expected Move's size: no feed, request or timer of its own; null at its opening, in its last 10 seconds, while it is not known or the data is not live.
 * Draw on Liquidity (src/data/liquidityFeed.js): the two pools, new once an M5 candle or when price reaches one, and the chance in whole % which of them comes first, by the price; null while there is a pool on one side only, it is not known or the data is not live.
 * Overheat (src/data/overheatFeed.js): the way price is said to go back and the close it was read at, new once a minute; null while it is not hot, it is not known or the data is not live.
 * The Pattern Engine (src/data/patternScoreFeed.js): the answer and the six timeframes' patterns, new once at each timeframe's own close (a dotted hint of the running candle: once a second at most); while the data is not live the last ones with their age. Never null: its line always stands.
 * SMC Confluence (src/data/smcFeed.js): the answer, the ten layers, the two sides' % and the zone, new once an M5 candle (at an M1 close too while price is in a setup's zone); null while it is not known or the data is not live.
 * Only discrete values go in, so a picture that did not change is not painted again.
 */
function pipModel() {
  const e = market.engines.M5, ses = e.session, live = isLive(e);
  const status = statusOf({ connection: e.status.connection, session: Boolean(ses), synced: e.synced, stale: e.isStale() });
  boardChart = null;
  const score = scoreFeed.value({ now: market.now(), m5: e.ctx?.closed ?? null });
  if (!ses) return { live: false, status, rsi: null, flow: null, score, ten: tenNow(e), midline: midlineNow(e), move: null, foot: null, whale: null, absorb: null, touch: null, patternScore: patternScoreFeed.value(), breaks: null, heat: null, liquidity: null, event: null, odds: null };
  const c = live ? e.price : ses.current;
  const running = { t: ses.openTime, o: ses.open, h: Math.max(ses.high, c), l: Math.min(ses.low, c), c };
  const fresh = e.ctx?.openTime === ses.openTime;
  const recent = fresh ? e.ctx.recent : [];
  const left = (ses.openTime + e.tf.ms - market.now()) / 1000;
  const vol = live ? volOf(volatilityNow(fresh ? e.ctx.vol : null, running, elapsedShare(left * 1000, e.tf.ms))) : null;
  const rsi = rsiFeed.value({ now: market.now(), m5: fresh ? { history: e.ctx.rsi, running } : null });
  const { rows, adx } = trends.value({ now: market.now(), m5: fresh ? { history: e.ctx.history, running } : null });
  const level = levelFeed.value({ now: market.now(), price: c, running, ranges: ses.ranges });
  const candle = fresh ? candleReading(e.ctx.cand, e.ctx.eng) : null; // the candle patterns: the newest engulfing, pin bar or star, and the inside bar
  const move = moveFeed.value({ live, ctx: fresh ? e.ctx : null, running }), foot = footFeed.value({ live, openTime: ses.openTime });
  boardChart = { history: fresh ? e.ctx.history : [], running, ranges: ses.ranges, left, structure: ses.smc, adx };
  return { live, status, chart: chartOf(recent, running, 'M5', ses.ranges, left, ses.smc), smc: smcOf({ ...structures.value(), M5: ses.smc }), score,
    trend: trendOf(rows, trends.card({ now: market.now(), m5: m5Candles(e) }).hint), adx: adx && { ...adx, rows: adx.rows.slice(-recent.length || -1) }, vol, rsi,
    flow: volumeFeed.value({ now: market.now(), judged: rsi && rsiFeed.last?.judged, rsi }),
    level,
    trendlines: trendlineFeed.value({ history: fresh ? e.ctx.tl : null, running }),
    trendlineRows: trendlineRowFeed.value({ now: market.now() }), rangeRows: rangeRowFeed.value({ now: market.now() }), divRows: divergenceFeed.value({ now: market.now(), m5: fresh ? e.ctx.closed ?? null : null }),
    ...patternsNow(fresh ? e.ctx : null, running),
    engulfing: candle?.turn ?? null, inside: candle?.inside ?? null, dip: dipNow(e), five: fiveNow(e), ten: tenNow(e), midline: midlineNow(e),
    move, foot, whale: whaleFeed.value({ live }), absorb: absorbFeed.value({ live, level }), touch: touchFeed.value({ live, level, move }), breaks: breakFeed.value({ live, ctx: fresh ? e.ctx : null }), event: eventClock.value({ live }), odds: oddsNow({ live, move, running, left }), liquidity: liquidityFeed.value({ live, ctx: fresh ? e.ctx : null, running }), heat: overheatFeed.value({ live }), patternScore: patternScoreFeed.value({ live, ctx: fresh ? e.ctx : null, running }), smcSignal: smcFeed.value({ live, ctx: fresh ? e.ctx : null }) };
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
  shared.model.rowLean ??= rowLeanFeed.value(shared.model); // (of the rows of this very model)
  return shared.model;
}
/** The dashboard's picture: the floating window's model, its chart with every finished candle (chartBoard scrolls it). */
function boardModel() {
  const m = sharedModel(), b = boardChart;
  if (!m.chart || !b) return m;
  return { ...m, chart: chartOf(b.history, b.running, 'M5', b.ranges, b.left, b.structure), adx: b.adx };
}

floating = new FloatingWindow(win, { pipSource: sharedModel });
market.start();
structures.start();
market.ready.finally(() => futures.start()); // on the market's clock

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
