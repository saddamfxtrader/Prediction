import { MarketDataManager } from './data/marketData.js';
import { FloatingWindow } from './ui/floatingWindow.js';
import { RenderLoop } from './ui/renderLoop.js';
import { SessionBar } from './ui/sessionBar.js';
import { chartOf, smcOf, trendOf } from './ui/pipDraw.js';
import { TrendFeed } from './data/trendFeed.js';
import { StructureFeed } from './data/structureFeed.js';
import { BreakoutSound } from './ui/sound.js';

/*
 * One window: the trading sessions and Pop out, on one market feed (M5 for the floating
 * window's chart and its ranges; its E / I line also shows M1 and M15). A range breakout plays its sound once.
 */
const win = document.getElementById('app-window');
const sessions = new SessionBar(win.querySelector('[data-ref="sessions"]'));

/** Live data: connected, rebuilt and trading. Otherwise the floating window is dimmed. */
const isLive = (e) => e.status.connection === 'live' && e.synced && !e.isStale() && Boolean(e.session);

let floating = null;
const breakoutSound = new BreakoutSound();

// Draw about twice a second: on live messages when the last drawing is 500 ms old, and
// within 400 ms of any other change (the timer is the backup). The floating window follows.
const loop = new RenderLoop(() => {
  sessions.render(market.now());
  const m5 = market.engines.M5;
  breakoutSound.check(m5.session, m5.tf.ms);
  floating?.refreshPip();
});

const market = new MarketDataManager({ onChange: () => loop.change(), onData: () => loop.data() });
/** The trend-strength engine of M1, M5 and M15 (its own candles: the M5 engine above is not touched). */
const trends = new TrendFeed({ now: () => market.now(), onChange: () => loop.change() });
/** The E / I structure of M1 and M15 (their own candles; M5's comes from the M5 engine above, as the chart shows it). */
const structures = new StructureFeed({ now: () => market.now(), onChange: () => loop.change() });

/**
 * The floating window's picture: the M5 chart with its running candle, the ranges of the trend
 * now, the lines of the latest E CHoCH and BOS and the time left until that candle closes (on the
 * market's clock), the E / I structure of M1, M5 and M15 on one line, and right above that line the
 * trend strength of M1, M5 and M15.
 */
function pipModel() {
  const e = market.engines.M5, ses = e.session, live = isLive(e);
  if (!ses) return { live: false };
  const c = live ? e.price : ses.current;
  const running = { t: ses.openTime, o: ses.open, h: Math.max(ses.high, c), l: Math.min(ses.low, c), c };
  const recent = e.ctx?.openTime === ses.openTime ? e.ctx.recent : [];
  const left = (ses.openTime + e.tf.ms - market.now()) / 1000;
  return { live, chart: chartOf(recent, running, 'M5', ses.ranges, left, ses.smc.external), smc: smcOf({ ...structures.value(), M5: ses.smc }),
    trend: trendOf(trends.value()) };
}

floating = new FloatingWindow(win, { pipSource: pipModel });
market.start();
trends.start();
structures.start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
