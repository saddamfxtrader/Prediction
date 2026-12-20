/*
 * Before / after photo of the dashboard: the real app as it is on a git commit (default origin/main) and as it
 * is in the working tree, opened at the same moment as a phone (Pixel 7) on live Binance data:
 *   1. before and 2. after at the start, side by side, the price column's width measured;
 *   3. after, one finger dragged right on the candles (older candles): the button back to the newest shows;
 *   4. after, then one finger dragged down on the price scale: everything on the chart moves down, the
 *      floating VOL / key-level line and the lines under the chart stay where they are (measured);
 * and a close-up of the price column and the button (step 3).
 *   node mockups/chart-board/tools/before-after.mjs [commit]
 * Writes png/before-after.png and png/scale-closeup.png, and data/before-after.json.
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
  /** The boxes (CSS px) and the price column's width: the scale's layer (after), or the floating window's column share (before: 0.135). */
  const measure = (page) => page.evaluate(() => {
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const touch = box(document.querySelector('.board-touch')), scale = box(document.querySelector('.board-scale'));
    const dpr = Math.min(3, devicePixelRatio), chart = scale ? { ...touch, w: touch.w + scale.w } : touch;
    const column = scale ? scale.w : Math.round(0.135 * chart.w * dpr) / dpr;
    const live = document.querySelector('.board-live');
    return { board: box(document.querySelector('.board')), chart, column, button: live && 'show' in live.dataset ? box(live) : null };
  });
  const clipOf = (m) => ({ x: 0, y: 0, width: 412, height: Math.ceil(m.board.y + m.board.h + 10) });
  const [b, a] = [await measure(shots[0].page), await measure(shots[1].page)];
  const pngs = [await shots[0].page.screenshot({ clip: clipOf(b) }), await shots[1].page.screenshot({ clip: clipOf(a) })];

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
  /** The canvas's pixels in a band (CSS px), every 4th: to see what moved. */
  const band = (y0, y1) => page.evaluate(([y0, y1]) => {
    const cv = document.querySelector('.board canvas'), r = cv.getBoundingClientRect(), k = cv.width / r.width;
    const top = Math.round((y0 - r.top) * k), h = Math.round((y1 - y0) * k);
    return Array.from(cv.getContext('2d').getImageData(0, top, cv.width, h).data.filter((_, i) => i % 16 === 0));
  }, [y0, y1]);
  const share = (p, q) => p.reduce((n, v, i) => n + (v !== q[i] ? 1 : 0), 0) / p.length;
  const C = a.chart, cy = C.y + C.h * 0.45;
  await drag([C.x + (C.w - a.column) * 0.25, cy], [C.x + (C.w - a.column) * 0.75, cy]);
  const s3 = await measure(page);
  pngs.push(await page.screenshot({ clip: clipOf(s3) }));
  const closeup = await page.screenshot({ clip: { x: C.x + C.w - 150, y: C.y + C.h - 230, width: 150, height: 230 } });
  fs.writeFileSync(path.join(out, 'scale-closeup.png'), closeup);
  // the floating line (its strip at the chart's bottom: 0.72 of a line, the line ~31 px on this phone; the candles show
  // behind it, so it is not measured in pixels: the tests hold its texts in place) and the lines under the chart
  const strip = 26, rowsTop = C.y + C.h + 2, rowsBottom = a.board.y + a.board.h;
  const chartBefore = await band(C.y, C.y + C.h - strip), fixedBefore = await band(rowsTop, rowsBottom);
  const sx = C.x + C.w - a.column / 2;
  await drag([sx, cy - 60], [sx, cy + 60]);
  const s4 = await measure(page);
  pngs.push(await page.screenshot({ clip: clipOf(s4) }));
  const moved = { chart: share(chartBefore, await band(C.y, C.y + C.h - strip)), linesUnder: share(fixedBefore, await band(rowsTop, rowsBottom)) };

  // the sheet: 2 × 2, the column's width, the button and what moved marked
  const sheet = await browser.newPage({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 2 });
  const img = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
  const fmt = (v) => Math.round(v);
  const colMark = (m) => `<div class="colmark" style="left:${m.chart.x + m.chart.w - m.column}px;top:${m.chart.y}px;width:${m.column + 6}px;height:${m.chart.h - strip}px"><span>${fmt(m.column)} px</span></div>`;
  const btnMark = (m) => (m.button ? `<div class="btnmark" style="left:${m.button.x - 6}px;top:${m.button.y - 6}px;width:${m.button.w + 12}px;height:${m.button.h + 12}px"></div>` : '');
  const fixMark = (m) => `<div class="fixmark" style="top:${m.chart.y + m.chart.h - strip}px;height:${m.board.y + m.board.h - (m.chart.y + m.chart.h - strip)}px"><span>stays put</span></div>
    <div class="movemark" style="top:${m.chart.y}px;height:${m.chart.h - strip}px"><span>moves ↓</span></div>`;
  const col = (title, buf, extra, note) => `<div class="col"><h2>${title}</h2><div class="shot"><img src="${img(buf)}">${extra}</div><p>${note}</p></div>`;
  await sheet.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; background: #0b0f17; color: #eef1f7; font: 600 15px system-ui, sans-serif; }
    .grid { display: grid; grid-template-columns: 412px 412px; gap: 26px 64px; padding: 18px 46px; }
    h2 { margin: 0 0 8px; font-size: 18px; }
    .shot { position: relative; width: 412px; }
    .shot img { width: 412px; display: block; border: 1px solid #263042; border-radius: 6px; }
    .colmark { position: absolute; border: 2px solid #f5b83d; border-radius: 4px; box-sizing: border-box; margin-left: -3px; padding-right: 3px; }
    .colmark span { position: absolute; left: calc(100% + 12px); top: 40%; background: #f5b83d; color: #10131a; font-size: 12px; padding: 1px 6px; border-radius: 4px; white-space: nowrap; }
    .btnmark { position: absolute; border: 2px solid #f5b83d; border-radius: 50%; box-sizing: border-box; }
    .fixmark, .movemark { position: absolute; right: -40px; width: 6px; border: 2px solid #3ee0cf; border-left: 0; }
    .movemark { border-color: #f5b83d; }
    .fixmark span, .movemark span { position: absolute; left: 12px; top: 50%; transform: translate(0, -50%) rotate(90deg); transform-origin: left center; white-space: nowrap; color: #3ee0cf; font-size: 12px; }
    .movemark span { color: #f5b83d; }
    p { color: #aab2c3; font-size: 13px; margin: 8px 0 0; line-height: 1.45; }
  </style><div class="grid">
    ${col('1 · Before (main)', pngs[0], colMark(b), `The price column at the right: ${fmt(b.column)} px wide.`)}
    ${col('2 · After: narrower price column', pngs[1], colMark(a), `${fmt(b.column)} → ${fmt(a.column)} px (${Math.round((1 - a.column / b.column) * 100)}% narrower): the candles get the room.`)}
    ${col('3 · After: scrolled back (older candles)', pngs[2], btnMark(s3), 'The round button by the price scale shows; one tap: back to the newest candle and the price now. It hides there.')}
    ${col('4 · After: price scale dragged down', pngs[3], fixMark(s4) + btnMark(s4), `Everything on the chart moved down together; the top line, the VOL / key-level line and the lines under the chart stayed put (the lines under it: ${moved.linesUnder < 0.005 ? 'not a pixel changed' : `${(moved.linesUnder * 100).toFixed(1)}% of their pixels changed, live data`}).`)}
  </div>`);
  await sheet.waitForTimeout(300);
  const size = await sheet.evaluate(() => ({ w: document.querySelector('.grid').scrollWidth, h: document.querySelector('.grid').scrollHeight }));
  await sheet.setViewportSize({ width: size.w, height: size.h });
  await sheet.screenshot({ path: path.join(out, 'before-after.png'), fullPage: true });
  const result = { at: new Date().toISOString(), ref, before: b, after: a, scrolledBack: s3, scaleDragged: s4, columnNarrower: 1 - a.column / b.column, moved, errors };
  fs.writeFileSync(path.join(root, 'mockups/chart-board/data/before-after.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
} finally {
  await browser.close();
  for (const { server } of servers) server.close();
  fs.rmSync(path.join(root, 'mockups/chart-board/.before'), { recursive: true, force: true });
}
