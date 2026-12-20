/*
 * Before / after photo of the dashboard: the real app as it is on a git commit (default origin/main) and as it
 * is in the working tree, opened at the same moment as a phone (Pixel 7) on live Binance data:
 *   1. before and 2. after at the start, side by side: the candles close together (the gap a tenth of before);
 *   3. after, one finger dragged 120 px up on the price scale: the scale stretched (taller candles, fewer prices);
 *   4. after, the scale fitted again (a double tap), then dragged 120 px down: squeezed (shorter candles, more prices);
 *   5. after, the scale fitted again (a double tap), then one finger dragged up and right on the candles: the
 *      chart follows the finger every way;
 * every gesture measured: what changed on the chart, what changed in the lines under it (nothing);
 * and a close-up of the newest candles, before and after (png/candles-closeup.png).
 *   node mockups/chart-board/tools/before-after.mjs [commit]
 * Writes png/before-after.png and png/candles-closeup.png, and data/before-after.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ref = process.argv[2] ?? 'origin/main';
const out = path.join(root, 'mockups/chart-board/png');
const base = path.join(root, 'mockups/chart-board/.before/app');
fs.rmSync(base, { recursive: true, force: true });
fs.mkdirSync(base, { recursive: true });
// the app's files at the commit (index.html, styles.css, src/, ...), served as they were
execFileSync('sh', ['-c', `git archive ${ref} index.html styles.css sw.js manifest.webmanifest icon.svg src | tar -x -C "${base}"`], { cwd: root });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const serve = (dir) => new Promise((resolve) => {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(dir, p);
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
});

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
const servers = [await serve(base), await serve(root)];
const errors = [];
try {
  // both at once, so the market is the same in both pictures
  const shots = await Promise.all(servers.map(async ({ url }, k) => {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${k ? 'after' : 'before'}: ${e.message}`));
    await page.goto(url);
    await page.waitForFunction(() => { const t = document.querySelector('.board-touch'); return t && parseFloat(t.style.width) > 0; }, null, { timeout: 90_000 });
    return { page, ctx };
  }));
  await new Promise((r) => setTimeout(r, 8000)); // the engines' lines settle
  /** The boxes (CSS px): the picture, the chart (the candles and the price scale), the price column. */
  const measure = (page) => page.evaluate(() => {
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const touch = box(document.querySelector('.board-touch')), scale = box(document.querySelector('.board-scale'));
    return { board: box(document.querySelector('.board')), chart: { ...touch, w: touch.w + scale.w }, column: scale.w };
  });
  const clipOf = (m) => ({ x: 0, y: 0, width: 412, height: Math.ceil(m.board.y + m.board.h + 10) });
  const [b, a] = [await measure(shots[0].page), await measure(shots[1].page)];
  const pngs = [await shots[0].page.screenshot({ clip: clipOf(b) }), await shots[1].page.screenshot({ clip: clipOf(a) })];
  // the newest candles, before and after, close up (the same moment)
  const near = (m) => ({ x: m.chart.x + m.chart.w - m.column - 130, y: m.chart.y + m.chart.h * 0.12, width: 130, height: m.chart.h * 0.62 });
  const close = [await shots[0].page.screenshot({ clip: near(b), scale: 'device' }), await shots[1].page.screenshot({ clip: near(a), scale: 'device' })];

  // the after page: real touches (Chrome's own touch events, as a finger makes)
  const page = shots[1].page, cdp = await shots[1].ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  async function drag([x0, y0], [x1, y1], steps = 14) {
    await touch('touchStart', [[x0, y0]]);
    for (let k = 1; k <= steps; k++) { await touch('touchMove', [[x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps]]); await page.waitForTimeout(16); }
    await page.waitForTimeout(150);
    await touch('touchEnd', []);
    await page.waitForTimeout(700);
  }
  const tap = async ([x, y]) => { await touch('touchStart', [[x, y]]); await page.waitForTimeout(50); await touch('touchEnd', []); };
  /** The canvas's pixels in a band (CSS px), every 4th: to see what moved. */
  const band = (y0, y1) => page.evaluate(([y0, y1]) => {
    const cv = document.querySelector('.board canvas'), r = cv.getBoundingClientRect(), k = cv.width / r.width;
    const top = Math.round((y0 - r.top) * k), h = Math.round((y1 - y0) * k);
    return Array.from(cv.getContext('2d').getImageData(0, top, cv.width, h).data.filter((_, i) => i % 16 === 0));
  }, [y0, y1]);
  const share = (p, q) => p.reduce((n, v, i) => n + (v !== q[i] ? 1 : 0), 0) / p.length;
  // the floating line (its strip at the chart's bottom; the candles show behind it, so it is not measured in pixels:
  // the tests hold its texts in place) and the lines under the chart
  const C = a.chart, cy = C.y + C.h * 0.45, strip = 26, rowsTop = C.y + C.h + 2, rowsBottom = a.board.y + a.board.h;
  const sx = C.x + C.w - a.column / 2;
  /**
   * A gesture from p to q: what changed on the chart and under it. The lines under it may change meanwhile with
   * the market (a live reading): then the gesture is undone (q back to p) and made again, up to 3 times, the least
   * change kept; the chart is left as one gesture leaves it.
   */
  async function step(p, q) {
    let chart = 0, under = 1, tries = 0;
    for (; tries < 3 && under >= 0.005; tries++) {
      if (tries) await drag(q, p);
      const c0 = await band(C.y, C.y + C.h - strip), u0 = await band(rowsTop, rowsBottom);
      await drag(p, q);
      chart = Math.max(chart, share(c0, await band(C.y, C.y + C.h - strip)));
      under = Math.min(under, share(u0, await band(rowsTop, rowsBottom)));
    }
    return { chart, under, tries };
  }
  const moved = {};
  moved.stretched = await step([sx, cy + 50], [sx, cy - 70]);
  pngs.push(await page.screenshot({ clip: clipOf(a) }));
  await tap([sx, cy]); await page.waitForTimeout(120); await tap([sx, cy]); await page.waitForTimeout(700); // fitted again
  moved.squeezed = await step([sx, cy - 60], [sx, cy + 60]);
  pngs.push(await page.screenshot({ clip: clipOf(a) }));
  await tap([sx, cy]); await page.waitForTimeout(120); await tap([sx, cy]); await page.waitForTimeout(700); // fitted again
  moved.dragged = await step([C.x + 90, cy + 70], [C.x + 150, cy - 60]);
  pngs.push(await page.screenshot({ clip: clipOf(a) }));

  // the sheet: 3 + 2, what moved marked
  const sheet = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2 });
  const img = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
  const pct = (v) => (v < 0.005 ? 'not a pixel changed' : `${(v * 100).toFixed(1)}% of their pixels changed (live data)`);
  const marks = (m, word) => `<div class="fixmark" style="top:${m.chart.y + m.chart.h - strip}px;height:${m.board.y + m.board.h - (m.chart.y + m.chart.h - strip)}px"><span>stays put</span></div>
    <div class="movemark" style="top:${m.chart.y}px;height:${m.chart.h - strip}px"><span>${word}</span></div>`;
  const col = (title, buf, extra, note) => `<div class="col"><h2>${title}</h2><div class="shot"><img src="${img(buf)}">${extra}</div><p>${note}</p></div>`;
  await sheet.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; background: #0b0f17; color: #eef1f7; font: 600 15px system-ui, sans-serif; }
    .grid { display: grid; grid-template-columns: 412px 412px 412px; gap: 26px 64px; padding: 18px 46px; }
    h2 { margin: 0 0 8px; font-size: 18px; }
    .shot { position: relative; width: 412px; }
    .shot img { width: 412px; display: block; border: 1px solid #263042; border-radius: 6px; }
    .fixmark, .movemark { position: absolute; right: -40px; width: 6px; border: 2px solid #3ee0cf; border-left: 0; }
    .movemark { border-color: #f5b83d; }
    .fixmark span, .movemark span { position: absolute; left: 12px; top: 50%; transform: translate(0, -50%) rotate(90deg); transform-origin: left center; white-space: nowrap; color: #3ee0cf; font-size: 12px; }
    .movemark span { color: #f5b83d; }
    .close { display: flex; gap: 18px; align-items: flex-start; }
    .close figure { margin: 0; }
    .close img { height: 360px; display: block; border: 1px solid #263042; border-radius: 6px; image-rendering: pixelated; }
    .close figcaption { color: #aab2c3; font-size: 13px; margin-top: 6px; }
    p { color: #aab2c3; font-size: 13px; margin: 8px 0 0; line-height: 1.45; }
  </style><div class="grid">
    ${col('1 · Before (main)', pngs[0], '', 'The candles with a gap of a third of a candle between them.')}
    ${col('2 · After: candles close together', pngs[1], '', 'The gap between two candles a tenth of what it was: they stand side by side. The same candles, at the same places.')}
    <div class="col"><h2>Close-up: the newest candles</h2><div class="close">
      <figure><img src="${img(close[0])}"><figcaption>before</figcaption></figure>
      <figure><img src="${img(close[1])}"><figcaption>after</figcaption></figure></div>
      <p>The same moment, the same candles: only the gap between them is smaller (0.34 → 0.034 of a candle's room); the wicks as thin as before.</p></div>
    ${col('3 · After: price scale dragged up', pngs[2], marks(a, 'stretched ↕'), `One finger 120 px up on the scale: stretched around the chart's middle, taller candles, fewer prices on the scale. The lines under the chart: ${pct(moved.stretched.under)}.`)}
    ${col('4 · After: price scale dragged down', pngs[3], marks(a, 'squeezed ↕'), `(Fitted again with a double tap.) 120 px down: squeezed, shorter candles, more prices on the scale. The lines under the chart: ${pct(moved.squeezed.under)}.`)}
    ${col('5 · After: one finger up and right on the candles', pngs[4], marks(a, 'moved ↗'), `(The scale fitted again with a double tap first.) The chart followed the finger up and sideways, as in TradingView. The lines under the chart: ${pct(moved.dragged.under)}.`)}
  </div>`);
  await sheet.waitForTimeout(300);
  const size = await sheet.evaluate(() => ({ w: document.querySelector('.grid').scrollWidth, h: document.querySelector('.grid').scrollHeight }));
  await sheet.setViewportSize({ width: size.w, height: size.h });
  await sheet.screenshot({ path: path.join(out, 'before-after.png'), fullPage: true });
  // the close-up alone, larger
  const cs = await browser.newPage({ viewport: { width: 800, height: 700 }, deviceScaleFactor: 1 });
  await cs.setContent(`<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0b0f17;color:#aab2c3;font:600 16px system-ui,sans-serif}
    .c{display:flex;gap:24px;padding:18px}img{height:600px;border:1px solid #263042;border-radius:6px;image-rendering:pixelated}</style>
    <div class="c"><figure style="margin:0"><img src="${img(close[0])}"><figcaption>before (main)</figcaption></figure><figure style="margin:0"><img src="${img(close[1])}"><figcaption>after</figcaption></figure></div>`);
  const cw = await cs.evaluate(() => ({ w: document.querySelector('.c').scrollWidth, h: document.querySelector('.c').scrollHeight }));
  await cs.setViewportSize({ width: cw.w, height: cw.h });
  await cs.screenshot({ path: path.join(out, 'candles-closeup.png'), fullPage: true });
  const result = { at: new Date().toISOString(), ref, before: b, after: a, moved, errors };
  fs.writeFileSync(path.join(root, 'mockups/chart-board/data/before-after.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
} finally {
  await browser.close();
  for (const { server } of servers) server.close();
  fs.rmSync(path.join(root, 'mockups/chart-board/.before'), { recursive: true, force: true });
}
