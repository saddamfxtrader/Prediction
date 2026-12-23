/*
 * Serves the repository to the mockup pages, src/ and the shared mockup helpers as they were before this work (commit BEFORE), so that the mockups stay what they are. src/ui/pipDraw.js is given with one line
 * changed on the way out (never on disk): where the app draws its FLOW line, a page's globalThis.FLOW_DESIGN draws instead when the model has `force`; the app's own small helpers are handed to it.
 * /was/ is the same tree without that change; /now/ is the working copy: the app with the approved design C in it.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ROOT } from '../lib/candles.js';
const repo = path.resolve(ROOT, '../..'), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png' };
export const BEFORE = 'fc36a30';
const old = new Map(), before = (p) => { if (!old.has(p)) old.set(p, execFileSync('git', ['show', `${BEFORE}:${p}`], { cwd: repo, maxBuffer: 1 << 26 })); return old.get(p); };
const FROM = 'if (flow) flowRow(c, flow, flowAt, ff, k);', KIT = '{ text, measure, alpha, roundRect, mark, bar, dot, dashed, stepArrow, chevrons, times, tick, cross, rsiSide, RSI_COLORS, RSI_SIZE, FLOW_NEUTRAL }';
export function app() { const s = before('src/ui/pipDraw.js').toString('utf8'); if (s.split(FROM).length !== 2) throw new Error('pipDraw.js changed'); return s.replace(FROM, `if (flow) { globalThis.FLOW_BOX = { ...flowAt }; if (globalThis.FLOW_DESIGN && model.force) { c.save(); globalThis.FLOW_DESIGN(c, model.force, flowAt, ff.W, k, ${KIT}); c.restore(); } else flowRow(c, flow, flowAt, ff, k); }`); }
export async function page(html, opts = {}) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': types['.html'] }).end(html); return; }
    if (p === '/src/ui/pipDraw.js') { res.writeHead(200, { 'content-type': types['.js'] }).end(app()); return; }
    if (/^\/(was\/)?(src|mockups\/(trendlines|doubles))\/[\w./]+\.js$/.test(p)) { res.writeHead(200, { 'content-type': types['.js'] }).end(before(p.replace(/^\/(was\/)?/, ''))); return; }
    const file = path.join(repo, p.replace(/^\/(was|now)\//, '/')); if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); else if (m.text().startsWith('>')) console.log(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 120_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
