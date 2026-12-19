/*
 * Dev check: the real app on real live Binance data, in Chromium, as a phone's floating window.
 *   node mockups/trendlines/tools/live.mjs [minutes=6] [outDir=mockups/trendlines/.live]
 *
 * The app runs unchanged (index.html, its own requests). The page only takes the phone path:
 * Document PiP is hidden and requestPictureInPicture answers with a stand-in window, so the
 * app's own VideoPip paints its canvas. Read-only hooks keep that canvas and the model each
 * picture is drawn from (VideoPip compares JSON.stringify([model, opts]) before painting).
 * Every 20 s it saves the picture and what the trendline reading held; at the end it times
 * drawPip on the last live model with and without its trendlines, at 6× CPU slowdown.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const [minutes = '6', outDir = path.join(root, 'mockups/trendlines/.live')] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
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

const { chromium } = createRequire(import.meta.url)('playwright');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const log = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`console ${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
const hosts = new Map();
page.on('request', (r) => { const h = new URL(r.url()).host; hosts.set(h, (hosts.get(h) ?? 0) + 1); });
page.on('websocket', (ws) => { log.push(`websocket ${ws.url()}`); ws.on('close', () => log.push(`websocket closed ${ws.url()}`)); ws.on('socketerror', (e) => log.push(`websocket error ${e}`)); });

await page.addInitScript(() => {
  delete window.documentPictureInPicture;
  Object.defineProperty(Document.prototype, 'pictureInPictureEnabled', { get: () => true, configurable: true });
  HTMLVideoElement.prototype.requestPictureInPicture = async function () {
    return { width: 512, height: 288, addEventListener() {} };
  };
  const capture = HTMLCanvasElement.prototype.captureStream;
  HTMLCanvasElement.prototype.captureStream = function (...a) { window.__pipCanvas = this; return capture.apply(this, a); };
  const stringify = JSON.stringify;
  JSON.stringify = function (v, ...rest) {
    if (Array.isArray(v) && v.length === 2 && v[1] && 'base' in v[1] && 'radius' in v[1]) window.__pip = { model: v[0], opts: v[1], at: Date.now() };
    return stringify.call(this, v, ...rest);
  };
});

await page.goto(url);
await page.click('[data-win="pip"]');

const sample = () => page.evaluate(() => {
  const p = window.__pip, c = window.__pipCanvas;
  if (!p || !c) return null;
  const m = p.model, tl = m.trendlines;
  let aqua = 0;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 62) < 14 && Math.abs(d[i + 1] - 224) < 14 && Math.abs(d[i + 2] - 207) < 14) aqua++;
  return {
    at: new Date(p.at).toISOString(),
    live: m.live, size: `${c.width}×${c.height}`,
    candles: m.chart?.candles?.length ?? m.candles?.length ?? null,
    keys: Object.keys(m).join(','),
    tl: tl == null ? tl : { t: new Date(tl.t).toISOString(), lines: tl.lines.map((l) => ({ id: l.id, d: l.d, st: l.st, touches: l.touches.length, main: l.main, live: l.live ?? null })) },
    aqua,
    png: c.toDataURL('image/png'),
  };
});

const samples = [];
const end = Date.now() + Number(minutes) * 60_000;
let k = 0;
await page.waitForTimeout(8000);
while (Date.now() < end) {
  const s = await sample();
  if (s) {
    fs.writeFileSync(path.join(outDir, `pip-${String(k).padStart(2, '0')}.png`), Buffer.from(s.png.split(',')[1], 'base64'));
    delete s.png;
    samples.push(s);
    console.log(k, s.at, s.live ? 'live' : 'frozen', s.size, 'aqua px', s.aqua, s.tl === undefined ? 'no key' : JSON.stringify(s.tl));
    k++;
  } else console.log('no picture yet');
  await page.waitForTimeout(20_000);
}
await page.screenshot({ path: path.join(outDir, 'page.png') });

// Timing on the last live model: drawPip with and without its trendlines, at 6× CPU slowdown.
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
const perf = await page.evaluate(async () => {
  const { drawPip } = await import('/src/ui/pipDraw.js');
  const { model, opts } = window.__pip;
  const c = document.createElement('canvas');
  Object.assign(c, { width: opts.width, height: opts.height });
  const ctx = c.getContext('2d');
  const without = { ...model };
  delete without.trendlines;
  const time = (m) => {
    for (let i = 0; i < 20; i++) drawPip(ctx, m, opts);
    const n = 100, t0 = performance.now();
    for (let i = 0; i < n; i++) { drawPip(ctx, m, opts); ctx.getImageData(0, 0, 1, 1); } // each picture rasterized, as each app frame is
    return (performance.now() - t0) / n;
  };
  const a = [], b = [], a2 = [];
  for (let r = 0; r < 7; r++) { a.push(time(without)); b.push(time(model)); a2.push(time(without)); }
  const med = (x) => +x.sort((p, q) => p - q)[3].toFixed(2);
  return { without: med(a), with: med(b), withoutAgain: med(a2), lines: model.trendlines?.lines?.length ?? 0 };
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

const last = await page.evaluate(() => ({ model: window.__pip.model, opts: window.__pip.opts }));
fs.writeFileSync(path.join(outDir, 'last-model.json'), JSON.stringify(last));
const report = { url, minutes: Number(minutes), hosts: Object.fromEntries(hosts), log, perf, samples };
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
console.log('hosts', JSON.stringify(report.hosts));
console.log('log', log.join('\n'));
console.log('perf (6× CPU) ms per frame', JSON.stringify(perf));
await browser.close();
server.close();
