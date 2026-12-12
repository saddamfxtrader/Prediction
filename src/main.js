import { TIMEFRAMES, TIMEFRAME_ORDER } from './config.js';
import { savedTab, TAB_KEY } from './core/savedTab.js';
import { MarketDataManager } from './data/marketData.js';
import { Dashboard } from './ui/dashboard.js';
import { FloatingWindow } from './ui/floatingWindow.js';
import { RenderLoop } from './ui/renderLoop.js';
import { diag } from './core/diag.js';
import { DebugPanel } from './ui/debugPanel.js';
import { Chime } from './ui/chime.js';
import { RecordStore } from './records/recordStore.js';
import { RecordBackup } from './records/backup.js';
import { SignalFeed } from './signal/signalFeed.js';
import { SignalPanel } from './ui/signalPanel.js';

/*
 * One window, three dashboards (M15, M5, M1) on one shared market feed.
 * The tabs choose the dashboard shown, and its price line under the tabs.
 */
const win = document.getElementById('app-window');
const tabs = win.querySelector('[data-ref="tabs"]');
const minis = win.querySelector('[data-ref="minis"]');
const chrome = win.querySelector('.title-row');
const grip = win.querySelector('.grip');
const clone = (id) => document.getElementById(id).content.firstElementChild.cloneNode(true);

// Draw about twice a second: on live messages when the last drawing is 500 ms old, and
// within 400 ms of any other change (the timer is the backup). The floating window follows.
let floating = null;
let signal = null, panel = null;
const dashboards = {};
const loop = new RenderLoop(() => {
  if (!Object.keys(dashboards).length) return;
  for (const d of Object.values(dashboards)) d.render();
  signal?.tick();
  panel?.render();
  floating?.refreshPip();
});

const market = new MarketDataManager({
  onChange: () => loop.change(), onData: () => loop.data(), onTrade: (trade, id) => signal?.trade(trade, id),
});

// the saved tab; a removed timeframe (H8, H4, H1) or an unknown one opens M15
let active = savedTab();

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

/*
 * The M5 signal (src/signal/signalFeed.js): it reads the M5 dashboard's meter, levels and
 * snapshot, and the M15 and M1 meters, as they were just drawn. One sound for the whole app
 * (the dashboard's sound button and Pop out unlock the same one).
 */
const chime = new Chime();
const store = new RecordStore();
store.persist();
function look() {
  const e5 = market.engines.M5, d5 = dashboards.M5, d15 = dashboards.M15, d1 = dashboards.M1;
  const st = e5.status;
  const state = st.connection !== 'live' ? 'offline' : !st.synced ? 'syncing' : e5.isStale() ? 'stale' : 'live';
  const ses = e5.session, s = d5.snap;
  if (!ses || !s) return { state, openTime: null };
  const ctx = ses.context ?? {};
  const seen = Math.floor((ses.lastBarT - ses.openTime) / 1000) + 1;
  const now = market.now();
  // what the rule reads (src/engine/agreement.js): every timeframe as its dashboard and the
  // floating window show it, and the Futures cards' windows while their switch is on
  const fut = market.futures?.on ? market.futures : null;
  const frames = {}, futures = { on: Boolean(fut) };
  for (const id of TIMEFRAME_ORDER) {
    const d = dashboards[id], x = d?.snap ?? null;
    frames[id] = {
      snap: x, model: d?.master.model ?? null, sr: x ? d.nearest ?? null : null, level: x ? d.levelPos ?? null : null,
      progress: x ? Math.min(1, Math.max(0, (now - x.openTime) / TIMEFRAMES[id].ms)) : null, live: Boolean(d?.feed?.live),
    };
    if (fut && x) futures[id] = fut.window(x.openTime, now, TIMEFRAMES[id].windows.long);
  }
  return {
    state, live: state === 'live' && Boolean(d5.feed?.live),
    openTime: s.openTime, open: s.open, price: s.current, high: s.high, low: s.low, snap: s,
    sigma: ctx.sigmaMinute ?? null, atr: ctx.atr ?? null,
    m5: d5.master.model, m15: d15.master.model, m1: d1.master.model,
    sr: d5.nearest ?? null, level: d5.levelPos?.net ?? null,
    view: { frames, futures },
    missingSeconds: Math.max(0, seen - ses.bars),
  };
}
// where the app is seen: the floating window (phone video or computer pop-out), the page, or both
function ranIn() {
  const pip = Boolean(floating?.videoPip?.active || floating?.pip);
  const page = document.visibilityState === 'visible' && !floating?.pip;
  return pip && page ? 'both' : pip ? 'pip' : 'dashboard';
}
signal = new SignalFeed({
  look, store, chime, rest: market.rest, now: () => market.now(), ranIn,
  onChange: (records) => { panel?.render(records); loop.change(); },
  // each look of the window at its own second (not up to a drawing later): the sound leaves its full time
  setTimer: (fn, ms) => setTimeout(fn, ms),
});
// the backup file outside the browser (src/records/backup.js): every record until Reset
const backup = new RecordBackup({ store });
panel = new SignalPanel(win, { feed: signal, store, chime, backup });
signal.start();
backup.init().catch(diag.caught('backup'));
// the uptime log keeps the last seconds before the page is hidden or closed, and the backup file what is not written yet
const hidden = () => { signal.flush(); backup.flush(); };
addEventListener('pagehide', hidden);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hidden(); });

// The phone's floating window reads the three dashboards, M15 → M1, and the M5 signal (or,
// while none is shown, how near the next one is).
floating = new FloatingWindow(win, {
  pipSource: () => TIMEFRAME_ORDER.map((id) => dashboards[id].pipInfo()),
  signalSource: () => signal.shown() ?? signal.waiting(),
  chime,
});
market.start();
// ?debug in the address: the diagnostics panel (src/core/diag.js), with a JSON export
if (new URLSearchParams(location.search).has('debug')) new DebugPanel(document.body, { market }).start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(diag.caught('service worker'));
