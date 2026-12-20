/*
 * Dev check: the real app on real live Binance data, in Chromium, as a phone's floating window,
 * twice at once: as it was (src at a git commit, default where this branch left origin/main) and
 * as it is now (the working tree). Both run unchanged (index.html, their own requests).
 *   node mockups/patterns/tools/live.mjs [minutes=4] [commit]
 *
 * The pages only take the phone path (as mockups/trendlines/tools/live.mjs): Document PiP is hidden
 * and requestPictureInPicture answers with a stand-in window, so the app's own VideoPip paints its
 * canvas; read-only hooks keep that canvas and the model each picture is drawn from.
 *  - Requests: every request and WebSocket of both pages, by host and path, and every message the
 *    pages send on their sockets (the subscriptions). Now must ask for nothing the old app did not.
 *  - Pictures: every 20 s the picture of now and what its head & shoulders / flag and engulfing
 *    readings held.
 *  - Speed, as it is and at 6× CPU slowdown (a phone): drawPip on the last live model with and
 *    without its pattern and engulfing, on real moments that have one (mockups/doubles/data), and
 *    the engines' work: the histories of 999 finished candles (once a candle) and the readings (once
 *    a frame).
 * Writes mockups/patterns/.live/ (pictures, report.json) and data/live.json (the report without pictures).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const [minutes = '4', ref = git('merge-base', 'HEAD', 'origin/main')] = process.argv.slice(2);
const outDir = path.join(root, 'mockups/patterns/.live');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
// the app as it was: its files at the commit (index.html, styles, sw.js, src/), beside the pictures
const oldRoot = path.join(outDir, 'app-before');
fs.mkdirSync(oldRoot, { recursive: true });
execFileSync('sh', ['-c', `git archive ${ref} index.html styles.css sw.js manifest.webmanifest icon.svg src | tar -x -C "${oldRoot}"`], { cwd: root });
if (fs.readFileSync(path.join(oldRoot, 'src/ui/pipDraw.js'), 'utf8').includes('patternDraw.js')) throw new Error(`${ref} already has the patterns`);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
async function serve(dir) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(dir, p);
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

const { chromium } = createRequire(import.meta.url)('playwright');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});

async function open(dir) {
  const { server, url } = await serve(dir);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const net = { requests: {}, sockets: {}, sent: {}, log: [] };
  const own = new URL(url).host;
  page.on('console', (m) => { if (m.type() === 'error') net.log.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => net.log.push(`pageerror: ${e.message}`));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.host === own) return; // the app's own files
    const key = `${r.method()} ${u.host}${u.pathname}`;
    net.requests[key] = (net.requests[key] ?? 0) + 1;
  });
  page.on('websocket', (ws) => {
    const u = new URL(ws.url()), key = `${u.host}${u.pathname}`;
    net.sockets[key] = (net.sockets[key] ?? 0) + 1;
    ws.on('framesent', (f) => {
      // a subscription without its id (a counter): what is asked for, not how often
      let msg = String(f.payload);
      try { const j = JSON.parse(msg); delete j.id; msg = JSON.stringify(j); } catch { /* not JSON: as sent */ }
      net.sent[msg] = (net.sent[msg] ?? 0) + 1;
    });
  });
  await page.addInitScript(() => {
    delete window.documentPictureInPicture;
    Object.defineProperty(Document.prototype, 'pictureInPictureEnabled', { get: () => true, configurable: true });
    HTMLVideoElement.prototype.requestPictureInPicture = async function () { return { width: 512, height: 288, addEventListener() {} }; };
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
  return { page, server, url, net };
}

const before = await open(oldRoot), now = await open(root);
const sample = (page) => page.evaluate(() => {
  const p = window.__pip, c = window.__pipCanvas;
  if (!p || !c) return null;
  const m = p.model, cp = m.patterns, eg = m.engulfing;
  let champagne = 0;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 238) < 14 && Math.abs(d[i + 1] - 221) < 14 && Math.abs(d[i + 2] - 136) < 14) champagne++;
  return {
    at: new Date(p.at).toISOString(), live: m.live, size: `${c.width}×${c.height}`, keys: Object.keys(m).join(','),
    patterns: cp == null ? cp : { t: new Date(cp.t).toISOString(), a: cp.a, pat: cp.pat && { kind: cp.pat.kind, id: cp.pat.id, s: cp.pat.s, st: cp.pat.st, why: cp.pat.why, live: cp.pat.live } },
    engulfing: eg == null ? eg : { t: new Date(eg.t).toISOString(), pat: eg.pat && { id: eg.pat.id, s: eg.pat.s, st: eg.pat.st, at: eg.pat.at } },
    doubles: m.doubles?.pat ? m.doubles.pat.st : null,
    champagne, png: c.toDataURL('image/png'),
  };
});

