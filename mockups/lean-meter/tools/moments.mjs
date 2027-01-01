/*
 * The real app (index.html, src/, only read) at real moments of April to July 2026, for tools/app.mjs: moments(ids, read) → { id: what read(page, app) gives }. ids: names of AT, or { name: time }.
 * For a mockup (mockups/key-line/): swap: { '/src/…': the file served in its place, or what makes the served text of its own }.
 * As mockups/ten-engines/tools/moments.mjs (the page's clock set back, the exchange's candles asked for up to that moment, the trades made of its 1-second candles; public addresses, no key).
 * No day after 13 July 2026 is read: those belong to the paper tests. (../data/moments.json, the mockup's own, was made the same way from the app as it was before the meter: commit 94db334.)
 */
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
const root = new URL('../../../', import.meta.url).pathname, API = 'https://data-api.binance.vision';
const AT = { down: '2026-05-29T14:20:12Z', up: '2026-06-11T11:00:12Z', split: '2026-04-02T07:50:12Z', quiet: '2026-05-14T18:07:10Z', mixed: '2026-06-23T13:36:50Z', wild: '2026-06-02T14:33:20Z', slow: '2026-04-22T09:17:45Z', soft: '2026-06-04T11:50:12Z' };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
let swapped = {};
const server = http.createServer((q, r) => {
  const p0 = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, typeof swapped[p0] === 'string' ? swapped[p0] : p0 === '/' ? 'index.html' : p0), made = typeof swapped[p0] === 'function' ? swapped[p0] : (s) => s;
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  if (p0 !== '/src/main.js' && typeof swapped[p0] === 'function') r.end(made(fs.readFileSync(f, 'utf8'))); else if (p0 === '/src/main.js') r.end(`${made(fs.readFileSync(f, 'utf8'))}\nwindow.app = { sharedModel, boardModel, market, structures, timesFeed };\n`); else fs.createReadStream(f).pipe(r);
});
const get = async (u) => { for (let i = 0; ; i++) { try { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return await r.json(); } catch (e) { if (i > 3) throw e; await new Promise((k) => setTimeout(k, 800)); } } };
const { chromium, devices } = createRequire(import.meta.url)('playwright'), proxy = process.env.HTTPS_PROXY;
async function moment(browser, id, when, read) {
  const want = Date.parse(when), start = want - 14_000, secs = (await get(`${API}/api/v3/klines?symbol=BTCUSDT&interval=1s&limit=300&startTime=${start - 120_000}`)).map((k) => [k[0], +k[4], +k[5], +k[9]]);
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }), page = await ctx.newPage(); page.on('pageerror', (e) => console.error(id, e.message));
  let begun = null; const now = () => (begun === null ? start : start + Date.now() - begun);
  await page.route(/binance/, async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/time')) { await route.fulfill({ json: { serverTime: now() } }); return; }
    if (!u.pathname.endsWith('/klines') || /fapi/.test(u.host)) { await route.abort(); return; }
    const end = Math.min(Number(u.searchParams.get('endTime') ?? Infinity), now()); u.searchParams.set('endTime', String(Math.floor(end)));
    try { await route.fulfill({ json: await get(`${API}${u.pathname}${u.search}`) }); } catch { await route.abort(); }
  });
  await page.addInitScript(({ start, secs }) => {
    const Own = Date, t0 = Own.now(), at = () => start + Own.now() - t0;
    globalThis.Date = class extends Own { constructor(...a) { if (a.length) super(...a); else super(at()); } static now() { return at(); } };
    let n = 1; globalThis.WebSocket = class { constructor(url) { this.url = url; if (!/aggTrade/.test(url) || /fstream/.test(url)) { setTimeout(() => this.onclose?.({}), 50); return; }
      setTimeout(() => { this.onopen?.({}); let i = secs.findIndex((s) => s[0] >= at() - 1000); this.timer = setInterval(() => { for (; i < secs.length && secs[i][0] + 950 <= at(); i++) { const [t, c, v, bv] = secs[i];
        for (const [q, m] of [[bv, false], [v - bv, true]]) if (q > 0) this.onmessage?.({ data: JSON.stringify({ stream: 'btcusdt@aggTrade', data: { e: 'aggTrade', E: t + 950, a: n, f: n, l: n++, p: String(c), q: String(q), T: t + 940, m } }) }); } }, 200); }, 60); }
      close() { clearInterval(this.timer); } };
  }, { start, secs });
  begun = Date.now(); await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction((t) => window.app?.market.now() >= t && window.app.sharedModel().live && window.app.sharedModel().meter.times.every((x) => x.trend.micro || x.trend.main || x.I), want, { timeout: 45_000 });
  await page.waitForTimeout(1200);
  const out = await read(page, await page.evaluate(() => JSON.parse(JSON.stringify(window.app.sharedModel())))); await ctx.close(); return [id, out];
}
export async function moments(ids, read, { swap = {} } = {}) {
  swapped = swap; const at = Array.isArray(ids) ? Object.fromEntries(ids.map((id) => [id, AT[id]])) : ids;
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
  try { return Object.fromEntries(await Promise.all(Object.entries(at).map(([id, t]) => moment(browser, id, t, read)))); } finally { await browser.close(); server.close(); }
}
