/*
 * node mockups/footprint-mtf/tools/moments.mjs [APP] [OUT] : the real app (index.html, src/, only read) as it was at five real moments of December 2026, and the eight running candles then (../lib/engine.mjs) → ../data/moments.json.
 * As mockups/pattern-engine/tools/past.mjs: the page's clock is set back, the exchange's candles are asked for up to that moment, the trades are made of its 1-second candles. Public addresses, no key.
 * APP: another copy of the repository to run (the mockups' moments are of the app before the change, commit 291b114); OUT: another file.
 */
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { mtf } from '../lib/engine.mjs';
const root = process.argv[2] ? path.join(path.resolve(process.argv[2]), '/') : new URL('../../../', import.meta.url).pathname, OUT = new URL('../data/', import.meta.url).pathname, API = 'https://data-api.binance.vision';
const AT = { buy: '2026-12-17T07:52:50Z', sell: '2026-12-10T15:58:50Z', split: '2026-12-12T06:53:50Z', even: '2026-12-28T15:37:50Z', fresh: '2026-12-25T20:00:50Z' };
const usual = JSON.parse(fs.readFileSync(`${OUT}usual.json`));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const p0 = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, p0 === '/' ? 'index.html' : p0);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  if (p0 === '/src/main.js') r.end(`${fs.readFileSync(f, 'utf8')}\nwindow.app = { sharedModel, boardModel, market };\n`); else fs.createReadStream(f).pipe(r);
});
await new Promise((k) => server.listen(0, '127.0.0.1', k));
const get = async (u) => { for (let i = 0; ; i++) { try { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return await r.json(); } catch (e) { if (i > 3) throw e; await new Promise((k) => setTimeout(k, 800)); } } };
const { chromium, devices } = createRequire(import.meta.url)('playwright'), proxy = process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
/** The eight running candles at `now`: the finished M1 candles since the H4 open, and the seconds of the running M15 candle. */
async function feet(now) {
  const bar = (k) => ({ t: k[0], h: +k[2], l: +k[3], c: +k[4], v: +k[5], bv: +k[9] }), H4 = Math.floor(now / 144e5) * 144e5, Q = Math.floor(now / 9e5) * 9e5, ask = (i, a, b) => get(`${API}/api/v3/klines?symbol=BTCUSDT&interval=${i}&limit=1000&startTime=${a}&endTime=${b - 1}`).then((r) => r.map(bar));
  return mtf([...(Q > H4 ? await ask('1m', H4, Q) : []), ...await ask('1s', Q, Math.floor(now / 1000) * 1000)], now, usual);
}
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
  const m = await page.evaluate(() => { const j = (x) => JSON.parse(JSON.stringify(x)), b = window.app.boardModel(); return { pip: j(window.app.sharedModel()), board: j({ chart: { ...b.chart, candles: b.chart.candles.slice(-240) }, adx: b.adx && { ...b.adx, rows: b.adx.rows.slice(-240) } }), now: window.app.market.now() }; });
  const foot = await feet(m.now); await ctx.close(); console.log('S', foot.S.toFixed(2), foot.level, foot.split, foot.fresh, foot.cells.map((x) => `${x.id}${x.dir > 0 ? '+' : '-'}${x.share}`).join(' ')); console.log(id, new Date(m.now).toISOString(), 'price', m.pip.chart.price, 'left', m.pip.chart.left, 'patterns', m.pip.doubles?.pat?.kind ?? '-', m.pip.patterns?.pat?.kind ?? '-', 'smc', Boolean(m.pip.smcSignal)); return { id, at: new Date(m.now).toISOString(), ...m, mtf: foot };
}
try { const all = await Promise.all(Object.entries(AT).map(([id, t]) => moment(id, t))); fs.writeFileSync(process.argv[3] ?? `${OUT}moments.json`, JSON.stringify(Object.fromEntries(all.map((m) => [m.id, m])))); } finally { await browser.close(); server.close(); }
