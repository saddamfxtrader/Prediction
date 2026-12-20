/*
 * Before / after photo of the dashboard: the real app as it is on a git commit (default origin/main) and as it
 * is in the working tree, opened at the same moment as a phone (Pixel 7) on live Binance data, side by side,
 * each with the chart's and the picture's height measured; then a close-up of the new price scale.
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
  const measured = [];
  const pngs = [];
  for (const { page } of shots) {
    const m = await page.evaluate(() => {
      const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      return { board: box(document.querySelector('.board')), chart: box(document.querySelector('.board-touch')), sessions: box(document.querySelector('.sessions')), screen: innerHeight };
    });
    measured.push(m);
    pngs.push(await page.screenshot());
  }
  const [b, a] = measured;
  // the close-up: the right of the new chart (the price scale and the key level's column), at the page's full sharpness
  const after = shots[1].page, cw = 150;
  const closeup = await after.screenshot({ clip: { x: a.chart.x + a.chart.w - cw, y: a.chart.y, width: cw, height: a.chart.h } });
  fs.writeFileSync(path.join(out, 'scale-closeup.png'), closeup);

  // the sheet: before and after side by side, the heights marked
  const sheet = await browser.newPage({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 2 });
  const img = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
  const fmt = (v) => Math.round(v);
  const col = (title, buf, m, note) => `
    <div class="col"><h2>${title}</h2><div class="shot"><img src="${img(buf)}">
      <div class="mark" style="top:${m.chart.y}px;height:${m.chart.h}px"><span>chart ${fmt(m.chart.h)} px</span></div>
      <div class="mark board" style="top:${m.board.y}px;height:${m.board.h}px"><span>picture ${fmt(m.board.h)} px</span></div>
    </div><p>${note}</p></div>`;
  await sheet.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; background: #0b0f17; color: #eef1f7; font: 600 15px system-ui, sans-serif; }
    .row { display: flex; gap: 28px; padding: 18px 22px; align-items: flex-start; }
    .col { width: 412px; } h2 { margin: 0 0 8px; font-size: 18px; }
    .shot { position: relative; width: 412px; }
    .shot img { width: 412px; display: block; border: 1px solid #263042; border-radius: 6px; }
    .mark { position: absolute; left: -14px; width: 6px; border: 2px solid #f5b83d; border-right: 0; }
    .mark span { position: absolute; left: -2px; top: 50%; transform: translate(-100%, -50%) rotate(-90deg); transform-origin: right center; white-space: nowrap; color: #f5b83d; font-size: 12px; }
    .mark.board { left: 418px; border: 2px solid #5b9dff; border-left: 0; } .mark.board span { left: 12px; transform: translate(0, -50%) rotate(90deg); transform-origin: left center; color: #5b9dff; }
    p { color: #aab2c3; font-size: 13px; margin: 8px 0 0; line-height: 1.45; }
  </style><div class="row">
    ${col('Before (main)', pngs[0], b, 'The chart filled the space under the session card; the column at the right was empty but for the key level.')}
    ${col('After', pngs[1], a, `The chart ${fmt(b.chart.h)} → ${fmt(a.chart.h)} px (${Math.round((a.chart.h / b.chart.h) * 100)}%); every line under it moved up ${fmt(b.chart.y + b.chart.h - a.chart.y - a.chart.h)} px at its own size. Round-number price scale at the right.`)}
  </div>`);
  await sheet.waitForTimeout(300);
  const size = await sheet.evaluate(() => ({ w: document.querySelector('.row').scrollWidth, h: document.querySelector('.row').scrollHeight }));
  await sheet.setViewportSize({ width: size.w, height: size.h });
  await sheet.screenshot({ path: path.join(out, 'before-after.png'), fullPage: true });
  const result = { at: new Date().toISOString(), ref, before: b, after: a, chartShare: a.chart.h / b.chart.h, linesMovedUp: b.chart.y + b.chart.h - (a.chart.y + a.chart.h), errors };
  fs.writeFileSync(path.join(root, 'mockups/chart-board/data/before-after.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
} finally {
  await browser.close();
  for (const { server } of servers) server.close();
  fs.rmSync(path.join(root, 'mockups/chart-board/.before'), { recursive: true, force: true });
}
