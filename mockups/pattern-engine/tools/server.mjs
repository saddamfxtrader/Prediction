/* Serves the repository to a page in the installed Chromium. /src/ui/pipDraw.card.js is the app's own pipDraw.js, read as it is, with one row more in it where a design may draw (globalThis.PSC = { h, at, draw }); the file itself is not touched, and without a design it draws the very same picture. The designs were made on the app before the engine: ROOT=a checkout of fbe2cf1 (git worktree add DIR fbe2cf1) gives its src/. */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const REPO = new URL('../../../', import.meta.url).pathname, SRC = process.env.ROOT ? `${path.resolve(process.env.ROOT)}/` : REPO, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function hooked() {
  let s = fs.readFileSync(`${SRC}src/ui/pipDraw.js`, 'utf8'); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js has changed: ${a}`); s = s.replace(a, () => b); };
  put('...(flow ? [1] : [])];', '...(flow ? [1] : []), ...(globalThis.PSC?.at === "under" ? [globalThis.PSC.h] : [])];'); // (the top row of the lines under the chart)
  put('  // the RSI and volume lines: their state chips', '  if (globalThis.PSC?.at === "top") { const h = Math.round(globalThis.PSC.h * L.line), y = L.chart.y; L.chart.y += h + Math.round(0.2 * L.line); L.chart.h -= h + Math.round(0.2 * L.line); L.card = { x: L.pad, y, w: width - 2 * L.pad, h }; } else if (globalThis.PSC) L.card = L.rows.at(-1);\n  // the RSI and volume lines: their state chips');
  put('  if (flow) flowRow(c, flow, flowAt, ff, k);\n  c.globalAlpha = 1;', '  if (flow) flowRow(c, flow, flowAt, ff, k);\n  if (globalThis.PSC) { c.save(); globalThis.PSC.draw(c, L.card, L.line, { text, measure, roundRect, alpha, mark, live: model.live }); c.restore(); }\n  c.globalAlpha = 1;');
  return s;
}
export async function page(html, opts = {}) {
  const js = hooked(), server = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; } if (p === '/src/ui/pipDraw.card.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(js); return; }
    const from = p.startsWith('/src/') ? SRC : REPO, f = path.join(from, p); if (!f.startsWith(from) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 40_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
