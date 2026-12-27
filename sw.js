// App shell only. Market data is never cached. Network first, cache as offline fallback.
const CACHE = 'btc-candle-v109';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest', './icon.svg',
  './src/analyzers/absorption.js',
  './src/analyzers/breaks.js',
  './src/analyzers/closeOdds.js',
  './src/analyzers/dip.js',
  './src/analyzers/doubles.js',
  './src/analyzers/engulfing.js',
  './src/analyzers/eventClock.js',
  './src/analyzers/expectedMove.js',
  './src/analyzers/five.js',
  './src/analyzers/fiveMeasures.js',
  './src/analyzers/fiveModel.js',
  './src/analyzers/flags.js',
  './src/analyzers/footprint.js',
  './src/analyzers/headShoulders.js',
  './src/analyzers/levels.js',
  './src/analyzers/liquidity.js',
  './src/analyzers/marketScore.js',
  './src/analyzers/midline.js',
  './src/analyzers/overheat.js',
  './src/analyzers/patternScore.js',
  './src/analyzers/patternScoreTable.js',
  './src/analyzers/range.js',
  './src/analyzers/rsi.js',
  './src/analyzers/structure.js',
  './src/analyzers/structureScore.js',
  './src/analyzers/touch.js',
  './src/analyzers/trend.js',
  './src/analyzers/trendBias.js',
  './src/analyzers/trendLife.js',
  './src/analyzers/trendSure.js',
  './src/analyzers/trendSureTable.js',
  './src/analyzers/trendlines.js',
  './src/analyzers/volatility.js',
  './src/analyzers/volume.js',
  './src/analyzers/whale.js',
  './src/config.js',
  './src/core/utils.js',
  './src/data/absorbFeed.js',
  './src/data/barBuilder.js',
  './src/data/breakFeed.js',
  './src/data/dipFeed.js',
  './src/data/doubleFeed.js',
  './src/data/fiveFeed.js',
  './src/data/footFeed.js',
  './src/data/futuresFeed.js',
  './src/data/levelFeed.js',
  './src/data/liquidityFeed.js',
  './src/data/marketData.js',
  './src/data/marketScoreFeed.js',
  './src/data/midlineFeed.js',
  './src/data/overheatFeed.js',
  './src/data/moveFeed.js',
  './src/data/patternFeed.js',
  './src/data/patternScoreFeed.js',
  './src/data/rest.js',
  './src/data/rsiFeed.js',
  './src/data/scoreFeed.js',
  './src/data/socket.js',
  './src/data/structureFeed.js',
  './src/data/timeframeEngine.js',
  './src/data/touchFeed.js',
  './src/data/trendFeed.js',
  './src/data/trendlineFeed.js',
  './src/data/trendlineRowFeed.js',
  './src/data/rangeRowFeed.js',
  './src/data/volumeFeed.js',
  './src/main.js',
  './src/session/candleSession.js',
  './src/session/context.js',
  './src/session/tradingSessions.js',
  './src/store/db.js',
  './src/store/secondStore.js',
  './src/ui/absorbDraw.js',
  './src/ui/breakDraw.js',
  './src/ui/adxCard.js',
  './src/ui/adxDraw.js',
  './src/ui/chartBoard.js',
  './src/ui/dipDraw.js',
  './src/ui/doubleDraw.js',
  './src/ui/engulfDraw.js',
  './src/ui/eventDraw.js',
  './src/ui/fiveDraw.js',
  './src/ui/floatingWindow.js',
  './src/ui/footDraw.js',
  './src/ui/icons.js',
  './src/ui/marketScoreDraw.js',
  './src/ui/midlineDraw.js',
  './src/ui/moveDraw.js',
  './src/ui/patternDraw.js',
  './src/ui/pipDraw.js',
  './src/ui/rangeDraw.js',
  './src/ui/renderLoop.js',
  './src/ui/scoreDraw.js',
  './src/ui/sessionBar.js',
  './src/ui/sound.js',
  './src/ui/structureDraw.js',
  './src/ui/trendDraw.js',
  './src/ui/trendlineRow.js',
  './src/ui/rangeRow.js',
  './src/ui/videoPip.js',
  './src/ui/touchDraw.js',
  './src/ui/whaleDraw.js',
  './src/ui/oddsDraw.js',
  './src/ui/liquidityDraw.js',
  './src/ui/overheatDraw.js',
  './src/ui/patternScoreDraw.js',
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
