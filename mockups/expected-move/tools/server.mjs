/* Serves the repository to a page in the installed Chromium. /src/ui/pipDraw.em.js is the app's own pipDraw.js (as it was before H came into it) with a few places where a design may draw (model.em); the file itself is not touched, and without model.em it draws the very same picture (pictures.mjs check). */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
/** The app before the engine came into it: what the designs were drawn on. */
const BEFORE = '7feba4f';
const REPO = new URL('../../../', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function hooked() {
  let s = execFileSync('git', ['-C', REPO, 'show', `${BEFORE}:src/ui/pipDraw.js`], { encoding: 'utf8', maxBuffer: 1 << 26 }); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js has changed: ${a}`); s = s.replace(a, () => b); };
  put('const gut = ex.view ? scaleGutter(c, ch, LV, line, area.w) : 0;', 'const gut = ex.view ? ex.em?.slim?.(line) ?? scaleGutter(c, ch, LV, line, area.w) : 0;');
  put('if (V) priceScale(c,', 'if (V && !ex.em?.slim) priceScale(c,');
  put('const right = area.x + area.w - gut;', 'const right = area.x + area.w - gut - (ex.em?.room?.(line) ?? 0);');
  put('Math.floor((area.w - gut) / slot + 1e-9)', 'Math.floor((right - area.x) / slot + 1e-9)');
  put('const wordArea = gut ? { ...area, w: area.w - gut } : area;', 'const wordArea = right < area.x + area.w ? { ...area, w: right - area.x } : area;');
  put('  ({ hi, lo } = rangeScale(', '  if (ex.em?.scale) ({ hi, lo } = ex.em.scale({ hi, lo }));\n  ({ hi, lo } = rangeScale(');
  put('  // the candles: one path and one fill per colour', '  const EM = { py, area, right, slot, line, midOf, objs, ch, hi, lo, gut, plain: text, measure, roundRect, alpha };\n  if (ex.em?.back) { clipOff(); ex.em.back(c, EM); clipOn(); }\n  // the candles: one path and one fill per colour');
  put('x1: area.x + volLine(c, ex.vol, area.x, vy, vs, right - area.x, rimmed)', 'x1: ((x) => ex.em?.vol?.(c, { ...EM, x, y: vy, s: vs, text: rimmed }) ?? x)(area.x + volLine(c, ex.vol, area.x, vy, vs, right - area.x, rimmed))');
  put('  // the key level\'s label: on its line, clear of those rows;', '  const emRow = ex.em?.under?.(c, { ...EM, y0: Math.max(...taken.map((t) => t.y1)), text: rimmed }); if (emRow) taken.push(emRow);\n  // the key level\'s label: on its line, clear of those rows;');
  put('  marketAt(c, ex.market, head, ls, labelW, leftW, badgeEnd); // the market score', '  ex.em?.front?.(c, { ...EM, text: rimmed, taken });\n  marketAt(c, ex.market, head, ls, labelW, leftW, badgeEnd); // the market score');
  put('    view, zoom,\n', '    view, zoom, em: model.em,\n'); put('...(flow ? [1] : [])];', '...(flow ? [1] : []), ...(model.em?.row ? [1] : [])];');
  put('  if (flow) flowRow(c, flow, flowAt, ff, k);', '  if (flow) flowRow(c, flow, flowAt, ff, k);\n  if (model.em?.row) model.em.row(c, L.rows.at(-1), { W: ff.W, k, text, measure, roundRect, alpha, rsiBox, size: RSI_SIZE });');
  return s;
}
export async function page(html, opts = {}) {
  const js = hooked(), server = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; } if (p === '/src/ui/pipDraw.em.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(js); return; } const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 40_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
