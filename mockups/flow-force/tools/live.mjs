/*
 * The app itself on the live market until just after the next quarter hour (needs the internet), three pages side by side:
 *   now     the app of this work, with the network as it is
 *   played  the same with the futures' two addresses played here: the live spot candles, three times the volume and other takers. Only where fapi.binance.com does not answer (451) is this
 *           needed; it shows the browser's own path (requests, connection, the words of both markets), not what the futures really traded
 *   was     the app before this work (commit BEFORE)
 *  - every close has one FLOW reading for as long as the page runs, the quarter hour included; at the end the candles are asked for anew and read on their own (a reload): the same readings
 *  - the RSI line says the same in all three at every look
 *  - requests and connections counted by address: the same as before, the futures' own apart
 * node tools/live.mjs [folder for its pictures] [seconds: only a short try of the tool itself, nothing written]  → data/live.json
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { ROOT } from '../lib/candles.js';
import { BEFORE } from './server.mjs';
import { rsiHistory, pullbackHistory, rsiModel } from '../../../src/analyzers/rsi.js';
import { flowHistory, flowModel } from '../../../src/analyzers/volume.js';
const M1 = 60_000, M5 = 300_000, M15 = 900_000, repo = path.resolve(ROOT, '../..'), out = process.argv[2], short = +(process.argv[3] ?? 0), types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const serve = async (read, names) => {
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname; let body; try { body = read(p === '/' ? 'index.html' : p.slice(1)); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] ?? (p === '/' ? types['.html'] : 'application/octet-stream') }); res.end(p === '/src/main.js' ? `${body}\nglobalThis.app = { ${names} };` : body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); return server;
};
const nowServer = await serve((p) => { const f = path.join(repo, p); if (!f.startsWith(repo)) throw new Error(p); return fs.readFileSync(f); }, 'rsiFeed, market, sharedModel, volumeFeed, futures'), wasServer = await serve((p) => execFileSync('git', ['show', `${BEFORE}:${p}`], { cwd: repo, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }), 'rsiFeed, market, sharedModel, volumeFeed');
const curl = promisify(execFile), spot = async (iv, limit) => JSON.parse((await curl('curl', ['-sS', '-m', '20', `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=${limit}`], { encoding: 'utf8', maxBuffer: 1 << 26 })).stdout);
/** The played futures candle of a spot one: three times the volume, its takers half as one-sided. */
const r3 = (x) => Math.round(1000 * x) / 1000, played = (k) => { const v = r3(3 * k[5]), bv = r3(1.5 * (0.5 * k[5] + +k[9])); return { t: k[0], v, bv }; };
const proxy = process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }, browser = await createRequire(import.meta.url)('playwright').chromium.launch({ ...(proxy ? { proxy } : {}) });
const open = async (name, server) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' }), pg = await ctx.newPage(), P = { name, pg, asked: {}, lines: {}, pageErrors: [], console: {}, said: new Map(), changed: [], shown: [], ms: [], last: null, live: 0, waits: {}, looks: 0 };
  const key = (u) => { const x = new URL(u); return `${x.host}${x.pathname} ${/interval=(\w+)/.exec(u)?.[1] ?? ''}`.trim(); }, plus = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
  pg.on('request', (r) => { if (!r.url().includes('127.0.0.1')) plus(P.asked, key(r.url())); }); pg.on('websocket', (w) => plus(P.lines, key(w.url())));
  pg.on('pageerror', (e) => P.pageErrors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') plus(P.console, `${m.text().slice(0, 160)} — ${key(m.location().url || 'http://x/')}`); });
  if (name === 'played') {
    await pg.route('https://fapi.binance.com/**', async (r) => { const q = new URL(r.request().url()).searchParams, list = await spot(q.get('interval'), q.get('limit')); await r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(list.map((k) => { const x = played(k), y = [...k]; y[5] = String(x.v); y[9] = String(x.bv); return y; })) }); });
    await pg.routeWebSocket(/fstream\.binance\.com/, (ws) => { plus(P.lines, `${key(ws.url())} (played)`); let done = null, busy = false; const id = setInterval(async () => {
      if (busy) return; busy = true;
      try { const [a, b] = await spot('5m', 2), say = (k, x) => { const y = played(k); ws.send(JSON.stringify({ e: 'kline', k: { t: y.t, i: '5m', v: String(y.v), V: String(y.bv), x } })); }; if (done == null) done = a[0]; else if (a[0] > done) { say(a, true); done = a[0]; } say(b, false); } catch { /* the next second */ } finally { busy = false; }
    }, 1000); ws.onClose(() => clearInterval(id)); });
  }
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); return P;
};
const pages = await Promise.all([open('now', nowServer), open('played', nowServer), open('was', wasServer)]);
const look = (P) => P.pg.evaluate(() => { const a = globalThis.app; if (!a) return null; const t0 = performance.now(), m = a.sharedModel(), took = performance.now() - t0, J = a.rsiFeed.last?.judged; return { now: a.market.now(), live: m.live, rsi: m.rsi, flow: m.flow, T: J?.rows.at(-1).t ?? null, waiting: J?.waiting ?? null, took, src: a.volumeFeed.sources ? [...a.volumeFeed.sources] : [] }; });
let until = 0, rsiLooks = 0; const rsiDiffers = [];
while (true) {
  await new Promise((r) => setTimeout(r, 500)); const X = await Promise.all(pages.map(look)); if (X.some((x) => !x)) continue;
  until ||= short ? X[0].now + 1000 * short : Math.ceil((X[0].now + 60_000) / M15) * M15 + 45_000;
  pages.forEach((P, i) => {
    const x = X[i], f = x.flow; P.looks++; P.ms.push(x.took); if (x.live) P.live++; if (P.name === 'was') return;
    if (f?.kind === 'wait') P.waits[f.wait] = (P.waits[f.wait] ?? 0) + 1;
    else if (x.live && f && f.kind !== 'none' && !f.dev) { const s = JSON.stringify(f), was = P.said.get(x.T); if (was && was !== s) P.changed.push([new Date(x.T).toISOString(), was, s]); P.said.set(x.T, s); }
    P.sources = x.src; const w = f && `${f.src} ${f.kind} ${f.word ?? f.wait ?? ''}${f.dev ? ' so far' : ''}`; if (w !== P.last) { P.shown.push([new Date(x.now).toISOString().slice(11, 19), w]); P.last = w; }
  });
  // the confirmed part of the RSI line, when all three have the same closes
  if (X.every((x) => x.live && x.T === X[0].T && x.waiting === X[0].waiting)) { const say = (r) => r && !r.dev && JSON.stringify([r.state, r.dir, r.ago, r.reason, r.side, r.E]), r = X.map((x) => say(x.rsi)); if (r.every(Boolean)) { rsiLooks++; if (new Set(r).size > 1) rsiDiffers.push([new Date(X[0].now).toISOString(), ...r]); } }
  if (X[0].now > until) break;
}
const [k1, k5, k15] = await Promise.all(['1m', '5m', '15m'].map(async (iv) => (await spot(iv, 1000)).slice(0, -1))), bar = (q) => ({ t: q[0], o: +q[1], h: +q[2], l: +q[3], c: +q[4], v: +q[5], bv: +q[9] }), bare = ({ v, bv, ...b }) => b;
for (const P of pages.slice(0, 2)) { // a reload: everything asked for anew, read on its own
  P.reloaded = 0; P.differs = []; const map = (l) => new Map(l.map(played).map(({ t, v, bv }) => [t, { v, bv }])), src = new Map(P.sources);
  for (const [T, s] of P.said) {
    const J = pullbackHistory(rsiHistory(k5.map(bar).filter((b) => b.t <= T).map(bare), M5), k15.map(bar).filter((b) => b.t + M15 <= T + M5).map(bare)), R = rsiModel(J), of = R.state === 'entry' ? T - R.ago * M5 : T;
    const H = flowHistory({ m1: k1.map(bar).filter((b) => b.t < T + M5), m15: k15.map(bar).filter((b) => b.t + M15 <= T + M5), P: J, futures: src.get(of) === 'both' ? { five: map(k5.filter((q) => q[0] <= T)), high: map(k15.filter((q) => q[0] + M15 <= T + M5)) } : null });
    P.reloaded++; const own = JSON.stringify(flowModel(H, R)); if (own !== s) P.differs.push([new Date(T).toISOString(), s, own]);
  }
}
if (out) { fs.mkdirSync(out, { recursive: true }); for (const P of pages) await P.pg.screenshot({ path: path.join(out, `live-${P.name}.png`) }); }
const med = (a) => { const s = [...a].sort((x, y) => x - y); return { median: +s[s.length >> 1].toFixed(2), most: +s.at(-1).toFixed(1) }; }, own = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => /fapi|fstream/.test(k))), rest = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !/fapi|fstream/.test(k)).sort());
const res = { from: new Date(until - 45_000).toISOString(), RSI: { looks: rsiLooks, differs: rsiDiffers }, pages: Object.fromEntries(pages.map((P) => [P.name, { looks: P.looks, live: P.live, closes: P.said.size, changed: P.changed, reloaded: P.reloaded, reloadDiffers: P.differs, waits: P.waits, shown: P.shown, 'requests, others': rest(P.asked), 'connections, others': rest(P.lines), 'futures requests': own(P.asked), 'futures connections': own(P.lines), modelMs: med(P.ms), pageErrors: P.pageErrors, console: P.console }])) };
const bad = pages.some((P) => P.pageErrors.length || P.changed.length || P.differs?.length) || rsiDiffers.length; res.ok = !bad;
if (!short) fs.writeFileSync(path.join(ROOT, 'data/live.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
await browser.close(); nowServer.close(); wasServer.close(); process.exit(bad ? 1 : 0); // the played connection's timer would go on for ever
