import { TIMEFRAMES, TIMEFRAME_ORDER, START_TIMEFRAME, PREDICT } from './config.js';
import { PredictPanel } from './ui/predictPanel.js';
import { MarketDataManager } from './data/marketData.js';
import { HistoryStore } from './store/history.js';
import { Dashboard } from './ui/dashboard.js';
import { FloatingWindow } from './ui/floatingWindow.js';

/*
 * One window, three dashboards (M5 traded; M15 and H1 for context) on one shared market feed.
 * The M5 dashboard starts with the 5-Minute Prediction panel; the phone's floating window
 * (Pop out) shows that decision alone.
 */
const TAB_KEY = 'btc-candle-tab-v1';
const win = document.getElementById('app-window');
const tabs = win.querySelector('[data-ref="tabs"]');
const minis = win.querySelector('[data-ref="minis"]');
const chrome = win.querySelector('.title-row');
const grip = win.querySelector('.grip');
const clone = (id) => document.getElementById(id).content.firstElementChild.cloneNode(true);

const histories = Object.fromEntries(TIMEFRAME_ORDER.map((id) => [id, new HistoryStore(globalThis.localStorage, id)]));

// Coalesce updates: the shown dashboard at most twice a second, the hidden ones (only their
// mini cards are visible) every 2 seconds; the phone's floating window follows.
let pending = false;
let floating = null;
let panel = null;
const dashboards = {};
const lastRender = {};
const HIDDEN_RENDER_MS = 2000;
const schedule = () => {
  if (pending || !Object.keys(dashboards).length) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    const t = Date.now();
    for (const [id, d] of Object.entries(dashboards)) {
      if (id !== active && t - (lastRender[id] ?? 0) < HIDDEN_RENDER_MS) continue;
      lastRender[id] = t;
      d.render();
    }
    if (active === PREDICT.timeframe && !document.hidden) panel?.render();
    floating?.refreshPip();
  }, 400);
};

const market = new MarketDataManager({ histories, onChange: schedule });

let active = localStorage.getItem(TAB_KEY);
if (!TIMEFRAME_ORDER.includes(active)) active = START_TIMEFRAME;

for (const id of TIMEFRAME_ORDER) {
  const tf = TIMEFRAMES[id];
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.setAttribute('role', 'tab');
  tab.dataset.tfTab = id;
  tab.textContent = tf.label;
  tab.title = `${tf.label} candle (${tf.interval})`;
  tabs.append(tab);

  const mini = clone('tf-mini');
  mini.dataset.tf = id;
  mini.querySelector('[data-ref="tag"]').textContent = tf.label;
  minis.append(mini);

  const body = clone('tf-dashboard');
  body.dataset.tf = id;
  body.id = `${id.toLowerCase()}-panel`;
  tab.setAttribute('aria-controls', body.id);
  win.insertBefore(body, grip);

  dashboards[id] = new Dashboard(body, {
    market: market.engines[id], history: histories[id], tf, mini, chrome, active: false,
  });
  if (id === PREDICT.timeframe && market.predictor) {
    const box = document.createElement('section');
    body.insertBefore(box, body.querySelector('.overview'));
    panel = new PredictPanel(box, market.predictor, () => feedOf());
  }
}

/** Connection state of the traded (M5) engine, for the floating window. */
function feedOf() {
  const e = market.engines[PREDICT.timeframe];
  return { connection: market.status.connection, synced: Boolean(e?.synced && !e.syncing), live: !market.isStale() };
}

function show(id) {
  active = id;
  win.dataset.tf = id;
  for (const tab of tabs.children) tab.setAttribute('aria-selected', String(tab.dataset.tfTab === id));
  for (const [key, d] of Object.entries(dashboards)) d.setActive(key === id);
  try { localStorage.setItem(TAB_KEY, id); } catch { /* optional */ }
}

tabs.addEventListener('click', (e) => {
  const id = e.target.closest('[data-tf-tab]')?.dataset.tfTab;
  if (id && id !== active) show(id);
});

show(active);
// The phone's floating window shows the 5-minute decision only.
floating = new FloatingWindow(win, { pipSource: () => (market.predictor ? { read: market.predictor.read(), feed: feedOf() } : null) });
market.start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

// Handle for debugging from the browser console (and the end-to-end check): read-only use.
globalThis.btcApp = { market, dashboards, floating, feedOf };
