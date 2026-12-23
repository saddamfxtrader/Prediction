/*
 * Proofs about the designs, on every moment and shape → data/pictures-check.json   node tools/check-pictures.mjs
 *  1 nothing outside the FLOW line's own box changes by one pixel, the RSI line under it included (the box: its height, its width and the outer half of a chip's edge)
 *  2 with no design the patched drawing is the app's own (/was/, the code before this work)
 *  3 nothing is left on the canvas: the app's next picture on the same canvas is the one it draws after its own lines without FLOW
 *  4 no text smaller than 0.3 of the line; SPOT is always on the line; no colour of the other side on it
 *  5 every moment shows what its name says, and the two lines never speak of two different sides
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from './server.mjs';
const open = () => page(`<!doctype html><script type="module">import * as s from '/mockups/flow-force/design/scene.js'; import * as was from '/was/src/ui/pipDraw.js'; await s.start(); window.s = s; window.was = was; window.ready = true;</script>`), p = await open();
const run = ([shape, w]) => {
  const { pip, MOMENTS, modelAt } = window.s, res = { pictures: 0, outside: 0, rsi: 0, left: 0, original: 0, noSpot: 0, otherColour: 0, small: {} }, cv = () => document.createElement('canvas'), px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data, proto = CanvasRenderingContext2D.prototype, fill = proto.fillText; let seen = null;
  proto.fillText = function (str, x, y) { if (seen) seen.push([str, x, y, parseFloat(/([\d.]+)px/.exec(this.font)[1]), String(this.fillStyle)]); return fill.apply(this, arguments); };
  const diff = (A, B) => { let n = 0; for (let i = 0; i < A.length; i += 4) if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) n++; return n; };
  for (const name of Object.keys(MOMENTS)) {
    const a = cv(), at = pip(a, 'before', name, w, shape), A = px(a), f = at.f, o = { width: f.width, height: f.height, radius: f.radius, base: f.base }, z = cv(); z.width = f.width; z.height = f.height; window.was.drawPip(z.getContext('2d'), modelAt(name).model, o); res.original += diff(A, px(z));
    // what the app draws next, after a picture with no FLOW line at all: whatever is left then is not FLOW's
    const y0 = cv(); y0.width = f.width; y0.height = f.height; const { flow, ...rest } = modelAt(name).model; window.was.drawPip(y0.getContext('2d'), rest, o); window.was.drawPip(y0.getContext('2d'), modelAt(name).model, o); const NEXT = px(y0);
    for (const d of ['A', 'B', 'C', 'D', 'E']) {
      const b = cv(); seen = []; pip(b, d, name, w, shape); const words = seen; seen = null; const B = px(b), e = Math.ceil(0.03 * at.h) + 1, q = at.L.rows[2]; let red = 0, green = 0;
      for (let i = 0; i < A.length; i += 4) { const x = (i / 4) % b.width, y = Math.floor(i / 4 / b.width), inside = y >= Math.floor(at.y) && y < Math.ceil(at.y + at.h) && x >= Math.floor(at.x) - e && x <= Math.ceil(at.x + at.w) + e; if (inside) { if (B[i] > 150 && B[i + 1] < 110) red++; if (B[i + 1] > 150 && B[i] < 90) green++; } else if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) { res.outside++; if (y >= Math.floor(q.y) && y < Math.ceil(q.y + q.h)) res.rsi++; } }
      const dir = modelAt(name).model.rsi?.dir ?? 0; if ((dir >= 0 && red) || (dir <= 0 && green)) { res.otherColour++; (res.which ??= []).push(`${d} ${name} ${red} ${green}`); }
      const line = words.filter(([, , y]) => y > at.y && y < at.y + at.h); if (!line.some(([t]) => t.includes('SPOT'))) res.noSpot++;
      for (const [t, , , size] of line) { const r = size / at.h; if (!(res.small[d]?.[0] <= r)) res.small[d] = [Math.round(1000 * r) / 1000, t, name]; }
      window.was.drawPip(b.getContext('2d'), modelAt(name).model, o); res.left += diff(NEXT, px(b)); res.pictures++;
    }
  }
  proto.fillText = fill; return res;
};
const jobs = ['16:9', '1:1', '9:16'].flatMap((s) => [300, 412].map((w) => [s, w])), out = { pictures: 0, 'pixels changed outside the FLOW line': 0, 'of them in the RSI line': 0, 'pixels left for the next picture': 0, 'pixels off the app with no design': 0, 'pictures without SPOT': 0, "pictures with the other side's colour": 0, 'smallest text ÷ line height': {} };
const all = []; await Promise.all([0, 1, 2].map(async (q) => { const g = await open(); for (let i = q; i < jobs.length; i += 3) all[i] = await g.page.evaluate(run, jobs[i]); await g.close(); }));
for (const [i, j] of jobs.entries()) { const r = all[i]; out.pictures += r.pictures; out['pixels changed outside the FLOW line'] += r.outside; out['of them in the RSI line'] += r.rsi; out['pixels left for the next picture'] += r.left; out['pixels off the app with no design'] += r.original; out['pictures without SPOT'] += r.noSpot; out["pictures with the other side's colour"] += r.otherColour; if (r.which) console.log(j, r.which.slice(0, 4)); for (const [d, v] of Object.entries(r.small)) if (!(out['smallest text ÷ line height'][d]?.[0] <= v[0])) out['smallest text ÷ line height'][d] = [...v, j.join(' ')]; }
out.moments = await p.page.evaluate(() => { const { modelAt, MOMENTS } = window.s, SAYS = { waiting: 'push heavy', pullback: 'dip weak', strong: 'dip strong', developing: 'back strong', entry: 'back strong', lost: 'back strong', light: 'back light', quiet: 'back quiet', running: 'now on', less: 'now less', weak: 'now less', wait: 'wait null', none: 'none null', cancelled: 'market busy', asleep: 'dip asleep', absorbed: 'dip held' }, wrong = [];
  for (const n of Object.keys(MOMENTS)) { const { force: f, rsi: r } = modelAt(n).model, [side, st] = n.startsWith('no side') ? ['', n.slice(8)] : n.split(' '), want = side ? SAYS[st] : `market ${st}`; if (`${f.kind} ${f.word}` !== want || (f.dir && f.dir !== r.dir) || f.dev !== (st === 'developing') || (side && f.dir && f.dir !== (side === 'BUY' ? 1 : -1))) wrong.push(`${n}: ${f.kind} ${f.word} ${f.dir} ${r.dir}`); } return wrong.length ? wrong : 'every moment shows what its name says'; });
fs.writeFileSync(path.join(ROOT, 'data/pictures-check.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); await p.close();
if (out['pixels changed outside the FLOW line'] || out['pixels left for the next picture'] || out['pixels off the app with no design'] || out['pictures without SPOT'] || out["pictures with the other side's colour"] || typeof out.moments !== 'string' || Object.values(out['smallest text ÷ line height']).some(([v]) => v < 0.3)) process.exitCode = 1;
