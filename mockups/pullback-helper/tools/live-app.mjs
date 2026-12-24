/*
 * The app itself on the live market until just after the next quarter hour (needs the internet), two pages side by side: `now` (src/) and `was` (the app before the plan) → data/live-app.json
 *  - the RSI line, looked at twice a second: known once it is known; what it says of a closed candle never changes until the next one closes, and is what the engine says of the same candles
 *    asked for anew from the exchange (a reload)
 *  - the trend card's M5 row: the same in both pages but for `risk`; the E / I line the same words (each page has its own connection: not looked at while one of them is cut off, nor in the
 *    first 5 seconds of a minute, when one may have M1's candle before the other; those looks that differ are told apart in smcApart)
 *  - requests and connections counted by address: none but those of the app before (config.js there names a second host for a connection that was cut off); no error in the page
 *  - first of all each page's connection is cut off once: both must find their way back by themselves
 *   node tools/live-app.mjs [folder for its pictures] [seconds: a short try of the tool itself, nothing written]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ROOT, REPO } from '../lib/moments.mjs';
import { before, BEFORE } from '../lib/build.mjs';
import { rsiHistory, pullbackHistory, rsiModel } from '../../../src/analyzers/rsi.js';
const [, , out, secs] = process.argv, short = +(secs ?? 0), M5 = 300_000, M15 = 900_000, SHELL = 'index.html styles.css sw.js manifest.webmanifest icon.svg src';
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const serve = async (root) => { const server = http.createServer((req, res) => { const p = new URL(req.url, 'http://x').pathname, f = path.join(root, p === '/' ? 'index.html' : p); if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404).end(); return; }
  const body = fs.readFileSync(f); res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(p === '/src/main.js' ? `${body}\nglobalThis.app = { market, sharedModel };` : body); }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); return server; };
const servers = { now: await serve(REPO), was: await serve(before(SHELL)) }, proxy = process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' };
const browser = await createRequire(import.meta.url)('playwright').chromium.launch({ ...(proxy ? { proxy } : {}) });
const open = async (name) => {
  const pg = await (await browser.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' })).newPage(), P = { name, pg, asked: {}, lines: {}, pageErrors: [], ms: [], live: 0, cut: [] };
  const key = (u) => { const x = new URL(u); return `${x.host}${x.pathname} ${/interval=(\w+)/.exec(u)?.[1] ?? ''}`.trim(); }, plus = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
  pg.on('request', (r) => { if (!r.url().includes('127.0.0.1')) plus(P.asked, key(r.url())); }); pg.on('websocket', (w) => { plus(P.lines, key(w.url())); w.on('close', () => P.cut.push(new Date().toISOString().slice(11, 19))); }); pg.on('pageerror', (e) => P.pageErrors.push(e.message));
  await pg.addInitScript(() => { const W = WebSocket; globalThis.WebSocket = class extends W { constructor(...a) { super(...a); globalThis.lastSocket = this; } }; });
  await pg.goto(`http://127.0.0.1:${servers[name].address().port}/`); return P;
};
const pages = await Promise.all(['now', 'was'].map(open));
const look = (P) => P.pg.evaluate(() => { const a = globalThis.app; if (!a) return null; const t0 = performance.now(), m = a.sharedModel(), took = performance.now() - t0; return { now: a.market.now(), live: m.live, rsi: m.rsi, flow: m.flow && [m.flow.kind, m.flow.word], M5: m.trend?.M5, bias: m.trend?.bias, smc: m.smc, took }; });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), isLive = async (P) => (await look(P))?.live === true, liveBy = async (P, s, want = true) => { for (let k = 0; k < 2 * s; k++) { if (await isLive(P) === want) return true; await wait(500); } return false; };
const cutOff = await Promise.all(pages.map(async (P) => { if (!await liveBy(P, 40)) return null; await P.pg.evaluate(() => globalThis.lastSocket.close()); const t0 = Date.now(), off = await liveBy(P, 20, false), back = await liveBy(P, 60); return { page: P.name, off, back, seconds: Math.round((Date.now() - t0) / 1000), hosts: Object.keys(P.lines) }; }));
const closed = (r) => JSON.stringify([r.state, r.dir, r.ago, r.reason, r.depth, r.power, r.candle, r.side, r.E]), said = new Map(), log = [], R = { looks: 0, lostOnceKnown: 0, changedAfterwards: [], trendLooks: 0, trendDiffers: 0, smcDiffers: 0, smcApart: [] };
const bare = (row) => row && JSON.stringify({ ...row, main: { ...row.main, risk: undefined } }); let until = 0, known = false;
while (true) {
  await new Promise((r) => setTimeout(r, 500)); const [a, b] = await Promise.all(pages.map(look)); if (!a || !b) continue;
  until ||= short ? a.now + 1000 * short : Math.ceil((a.now + 90_000) / M15) * M15 + 40_000; R.looks++; [a, b].forEach((x, i) => { pages[i].ms.push(x.took); if (x.live) pages[i].live++; });
  if (a.rsi) { known = true; const T = Math.floor(a.now / M5) * M5, w = `${a.rsi.state}${a.rsi.dev ? ' if it closes' : ''} ${a.rsi.dir} ${a.flow}`; if (log.at(-1)?.[1] !== w) log.push([new Date(a.now).toISOString().slice(11, 19), w]);
    if (!a.rsi.dev && a.now % M5 > 5000) { const c = closed(a.rsi); if (said.has(T) && said.get(T) !== c) R.changedAfterwards.push([new Date(a.now).toISOString(), said.get(T), c]); said.set(T, c); } } else if (known) R.lostOnceKnown++;
  if (a.M5 && b.M5 && a.M5.t === b.M5.t) { R.trendLooks++; if (bare(a.M5) !== bare(b.M5) || JSON.stringify(a.bias) !== JSON.stringify(b.bias)) R.trendDiffers++; if (JSON.stringify(a.smc) !== JSON.stringify(b.smc)) { if (a.live && b.live && a.now % 60_000 > 5000) R.smcDiffers++; R.smcApart.push([new Date(a.now).toISOString().slice(11, 23), a.live, b.live, Object.keys(a.smc ?? {}).filter((k) => JSON.stringify(a.smc[k]) !== JSON.stringify(b.smc?.[k])).join()]); } }
  if (a.now > until) break;
}
const klines = (iv, end) => JSON.parse(execFileSync('curl', ['-sS', '-m', '20', `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=999&endTime=${end}`], { encoding: 'utf8', maxBuffer: 1 << 26 })).map((q) => ({ t: q[0], o: +q[1], h: +q[2], l: +q[3], c: +q[4] }));
const reload = [...said].map(([T, was]) => { const five = klines('5m', T - 1), m15 = klines('15m', Math.floor(T / M15) * M15 - 1), is = closed(rsiModel(pullbackHistory(rsiHistory(five, M5), m15), null)); return { close: new Date(T).toISOString(), same: is === was, was, is }; });
if (out) { fs.mkdirSync(out, { recursive: true }); for (const P of pages) await P.pg.screenshot({ path: path.join(out, `live-${P.name}.png`) }); }
const med = (l) => { const s = [...l].sort((x, y) => x - y); return { median: +s[s.length >> 1].toFixed(2), p99: +s[Math.floor(0.99 * s.length)].toFixed(1) }; }, sorted = (o) => Object.fromEntries(Object.entries(o).sort()), [N, W] = pages;
const res = { before: BEFORE, until: new Date(until).toISOString(), ...R, reload, said: log, pages: Object.fromEntries(pages.map((P) => [P.name, { live: P.live, requests: sorted(P.asked), connections: sorted(P.lines), cutOffAt: P.cut, modelMs: med(P.ms), pageErrors: P.pageErrors }])) };
res.cutOff = cutOff; res.newAddresses = [...Object.keys(N.asked), ...Object.keys(N.lines)].filter((k) => !(k in W.asked) && !(k in W.lines));
res.ok = known && !R.lostOnceKnown && !R.changedAfterwards.length && !R.trendDiffers && !R.smcDiffers && reload.every((x) => x.same) && !N.pageErrors.length && !res.newAddresses.length && cutOff.every((x) => x?.off && x.back);
if (!short) fs.writeFileSync(path.join(ROOT, 'data/live-app.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
await browser.close(); Object.values(servers).forEach((s) => s.close()); process.exit(res.ok ? 0 : 1);
