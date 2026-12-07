import { TIMEFRAMES, TIMEFRAME_ORDER, DEFAULT_TIMEFRAME } from './config.js';
import { MarketDataManager } from './data/marketData.js';
import { Dashboard } from './ui/dashboard.js';
import { FloatingWindow } from './ui/floatingWindow.js';

/*
 * One window, four dashboards (H8, H4, H1, M15) on one shared market feed.
 * The tabs choose the dashboard shown; the minimised window shows the four mini cards.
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

// Coalesce updates: render at most twice a second (the phone's floating window follows).
let pending = false;
let floating = null;
const dashboards = {};
const schedule = () => {
  if (pending || !Object.keys(dashboards).length) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    for (const d of Object.values(dashboards)) d.render();
    floating?.refreshPip();
  }, 400);
};

const market = new MarketDataManager({ onChange: schedule });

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
  mini.querySelector('[data-ref="tag"]').textContent = tf.label;
  minis.append(mini);

  const body = clone('tf-dashboard');
  body.dataset.tf = id;
  body.id = `${id.toLowerCase()}-panel`;
  tab.setAttribute('aria-controls', body.id);
  win.insertBefore(body, grip);

  dashboards[id] = new Dashboard(body, {
    market: market.engines[id], tf, mini, chrome, active: false,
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

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
