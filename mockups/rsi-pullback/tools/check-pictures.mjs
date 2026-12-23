/*
 * Three proofs about the designs, on every moment and shape: (1) nothing outside the RSI line's own box changes by one pixel (the FLOW line above included; the box = its height, its width and the outer half of a chip's edge, as today's);
 * (2) with no design the patched drawing is the app's own; (3) the smallest text of every design against the line's height. node check-pictures.mjs
 */
import { page } from './server.mjs';
const p = await page(`<!doctype html><script type="module">import * as s from '/mockups/rsi-pullback/design/scene.js'; await s.start(); window.s = s; window.ready = true;</script>`);
const out = await p.page.evaluate(async () => {
  const { pip, MOMENTS, modelAt } = window.s, res = { pictures: 0, changed: 0, inside: 0, small: {} }, cv = () => document.createElement('canvas'), proto = CanvasRenderingContext2D.prototype, fill = proto.fillText; let seen = null;
  proto.fillText = function (str, x, y) { if (seen) seen.push([str, x, y, parseFloat(/([\d.]+)px/.exec(this.font)[1])]); return fill.apply(this, arguments); };
  for (const shape of ['16:9', '1:1', '9:16']) for (const w of [300, 412]) for (const name of Object.keys(MOMENTS)) {
    const a = cv(); const b0 = pip(a, 'before', name, w, shape), A = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
    for (const d of ['before', 'A', 'B', 'C', 'D', 'E']) {
      const b = cv(); seen = []; const at = pip(b, d, name, w, shape), B = b.getContext('2d').getImageData(0, 0, b.width, b.height).data; const e = Math.ceil(0.03 * at.h) + 1; let out = 0, ins = 0;
      for (let i = 0; i < A.length; i += 4) if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) { const x = (i / 4) % b.width, y = Math.floor(i / 4 / b.width); if (y >= Math.floor(at.y) && y < Math.ceil(at.y + at.h) && x >= Math.floor(at.x) - e && x <= Math.ceil(at.x + at.w) + e) ins++; else out++; }
      res.pictures++; res.changed += out; if (d === 'before') res.inside += ins;
      for (const [str, x, y, px] of seen) if (y > at.y && y < at.y + at.h) { const q = px / at.h, k = `${d} ${shape}`; if (!(res.small[k]?.[0] <= q)) res.small[k] = [Math.round(1000 * q) / 1000, str, name, w, `${(px / at.f.width * w).toFixed(1)}css`]; }
      seen = null;
    }
  }
  // every moment shows what its name says
  const says = { waiting: 'WAITING', pullback: 'PULLBACK', developing: 'ENTRY', entry: 'ENTRY', running: 'RUNNING', weak: 'WEAK', cancelled: 'CANCELLED' };
  res.wrong = Object.keys(MOMENTS).filter((n) => { const p = modelAt(n).model.pull, [side, st] = n.split(' '); return side === 'none' ? p.state !== 'NONE' : p.state !== says[st] || p.dir !== (side === 'BUY' ? 1 : -1) || p.dev !== (st === 'developing'); }).map((n) => `${n}: ${JSON.stringify(modelAt(n).model.pull)}`);
  return res;
});
console.log(`${out.pictures} pictures: ${out.changed} pixels changed outside the RSI line; ${out.inside} pixels differ with no design`);
for (const [k, v] of Object.entries(out.small)) console.log(k, v.join(' | '));
console.log(out.wrong.length ? `WRONG MOMENTS: ${out.wrong.join('\n')}` : 'every moment shows the state it is named for');
await p.close(); if (out.changed || out.inside || out.wrong.length) process.exitCode = 1;
