// App shell only. Market data is never cached. Network first, cache as offline fallback.
const CACHE = 'btc-candle-v44';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest', './icon.svg',
  './src/analyzers/highLow.js',
  './src/analyzers/liquidity.js',
  './src/analyzers/momentum.js',
  './src/analyzers/orderFlow.js',
  './src/analyzers/pressure.js',
  './src/analyzers/priceBehavior.js',
  './src/analyzers/structure.js',
  './src/analyzers/volume.js',
  './src/analyzers/vwap.js',
  './src/analyzers/wick.js',
  './src/config.js',
  './src/core/utils.js',
  './src/data/barBuilder.js',
  './src/data/marketData.js',
  './src/data/rest.js',
  './src/data/socket.js',
  './src/data/timeframeEngine.js',
  './src/data/tradeOrder.js',
  './src/main.js',
  './src/session/candleSession.js',
  './src/session/context.js',
  './src/session/levels.js',
  './src/session/section.js',
  './src/session/tradingSessions.js',
  './src/store/bookStore.js',
  './src/store/db.js',
  './src/store/secondStore.js',
  './src/ui/floatingWindow.js',
  './src/ui/icons.js',
  './src/ui/pipDraw.js',
  './src/ui/renderLoop.js',
  './src/ui/sessionBar.js',
  './src/ui/videoPip.js',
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
