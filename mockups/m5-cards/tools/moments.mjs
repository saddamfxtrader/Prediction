/*
 * Before / after of the two M5 cards on the chart at real moments (mockups/doubles/data, the app's own engines:
 * mockups/trendlines/lib/sim.js), drawn by the app's own src/ui/pipDraw.js as it is on a git commit (default
 * origin/main) and as it is in the working tree:
 *  - png/pip-moments.png: the floating window (16:9) at five moments, before and after, as large as on a phone twice over;
 *  - png/pip-shapes.png: after, the square and the tall window; png/pip-phone-size.png: 16:9 at a phone's real size.
 *   node mockups/m5-cards/tools/moments.mjs [commit] [folder for png/, default mockups/m5-cards]
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../..');
const ref = process.argv[2] ?? 'origin/main', out = path.join(process.argv[3] ? path.resolve(process.argv[3]) : path.join(here, '..'), 'png'), work = path.join(here, '../.before-moments');
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(out, { recursive: true });
execFileSync('sh', ['-c', `git archive ${ref} src | tar -x -C "${work}"`], { cwd: root });
const MOMENTS = [
  ['2026-12-13T00:00:00Z', 'a fall: every depth ends and starts again; Micro already up, Main still down'],
  ['2026-12-18T16:20:00Z', 'a rise; at its end Main has ended (a ring), Micro and Middle start again (dots)'],
  ['2026-12-06T12:00:00Z', 'little strength: dotted and grey lines; a double top over them'],
  ['2026-12-15T15:20:00Z', 'the running candle: all three about to end (amber)'],
  ['2026-12-14T23:30:00Z', 'breaks further back than the chart: arrows at the left'],
];
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0b0f17;color:#eef1f7;font:600 15px system-ui,sans-serif}
.g{display:grid;gap:16px 22px;padding:18px;width:max-content;align-items:end}h2{margin:0 0 7px;font-size:15px}canvas{display:block;border-radius:14px;border:1px solid #263042}</style>
<div class="g" id="moments" style="grid-template-columns:repeat(2,max-content)"></div><div class="g" id="shapes" style="grid-template-columns:repeat(4,max-content)"></div><div class="g" id="phone" style="grid-template-columns:repeat(5,max-content)"></div>
<script type="module">
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import * as now from '/src/ui/pipDraw.js';
import { depthsAt } from '/mockups/adx-lines/lib/depths.js';
import * as was from '/mockups/m5-cards/.before-moments/src/ui/pipDraw.js';
const sim = makeSim(await (await fetch('/mockups/doubles/data/candles.json')).json());
const wasLines = ${fs.existsSync(path.join(work, 'src/analyzers/trendLife.js'))}; // (before the lines the model's adx was the time of the card's candle)
async function put(where, title, app, T, shape, css) {
  const { after, running } = modelsAt(sim, T, 3), x = sim.candle(T), f = frameOf(shape), left = after.chart.left;
  const model = { ...after, chart: app.chartOf(x.recent, running, 'M5', x.ranges, left, app.cardLines ? x.smc : x.smc.external), adx: app === now ? sim.adxAt(T, running) : wasLines ? await depthsAt(x.done, running) : x.done.at(-1).t };
  const cv = document.createElement('canvas'); cv.width = f.width; cv.height = f.height; cv.style.width = css + 'px';
  app.drawPip(cv.getContext('2d'), model, { width: f.width, height: f.height, radius: f.radius, base: f.base });
  const d = document.createElement('div'), h = document.createElement('h2'); h.textContent = title; h.style.maxWidth = css + 'px'; d.append(h, cv); document.getElementById(where).append(d);
}
const M = ${JSON.stringify(MOMENTS)}.map(([t, why]) => [Date.parse(t), why]);
for (const [T, why] of M) { await put('moments', 'Before', was, T, '16:9', 560); await put('moments', 'After: ' + why, now, T, '16:9', 560); }
for (const [T] of M.slice(0, 2)) for (const shape of ['1:1', '9:16']) await put('shapes', shape, now, T, shape, shape === '1:1' ? 420 : 300);
for (const [T] of M) await put('phone', '', now, T, '16:9', 260);
window.ready = true;
</script>`;
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') { res.writeHead(200, { 'content-type': 'text/html' }).end(html); return; }
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60_000 });
  for (const [id, file] of [['moments', 'pip-moments.png'], ['shapes', 'pip-shapes.png'], ['phone', 'pip-phone-size.png']]) await (await page.$(`#${id}`)).screenshot({ path: path.join(out, file) });
} finally {
  await browser.close();
  server.close();
  fs.rmSync(work, { recursive: true, force: true });
}
