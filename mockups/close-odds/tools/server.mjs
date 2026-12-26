/* Serves the repository to a page in the installed Chromium. /src/ui/pipDraw.em.js is the app's own pipDraw.js (of the commit the designs were drawn on) with a few places where a design may draw (model.em); the file itself is not touched, and without a design it draws the very same picture (pictures.mjs check). */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const BEFORE = '5d5a75e', REPO = new URL('../../../', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function hooked() {
  let s = execFileSync('git', ['-C', REPO, 'show', `${BEFORE}:src/ui/pipDraw.js`], { encoding: 'utf8', maxBuffer: 1 << 26 }); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js has changed: ${a}`); s = s.replace(a, () => b); };
  put('export function drawPip(c, model,', 'let EM = null;\nexport function drawPip(c, model, ...rest) { EM = model.em ?? null; try { return drawPipEm(c, model, ...rest); } finally { EM = null; } }\nfunction drawPipEm(c, model,');
  put("  if (ex.absorb && lvP?.scale) absorbWall(", "  EM?.back?.(c, { py, midOf, objs, area, right, slot, line, roundRect, text, measure, alpha }); // (behind the candles)\n  if (ex.absorb && lvP?.scale) absorbWall(");
  put('  const plate = { area, right, line, words: topWords,', '  EM?.front?.(c, { py, midOf, objs, area, right, slot, line, roundRect, text, measure, alpha, taken, rimmed, width: ex.width, price: ch.price, foot: ex.foot, whale: ex.whale, move: ex.move, head: { right: head.x + head.w, y: hy, s: ls, w: leftW }, levelY: LV ? py(LV.price) : null }); // (over them, under the plates)\n  const plate = { area, right, line, words: topWords,');
  return s;
}
export async function page(html, opts = {}) {
  const js = hooked(), server = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; } if (p === '/src/ui/pipDraw.em.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(js); return; } const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 40_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
