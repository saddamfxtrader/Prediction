import { MarketDataManager } from './data/marketData.js';
import { FloatingWindow } from './ui/floatingWindow.js';
import { RenderLoop } from './ui/renderLoop.js';
import { SessionBar } from './ui/sessionBar.js';
import { chartOf, smcOf } from './ui/pipDraw.js';

/*
 * One window: the trading sessions and Pop out, on one market feed (M5 for the floating
 * window's chart and E / I structure).
 */
const win = document.getElementById('app-window');
const sessions = new SessionBar(win.querySelector('[data-ref="sessions"]'));

/** Live data: connected, rebuilt and trading. Otherwise the floating window is dimmed. */
const isLive = (e) => e.status.connection === 'live' && e.synced && !e.isStale() && Boolean(e.session);

let floating = null;

// Draw about twice a second: on live messages when the last drawing is 500 ms old, and
// within 400 ms of any other change (the timer is the backup). The floating window follows.
const loop = new RenderLoop(() => {
  sessions.render(market.now());
  floating?.refreshPip();
});

const market = new MarketDataManager({ onChange: () => loop.change(), onData: () => loop.data() });

/** The floating window's picture: the M5 chart with its running candle and its E / I structure. */
function pipModel() {
  const e = market.engines.M5, ses = e.session, live = isLive(e);
  if (!ses) return { live: false };
  const c = live ? e.price : ses.current;
  const running = { t: ses.openTime, o: ses.open, h: Math.max(ses.high, c), l: Math.min(ses.low, c), c };
  const recent = e.ctx?.openTime === ses.openTime ? e.ctx.recent : [];
  return { live, chart: chartOf(recent, running), smc: smcOf(ses.smc) };
}

floating = new FloatingWindow(win, { pipSource: pipModel });
market.start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
