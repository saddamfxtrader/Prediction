/* Serves the repository to a page in the installed Chromium. /src/ui/pipDraw.em.js is the app's own pipDraw.js with three places where a design may draw (model.em); the file itself is not touched, and without a design it draws the very same picture (pictures.mjs check). */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
/** The app the designs were drawn on. */
const BEFORE = 'd9c7c6c', REPO = new URL('../../../', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function hooked() {
  let s = execFileSync('git', ['-C', REPO, 'show', `${BEFORE}:src/ui/pipDraw.js`], { encoding: 'utf8', maxBuffer: 1 << 26 }); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js has changed: ${a}`); s = s.replace(a, () => b); };
  put('  // the candles: one path and one fill per colour', '  const EM = { py, area, right, slot, line, midOf, objs, ch, width: ex.width, levelY: lvP?.scale ? py(LV.price) : null, tab: null, plain: text, measure, roundRect };\n  ex.em?.back?.(c, EM);\n  // the candles: one path and one fill per colour');
  put("  // over the candles: each range's outline and its POC line", "  ex.em?.over?.(c, EM);\n  // over the candles: each range's outline and its POC line");
  put('  marketAt(c, ex.market, head, ls, labelW, leftW, badgeEnd); // the market score', '  EM.tab = tab; ex.em?.front?.(c, EM);\n  marketAt(c, ex.market, head, ls, labelW, leftW, badgeEnd); // the market score');
  put('view, zoom,', 'view, zoom, em: model.em,'); return s;
}
export async function page(html, opts = {}) {
  const js = hooked(), server = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; } if (p === '/src/ui/pipDraw.em.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(js); return; } const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 40_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
