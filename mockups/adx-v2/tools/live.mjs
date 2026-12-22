/*
 * The app itself on the live market until just after the next M5 close: node …/live.mjs <folder for its pictures>. Needs the internet.
 *  - every reading it shows is kept by its candle: one candle must have one reading for as long as it runs;
 *  - at the end the candles are asked for anew and read by the engine on their own: the page must say the same;
 *  - its requests are counted.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ROOT, MS, TFS } from '../lib/candles.js';
import { trendHistory } from '../../../src/analyzers/trend.js';
import { trendOutput } from '../../../src/analyzers/trendBias.js';
const repo = path.resolve(ROOT, '../..'), out = process.argv[2], types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname, file = path.join(repo, p === '/' ? 'index.html' : p);
  if (!file.startsWith(repo) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  res.end(p === '/src/main.js' ? `${fs.readFileSync(file, 'utf8')}\nglobalThis.app = { trends, market, structures, sharedModel, drawing: () => boardChart };` : fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const proxy = process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' };
const browser = await createRequire(import.meta.url)('playwright').chromium.launch({ ...(proxy ? { proxy } : {}) }), pg = await browser.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
const asked = [], errors = [];
pg.on('request', (r) => { if (!r.url().includes('127.0.0.1')) asked.push([Date.now(), r.url().replace(/^https?:\/\//, '')]); });
pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let socket = 0; pg.on('websocket', (w) => w.on('framereceived', () => socket++));
const begun = Date.now(); await pg.goto(`http://127.0.0.1:${server.address().port}/`);
/** A row as text; fastAge left out: it counts the candles since the last FAST CHANGE from the list's own beginning, is shown nowhere and only asked whether it is 3 or less. */
const text = (row) => JSON.stringify(row, (k, v) => (k === 'fastAge' ? undefined : (k === 'up' || k === 'down') && v !== null ? Number(v.toFixed(12)) : v)); // (a chance ends in Math.exp, whose last digit is not the same in the browser and in Node)
const said = {}, changed = []; let until = 0, live = 0, looks = 0, ms = [];
while (true) {
  await new Promise((r) => setTimeout(r, 1000));
  const x = await pg.evaluate(() => { const a = globalThis.app; if (!a) return null; const t0 = performance.now(), m = a.sharedModel(), took = performance.now() - t0; return { now: a.market.now(), live: m.live, out: a.trends.output(), rows: Object.fromEntries(['M1', 'M5', 'M15'].map((k) => [k, a.trends.rows?.[k] ?? null])), chart: (m.adx?.rows ?? []).slice(-40), took }; });
  if (!x) continue;
  looks++; if (x.live) live++; ms.push(x.took); until ||= Math.ceil((x.now + 20_000) / MS.M5) * MS.M5 + 25_000;
  const keep = (key, row) => { const s = text(row); if (said[key] && said[key] !== s) changed.push([key, said[key], s]); said[key] = s; };
  for (const tf of TFS) if (x.rows[tf]) keep(`${tf} ${x.rows[tf].t}`, x.rows[tf]);
  for (const r of x.chart) keep(`M5 ${r.t}`, r);
  if (x.now > until) break;
}
const last = await pg.evaluate(() => { const a = globalThis.app; a.sharedModel(); return { now: a.market.now(), out: a.trends.output(), rows: a.trends.rows, conn: a.market.engines.M5.status.connection }; });
const get = (u) => JSON.parse(execFileSync('curl', ['-sS', '-m', '20', u], { encoding: 'utf8' }));
const fresh = Object.fromEntries(TFS.map((tf) => { const L = get(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf.slice(1)}m&limit=1000`).map((q) => ({ t: q[0], o: +q[1], h: +q[2], l: +q[3], c: +q[4] })); return [tf, L]; }));
const same = {}, own = {}, H = {};
for (const tf of [...TFS].reverse()) { const t = last.rows[tf]?.t, L = fresh[tf].filter((b) => b.t <= t).slice(-999); H[tf] = trendHistory(L, tf); const r = H[tf].rows.at(-1); own[tf] = r; same[tf] = text(r) === text(last.rows[tf]) ? 'same' : { page: last.rows[tf], own: r }; }
if (out) { fs.mkdirSync(out, { recursive: true }); await pg.screenshot({ path: path.join(out, 'live-dashboard.png') });
  await pg.evaluate(async () => { const { drawPip } = await import('/src/ui/pipDraw.js'), { frameOf } = await import('/mockups/doubles/lib/pictures.js'), f = frameOf('16:9'), m = globalThis.app.sharedModel(), c = document.createElement('canvas'); c.width = f.width; c.height = f.height; c.id = 'pipshot'; c.style.cssText = 'display:block;width:640px;background:#05070b'; document.body.replaceChildren(c); drawPip(c.getContext('2d'), m, { width: f.width, height: f.height, radius: f.radius, base: f.base }); });
  await (await pg.$('#pipshot')).screenshot({ path: path.join(out, 'live-pip.png') }); }
const by = {}; for (const [t, u] of asked) { const k = `${u.split('?')[0]}${u.includes('interval') ? ` ${/interval=(\w+)/.exec(u)[1]}` : ''}`; (by[k] ??= []).push(Math.round((t - begun) / 1000)); }
ms.sort((p, q) => p - q);
console.log(JSON.stringify({ from: new Date(begun).toISOString(), to: new Date(last.now).toISOString(), looks, live, socket, connection: last.conn, readings: Object.keys(said).length, changed, same, output: last.out, sameOutput: JSON.stringify(trendOutput(own)) === JSON.stringify(last.out), asked: by, modelMs: { median: ms[ms.length >> 1], most: ms.at(-1) }, errors: [...new Set(errors)].slice(0, 5) }, null, 1));
await browser.close(); server.close();
