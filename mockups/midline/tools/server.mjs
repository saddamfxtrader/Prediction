/* Serves the repository to a page in the installed Chromium. */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const REPO = new URL('../../../', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
export async function page(html, opts = {}) {
  const server = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; } const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 40_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
