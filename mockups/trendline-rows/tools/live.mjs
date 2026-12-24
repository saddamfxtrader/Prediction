/*
 * The app itself on the live market until just after the next quarter hour (needs the internet), two pages side by side: `now` (this work) and `was` (the app before it, commit BEFORE).
 *  - the rows, looked at four times a second: never "not known" once known, no word or mark there and back at a close; what the closed candles say, at every close, against the untouched
 *    engine on the same candles asked for anew from the exchange (a reload)
 *  - the M5 chart's own trendlines: the same in both pages at every look
 *  - requests and connections counted by address: the same as before
 * node tools/live.mjs [folder for its pictures] [seconds: only a short try of the tool itself, nothing written]  → data/live.json
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';
export const BEFORE = '4236bc5';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), repo = path.resolve(ROOT, '../..'), out = process.argv[2], short = +(process.argv[3] ?? 0), MS = { M1: 60_000, M15: 900_000 };
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const serve = async (read, names) => {
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname; let body; try { body = read(p === '/' ? 'index.html' : p.slice(1)); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] ?? (p === '/' ? types['.html'] : 'application/octet-stream') }); res.end(p === '/src/main.js' ? `${body}\nglobalThis.app = { ${names} };` : body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); return server;
};
const servers = { now: await serve((p) => { const f = path.join(repo, p); if (!f.startsWith(repo)) throw new Error(p); return fs.readFileSync(f); }, 'market, sharedModel, structures'), was: await serve((p) => execFileSync('git', ['show', `${BEFORE}:${p}`], { cwd: repo, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }), 'market, sharedModel, structures') };
const proxy = process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }, browser = await createRequire(import.meta.url)('playwright').chromium.launch({ ...(proxy ? { proxy } : {}) });
const open = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' }), pg = await ctx.newPage(), P = { name, pg, asked: {}, lines: {}, pageErrors: [], console: {}, ms: [], live: 0 };
  const key = (u) => { const x = new URL(u); return `${x.host}${x.pathname} ${/interval=(\w+)/.exec(u)?.[1] ?? ''}`.trim(); }, plus = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
  pg.on('request', (r) => { if (!r.url().includes('127.0.0.1')) plus(P.asked, key(r.url())); }); pg.on('websocket', (w) => plus(P.lines, key(w.url())));
  pg.on('pageerror', (e) => P.pageErrors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') plus(P.console, `${m.text().slice(0, 120)} — ${key(m.location().url || 'http://x/')}`); });
  await pg.goto(`http://127.0.0.1:${servers[name].address().port}/`); return P;
};
const pages = await Promise.all(['now', 'was'].map(open));
const look = (P) => P.pg.evaluate(() => { const a = globalThis.app; if (!a) return null; const t0 = performance.now(), m = a.sharedModel(), took = performance.now() - t0; return { now: a.market.now(), live: m.live, rows: m.trendlineRows, tl: m.trendlines, took, last: Object.fromEntries(['M1', 'M15'].map((id) => [id, a.structures.state[id].candles.at(-1)?.t ?? null])) }; });
const seen = { M1: { closes: new Map(), log: [], known: false, lost: 0, changedAfterwards: [] }, M15: { closes: new Map(), log: [], known: false, lost: 0, changedAfterwards: [] } }, m5 = { looks: 0, differs: [] };
let until = 0, looks = 0;
while (true) {
  await new Promise((r) => setTimeout(r, 250)); const X = await Promise.all(pages.map(look)); if (X.some((x) => !x)) continue;
  until ||= short ? X[0].now + 1000 * short : Math.ceil((X[0].now + 90_000) / MS.M15) * MS.M15 + 60_000; looks++;
  pages.forEach((P, i) => { P.ms.push(X[i].took); if (X[i].live) P.live++; });
  for (const id of ['M1', 'M15']) {
    const S = seen[id], r = X[0].rows?.[id]; if (!r) { if (S.known) S.lost++; continue; } S.known = true;
    const closed = JSON.stringify(r.lines.map((L) => [L.d, L.st, L.n, L.sure, L.fails])), T = X[0].last[id]; if (S.closes.has(T) && S.closes.get(T) !== closed) S.changedAfterwards.push([new Date(X[0].now).toISOString(), S.closes.get(T), closed]); S.closes.set(T, closed);
    const words = JSON.stringify(r.lines.map((L) => [L.d, L.st, L.n, L.sure, L.fails, L.live])); if (S.log.at(-1)?.w !== words) S.log.push({ t: X[0].now, w: words });
  }
  // the M5 chart's trendlines: the same reading of the same candle (the live marks follow each page's own trades, a moment apart)
  const own = (x) => x.tl && JSON.stringify([x.tl.t, x.tl.a, x.tl.lines.map(({ live, ...L }) => L)]); if (X[0].tl && X[1].tl && X[0].tl.t === X[1].tl.t) { m5.looks++; if (own(X[0]) !== own(X[1])) m5.differs.push([new Date(X[0].now).toISOString(), own(X[0]), own(X[1])]); }
  if (X[0].now > until) break;
}
const res = { until: null, looks, rows: {}, M5: m5, pages: {} };
const klines = async (iv, end) => JSON.parse((await promisify(execFile)('curl', ['-sS', '-m', '20', `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${iv}&limit=999&endTime=${end}`], { encoding: 'utf8', maxBuffer: 1 << 26 })).stdout).map((q) => ({ t: q[0], o: +q[1], h: +q[2], l: +q[3], c: +q[4] }));
for (const id of ['M1', 'M15']) {
  const S = seen[id], back = []; // a word there and back within 5 s of a close
  S.log.forEach((x, i) => { const p = S.log[i - 2]; if (p && p.w === x.w && x.t - S.log[i - 1].t < 5000 && x.t % MS[id] < 8000) back.push(new Date(x.t).toISOString()); });
  const differs = []; for (const [T, said] of S.closes) { const k = await klines(id === 'M1' ? '1m' : '15m', T + MS[id] - 1), is = JSON.stringify(trendlineReading(trendlineHistory(k)).lines.map((L) => [L.d, L.st, L.touches.length, L.sure, L.fails.length])); if (k.at(-1).t !== T || is !== said) differs.push([new Date(T).toISOString(), said, is]); }
  res.rows[id] = { closes: S.closes.size, reloadDiffers: differs, changedAfterwards: S.changedAfterwards, lostOnceKnown: S.lost, thereAndBackAtAClose: back, wordChanges: S.log.length - 1, shown: S.log.slice(-12).map((x) => [new Date(x.t).toISOString().slice(11, 23), x.w]) };
}
if (out) { fs.mkdirSync(out, { recursive: true }); for (const P of pages) await P.pg.screenshot({ path: path.join(out, `live-${P.name}.png`) }); }
const med = (a) => { const s = [...a].sort((x, y) => x - y); return { median: +s[s.length >> 1].toFixed(2), p99: +s[Math.floor(0.99 * s.length)].toFixed(1), most: +s.at(-1).toFixed(1) }; }, sorted = (o) => Object.fromEntries(Object.entries(o).sort());
for (const P of pages) res.pages[P.name] = { live: P.live, requests: sorted(P.asked), connections: sorted(P.lines), modelMs: med(P.ms), pageErrors: P.pageErrors, console: P.console };
res.until = new Date(until).toISOString(); res.newAddresses = [...Object.keys(res.pages.now.requests), ...Object.keys(res.pages.now.connections)].filter((k) => !(k in res.pages.was.requests) && !(k in res.pages.was.connections));
const bad = pages.some((P) => P.pageErrors.length) || m5.differs.length || res.newAddresses.length || Object.values(res.rows).some((r) => r.reloadDiffers.length || r.changedAfterwards.length || r.lostOnceKnown || r.thereAndBackAtAClose.length); res.ok = !bad;
if (!short) fs.writeFileSync(path.join(ROOT, 'data/live.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
await browser.close(); Object.values(servers).forEach((s) => s.close()); process.exit(bad ? 1 : 0);
