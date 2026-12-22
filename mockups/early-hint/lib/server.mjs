/*
 * The app's own files, only src/ui/adxCard.js is the one before v77 (../before) with the mockup's box: globalThis.hintLook 0 = as the app drew it then, 1 – 3 = the looks. src/ itself is not changed.
 *   1 a bright, thick edge · 2 the percent's end of the box is filled · 3 the box fills as far as the percent. In all three the percent is bigger.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
/** From this percent on the box shows the hint. BIG: the percent's size in lines (the app: 0.36). */
export const HINT = 70, BIG = 0.52;
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
export function card() {
  let s = fs.readFileSync(path.join(repo, 'mockups/early-hint/before/adxCard.js'), 'utf8');
  const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error(`adxCard.js changed: ${a}`); s = s.replace(a, () => b); };
  swap("  chip(r.x, aw, confirmed ? ink : alpha(side ? ink : T.na, side ? 0.3 : 0.14), side ? ink : null);\n  const sx = r.x + 0.37 * u;", `  const look = globalThis.hintLook ?? 0, big = look > 0 && Number.isFinite(sure), hint = big && side !== 0 && !confirmed && sure >= ${HINT}, said0 = big ? sure + '%' : '';
  const end = big ? measure(c, said0, ${BIG} * u) + 0.26 * u : 0; // the percent's end of the box
  chip(r.x, aw, confirmed ? ink : alpha(side ? ink : T.na, side ? (look === 3 ? 0.16 : hint && look === 1 ? 0.4 : 0.3) : 0.14), side ? ink : null);
  if (big && !confirmed && look === 3) { c.save(); roundRect(c, r.x, y, aw, h, rad); c.clip(); c.fillStyle = alpha(ink, hint ? 0.62 : 0.26); c.fillRect(r.x, y, (aw * sure) / 100, h); c.restore(); }
  if (hint && look === 2) { c.save(); roundRect(c, r.x, y, aw, h, rad); c.clip(); c.fillStyle = ink; c.fillRect(r.x + aw - end, y, end, h); c.restore(); }
  if (hint && look !== 2) { const e = (look === 1 ? 0.08 : 0.06) * u; roundRect(c, r.x + e / 2, y + e / 2, aw - e, h - e, rad); c.strokeStyle = ink; c.lineWidth = e; c.stroke(); }
  if (globalThis.hintSeen) globalThis.hintSeen({ x: r.x, y, w: aw, h, u, row: r });
  const sx = r.x + (big ? 0.34 : 0.37) * u;`);
  swap('const tx = r.x + 0.72 * u, room = { maxW: aw - 0.82 * u };', 'const tx = r.x + (big ? 0.64 : 0.72) * u, room = { maxW: big ? aw - 0.64 * u - end - 0.08 * u : aw - 0.82 * u };');
  swap('  if (Number.isFinite(sure)) { // how sure', `  if (big) text(c, said0, r.x + aw - 0.13 * u, mid, ${BIG} * u, confirmed || (hint && look === 2) ? T.onSide : T.text, { align: 'right' });
  else if (Number.isFinite(sure)) { // how sure`);
  swap('} else text(c, why, tx, y + 0.74 * h, 0.3 * u, side ? T.label : T.text, room);', '} else text(c, why, tx, y + 0.74 * h, 0.3 * u, side && !(hint && look === 3) ? T.label : T.text, room);');
  return s;
}
export async function page(html, opts = {}) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
    if (p === '/src/ui/adxCard.js') { res.writeHead(200, { 'content-type': 'text/javascript' }).end(card()); return; }
    const file = path.join(repo, p); if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage(opts);
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 90_000 });
  return { page: pg, close: async () => { await browser.close(); server.close(); } };
}
