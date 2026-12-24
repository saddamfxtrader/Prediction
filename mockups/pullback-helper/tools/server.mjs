/* Serves the repository, the app before the plan (/was), its three changed copies (/A, /B, /C) and <folder> (/data) to a page in the installed Chromium. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { REPO } from '../lib/moments.mjs';
import { build, before } from '../lib/build.mjs';
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
export async function page(html, { data, ...opts } = {}) {
  const roots = { was: path.join(before(), 'src'), A: build('A'), B: build('B'), C: build('C'), data };
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
    const [, first, ...rest] = p.split('/'), base = roots[first] ?? REPO, file = roots[first] ? path.join(base, ...rest) : path.join(REPO, p);
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 60_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
