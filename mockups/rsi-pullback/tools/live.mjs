/*
 * The app itself on the live market until just after the next quarter hour: node live.mjs <folder for its pictures>. Needs the internet.
 *  - what the RSI engine said each M5 close was is kept: a close must have one word for as long as the page runs, the quarter hour included
 *  - at the end the candles are asked for anew and judged on their own (a reload): the same words
 *  - its requests are counted by address: M1, M5, M15 candles and the seconds, as before this work
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ROOT } from '../lib/candles.js';
import { rsiHistory, pullbackHistory } from '../../../src/analyzers/rsi.js';
const M5 = 300_000, M15 = 900_000, repo = path.resolve(ROOT, '../..'), out = process.argv[2], types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname, file = path.join(repo, p === '/' ? 'index.html' : p); if (!file.startsWith(repo) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); res.end(p === '/src/main.js' ? `${fs.readFileSync(file, 'utf8')}\nglobalThis.app = { rsiFeed, market, sharedModel };` : fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const proxy = process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }, browser = await createRequire(import.meta.url)('playwright').chromium.launch({ ...(proxy ? { proxy } : {}) }), pg = await browser.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
const asked = {}, errors = new Set(), said = {}, changed = [], shown = [], ms = []; pg.on('request', (r) => { const u = r.url(); if (!u.includes('127.0.0.1')) { const k = `${new URL(u).host}${new URL(u).pathname} ${/interval=(\w+)/.exec(u)?.[1] ?? ''}`; asked[k] = (asked[k] ?? 0) + 1; } }); pg.on('pageerror', (e) => errors.add(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.add(m.text()); });
await pg.goto(`http://127.0.0.1:${server.address().port}/`); let until = 0, last = null, waits = 0;
while (true) {
  await new Promise((r) => setTimeout(r, 500));
  const x = await pg.evaluate(() => { const a = globalThis.app; if (!a) return null; const t0 = performance.now(), m = a.sharedModel(), took = performance.now() - t0, J = a.rsiFeed.last?.judged; return { now: a.market.now(), live: m.live, rsi: m.rsi, took, waiting: J?.waiting, rows: J ? J.rows.slice(-60, J.rows.length - J.waiting).map((r) => [r.t, `${r.state} ${r.dir} ${r.reason ?? ''}`]) : [] }; });
  if (!x) continue;
  until ||= Math.ceil((x.now + 20_000) / M15) * M15 + 40_000; ms.push(x.took); if (x.waiting) waits++;
  for (const [t, s] of x.rows) { if (said[t] && said[t] !== s) changed.push([new Date(+t).toISOString(), said[t], s]); said[t] = s; }
  const word = x.live ? JSON.stringify(x.rsi && { ...x.rsi, r: undefined, depth: undefined }) : 'not live'; if (word !== last) { shown.push([new Date(x.now).toISOString().slice(11, 19), word]); last = word; }
  if (x.now > until) break;
}
const get = (iv) => JSON.parse(execFileSync('curl', ['-sS', '-m', '20', `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=1000`], { encoding: 'utf8', maxBuffer: 1 << 26 })).slice(0, -1).map((q) => ({ t: q[0], o: +q[1], h: +q[2], l: +q[3], c: +q[4] }));
const own = new Map(pullbackHistory(rsiHistory(get('5m'), M5), get('15m')).rows.map((r) => [String(r.t), `${r.state} ${r.dir} ${r.reason ?? ''}`])), differs = Object.entries(said).filter(([t, s]) => own.has(t) && own.get(t) !== s);
if (out) { fs.mkdirSync(out, { recursive: true }); await pg.screenshot({ path: path.join(out, 'live-dashboard.png') }); }
ms.sort((a, b) => a - b); console.log(JSON.stringify({ closes: Object.keys(said).length, changed, reloadDiffers: differs, looksWhileM15Missing: waits, shown: shown.slice(-25), asked, modelMs: { median: ms[ms.length >> 1], most: ms.at(-1) }, errors: [...errors] }, null, 1));
await browser.close(); server.close(); if (changed.length || differs.length || errors.size) process.exitCode = 1;
