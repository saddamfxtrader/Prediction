/*
 * node mockups/lean-meter/tools/moments.mjs : the real app (index.html, src/, only read) at real moments of April to July 2026 → ../data/moments.json.
 * As mockups/ten-engines/tools/moments.mjs (the page's clock set back, the exchange's candles asked for up to that moment, the trades made of its 1-second candles; public addresses, no key), and besides the picture's
 * model the two numbers that the app has but does not show: the five-minute model's (raw.five) and the Overheat's (raw.heat). No day after 13 July 2026 is read: those belong to the paper tests.
 */
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
const root = new URL('../../../', import.meta.url).pathname, OUT = new URL('../data/', import.meta.url).pathname, API = 'https://data-api.binance.vision';
const AT = { down: '2026-05-29T14:20:12Z', up: '2026-06-11T11:00:12Z', split: '2026-04-02T07:50:12Z', quiet: '2026-05-14T18:07:10Z', mixed: '2026-06-23T13:36:50Z', wild: '2026-06-02T14:33:20Z', slow: '2026-04-22T09:17:45Z', soft: '2026-06-04T11:50:12Z' };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const p0 = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, p0 === '/' ? 'index.html' : p0);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  if (p0 === '/src/main.js') r.end(`${fs.readFileSync(f, 'utf8')}\nwindow.app = { sharedModel, boardModel, market, structures };\n`); else fs.createReadStream(f).pipe(r);
});
await new Promise((k) => server.listen(0, '127.0.0.1', k));
const get = async (u) => { for (let i = 0; ; i++) { try { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return await r.json(); } catch (e) { if (i > 3) throw e; await new Promise((k) => setTimeout(k, 800)); } } };
const { chromium, devices } = createRequire(import.meta.url)('playwright'), proxy = process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
async function moment(id, when) {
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
  await page.waitForFunction((t) => window.app?.market.now() >= t && window.app.sharedModel().live, want, { timeout: 45_000 });
  const m = await page.evaluate(async () => { const [{ fiveScores }, { heatAt }] = await Promise.all([import('/src/analyzers/five.js'), import('/src/analyzers/overheat.js')]), S = window.app.structures.state, T = Math.floor(window.app.market.now() / 60_000) * 60_000, raw = { five: fiveScores(S.M1.candles, S.M15.candles, T)?.[0].score ?? null, heat: heatAt(S.M1.candles) }; const j = (x) => JSON.parse(JSON.stringify(x)), b = window.app.boardModel(); return { pip: j(window.app.sharedModel()), board: j({ chart: { ...b.chart, candles: b.chart.candles.slice(-240) }, adx: b.adx && { ...b.adx, rows: b.adx.rows.slice(-240) } }), now: window.app.market.now(), raw }; });
  await ctx.close(); console.log(id, new Date(m.now).toISOString(), m.pip.chart.price, m.pip.chart.left, JSON.stringify(m.raw)); return { id, at: new Date(m.now).toISOString(), ...m };
}
try { const all = await Promise.all(Object.entries(AT).map(([id, t]) => moment(id, t))); fs.writeFileSync(`${OUT}moments.json`, JSON.stringify(Object.fromEntries(all.map((m) => [m.id, m])))); } finally { await browser.close(); server.close(); }