const samples = [];
const end = Date.now() + Number(minutes) * 60_000;
await now.page.waitForTimeout(8000);
for (let k = 0; Date.now() < end; k++) {
  const s = await sample(now.page);
  if (s) {
    fs.writeFileSync(path.join(outDir, `pip-${String(k).padStart(2, '0')}.png`), Buffer.from(s.png.split(',')[1], 'base64'));
    delete s.png;
    samples.push(s);
    console.log(k, s.at, s.live ? 'live' : 'frozen', s.size, 'champagne px', s.champagne, 'doubles', s.doubles, s.patterns === undefined ? 'no key' : JSON.stringify(s.patterns), s.engulfing === undefined ? 'no key' : JSON.stringify(s.engulfing));
  } else console.log('no picture yet');
  await now.page.waitForTimeout(20_000);
}
const oldKeys = await before.page.evaluate(() => (window.__pip ? Object.keys(window.__pip.model).join(',') : null));

// Speed as it is and at 6× CPU slowdown, in the page that runs the app now
const cdp = await now.page.context().newCDPSession(now.page);
const speed = () => now.page.evaluate(async () => {
  const { drawPip } = await import('/src/ui/pipDraw.js');
  const { hsHistory, hsReading } = await import('/src/analyzers/headShoulders.js');
  const { flagHistory, flagReading } = await import('/src/analyzers/flags.js');
  const { engulfHistory, engulfReading } = await import('/src/analyzers/engulfing.js');
  const { makeSim } = await import('/mockups/trendlines/lib/sim.js');
  const { modelsAt, frameOf } = await import('/mockups/patterns/lib/pictures.js');
  const med = (x) => +[...x].sort((p, q) => p - q)[Math.floor(x.length / 2)].toFixed(3);
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const time = (m, opts, n = 40) => {
    for (let i = 0; i < 5; i++) drawPip(ctx, m, opts);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { drawPip(ctx, m, opts); ctx.getImageData(0, 0, 1, 1); } // each picture rasterized, as each app frame is
    return (performance.now() - t0) / n;
  };
  const pair = (m, opts) => {
    Object.assign(c, { width: opts.width, height: opts.height });
    const without = { ...m };
    delete without.patterns;
    delete without.engulfing;
    const a = [], b = [];
    for (let r = 0; r < 5; r++) { a.push(time(without, opts)); b.push(time(m, opts)); }
    return { without: med(a), with: med(b) };
  };
  // the last live model (a pattern in it or not)
  const { model, opts } = window.__pip;
  const live = { ...pair(model, opts), pattern: model.patterns?.pat ? `${model.patterns.pat.kind} ${model.patterns.pat.st}` : null, engulfing: model.engulfing?.pat?.st ?? null };
  // real moments that have a pattern (mockups/doubles/data), at the app's 16:9 picture
  const data = await (await fetch('/mockups/doubles/data/candles.json')).json();
  const sim = makeSim(data), m5 = sim.C.M5, first = m5.findIndex((b) => b.t >= data.replayFrom);
  const frame = frameOf('16:9'), fo = { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base };
  const withPat = [];
  for (let i = first; i < m5.length - 1 && withPat.length < 8; i += 7) {
    const ms = modelsAt(sim, m5[i].t, 2);
    if (ms.patterns?.pat || ms.engulfing?.pat) withPat.push(ms);
  }
  const moments = withPat.map((ms) => ({ pattern: ms.patterns?.pat ? `${ms.patterns.pat.kind} ${ms.patterns.pat.st}` : null, engulfing: ms.engulfing?.pat?.st ?? null, ...pair(ms.after, fo) }));
  // the engine: the history of 999 finished candles (once a candle), the reading (once a frame)
  const bars = m5.slice(first, first + 999);
  const run = { h: m5[first + 999].h, l: m5[first + 999].l, c: m5[first + 999].c };
  const engines = {};
  for (const [name, hist, read] of [['hs', hsHistory, (H) => hsReading(H, run)], ['flag', flagHistory, (H) => flagReading(H, run)], ['eg', engulfHistory, (H) => engulfReading(H)]]) {
    const ms = [];
    let H = null;
    for (let r = 0; r < 9; r++) { const t0 = performance.now(); H = hist(bars); ms.push(performance.now() - t0); }
    const t0 = performance.now();
    for (let i = 0; i < 2000; i++) read(H);
    engines[name] = { historyMs: med(ms), readingMs: +((performance.now() - t0) / 2000).toFixed(4) };
  }
  return { live, moments, engines };
});
const perf = {};
for (const rate of [1, 6]) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  perf[`cpu${rate}x`] = await speed();
}
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

// what now asked for that the old app never did (by host and path; by subscription message)
const extra = {
  requests: Object.keys(now.net.requests).filter((k) => !(k in before.net.requests)),
  sockets: Object.keys(now.net.sockets).filter((k) => !(k in before.net.sockets)),
  sent: Object.keys(now.net.sent).filter((k) => !(k in before.net.sent)),
};
const report = { at: new Date().toISOString(), base: ref, minutes: Number(minutes), before: { ...before.net, keys: oldKeys }, now: now.net, extra, perf, samples };
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
fs.writeFileSync(path.join(root, 'mockups/patterns/data/live.json'), JSON.stringify(report, null, 1));
console.log('before', JSON.stringify(before.net));
console.log('now   ', JSON.stringify(now.net));
console.log('asked for by now only:', JSON.stringify(extra));
console.log('perf ms', JSON.stringify(perf));
await browser.close();
before.server.close();
now.server.close();
process.exitCode = extra.requests.length || extra.sockets.length || extra.sent.length ? 1 : 0;
