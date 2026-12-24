/*
 * The app's own drawPip in Node on a canvas that only writes down where everything goes: { kind: 'candle' | 'word' | 'level' | 'mark' | 'text', … } boxes and pieces of lines.
 * pipDraw.js is the one the mockup pages get (tools/server.mjs app()), its imports pointed at the repository. Letter widths: the font's own (data/widths.json, from the browser).
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, REPO, DATA } from './market.mjs';
import { app } from '../tools/server.mjs';
const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/widths.json')));
const src = pathToFileURL(path.join(REPO, 'src')).href, file = path.join(DATA, `pipDraw-${process.pid}-${Math.floor(performance.now() * 1000) % 1e9}.mjs`);
fs.writeFileSync(file, app().replaceAll("from './", `from '${src}/ui/`).replaceAll("from '../", `from '${src}/`));
export const pip = await import(pathToFileURL(file).href); fs.unlinkSync(file);
const { COLORS, LEVEL_COLORS } = pip, CANDLE = new Set([COLORS.bull, COLORS.bear, COLORS.na]), rgb = (h) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255}`; }, VIOLET = [rgb(LEVEL_COLORS.line), rgb(LEVEL_COLORS.dim)];
export function recorder() {
  const out = []; let segs = [], rects = [], p0 = null, start = null;
  const size = () => parseFloat(/([\d.]+)px/.exec(c.font)[1]);
  const c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'middle', lineCap: 'butt', lineJoin: 'miter', out,
    measureText: (str) => ({ width: [...String(str)].reduce((w, x) => w + (W[x] ?? 0.65), 0) * size() }),
    fillText(str, x, y) { const s = size(), w = c.measureText(str).width, x0 = c.textAlign === 'right' ? x - w : c.textAlign === 'center' ? x - w / 2 : x; out.push({ kind: /CHoCH|BOS/.test(str) ? 'word' : 'text', str, x0, x1: x0 + w, y0: y - 0.37 * s, y1: y + 0.37 * s }); },
    beginPath() { segs = []; rects = []; p0 = start = null; }, moveTo(x, y) { p0 = start = [x, y]; }, lineTo(x, y) { if (p0) segs.push([...p0, x, y]); p0 = [x, y]; }, closePath() { if (p0 && start) segs.push([...p0, ...start]); p0 = start; },
    arc(x, y, r) { rects.push([x - r, y - r, 2 * r, 2 * r]); }, arcTo(x1, y1, x2, y2) { if (p0) segs.push([...p0, x2, y2]); p0 = [x2, y2]; }, rect(x, y, w, h) { rects.push([x, y, w, h]); },
    quadraticCurveTo(a, b, x, y) { c.lineTo(x, y); }, bezierCurveTo(a, b, d, e, x, y) { c.lineTo(x, y); }, ellipse(x, y, r, q) { rects.push([x - r, y - q, 2 * r, 2 * q]); },
    fillRect(x, y, w, h) { out.push({ kind: 'mark', x0: x, x1: x + w, y0: y, y1: y + h, color: c.fillStyle }); },
    fill() { const candle = CANDLE.has(c.fillStyle) && rects.length && !segs.length; for (const [x, y, w, h] of rects) out.push({ kind: candle ? 'candle' : 'mark', x0: x, x1: x + w, y0: y, y1: y + h }); if (segs.length) out.push(boxOf(segs)); },
    stroke() { const level = VIOLET.some((v) => String(c.strokeStyle).startsWith(v)); for (const [x0, y0, x1, y1] of segs) out.push({ kind: level ? 'level' : 'mark', line: true, x0: Math.min(x0, x1), x1: Math.max(x0, x1), ya: x0 <= x1 ? y0 : y1, yb: x0 <= x1 ? y1 : y0, w: c.lineWidth }); for (const [x, y, w, h] of rects) out.push({ kind: 'mark', x0: x, x1: x + w, y0: y, y1: y + h }); },
    createLinearGradient: () => ({ addColorStop() {} }) };
  for (const f of ['save', 'restore', 'clip', 'setTransform', 'clearRect', 'strokeText', 'setLineDash', 'strokeRect', 'translate', 'scale', 'rotate', 'drawImage']) c[f] = () => {};
  return c;
}
const boxOf = (segs) => { const xs = segs.flatMap((s) => [s[0], s[2]]), ys = segs.flatMap((s) => [s[1], s[3]]); return { kind: 'mark', x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
/** True when a thing drawn reaches into the box. */
export function hits(o, b) {
  if (!o.line) return Math.min(o.x1, b.x1) > Math.max(o.x0, b.x0) && Math.min(o.y1, b.y1) > Math.max(o.y0, b.y0);
  const a = Math.max(o.x0, b.x0), z = Math.min(o.x1, b.x1); if (!(z >= a)) return false;
  const k = o.x1 > o.x0 ? (o.yb - o.ya) / (o.x1 - o.x0) : 0, ya = o.ya + k * (a - o.x0), yb = o.x1 > o.x0 ? o.ya + k * (z - o.x0) : o.yb, m = o.w / 2;
  return Math.max(ya, yb) + m > b.y0 && Math.min(ya, yb) - m < b.y1;
}
