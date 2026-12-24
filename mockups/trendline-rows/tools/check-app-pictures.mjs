/*
 * The app's own picture (src/ui/pipDraw.js as it is) pixel for pixel: the 15 real moments of data/moments.json, live and frozen, the window in three shapes and the dashboard, and every state a line can be in.
 *  - without the new key: the picture of the app before (commit BEFORE, the whole of its src/ taken from git): 0 pixels differ
 *  - with it: nothing outside the rows' own place (the letters' box and a quarter of a letter round it for the rim and the tips of the marks), nothing in the price column; the frame drawn next on the
 *    same canvas without the rows is the app's own drawn twice
 *  - with it: exactly the approved mockup, design D
 *  - no two states look the same at the phone's true size (a 300 px window at 2.625 pixels a px), with and without colour; and what the drawing costs
 * → data/check-app-pictures.json   ROWS_DATA=… node tools/check-app-pictures.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { page } from './server.mjs';
const BEFORE = '4236bc5', ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), repo = path.resolve(ROOT, '../..'), ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/moments.json'))).map((m) => m.id);
const old = fs.mkdtempSync(path.join(os.tmpdir(), 'rows-was-')); execSync(`git archive ${BEFORE} src | tar -x -C ${old}`, { cwd: repo });
const html = `<!doctype html><meta charset="utf-8"><body><script type="module">
import { start, models, frameOf, gridOf, drawRows } from '/mockups/trendline-rows/lib/scene.js'; import { line } from '/mockups/trendline-rows/lib/sample.js'; import { drawPip as mock } from '/src/ui/pipDraw.js'; import { drawPip as now } from '/app/ui/pipDraw.js'; import { drawPip as was } from '/old/ui/pipDraw.js'; await start();
const DASH = { width: 1040, height: 1654, base: 1654, radius: 26.25, view: { offset: 0 } }, px = (cv) => new Uint32Array(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data.buffer), count = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
const make = (f) => { const cv = Object.assign(document.createElement('canvas'), { width: f.width, height: f.height }); return [cv, cv.getContext('2d', { willReadFrequently: true })]; };
const states = [1, -1].flatMap((d) => [0, 1].flatMap((fails) => [...[['forming', 2], ['active', 3], ['strong', 4], ['strong', 5]].flatMap(([st, n]) => [null, 'touch', 'pierce', 'break'].map((live) => line({ d, st, n, live, fails, x: 0.1 * d }))), ...[{ st: 'broken' }, { st: 'broken', sure: true }, { st: 'broken', sure: true, live: 'retest' }, { st: 'retest' }].map((o) => line({ d, fails, x: 0.1 * d, ...o }))]));
function one(out, model, rows, f) {
  const [cv0, c0] = make(f), [cv1, c1] = make(f), [cv2, c2] = make(f), [cv3, c3] = make(f), key = { ...model, trendlineRows: rows };
  was(c0, model, f); const a = px(cv0); now(c1, model, f); out.withoutTheKey += count(a, px(cv1)); now(c1, model, f); const twice = px(cv1);
  let box, G; globalThis.ROWS_DRAW = (cc, g) => { G = gridOf(cc, g); box = drawRows(cc, 'D', rows, G); }; mock(c2, model, f); globalThis.ROWS_DRAW = null; const m = px(cv2);
  now(c3, key, f); const p = px(cv3), w = f.width, r = 0.26 * G.s; out.pictures++; out.otherThanTheMockup += count(p, m);
  for (let i = 0; i < p.length; i++) if (p[i] !== a[i]) { const x = i % w, y = (i / w) | 0; out.changed++; if (x < box.x0 - r - 1 || x > box.x1 + r || y < box.y0 - r - 1 || y > box.y1 + r) out.outside++; if (x >= G.right) out.priceColumn++; }
  now(c3, model, f); out.nextFrame += count(px(cv3), twice);
}
const zero = () => ({ pictures: 0, withoutTheKey: 0, outside: 0, priceColumn: 0, nextFrame: 0, otherThanTheMockup: 0, changed: 0 });
window.moment = (id) => { const m = models[id], out = zero(); for (const live of [true, false]) for (const shape of ['16:9', '1:1', '9:16', 'dash']) one(out, { ...(shape === 'dash' ? m.board : m.model), live }, m.rows, shape === 'dash' ? DASH : frameOf(shape, 300)); return out; };
window.state = (k) => { const out = zero(), m = Object.values(models)[0]; states.forEach((L, i) => { if (i % 4 === k) one(out, m.model, { M1: { lines: [L] }, M15: { lines: [states[(i * 7 + 3) % states.length], states[(i * 11 + 5) % states.length], states[(i * 13 + 1) % states.length]] } }, frameOf('16:9', 300)); }); return out; };
window.distinct = () => { const f = frameOf('16:9', 300), k = (300 * 2.625) / f.width, m = Object.values(models)[0].model, [big, cb] = make(f), [small, cs] = make({ width: Math.round(f.width * k), height: Math.round(f.height * k) }); cs.imageSmoothingQuality = 'high';
  const shots = [...states.map((L) => ({ lines: [L] })), { lines: [] }, null].map((M1) => { cb.clearRect(0, 0, f.width, f.height); now(cb, { ...m, trendlineRows: { M1, M15: { lines: [] } } }, f); cs.clearRect(0, 0, small.width, small.height); cs.drawImage(big, 0, 0, small.width, small.height); return cs.getImageData(0, 0, small.width, Math.round(small.height * 0.4)).data; });
  const grey = shots.map((d) => { const g = new Uint8Array(d.length / 4); for (let i = 0; i < g.length; i++) g[i] = 0.2126 * d[4 * i] + 0.7152 * d[4 * i + 1] + 0.0722 * d[4 * i + 2]; return g; }), res = { states: shots.length, pairs: 0, leastPixels: Infinity, leastPixelsGrey: Infinity };
  for (let i = 0; i < shots.length; i++) for (let j = 0; j < i; j++) { let n = 0, g = 0; const a = shots[i], b = shots[j]; for (let q = 0; q < a.length; q += 4) { if (Math.abs(a[q] - b[q]) >= 48 || Math.abs(a[q + 1] - b[q + 1]) >= 48 || Math.abs(a[q + 2] - b[q + 2]) >= 48) n++; if (Math.abs(grey[i][q / 4] - grey[j][q / 4]) >= 24) g++; } res.pairs++; res.leastPixels = Math.min(res.leastPixels, n); res.leastPixelsGrey = Math.min(res.leastPixelsGrey, g); }
  return res; };
window.cost = () => { const t = { with: [], without: [] }, f = frameOf('16:9', 300), [cv, c] = make(f), all = Object.values(models); for (let i = 0; i < 600; i++) { const m = all[(i >> 1) % all.length], key = i % 2 ? { ...m.model, trendlineRows: m.rows } : m.model, t0 = performance.now(); now(c, key, f); c.getImageData(0, 0, 1, 1); t[i % 2 ? 'with' : 'without'].push(performance.now() - t0); } const med = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2); return { drawMsWithout: med(t.without), drawMsWith: med(t.with) }; };
window.ready = true;</script>`;
const t0 = performance.now(), open = () => page(html, { extra: { data: process.env.ROWS_DATA, app: path.join(repo, 'src'), old: path.join(old, 'src') } }), add = (a, b) => { for (const k in b) a[k] = (a[k] ?? 0) + b[k]; return a; };
const res = { moments: {}, states: {} };
await Promise.all([0, 1, 2, 3].map(async (k) => { const p = await open(); for (const id of ids.filter((_, i) => i % 4 === k)) add(res.moments, await p.page.evaluate((x) => window.moment(x), id)); add(res.states, await p.page.evaluate((x) => window.state(x), k)); await p.close(); }));
const p = await open(); res.distinct = await p.page.evaluate(() => window.distinct()); res.cost = await p.page.evaluate(() => window.cost()); await p.close();
fs.rmSync(old, { recursive: true }); fs.writeFileSync(path.join(ROOT, 'data/check-app-pictures.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1), ((performance.now() - t0) / 1000).toFixed(0), 's');
