/* Serves the repository to the mockup pages; before/pipDraw.js?d=X (the app's picture before the trend engine v2) comes with the mockup's lines and card in the place of its own. */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { ROOT } from './candles.js';
const repo = path.resolve(ROOT, '../..'), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
export function patched(d) {
  let s = fs.readFileSync(path.join(ROOT, 'before/pipDraw.js'), 'utf8');
  const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js changed: ${a}`); s = s.replace(a, b); };
  swap('const adx = AX && adxPlace(AX, py, ADX_COLORS);', 'const adx = AX && adxPlace(AX, py, ADX_COLORS); globalThis.seenChart = { py, area, list };'); // for a check
  if (d === 'now') return s;
  swap("from './adxDraw.js';", `from '/mockups/adx-v2/design/lines.js?d=${d}';\nimport { cardRow, CARD_H } from '/mockups/adx-v2/design/cards.js?d=${d}';`);
  swap('...(trend ? [TREND_H] : [])', '...(trend ? [CARD_H] : [])');
  swap('if (trend) trendRow(c, trend, L.rows[1], L.line);', 'if (trend) cardRow(c, model.card, L.rows[1], L.line);');
  return s;
}
/** The app's own files as they are, only telling a check where the lines and the candles are (globalThis.seenAdx, seenChart). */
const SEEN = {
  '/src/ui/pipDraw.js': ['const adx = AX && adxPlace(AX, py, ADX_COLORS);', 'const adx = AX && adxPlace(AX, py, ADX_COLORS); globalThis.seenChart = { py, area, list, right, slot };'],
  '/src/ui/adxDraw.js': ['out.inks = C;', 'out.inks = C; globalThis.seenAdx = { at: out, plan, py };'],
};
/** The app's picture with the CONFIRMED mockup's card and lines in the place of its own (design/confirmCard.js, confirmLines.js). */
const confirmed = () => ["from './adxDraw.js';|from '/mockups/adx-v2/design/confirmLines.js';", "from './adxCard.js';|from '/mockups/adx-v2/design/confirmCard.js';", "from './|from '/src/ui/", "from '../|from '/src/"].reduce((s, x) => { const [a, b] = x.split('|'); if (!s.includes(a)) throw new Error(`pipDraw.js changed: ${a}`); return s.replaceAll(a, b); }, fs.readFileSync(path.join(repo, 'src/ui/pipDraw.js'), 'utf8'));
export async function page(html, { seen = false, ...opts } = {}) {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
    if (p === '/mockups/adx-v2/before/pipDraw.js' && u.searchParams.get('d')) { res.writeHead(200, { 'content-type': 'text/javascript' }).end(patched(u.searchParams.get('d'))); return; }
    if (p === '/mockups/adx-v2/confirmed/pipDraw.js') { res.writeHead(200, { 'content-type': 'text/javascript' }).end(confirmed()); return; }
    if (seen && SEEN[p]) {
      const text = fs.readFileSync(path.join(repo, p), 'utf8'), [from, to] = SEEN[p]; if (text.split(from).length !== 2) throw new Error(`${p} changed: ${from}`);
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(text.replace(from, to)); return;
    }
    const file = path.join(repo, p); if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 90_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
