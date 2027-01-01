/*
 * node mockups/stretch-channels/tools/moments.mjs : the real app (index.html, src/, as it was when the designs were drawn: before.mjs; nothing is changed on disk) at real moments of mockups/trendlines/data/candles.json → data/moments.json, for lib/scene.js.
 * The page's clock is set to the moment and the exchange's answers come out of that file: M1, M5 and M15 as they are, M3, M30, H1, H2 and H4 put together from them. No seconds are kept there, so what the app reads from
 * seconds or trades (the Whale Tracker, the Footprint, the Level Absorption, the volume engine) is left unknown, never made up. The running candle is its finished M1 candles. The key level is left out: its label tells a price.
 */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
import { before } from './before.mjs'; import * as S from '../lib/signals.mjs'; import { AT } from '../lib/moments.mjs';
const root = new URL('../../../', import.meta.url).pathname, raw = JSON.parse(fs.readFileSync(`${root}mockups/trendlines/data/candles.json`)), C = S.candlesOf(raw);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const UNKNOWN = [['whale: whaleFeed.value({ live })', 'whale: null'], ['absorb: absorbFeed.value({ live, level })', 'absorb: null'], ['foot = footFeed.value({ live, openTime: ses.openTime })', 'foot = null'], ['flow: volumeFeed.value({ now, judged: rsi && rsiFeed.last?.judged, rsi })', 'flow: null'], ['const level = levelFeed.value({ now, price: c, running, ranges: ses.ranges });', 'const level = null;']];
const server = http.createServer((q, r) => {
  const p0 = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = p0 === '/' ? '/index.html' : p0, file = before(f.slice(1));
  if (!file) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  if (p0 !== '/src/main.js') { r.end(file); return; }
  let s = file.toString(); for (const [a, b] of UNKNOWN) { if (s.split(a).length !== 2) throw new Error(`main.js has changed: ${a}`); s = s.replace(a, () => b); }
  r.end(`${s}\nwindow.app = { sharedModel, boardModel, market, structures, timesFeed, breakFeed };\n`);
});
const MS = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000 }, kept = {};
/** Whole candles of one length, the running one as its finished M1 candles make it; row: as the exchange writes it. */
function candles(interval, now) {
  const ms = MS[interval], own = { '1m': 'M1', '5m': 'M5', '15m': 'M15' }[interval], base = own ? null : ms < 900_000 ? 'M1' : 'M15', step = base === 'M1' ? 60_000 : 900_000;
  const put = (list, len) => { const out = []; for (const b of list) { const t = Math.floor(b.t / ms) * ms, x = out.at(-1); if (x?.t === t) { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; x.bv += b.bv; x.k++; } else out.push({ ...b, t, k: 1, need: ms / len }); } return out; };
  kept[interval] ??= own ? C[own] : put(C[base], step).filter((x, i) => i || x.k === x.need);
  const shut = kept[interval].filter((b) => b.t + ms <= now), open = Math.floor(now / ms) * ms, run = put(C.M1.filter((b) => b.t >= open && b.t + 60_000 <= now), 60_000)[0];
  return run && interval !== '1m' ? [...shut, { ...run, t: open }] : shut;
}
/** The seconds of the running M5 candle, along its M1 candles (open, high, low, close), without a volume: only its shape is known. */
function seconds(now) { const open = Math.floor(now / S.M5) * S.M5, out = []; for (const b of C.M1.filter((x) => x.t >= open && x.t + 60_000 <= now + 20_000)) for (let k = 0; k < 60; k++) { const p = k < 15 ? b.o : k < 25 ? (b.c > b.o ? b.l : b.h) : k < 35 ? (b.c > b.o ? b.h : b.l) : b.c; out.push({ t: b.t + 1000 * k, o: p, h: p, l: p, c: p, v: 0, bv: 0 }); } return out; }
const row = (b, ms) => [b.t, String(b.o), String(b.h), String(b.l), String(b.c), String(b.v), b.t + ms - 1, '0', 1, String(b.bv), '0', '0'];
const { chromium, devices } = createRequire(import.meta.url)('playwright');
async function moment(browser, id, when) {
  const want = Date.parse(when), start = want - 9_000, ctx = await browser.newContext({ ...devices['Pixel 7'], timezoneId: 'Asia/Dhaka', serviceWorkers: 'block' }), page = await ctx.newPage(); page.on('pageerror', (e) => console.error(id, e.message));
  let begun = null; const now = () => (begun === null ? start : start + Date.now() - begun), last = C.M1.filter((b) => b.t + 60_000 <= want).at(-1);
  await page.route(/binance|deribit|okx|coinbase|bybit/, async (route) => {
    const u = new URL(route.request().url()), P = u.searchParams;
    if (u.pathname.endsWith('/time')) return route.fulfill({ json: { serverTime: now() } });
    if (!u.pathname.endsWith('/klines') || /fapi/.test(u.host) || P.get('symbol') !== 'BTCUSDT') return route.abort();
    const i = P.get('interval'), from = Number(P.get('startTime') ?? 0), to = Math.min(Number(P.get('endTime') ?? Infinity), now()), most = Number(P.get('limit') ?? 500), list = (i === '1s' ? seconds(now()) : candles(i, now())).filter((b) => b.t >= from && b.t <= to);
    return route.fulfill({ json: (from ? list.slice(0, most) : list.slice(-most)).map((b) => row(b, MS[i] ?? 1000)) });
  });
  await page.addInitScript(({ start, price }) => {
    const Own = Date, t0 = Own.now(), at = () => start + Own.now() - t0;
    globalThis.Date = class extends Own { constructor(...a) { if (a.length) super(...a); else super(at()); } static now() { return at(); } };
    let n = 1; globalThis.WebSocket = class { constructor(url) { if (!/aggTrade/.test(url) || /fstream/.test(url)) { setTimeout(() => this.onclose?.({}), 50); return; }
      setTimeout(() => { this.onopen?.({}); this.timer = setInterval(() => this.onmessage?.({ data: JSON.stringify({ stream: 'btcusdt@aggTrade', data: { e: 'aggTrade', E: at() - 20, a: n, f: n, l: n++, p: String(price), q: '0.00001', T: at() - 30, m: n % 2 === 0 } }) }), 250); }, 60); }
      close() { clearInterval(this.timer); } };
  }, { start, price: last.c });
  begun = Date.now(); await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction((t) => window.app?.market.now() >= t && window.app.sharedModel().live && window.app.sharedModel().meter.times.some((x) => x.trend.main), want, { timeout: 45_000 });
  await page.evaluate(async () => { for (let i = 0; i < 150 && !window.app.breakFeed.reads.H4; i++) { window.app.sharedModel(); await new Promise((k) => setTimeout(k, 120)); } });
  const out = await page.evaluate(() => JSON.parse(JSON.stringify({ pip: window.app.sharedModel(), board: window.app.boardModel() })));
  out.board.chart.candles = out.board.chart.candles.slice(-130); await ctx.close(); return [id, { at: when, ...out }];
}
await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await chromium.launch(), out = {};
const ids = process.argv.slice(2), file = new URL('../data/moments.json', import.meta.url), old = ids.length && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
for (const [id, t] of Object.entries(AT)) if (!ids.length || ids.includes(id)) { const [k, m] = await moment(browser, id, t); out[k] = m; const r = m.pip.chart.candles.at(-1); console.log(k, t, m.pip.status, 'left', m.pip.chart.left, 'candles', m.pip.chart.candles.length, m.board.chart.candles.length, new Date(r.t).toISOString()); }
await browser.close(); server.close(); fs.writeFileSync(file, JSON.stringify({ ...old, ...out }));
