/* Serves the repository to the mockup pages; src/ui/pipDraw.js?d=X comes with the mockup's lines and card in the place of its own (the file itself is not touched). */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { ROOT } from './candles.js';
const repo = path.resolve(ROOT, '../..'), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
export function patched(d) {
  let s = fs.readFileSync(path.join(repo, 'src/ui/pipDraw.js'), 'utf8');
  const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js changed: ${a}`); s = s.replace(a, b); };
  swap('const adx = AX && adxPlace(AX, py, ADX_COLORS);', 'const adx = AX && adxPlace(AX, py, ADX_COLORS); globalThis.seenChart = { py, area, list };'); // for a check
  if (d === 'now') return s;
  swap("from './adxDraw.js';", `from '/mockups/adx-v2/design/lines.js?d=${d}';\nimport { cardRow, CARD_H } from '/mockups/adx-v2/design/cards.js?d=${d}';`);
  swap('...(trend ? [TREND_H] : [])', '...(trend ? [CARD_H] : [])');
  swap('if (trend) trendRow(c, trend, L.rows[1], L.line);', 'if (trend) cardRow(c, model.card, L.rows[1], L.line);');
  return s;
}
export async function page(html, opts = {}) {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
    if (p === '/src/ui/pipDraw.js' && u.searchParams.get('d')) { res.writeHead(200, { 'content-type': 'text/javascript' }).end(patched(u.searchParams.get('d'))); return; }
    const file = path.join(repo, p); if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 90_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
