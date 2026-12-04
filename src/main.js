import { MarketDataManager } from './data/marketData.js';
import { HistoryStore } from './store/history.js';
import { Dashboard } from './ui/dashboard.js';
import { FloatingWindow } from './ui/floatingWindow.js';

const root = document.getElementById('app-window');
const history = new HistoryStore();

// Coalesce updates: render at most twice a second.
let pending = false, dashboard = null;
const schedule = () => {
  if (pending || !dashboard) return;
  pending = true;
  setTimeout(() => { pending = false; dashboard.render(); }, 400);
};

const market = new MarketDataManager({ history, onChange: schedule });
dashboard = new Dashboard(root, { market, history });
new FloatingWindow(root);
dashboard.render();
market.start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
