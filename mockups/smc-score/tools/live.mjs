/*
 * The app itself, live, before and after: node mockups/smc-score/tools/live.mjs [seconds]
 * The page as it is and the page as it was (BEFORE, tools/server.mjs) side by side in Chromium as a phone, with Binance's live data:
 *  1. the percents on the picture are those worked out here from candles asked for separately, at every minute that closed;
 *  2. the page asks for what the old one asked for: the same addresses, no new host, one trade socket;
 *  3. no error in the console; the texts of the old lines are still there. A screenshot of the page: png/live.png.
 */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { scoreStructure } from '../../../src/analyzers/structureScore.js'; import { parseKline } from '../../../src/core/utils.js';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), SECONDS = Number(process.argv[2] ?? 200), BEFORE = '223fde2';
const old = fs.mkdtempSync(path.join(os.tmpdir(), 'smc-before-')); execFileSync('sh', ['-c', `git archive ${BEFORE} index.html styles.css sw.js manifest.webmanifest icon.svg src | tar -x -C "${old}"`], { cwd: repo });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const serve = async (root) => { const s = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return s; };
const { chromium, devices } = createRequire(import.meta.url)('playwright'), proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {}), servers = [];
async function open(root) {
  const s = await serve(root); servers.push(s); const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }), page = await ctx.newPage(), R = { page, errors: [], asked: [], sockets: 0 };
  page.on('pageerror', (e) => R.errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') R.errors.push(m.text()); }); page.on('websocket', () => { R.sockets++; });
  page.on('request', (q) => { const u = new URL(q.url()); if (u.hostname !== '127.0.0.1') R.asked.push(`${u.hostname}${u.pathname} ${u.searchParams.get('interval') ?? ''}`.trim()); });
  // every text of the newest picture (a picture begins where the canvas is cleared by its background: the texts since the last "M5")
  await page.addInitScript(() => { const f = CanvasRenderingContext2D.prototype.fillText; window.texts = []; CanvasRenderingContext2D.prototype.fillText = function (s, x, y) { window.texts.push(String(s)); if (window.texts.length > 4000) window.texts.splice(0, 2000); return f.call(this, s, x, y); }; });
  await page.goto(`http://127.0.0.1:${s.address().port}/`); return R;
}
// (the cards write "26", "%", "74", "%" one after the other, together 100; nothing else on the picture does)
const shownNow = (page) => page.evaluate(() => { const t = window.texts; for (let i = t.length - 4; i >= 0; i--) if (t[i + 1] === '%' && t[i + 3] === '%' && /^\d+$/.test(t[i]) && Number(t[i]) + Number(t[i + 2]) === 100) return { bear: t[i], bull: t[i + 2] }; return null; });
const base = 'https://data-api.binance.vision/api/v3', get = async (u) => JSON.parse(execFileSync('curl', ['-sS', '--max-time', '20', u], { encoding: 'utf8', maxBuffer: 1 << 26 }));
let bad = 0; const rows = [];
try {
  const [now, was] = await Promise.all([open(repo), open(old)]); const begin = Date.now(), skew = Number((await get(`${base}/time`)).serverTime) - Date.now();
  while (Date.now() - begin < SECONDS * 1000) {
    const t = Date.now() + skew, next = Math.floor(t / 60_000) * 60_000 + 60_000; await new Promise((r) => setTimeout(r, next - t + 25_000)); // well after a minute's close: every candle has come
    const shown = await shownNow(now.page), C = {}; for (const [tf, i, ms] of [['M1', '1m', 6e4], ['M5', '5m', 3e5], ['M15', '15m', 9e5]]) C[tf] = (await get(`${base}/klines?symbol=BTCUSDT&interval=${i}&limit=1000`)).map(parseKline).filter((b) => b.t + ms <= next);
    const s = scoreStructure({ candles: C, asOf: next }), same = shown && Number(shown.bull) === s.bullPct && Number(shown.bear) === s.bearPct; if (!same) bad++; rows.push(`${new Date(next).toISOString().slice(11, 16)} the page ▼${shown?.bear} ▲${shown?.bull}, worked out here ▼${s.bearPct} ▲${s.bullPct} (strength ${s.strength.toFixed(0)}) ${same ? 'same' : 'DIFFERENT'}`);
  }
  const kinds = (R) => [...new Set(R.asked)].sort(), a = kinds(now), b = kinds(was), added = a.filter((x) => !b.includes(x)); console.log(rows.join('\n'));
  console.log(`asked: ${now.asked.length} now, ${was.asked.length} before; kinds ${a.length} and ${b.length}, new ones: ${added.join(', ') || 'none'}; sockets ${now.sockets} and ${was.sockets}`); console.log(a.map((x) => `  ${x}: ${now.asked.filter((y) => y === x).length} now, ${was.asked.filter((y) => y === x).length} before`).join('\n'));
  console.log(`errors: ${now.errors.length} now, ${was.errors.length} before`, [...new Set(now.errors)].slice(0, 3)); if (added.length || now.sockets > was.sockets) bad++;
  await now.page.screenshot({ path: path.join(repo, 'mockups/smc-score/png/live.png') });
} finally { await browser.close(); for (const s of servers) s.close(); fs.rmSync(old, { recursive: true }); }
if (bad) process.exitCode = 1;
