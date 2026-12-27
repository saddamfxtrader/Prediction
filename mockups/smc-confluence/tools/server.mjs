/*
 * Serves the repository to a page in the installed Chromium. /src/ui/pipDraw.em.js is the app's own pipDraw.js, as it is now, with four places where a design may draw (model.em);
 * the file itself is not touched, and without a design it draws the very same picture (tools/pictures.mjs check).
 */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const REPO = new URL('../../../', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
function hooked() {
  let s = fs.readFileSync(`${REPO}src/ui/pipDraw.js`, 'utf8'); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error(`pipDraw.js has changed: ${a}`); s = s.replace(a, () => b); };
  const G = 'py, hi, lo, midOf, objs, list, area, right, slot, line, roundRect, text, rimmed, measure, alpha, taken, ch, price: ch.price, width: ex.width, foot: ex.foot, whale: ex.whale, under, footEnd: ex.foot ? footPlace({ area, line }, under)?.end ?? area.y : area.y, eventAt, tab, dip: DP, five: FV, gapEnd: r.gapEnd';
  put("import { whaleRowOf,", "import { footPlace } from './footDraw.js';\nimport { whaleRowOf,");
  put('export function drawPip(c, model,', 'let EM = null;\nexport function drawPip(c, model, ...rest) { EM = model.em ?? null; try { return drawPipEm(c, model, ...rest); } finally { EM = null; } }\nfunction drawPipEm(c, model,');
  put('  if (ex.absorb && lvP?.scale) absorbWall(', '  EM?.back?.(c, { py, hi, lo, midOf, objs, list, area, right, slot, line, roundRect, text, measure, alpha, ch, width: ex.width }); // (behind the candles)\n  if (ex.absorb && lvP?.scale) absorbWall(');
  put('  const wordArea = gut ?', `  if (EM?.place) taken.push(...EM.place(c, { ${G} })); // (its place: every word keeps clear of it)\n  const wordArea = gut ?`);
  put('  const plate = { area, right, line, words: topWords,', `  EM?.front?.(c, { ${G}, behind }); // (over them, under the plates)\n  const plate = { area, right, line, words: topWords,`);
  put('  if (whaleY !== null) whaleRow(', `  EM?.strip?.(c, { ${G} }); // (the strip left of the candles)\n  if (whaleY !== null) whaleRow(`);
  put('  if (flow) flowRow(c, flow, flowAt, ff, k);', '  if (flow) flowRow(c, flow, flowAt, ff, k);\n  EM?.rows?.(c, { L, line: L.line, k, text, measure, roundRect, alpha, width, height });');
  return s;
}
/** The app's own drawing (src/ui/smcDraw.js), word for word, with one thing more: while globalThis.SMC_TEST is there it is told what is put down, and a `ghost` keeps its places but draws nothing. */
function watched() {
  const s = fs.readFileSync(`${REPO}src/ui/smcDraw.js`, 'utf8'), a = 'export function smcPicture('; if (s.split(a).length !== 2) throw new Error('smcDraw.js has changed');
  return `${s.replace(a, 'function smcPictureOwn(')}
export function smcPicture(a, now) {
  const P = smcPictureOwn(a, now), T = globalThis.SMC_TEST; if (!T) return P; const { seen, ghost } = T, sizes = (seen.sizes = new Set()), none = new Proxy({}, { get: (_, k) => (k === 'globalAlpha' ? 1 : k === 'measureText' ? (q) => cv.measureText(q) : () => {}), set: (_, k, v) => { if (k === 'font') cv.font = v; return true; } });
  const told = (G, fn) => (c, str, x, y, size, color, o = {}) => { const w = G.measure(cv, str, size), k = o.maxW && w > o.maxW ? o.maxW / w : 1, x0 = o.align === 'center' ? x - (k * w) / 2 : o.align === 'right' ? x - k * w : x; sizes.add(Math.round(100 * k * size) / 100); seen.boxes.push({ str, x0, x1: x0 + k * w, y0: y - 0.37 * size, y1: y + 0.37 * size }); return ghost ? k * w : fn(c, str, x, y, size, color, o); }; let cv = null;
  const G2 = (G) => ({ ...G, text: told(G, G.text), rimmed: G.rimmed && told(G, G.rimmed), roundRect: (c, x, y, w, h, r) => { seen.boxes.push({ x0: x, x1: x + w, y0: y, y1: y + h, plate: true }); return ghost ? undefined : G.roundRect(c, x, y, w, h, r); } });
  const mine = (f) => { T.mine = true; try { return f(); } finally { T.mine = false; } };
  return { back: (c, G) => { cv = c; mine(() => P.back(ghost ? none : c, G2(G))); }, place: (c, G) => { seen.G = G; return (seen.places = mine(() => P.place(c, G))); }, front: (c, G) => mine(() => P.front(ghost ? none : c, G2(G))), strip: (c, G) => mine(() => P.strip(ghost ? none : c, G2(G))) };
}`;
}
export async function page(html, opts = {}) {
  const js = hooked(), own = watched(), server = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; } if (p === '/src/ui/smcDraw.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(own); return; } if (p === '/src/ui/pipDraw.em.js') { r.writeHead(200, { 'content-type': 'text/javascript' }).end(js); return; }
    const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((k) => server.listen(0, '127.0.0.1', k)); const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, ...opts });
  pg.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error(m.text()); });
  await pg.goto(`http://127.0.0.1:${server.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 40_000 }); return { pg, close: async () => { await browser.close(); server.close(); } };
}
