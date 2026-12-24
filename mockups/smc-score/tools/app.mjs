/* The app as it is now against the app before the score (223fde2), pixel for pixel: node mockups/smc-score/tools/app.mjs
 *  1. a model without the score: the picture is what it was;  2. with it: not one pixel above the E / I line differs, at both shapes (the chart and the engines' lines
 *  keep their size, the picture too);  3. zoomed out as the floating window is: every drawing call under the chart is the same one. */
import { page } from './server.mjs';
const p = await page(`<!doctype html><meta charset="utf-8"><script type="module">import { start, moments, frameOf } from '/mockups/smc-score/lib/scene.js'; import { drawPip as was } from '/was/pipDraw.js'; import { drawPip as now } from '/now/pipDraw.js'; import { PIP_ZOOM } from '/src/ui/videoPip.js'; await start();
const el = (f) => Object.assign(document.createElement('canvas'), { width: f.width, height: f.height }), px = (cv, to) => cv.getContext('2d').getImageData(0, 0, cv.width, to).data, differ = (a, b) => a.some((v, i) => v !== b[i]);
// the drawing calls and what they are drawn with (but the line ends the chart leaves behind: they depend on what is on it, as ever)
const log = (ctx) => { const l = []; return [new Proxy(ctx, { get(t, k) { const v = t[k]; return typeof v !== 'function' ? v : (...a) => { l.push([k, ...a.map(String), t.fillStyle, t.strokeStyle, t.lineWidth, t.font, t.textAlign, t.globalAlpha, t.getLineDash().join('/')].join(' ')); return v.apply(t, a); }; }, set(t, k, v) { t[k] = v; return true; } }), l]; };
const out = { 'without the score, the picture before': [0, 0], 'with it, all above the E / I line': [0, 0], 'zoomed out, the calls under the chart': [0, 0] }, add = (k, bad) => { out[k][0]++; if (bad) out[k][1]++; };
for (const m of Object.values(moments)) for (const size of ['wide', 'tall']) for (const css of [200, 260, 300]) for (const live of [true, false]) { const f = frameOf(size, css), M = { ...m.model, live }, a = el(f), b = el(f), c = el(f); delete M.score;
  const L = was(a.getContext('2d'), M, f), y = Math.floor(L.smc.y) - 1; now(b.getContext('2d'), M, f); now(c.getContext('2d'), { ...M, score: m.score }, f); const [k1, w1, n1] = Object.keys(out); add(k1, differ(px(a, f.height), px(b, f.height))); add(w1, differ(px(a, y), px(c, y)));
  const [p1, l1] = log(el(f).getContext('2d')), [p2, l2] = log(el(f).getContext('2d')), S = { ...M, score: m.score }; now(p1, S, f); now(p2, S, { ...f, zoom: PIP_ZOOM });
  // the E / I line and the rows are drawn after the chart: from the first box on the E / I line to the end
  const from = (l) => l.slice(l.findIndex((s) => s.startsWith('moveTo') && Number(s.split(' ')[2]) > L.smc.y)); add(n1, from(l1).length < 300 || from(l1).join('|') !== from(l2).join('|')); }
window.out = out; window.ready = true;</script>`), out = await p.page.evaluate(() => window.out); await p.close();
for (const [k, [n, bad]] of Object.entries(out)) { console.log(`${k}: ${n} pictures, ${bad} different`); if (bad) process.exitCode = 1; }
