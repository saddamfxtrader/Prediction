/*
 * Serves the repository to a page in the installed Chromium, src/ as it was when the designs were drawn (before.mjs). /src/ui/pipDraw.ch.js is the app's own pipDraw.js of then with three places where a design may draw (model.ch); the file itself is not touched,
 * and without a design it draws the very same picture (tools/check.mjs).
 */
import { before } from './before.mjs';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const REPO = new URL('../../../', import.meta.url).pathname, FONTS = process.env.FONTS ?? new URL('../.data/fonts/node_modules/@fontsource/', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function hooked() {
  let s = before('src/ui/pipDraw.js').toString(); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js has changed: ${a}`); s = s.replace(a, () => b); };
  put('export function drawPip(c, model,', 'let CH = null;\nexport function drawPip(c, model, ...rest) { CH = model.ch ?? null; try { return drawPipCh(c, model, ...rest); } finally { CH = null; } }\nfunction drawPipCh(c, model,');
  put("{ label: 'M5', candles: [] }, L.chart, L.head,", "{ label: 'M5', candles: [] }, CH?.chart?.(L.chart, L.line) ?? L.chart, L.head,"); // (a design may keep a strip of the chart for itself: nothing of the app's comes there)
  put('  const rangeG = { py, line, slot,', '  CH?.ground?.(c, { py, midOf, objs, area, right, slot, line, roundRect, text, measure, alpha });\n  const rangeG = { py, line, slot,'); // (behind everything of the chart)
  put("  // the candles over everything of the chart: no line,", "  CH?.front?.(c, { py, midOf, objs, area, right, slot, line, roundRect, text, measure, alpha, rimmed });\n  // the candles over everything of the chart: no line,"); // (over the app's lines and words, under the candles)
  return s;
}
export async function page(html, opts = {}) {
  const js = hooked(), server = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
    if (p === '/src/ui/pipDraw.ch.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(js); return; }
    if (p.startsWith('/src/')) { const old = before(p.slice(1)); r.writeHead(old ? 200 : 404, { 'content-type': 'text/javascript' }).end(old ?? ''); return; }
    const own = p.startsWith('/fonts/'), f = own ? path.join(FONTS, p.slice(7)) : path.join(REPO, p); if (!f.startsWith(own ? FONTS : REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, timezoneId: 'Asia/Dhaka', ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 40_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
export const FACES = [400, 600, 700].map((w) => `@font-face{font-family:HS;font-weight:${w};src:url(/fonts/hind-siliguri/files/hind-siliguri-bengali-${w}-normal.woff2);unicode-range:U+0951-0952,U+0964-0965,U+0980-09FE,U+200C-200D,U+20B9,U+25CC}@font-face{font-family:HS;font-weight:${w};src:url(/fonts/hind-siliguri/files/hind-siliguri-latin-${w}-normal.woff2);unicode-range:U+0000-00FF,U+2000-200B,U+2010-2060}`).join('');
