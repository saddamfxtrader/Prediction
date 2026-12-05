// App shell only. Market data is never cached. Network first, cache as offline fallback.
const CACHE = 'btc-candle-v16';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest', './icon.svg',
  './src/analyzers/highLow.js',
  './src/analyzers/liquidity.js',
  './src/analyzers/orderFlow.js',
  './src/analyzers/structure.js',
  './src/analyzers/vwap.js',
  './src/analyzers/momentum.js',
  './src/analyzers/pressure.js',
  './src/analyzers/priceBehavior.js',
  './src/analyzers/volatility.js',
  './src/analyzers/volume.js',
  './src/analyzers/wick.js',
  './src/config.js',
  './src/core/utils.js',
  './src/data/backfill.js',
  './src/data/barBuilder.js',
  './src/data/marketData.js',
  './src/data/rest.js',
  './src/data/socket.js',
  './src/data/timeframeEngine.js',
  './src/data/tradeOrder.js',
  './src/engine/consensus.js',
  './src/engine/probability.js',
  './src/engine/masterBias.js',
  './src/engine/sectionBias.js',
  './src/engine/strength.js',
  './src/main.js',
  './src/predict/alert.js',
  './src/predict/decision.js',
  './src/predict/evaluate.js',
  './src/predict/features.js',
  './src/predict/fitWorker.js',
  './src/predict/math.js',
  './src/predict/model.js',
  './src/predict/predictor.js',
  './src/predict/tape.js',
  './src/session/candleSession.js',
  './src/session/context.js',
  './src/store/bookStore.js',
  './src/store/calibrationCache.js',
  './src/store/db.js',
  './src/store/events.js',
  './src/store/history.js',
  './src/ui/briefs.js',
  './src/ui/cards.js',
  './src/ui/chime.js',
  './src/ui/dashboard.js',
  './src/ui/floatingWindow.js',
  './src/ui/videoPip.js',
  './src/ui/format.js',
  './src/ui/icons.js',
  './src/ui/masterMeter.js',
  './src/ui/pipDraw.js',
  './src/ui/pipModel.js',
  './src/ui/predictPanel.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Also removes caches left behind by the previous version of this site.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
