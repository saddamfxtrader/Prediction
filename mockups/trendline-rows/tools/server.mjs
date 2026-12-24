/*
 * Serves the repository to the mockup pages. src/ui/pipDraw.js goes out as it is but for three places changed on the way (never on disk): where the new rows are drawn (globalThis.ROWS_DRAW),
 * and, only for the choice "make room", where the price scale is set (globalThis.ROWS_ROOM) and which boxes the words keep clear of. With neither set the picture is the app's own.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), repo = path.resolve(ROOT, '../..');
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
const SWAPS = [
  ['if (AX) ({ hi, lo } = adxScale(AX, { hi, lo }));', 'if (AX) ({ hi, lo } = adxScale(AX, { hi, lo })); if (globalThis.ROWS_ROOM) ({ hi, lo } = globalThis.ROWS_ROOM({ hi, lo }, { AX, area, strip, line, slot, list, i0, midOf }));'],
  ['const taken = AX ? adxNames(c, AX, ADX_COLORS, rimmed) : [];', 'const taken = AX ? adxNames(c, AX, ADX_COLORS, rimmed) : []; if (globalThis.ROWS_ROOM) taken.push(globalThis.ROWS_ROOM.box({ area, line }));'],
  ['  // the floating line at the bottom of the chart, over everything on it (it takes', '  globalThis.ROWS_DRAW?.(c, { area, right, line, k: AX?.legend.k ?? 1, measure, rimmed, colors: ADX_COLORS, py, list, midOf, i0, slot });\n  // the floating line at the bottom of the chart, over everything on it (it takes'],
];
export function app() { let s = fs.readFileSync(path.join(repo, 'src/ui/pipDraw.js'), 'utf8'); for (const [a, b] of SWAPS) { if (s.split(a).length !== 2) throw new Error(`pipDraw.js changed: ${a}`); s = s.replace(a, () => b); } return s; }
/** extra: more folders by their first name ({ x: '/abs' } → /x/…). */
export async function page(html, { extra = {}, ...opts } = {}) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
    if (p === '/src/ui/pipDraw.js') { res.writeHead(200, { 'content-type': types['.js'] }).end(app()); return; }
    if (p === '/was/pipDraw.js') { res.writeHead(200, { 'content-type': types['.js'] }).end(fs.readFileSync(path.join(repo, 'src/ui/pipDraw.js'), 'utf8').replaceAll("from './", "from '/src/ui/").replaceAll("from '../", "from '/src/")); return; } // the app's own, unpatched
    const [, first, ...rest] = p.split('/'), base = extra[first] ?? repo, file = extra[first] ? path.join(base, ...rest) : path.join(repo, p);
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 120_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
