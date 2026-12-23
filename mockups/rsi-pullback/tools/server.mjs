/*
 * Serves the repository to the mockup pages. src/ui/pipDraw.js is given as it is, with one line changed on the way out (never on disk): where the
 * app draws its RSI line, a page's globalThis.RSI_DESIGN draws instead when the model has `pull`; the app's own small helpers are handed to it.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { ROOT } from '../lib/candles.js';
const repo = path.resolve(ROOT, '../..'), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png' };
const FROM = 'if (rsi) rsiRow(c, rsi, rsiAt, rf, k);', KIT = '{ text, measure, alpha, roundRect, mark, bar, dot, dashed, stepArrow, chevrons, rsiTf, RSI_COLORS, RSI_SIZE }';
export function app() { const s = fs.readFileSync(path.join(repo, 'src/ui/pipDraw.js'), 'utf8'); if (s.split(FROM).length !== 2) throw new Error('pipDraw.js changed'); return s.replace(FROM, `if (rsi) { globalThis.RSI_BOX = { ...rsiAt }; if (globalThis.RSI_DESIGN && model.pull) globalThis.RSI_DESIGN(c, model.pull, rsi, rsiAt, rf, k, ${KIT}); else rsiRow(c, rsi, rsiAt, rf, k); }`); }
export async function page(html, opts = {}) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': types['.html'] }).end(html); return; }
    if (p === '/src/ui/pipDraw.js') { res.writeHead(200, { 'content-type': types['.js'] }).end(app()); return; }
    const file = path.join(repo, p); if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); else if (m.text().startsWith('>')) console.log(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 120_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
