/*
 * Dev check of the dashboard's chart: the real app (index.html, live Binance data) in Chromium as a phone
 * (Pixel 7: touch, 412 px wide), driven with real touch input (Chrome's own touch events, as a finger makes):
 *   1. at the start: the chart under the session card, the newest candle at the right edge, no button;
 *   2. one finger dragged right on the chart: older candles, the button back to the newest shows;
 *   2b. one finger dragged down on the price scale: the scale squeezed (the candles shorter), the lines under it
 *       stay, the page does not scroll; 2c. dragged up: stretched (taller);
 *   2d. one finger dragged up on the candles: the chart moves up with it, the lines under it stay, the page does not scroll;
 *   3. two fingers spread apart: zoomed in; 4. pinched together: zoomed out;
 *   4b. the button tapped: back to the newest candle (one more drag left changes nothing) with the scale fitted, the button hides;
 *   4c. at the newest, the price scale stretched: the button shows (its own scale); a double tap on the scale: fitted, it hides;
 *   5. one finger dragged left: back to the newest, where it stops (one more drag left changes nothing);
 *   6. one finger dragged on the engines' lines under the chart: the chart does not move.
 * Every step is a screenshot (png/live-*.png) and the chart's pixels are compared with the step before
 * (whether the chart moved). Exit code 1 when a step does not do what it should.
 *   node mockups/chart-board/tools/live.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const out = path.join(root, 'mockups/chart-board/png');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
const ctx = await browser.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const results = [];
try {
  await page.goto(url);
  // wait for live data: the chart drawn with candles (the touch layer placed over it)
  await page.waitForFunction(() => {
    const t = document.querySelector('.board-touch');
    return t && parseFloat(t.style.width) > 0;
  }, null, { timeout: 90_000 });
  await page.waitForTimeout(8000); // the context and the engines' lines settle
  const cdp = await ctx.newCDPSession(page);
  const box = async (sel) => page.locator(sel).boundingBox();
  const candles = await box('.board-touch'), scale = await box('.board-scale'), board = await box('.board'), sessions = await box('.sessions');
  const chart = { x: candles.x, y: candles.y, width: candles.width + scale.width, height: candles.height }; // the candles and the price scale
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  /** A gesture: each finger from its start to its end point, in steps. */
  async function gesture(paths, steps = 14) {
    const at = (k) => paths.map(([[x0, y0], [x1, y1]]) => [x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps]);
    await touch('touchStart', at(0));
    for (let k = 1; k <= steps; k++) { await touch('touchMove', at(k)); await page.waitForTimeout(16); }
    await page.waitForTimeout(150); // rest before lifting: no glide, so the step's picture is where the finger left it
    await touch('touchEnd', []);
    await page.waitForTimeout(700);
  }
  const tap = async ([x, y]) => { await touch('touchStart', [[x, y]]); await page.waitForTimeout(60); await touch('touchEnd', []); await page.waitForTimeout(700); };
  /** The button back to the newest: shown (as the page has it and as it is seen), its box. */
  const button = () => page.evaluate(() => {
    const b = document.querySelector('.board-live'), st = getComputedStyle(b), r = b.getBoundingClientRect();
    return { shown: 'show' in b.dataset, seen: st.visibility === 'visible' && Number(st.opacity) > 0.99, box: { x: r.x, y: r.y, width: r.width, height: r.height } };
  });
  /** The lines under the chart (the canvas below the chart's box), to see that they stay. */
  const rowPixels = () => page.evaluate(({ y }) => {
    const cv = document.querySelector('.board canvas'), r = cv.getBoundingClientRect(), k = cv.width / r.width, y0 = Math.round((y - r.top) * k);
    return Array.from(cv.getContext('2d').getImageData(0, y0, cv.width, cv.height - y0).data.filter((_, i) => i % 16 === 0));
  }, { y: chart.y + chart.height + 2 });
  const shot = async (name) => {
    await page.waitForTimeout(100);
    const png = await page.screenshot({ path: path.join(out, `live-${name}.png`) });
    return png;
  };
  /** The chart's own pixels (its box on the canvas), to see whether it moved. */
  const chartPixels = () => page.evaluate(({ x, y, w, h }) => {
    const cv = document.querySelector('.board canvas'), r = cv.getBoundingClientRect(), k = cv.width / r.width;
    return Array.from(cv.getContext('2d').getImageData(Math.round((x - r.left) * k), Math.round((y - r.top) * k), Math.round(w * k), Math.round(h * k)).data.filter((_, i) => i % 16 === 0));
  }, { x: chart.x, y: chart.y, w: chart.width, h: chart.height });
  // live data moves the running candle now and then: a scroll or a zoom changes most of the chart's pixels, a trade only a few
  const cy = chart.y + chart.height * 0.45, left = chart.x + chart.width * 0.2, rightX = chart.x + chart.width * 0.7;
  const diffShare = (a, b) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0) / a.length;
  /**
   * A gesture that must leave the lines under the chart as they are: their live readings may change while it runs
   * (a trade), so it is made up to 3 times (each going on from the last) and the least change is kept; a gesture
   * that moved the lines would change them every time.
   */
  async function rowsStill(make) {
    let least = 1, tries = 0;
    while (tries < 3 && least >= 0.02) {
      const r0 = await rowPixels();
      await make();
      least = Math.min(least, diffShare(r0, await rowPixels()));
      tries++;
    }
    return { rowsChanged: least, tries };
  }

  results.push({ step: '1 start', board, sessions, chart, scaleWidth: scale.width, candlesWidth: candles.width, boardUnderSessions: board.y >= sessions.y + sessions.height - 1, button: await button() });
  await shot('1-start');
  let before = await chartPixels();
  await gesture([[[left, cy], [rightX, cy]]]);
  await shot('2-drag-right-older');
  let now = await chartPixels();
  results.push({ step: '2 drag right', chartChanged: diffShare(before, now), button: await button() });
  before = now;
  // one finger down the price scale: the chart moves down; the lines under it stay; the page does not scroll
  const sx = scale.x + scale.width / 2, scrolled = () => page.evaluate(() => [scrollY, document.querySelector('.body')?.scrollTop ?? 0].join());
  let scroll0 = await scrolled();
  let still = await rowsStill(() => gesture([[[sx, cy - 40], [sx, cy + 40]]]));
  await shot('2b-scale-drag-down');
  now = await chartPixels();
  results.push({ step: '2b scale drag down', chartChanged: diffShare(before, now), ...still, pageScrolled: scroll0 !== await scrolled() });
  before = now;
  still = await rowsStill(() => gesture([[[sx, cy + 60], [sx, cy - 60]]]));
  await shot('2c-scale-drag-up');
  now = await chartPixels();
  results.push({ step: '2c scale drag up', chartChanged: diffShare(before, now), ...still });
  before = now;
  // one finger up on the candles (a little sideways too): the chart follows it up
  scroll0 = await scrolled();
  still = await rowsStill(() => gesture([[[left + 20, cy + 40], [left + 35, cy - 40]]]));
  await shot('2d-drag-up-on-candles');
  now = await chartPixels();
  results.push({ step: '2d drag up on the candles', chartChanged: diffShare(before, now), ...still, pageScrolled: scroll0 !== await scrolled() });
  before = now;
  const cx = chart.x + chart.width / 2;
  await gesture([[[cx - 30, cy], [cx - 120, cy]], [[cx + 30, cy], [cx + 120, cy]]]);
  await shot('3-pinch-out-zoom-in');
  now = await chartPixels();
  results.push({ step: '3 pinch out', chartChanged: diffShare(before, now) });
  before = now;
  // the same pinch backwards: the fingers 240 px apart back to 60, a quarter, so the zoom is where it started
  await gesture([[[cx - 120, cy], [cx - 30, cy]], [[cx + 120, cy], [cx + 30, cy]]]);
  await shot('4-pinch-in-zoom-out');
  now = await chartPixels();
  results.push({ step: '4 pinch in', chartChanged: diffShare(before, now) });
  before = now;
  // the button: back to the newest candle and the price now; it hides there
  const b = await button();
  await tap([b.box.x + b.box.width / 2, b.box.y + b.box.height / 2]);
  await shot('4b-button-back-to-newest');
  now = await chartPixels();
  const after = await button();
  await gesture([[[rightX, cy], [left, cy]]]);
  results.push({ step: '4b button', shownBefore: b, chartChanged: diffShare(before, now), buttonAfter: after, furtherDragLeftChanged: diffShare(now, await chartPixels()) });
  // at the newest: the price scale stretched, the button shows; a double tap on the scale fits it, the button hides
  await gesture([[[sx, cy + 40], [sx, cy - 40]]]);
  const stretchedButton = await button();
  await touch('touchStart', [[sx, cy]]); await page.waitForTimeout(50); await touch('touchEnd', []);
  await page.waitForTimeout(120);
  await touch('touchStart', [[sx, cy]]); await page.waitForTimeout(50); await touch('touchEnd', []);
  await page.waitForTimeout(700);
  await shot('4c-double-tap-scale-fitted');
  results.push({ step: '4c double tap', stretchedButton, buttonAfter: await button() });
  // back to the newest: drag left a long way
  for (let i = 0; i < 6; i++) await gesture([[[rightX, cy], [left, cy]]], 8);
  await shot('5-drag-left-newest');
  // at the newest candle the chart stops: one more drag left must not move it (a new M5 candle can open
  // between the steps, so the picture of step 1 is no reference)
  before = await chartPixels();
  await gesture([[[rightX, cy], [left, cy]]]);
  results.push({ step: '5 back to the newest', furtherDragLeftChanged: diffShare(before, await chartPixels()) });
  // on the engines' lines under the chart: the chart must not move
  before = await chartPixels();
  const ly = chart.y + chart.height + (board.y + board.height - chart.y - chart.height) * 0.5;
  await gesture([[[rightX, ly], [left, ly]]]);
  await gesture([[[left, ly], [rightX, ly]]]);
  now = await chartPixels();
  await shot('6-drag-on-engine-lines');
  results.push({ step: '6 drag on the lines', chartChanged: diffShare(before, now) });
  // the floating window's button is still there
  results.push({ step: 'pop out button', text: await page.locator('[data-win="pip"]').textContent() });
} finally {
  fs.writeFileSync(path.join(root, 'mockups/chart-board/data/live.json'), JSON.stringify({ at: new Date().toISOString(), results, errors }, null, 1));
  console.log(JSON.stringify({ results, errors }, null, 1));
  await browser.close();
  server.close();
}
// a scroll or a zoom changes a large part of the chart's pixels; live trades (the running candle, its line) only a little
const at = (step) => results.find((r) => r.step === step) ?? {};
const fails = [
  !at('1 start').boardUnderSessions && 'the chart is not under the session card',
  at('1 start').button?.shown !== false && 'the button shows at the newest',
  !(at('2 drag right').chartChanged > 0.05) && 'the drag right did not move the chart',
  !(at('2 drag right').button?.shown && at('2 drag right').button?.seen) && 'no button when scrolled back',
  !(at('2b scale drag down').chartChanged > 0.05) && 'a drag down on the price scale did not squeeze the chart',
  !(at('2b scale drag down').rowsChanged < 0.02) && 'a drag on the price scale moved the lines under the chart',
  at('2b scale drag down').pageScrolled !== false && 'a drag on the price scale scrolled the page',
  !(at('2c scale drag up').chartChanged > 0.05) && 'a drag up on the price scale did not stretch the chart',
  !(at('2c scale drag up').rowsChanged < 0.02) && 'a drag up on the price scale moved the lines under the chart',
  !(at('2d drag up on the candles').chartChanged > 0.05) && 'a drag up on the candles did not move the chart',
  !(at('2d drag up on the candles').rowsChanged < 0.02) && 'a drag up on the candles moved the lines under the chart',
  at('2d drag up on the candles').pageScrolled !== false && 'a drag up on the candles scrolled the page',
  !(at('3 pinch out').chartChanged > 0.05) && 'the pinch out did not zoom',
  !(at('4 pinch in').chartChanged > 0.05) && 'the pinch in did not zoom',
  !(at('4b button').chartChanged > 0.05) && 'the button did not move the chart',
  !(at('4b button').furtherDragLeftChanged < 0.02) && 'the button did not take the chart to the newest candle',
  !(at('4b button').buttonAfter?.shown === false && at('4b button').buttonAfter?.seen === false) && 'the button did not hide at the newest',
  !(at('4c double tap').stretchedButton?.shown) && 'no button on the chart\'s own price scale',
  at('4c double tap').buttonAfter?.shown !== false && 'a double tap on the price scale did not fit it',
  !(at('5 back to the newest').furtherDragLeftChanged < 0.02) && 'the drag left did not stop at the newest candle',
  !(at('6 drag on the lines').chartChanged < 0.02) && 'a drag on the engines\' lines moved the chart',
  at('pop out button').text?.trim() !== 'Pop out' && 'the Pop out button is gone',
  errors.length > 0 && 'the page logged errors',
].filter(Boolean);
for (const f of fails) console.error('FAIL', f);
process.exitCode = fails.length ? 1 : 0;
