/*
 * Draws docs/pip-smc-row.png: the app's REAL E / I line (src/ui/pipDraw.js, not a mockup) on five real moments of BTC/USDT
 * (mockups/data/scenarios.json), each as its bottom two lines (the trend card above, read by
 * the app's trend engine from mockups/doubles/data/candles.json; the E / I line under it) at 1280 × 720.
 *
 *   node mockups/tools/make-docs-row-image.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from './serve.mjs';

const { browser, url, root, close } = await start();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.goto(`${url}/mockups/data/scenarios.json`);
  const png = await page.evaluate(async (base) => {
    const { drawPip, smcOf, chartOf, trendOf } = await import(`${base}/src/ui/pipDraw.js`);
    const data = await (await fetch(`${base}/mockups/data/scenarios.json`)).json();
    const { trendHistory } = await import(`${base}/src/analyzers/trend.js`), { trendConfirm } = await import(`${base}/src/analyzers/trendSure.js`), kept = await (await fetch(`${base}/mockups/doubles/data/candles.json`)).json();
    /** The newest finished candle's row of every timeframe at a time (ms). */
    const rowsAt = (now) => {
      const out = {}; let H = null;
      for (const [id, ms] of [['M15', 900_000], ['M5', 300_000], ['M1', 60_000]]) { H = trendConfirm(trendHistory(kept[id].map(([t, o, h, l, c]) => ({ t, o, h, l, c })).filter((b) => b.t + ms <= now).slice(-999), id), H); out[id] = H?.rows.at(-1) ?? null; }
      return out;
    };
    const label = {
      mixed: 'a busy moment: confirmed (big filled mark) and waiting (big hollow mark)',
      aligned: 'all six confirmed down: the strong pill behind each group',
      fresh: 'fresh CHoCHs: the number is 0 or 1 (broke on the candle that just closed)',
      whipsaw: 'amber ~ inside the hollow mark (CHoCH after CHoCH, no BOS between)',
      nodata: 'M1 unknown, M15 too young for E: grey dashes, no bar, no number',
    };
    const W = 1280, H = 720, pad = 20, cap = 34, rows = 2;
    const items = ['mixed', 'aligned', 'fresh', 'whipsaw', 'nodata'].map((id) => data.scenarios.find((s) => s.id === id));
    const parts = items.map((sc) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const x = sc.ctx;
      const L = drawPip(cv.getContext('2d'), { live: true, status: 'live', chart: chartOf(x.candles, x.running, 'M5', [], 222, null), smc: smcOf(sc.byTf), trend: trendOf(rowsAt(Date.parse(sc.iso))), vol: { level: 3, trend: 1, spike: false } }, { width: W, height: H });
      return { sc, cv, top: L.rows[rows - 1].y - 6 };
    });
    const heights = parts.map((p) => H - p.top);
    const out = document.createElement('canvas');
    out.width = W + 2 * pad; out.height = pad + heights.reduce((a, h) => a + h + cap + 18, 0);
    const c = out.getContext('2d');
    c.fillStyle = '#0f141c'; c.fillRect(0, 0, out.width, out.height);
    let y = pad;
    parts.forEach((p, i) => {
      c.fillStyle = '#e8ecf4'; c.font = '600 20px system-ui, sans-serif'; c.textBaseline = 'middle';
      c.fillText(`${p.sc.id} · ${p.sc.iso.slice(0, 16).replace('T', ' ')} UTC (real BTC/USDT)  —  ${label[p.sc.id]}`, pad, y + cap / 2);
      y += cap;
      c.drawImage(p.cv, 0, p.top, W, heights[i], pad, y, W, heights[i]);
      c.strokeStyle = '#263042'; c.strokeRect(pad - 0.5, y - 0.5, W + 1, heights[i] + 1);
      y += heights[i] + 18;
    });
    return out.toDataURL('image/png');
  }, url);
  const file = path.join(root, 'docs/pip-smc-row.png');
  fs.writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'));
  console.log('wrote', path.relative(root, file));
} finally {
  await close();
}
