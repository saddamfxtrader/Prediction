/*
 * Serves the repository to a page in the installed Chromium. /src/ui/pipDraw.dv.js is the app's own pipDraw.js as it is now, with one place where the two new rows may draw (model.dv), right under the ranges' rows; what they take is told to the rest of
 * the picture just as the other rows' place is. The file itself is not touched, and without a design it draws the very same picture (tools/check.mjs).
 */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const REPO = new URL('../../../', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function hooked() {
  let s = fs.readFileSync(`${REPO}src/ui/pipDraw.js`, 'utf8'); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js has changed: ${a}`); s = s.replace(a, () => b); };
  put('export function drawPip(c, model,', 'let DV = null;\nexport function drawPip(c, model, ...rest) { DV = model.dv ?? null; try { return drawPipDv(c, model, ...rest); } finally { DV = null; } }\nfunction drawPipDv(c, model,');
  put('  const whaleY = ex.foot && ex.whale ?', '  if (DV) { const at = DV(c, { area, beside, right, line, measure, text: rimmed, plain: text, colors: ADX_COLORS }); if (at) taken.push(at); }\n  const whaleY = ex.foot && ex.whale ?');
  put('  if (tab) tab.stemBy = beside.x - area.x;', '  if (globalThis.DV_SEEN) Object.assign(globalThis.DV_SEEN, { area, right, line, tab, taken });\n  if (tab) tab.stemBy = beside.x - area.x;');
  return s;
}
export async function page(html, opts = {}) {
  const js = hooked(), server = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; } if (p === '/src/ui/pipDraw.dv.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(js); return; }
    const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 15_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
