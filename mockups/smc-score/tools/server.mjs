/*
 * Serves the repository to the mockup pages. src/ui/pipDraw.js goes out as it was when the mockups were made (BEFORE: the commit the score was built on) but for the
 * few places named here, changed on the way and never on disk:
 * the last line is drawn by globalThis.SMC_SCORE when a design is set, and a row is kept above it when the design wants one. With none set the picture is the app's own.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), repo = path.resolve(ROOT, '../..');
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
const SWAPS = [
  ['  const heights = [SMC_H, ...(trend', '  const own = globalThis.SMC_SCORE?.own({ width, height }) ? 1 : 0;\n  const heights = [SMC_H, ...(own ? [SMC_H] : []), ...(trend'],
  ['  const below = 1 + (trend ? 1 : 0) + extra.length;', '  const below = 1 + own + (trend ? 1 : 0) + extra.length;'],
  ['  smcLine(c, model.smc ?? smcOf(null), L.smc, L.line);', '  if (globalThis.SMC_SCORE) globalThis.SMC_SCORE.draw(c, model.score, model.smc ?? smcOf(null), L.smc, own ? L.rows[1] : null, L.line, { text, measure, roundRect, alpha, mark, smcLine, SMC_WIDTH, SMC_CARD, colors: COLORS }); else smcLine(c, model.smc ?? smcOf(null), L.smc, L.line);'],
  ['  if (trend) trendRow(c, trend, L.rows[1], L.line,', '  if (trend) trendRow(c, trend, L.rows[1 + own], L.line,'],
  ['row(c, parts, L.rows[i + 1 + (trend ? 1 : 0)])', 'row(c, parts, L.rows[i + 1 + own + (trend ? 1 : 0)])'],
];
export const BEFORE = '223fde2', before = () => execFileSync('git', ['show', `${BEFORE}:src/ui/pipDraw.js`], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 });
export function app() { let s = before(); for (const [a, b] of SWAPS) { if (s.split(a).length !== 2) throw new Error(`pipDraw.js changed: ${a}`); s = s.replace(a, () => b); } return s; }
export async function page(html, { fonts = null, ...opts } = {}) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
    if (p === '/src/ui/pipDraw.js') { res.writeHead(200, { 'content-type': types['.js'] }).end(app()); return; }
    if (p === '/was/pipDraw.js') { res.writeHead(200, { 'content-type': types['.js'] }).end(before().replaceAll("from './", "from '/src/ui/").replaceAll("from '../", "from '/src/")); return; } // the app's own, as it was
    if (p === '/now/pipDraw.js') { res.writeHead(200, { 'content-type': types['.js'] }).end(fs.readFileSync(path.join(repo, 'src/ui/pipDraw.js'), 'utf8').replaceAll("from './", "from '/src/ui/").replaceAll("from '../", "from '/src/")); return; } // the app's own now
    const base = p.startsWith('/fonts/') && fonts ? fonts : repo, file = path.join(base, p.startsWith('/fonts/') ? p.slice(6) : p);
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 60_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
/** The page's look and its Bengali font (from a folder with node_modules/@fontsource). */
export const css = (w) => `${[400, 600, 700].map((x) => `@font-face{font-family:NB;font-weight:${x};src:url(/fonts/noto-sans-bengali/files/noto-sans-bengali-bengali-${x}-normal.woff2)}@font-face{font-family:IN;font-weight:${x};src:url(/fonts/inter/files/inter-latin-${x}-normal.woff2)}`).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0c10;color:#eef0f4;font:15px/1.6 IN,NB,sans-serif;width:${w}px;padding:26px}h1{font-size:26px;margin:0 0 4px;line-height:1.4}h2{font-size:18px;margin:26px 0 10px;font-weight:600}.sub{color:#a9afbc;margin:0 0 14px}
.grid{display:grid;gap:14px 22px}canvas{display:block;border-radius:6px}.of{color:#aab0bd;font-size:13.5px;margin:0 0 4px}.of b{color:#eef0f4;font-weight:600}.row{display:flex;gap:26px;align-items:flex-start;flex-wrap:wrap}`;
