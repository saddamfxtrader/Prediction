import { TIMEFRAMES } from './config.js';
import { secondsToClose } from './core/utils.js';
import { MarketDataManager } from './data/marketData.js';
import { FloatingWindow } from './ui/floatingWindow.js';
import { RenderLoop } from './ui/renderLoop.js';
import { SessionBar } from './ui/sessionBar.js';
import { sectionOf, sectionLine } from './session/section.js';
import { chartOf, smcOf } from './ui/pipDraw.js';

/*
 * One window: the M15 section's line, the trading sessions and Pop out, on one market feed
 * (M15 for the section, M5 for the floating window's chart and E / I structure).
 */
const win = document.getElementById('app-window');
const line = win.querySelector('[data-ref="section"]');
const sessions = new SessionBar(win.querySelector('[data-ref="sessions"]'));

/** Live data: connected, rebuilt and trading. Otherwise the section shows "--%" and the floating window is dimmed. */
const isLive = (e) => e.status.connection === 'live' && e.synced && !e.isStale() && Boolean(e.session);

let section = sectionOf(null);
let floating = null;

// Draw about twice a second: on live messages when the last drawing is 500 ms old, and
// within 400 ms of any other change (the timer is the backup). The floating window follows.
const loop = new RenderLoop(() => {
  const m15 = market.engines.M15;
  section = sectionOf(isLive(m15) ? m15.session.snapshot(m15.price) : null);
  const text = sectionLine(section);
  if (line.textContent !== text) line.textContent = text;
  sessions.render(market.now());
  floating?.refreshPip();
});

const market = new MarketDataManager({ onChange: () => loop.change(), onData: () => loop.data() });

/**
 * The floating window's picture: the M5 chart with its running candle, its E / I structure,
 * the M15 section and the time until the M15 candle closes (on the exchange's clock).
 */
function pipModel() {
  const e = market.engines.M5, ses = e.session, live = isLive(e);
  const m15Left = secondsToClose(market.now(), TIMEFRAMES.M15.ms);
  if (!ses) return { live: false, section, m15Left };
  const c = live ? e.price : ses.current;
  const running = { t: ses.openTime, o: ses.open, h: Math.max(ses.extremes.high.value, c), l: Math.min(ses.extremes.low.value, c), c };
  const recent = e.ctx?.openTime === ses.openTime ? e.ctx.recent : [];
  return { live, chart: chartOf(recent, running), smc: smcOf(ses.structure.smc), section, m15Left };
}

floating = new FloatingWindow(win, { pipSource: pipModel });
market.start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
