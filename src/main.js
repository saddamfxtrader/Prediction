import { TIMEFRAMES, TIMEFRAME_ORDER, DEFAULT_TIMEFRAME } from './config.js';
import { MarketDataManager } from './data/marketData.js';
import { Dashboard } from './ui/dashboard.js';
import { FloatingWindow } from './ui/floatingWindow.js';
import { RenderLoop } from './ui/renderLoop.js';
import { diag } from './core/diag.js';
import { DebugPanel } from './ui/debugPanel.js';

/*
 * One window, four dashboards (H8, H4, H1, M15) on one shared market feed.
 * The tabs choose the dashboard shown, and its price line under the tabs.
 */
const TAB_KEY = 'btc-candle-tab-v1';
const win = document.getElementById('app-window');
const tabs = win.querySelector('[data-ref="tabs"]');
const minis = win.querySelector('[data-ref="minis"]');
const chrome = win.querySelector('.title-row');
const grip = win.querySelector('.grip');
const clone = (id) => document.getElementById(id).content.firstElementChild.cloneNode(true);

// Finished candles are no longer kept (Candle History was removed): delete what older
// versions saved in this browser.
for (const key of ['btc-h8-history-v1', 'btc-h4-history-v1', 'btc-h1-history-v1', 'btc-m15-history-v1']) {
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
}

// Draw about twice a second: on live messages when the last drawing is 500 ms old, and
// within 400 ms of any other change (the timer is the backup). The floating window follows.
let floating = null;
const dashboards = {};
const loop = new RenderLoop(() => {
  if (!Object.keys(dashboards).length) return;
  for (const d of Object.values(dashboards)) d.render();
  floating?.refreshPip();
});

const market = new MarketDataManager({ onChange: () => loop.change(), onData: () => loop.data() });

let active = localStorage.getItem(TAB_KEY);
if (!TIMEFRAMES[active]) active = DEFAULT_TIMEFRAME;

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
  minis.append(mini);

  const body = clone('tf-dashboard');
  body.dataset.tf = id;
  body.id = `${id.toLowerCase()}-panel`;
  tab.setAttribute('aria-controls', body.id);
  win.insertBefore(body, grip);

  dashboards[id] = new Dashboard(body, {
    market: market.engines[id], tf, mini, chrome, active: false, feed: market,
  });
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
// The phone's floating window reads all four dashboards, H8 → M15.
floating = new FloatingWindow(win, { pipSource: () => TIMEFRAME_ORDER.map((id) => dashboards[id].pipInfo()) });
market.start();
// ?debug in the address: the diagnostics panel (src/core/diag.js), with a JSON export
if (new URLSearchParams(location.search).has('debug')) new DebugPanel(document.body, { market }).start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(diag.caught('service worker'));
