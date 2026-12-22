/*
 * Dev check: the real app on real live Binance data as a phone (Pixel 7), twice at once: as it is on a git
 * commit (default origin/main) and as it is in the working tree. Both run unchanged with their own requests; the
 * pages only take the phone path of the floating window (as mockups/patterns/tools/live.mjs): Document PiP is
 * hidden and requestPictureInPicture answers with a stand-in window, so the app paints its floating canvas.
 *  1. Before / after of the dashboard and of the floating window (png/live-before-after.png).
 *  2. The chart against the M5 cards: the I / E breaks and the ADX depths the chart's model holds are the ones the
 *     E / I line's M5 cells and the trend row's M5 entry hold, in every picture of the run.
 *  3. Real touches on the dashboard's chart, a picture of each (png/live-touch.png): scrolled back, zoomed in and
 *     out, the price scale dragged.
 *  4. Requests and sockets of both pages: now must ask for nothing the app before did not. No page error.
 * About a minute. Writes png/live-*.png and data/live.json; exit code 1 when something is not as it should be.
 *   node mockups/m5-cards/tools/live.mjs [commit] [folder for png/ and data/, default mockups/m5-cards]
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../..');
const ref = process.argv[2] ?? 'origin/main', to = process.argv[3] ? path.resolve(process.argv[3]) : path.join(here, '..'), out = path.join(to, 'png'), work = path.join(here, '../.before');
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(path.join(to, 'data'), { recursive: true });
execFileSync('sh', ['-c', `git archive ${ref} index.html styles.css sw.js manifest.webmanifest icon.svg src | tar -x -C "${work}"`], { cwd: root });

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
const servers = [await serve(work), await serve(root)];
const problems = [];

async function open({ url }, name) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }), page = await ctx.newPage(), own = new URL(url).host;
  const net = { requests: {}, sockets: {} };
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('request', (r) => { const u = new URL(r.url()); if (u.host !== own && u.protocol.startsWith('http')) { const k = `${u.pathname} ${u.searchParams.get('interval') ?? ''}`.trim(); net.requests[k] = (net.requests[k] ?? 0) + 1; } });
  page.on('websocket', (ws) => { const k = new URL(ws.url()).pathname; net.sockets[k] = (net.sockets[k] ?? 0) + 1; });
  await page.addInitScript(() => {
    delete window.documentPictureInPicture;
    Object.defineProperty(Document.prototype, 'pictureInPictureEnabled', { get: () => true, configurable: true });
    HTMLVideoElement.prototype.requestPictureInPicture = async function () { return { width: 512, height: 288, addEventListener() {} }; };
    const capture = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function (...a) { window.__pipCanvas = this; return capture.apply(this, a); };
    const stringify = JSON.stringify;
    window.__models = [];
    JSON.stringify = function (v, ...rest) {
      if (Array.isArray(v) && v.length === 2 && v[1] && 'base' in v[1] && 'radius' in v[1]) window.__models.push(v[0]);
      return stringify.call(this, v, ...rest);
    };
  });
  await page.goto(url);
  await page.waitForFunction(() => { const t = document.querySelector('.board-touch'); return t && parseFloat(t.style.width) > 0; }, null, { timeout: 60_000 });
  await page.click('[data-win="pip"]');
  return { ctx, page, net };
}

try {
  const [before, now] = await Promise.all([open(servers[0], 'before'), open(servers[1], 'after')]);
  // every engine has its data: the trend row's M5 entry and the M5 structure (now's model)
  await now.page.waitForFunction(() => { const m = window.__models.at(-1); return m?.adx != null && m.chart?.lines.length && m.rsi && m.flow; }, null, { timeout: 60_000 });
  await now.page.waitForTimeout(5000);
  const pip = (p) => p.page.evaluate(() => window.__pipCanvas.toDataURL('image/png'));
  const clipOf = (p) => p.page.evaluate(() => { const r = document.querySelector('.board').getBoundingClientRect(); return { x: 0, y: 0, width: innerWidth, height: Math.ceil(r.bottom + 8) }; });
  const clip = await clipOf(now), shot = (p) => p.page.screenshot({ clip });
  const [b1, a1, b2, a2] = await Promise.all([shot(before), shot(now), pip(before), pip(now)]);

  // real touches (Chrome's own touch events, as a finger makes)
  const cdp = await now.ctx.newCDPSession(now.page), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const box = await now.page.locator('.board-touch').boundingBox(), scale = await now.page.locator('.board-scale').boundingBox();
  const move = async (from, to, steps = 12) => {
    await T('touchStart', from);
    for (let k = 1; k <= steps; k++) { await T('touchMove', from.map(([x, y], i) => [x + ((to[i][0] - x) * k) / steps, y + ((to[i][1] - y) * k) / steps])); await now.page.waitForTimeout(16); }
    await now.page.waitForTimeout(120);
    await T('touchEnd', []);
    await now.page.waitForTimeout(600);
  };
  const cx = box.x + box.width / 2, cy = box.y + box.height * 0.45, sx = scale.x + scale.width / 2, steps = [];
  const step = async (title, act) => { await act(); steps.push([title, await shot(now)]); };
  await step('one finger right: scrolled back', () => move([[cx - 60, cy]], [[cx + 30, cy]]));
  await step('two fingers apart: zoomed in', () => move([[cx - 40, cy], [cx + 40, cy]], [[cx - 75, cy], [cx + 75, cy]]));
  await step('price scale dragged down: squeezed', () => move([[sx, cy - 50]], [[sx, cy + 50]]));
  await step('two fingers together: zoomed out', () => move([[cx - 110, cy], [cx + 110, cy]], [[cx - 40, cy], [cx + 40, cy]]));

  // the chart against the cards, in every picture drawn meanwhile
  const compared = await now.page.evaluate(() => {
    let n = 0; const bad = [];
    for (const m of window.__models) {
      if (!m.chart?.candles?.length) continue;
      n++;
      const card = [], chart = m.chart.lines.map((b) => `${b.level} ${b.kind} ${b.dir} ${b.old ? 'grey' : 'lit'}`).sort();
      for (const { key, cells } of m.smc) { const c = cells.find((x) => x.tf === 'M5'); if (c.choch) card.push(`${key} CHoCH ${c.choch} ${c.state === 'choch' ? 'lit' : 'grey'}`); if (c.bos) card.push(`${key} BOS ${c.bos} ${c.state === 'bos' ? 'lit' : 'grey'}`); }
      if (card.sort().join() !== chart.join()) bad.push({ card, chart });
      if ((m.trend.tfs.find((t) => t.id === 'M5').tiles.some(Boolean)) !== (m.adx != null)) bad.push('adx without a value, or the other way round');
      if (m.adx == null) continue;
      if (!m.chart.candles.some((k) => k.t === m.adx.t) || m.adx.rows.at(-1).t !== m.adx.t) bad.push('adx: no such candle');
      const lean = m.trend.tfs.find((t) => t.id === 'M5').reading?.lean ?? {};
      for (const d of ['micro', 'middle', 'main']) if (d in lean && lean[d] !== m.adx.rows.at(-1)[d]?.side) bad.push(`adx ${d}: ${lean[d]} on the card, ${m.adx.rows.at(-1)[d]?.side} on the chart`);
      if (m.adx.rows.some((q, i, a) => i && q.t - a[i - 1].t !== 300_000)) bad.push('adx: a candle missing');
    }
    const m = window.__models.at(-1);
    return { pictures: n, bad, last: { lines: m.chart.lines, adx: m.adx && { rows: m.adx.rows.length, last: m.adx.rows.at(-1), ahead: m.adx.ahead }, M5: m.trend.tfs.find((t) => t.id === 'M5') } };
  });
  if (!compared.pictures) problems.push('no picture compared');
  problems.push(...compared.bad.map((b) => JSON.stringify(b)));
  for (const kind of ['requests', 'sockets']) for (const k of Object.keys(now.net[kind])) if (!(k in before.net[kind])) problems.push(`now asks for ${k}`);

  const img = (b) => (typeof b === 'string' ? b : `data:image/png;base64,${b.toString('base64')}`);
  const css = 'body{margin:0;background:#0b0f17;color:#eef1f7;font:600 15px system-ui,sans-serif}.g{display:grid;gap:18px 24px;padding:18px;width:max-content}h2{margin:0 0 8px;font-size:17px}img{display:block;border:1px solid #263042;border-radius:8px}';
  const sheet = async (file, cols, cells) => {
    const p = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
    await p.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style><div class="g" style="grid-template-columns:repeat(${cols},max-content)">${cells.map(([t, b, w]) => `<div><h2>${t}</h2><img src="${img(b)}" style="width:${w}px"></div>`).join('')}</div>`);
    await p.waitForTimeout(300);
    await (await p.$('.g')).screenshot({ path: path.join(out, file) });
    await p.close();
  };
  await sheet('live-before-after.png', 2, [['Dashboard · before', b1, 412], ['Dashboard · after', a1, 412], ['PiP · before', b2, 412], ['PiP · after', a2, 412]]);
  await sheet('live-touch.png', 4, steps.map(([t, b]) => [t, b, 330]));
  const report = { at: new Date().toISOString(), ref, compared: { ...compared, bad: compared.bad.length }, requests: { before: before.net, now: now.net }, problems };
  fs.writeFileSync(path.join(to, 'data/live.json'), `${JSON.stringify(report, null, 1)}\n`);
  console.log(JSON.stringify(report, null, 1));
} finally {
  await browser.close();
  for (const { server } of servers) server.close();
  fs.rmSync(work, { recursive: true, force: true });
}
if (problems.length) process.exitCode = 1;
