/* In the page: a real moment as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.ch.js'; import { drawPip as plain, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pipFrame, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight, boardBase } from '/src/ui/chartBoard.js'; import { design } from './draw.js';
let M = null, K = null; export const moment = (id) => M[id]; export const lanes = (id) => K[id];
export async function start() { [M, K] = await Promise.all(['moments', 'lanes'].map(async (n) => (await fetch(`/mockups/stretch-channels/data/${n}.json`)).json())); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 16px HS`, 'ক'); await document.fonts.load(`${w} 16px HS`, 'a'); } await document.fonts.ready; }
/** pip: the floating window (2:3, 912 × 1368); board: the page's chart on a phone 412 px wide. */
export function frameOf(size, z = 1) { const f = frame(size); return z === 1 ? f : { ...f, width: f.width * z, height: f.height * z, base: f.base * z, radius: f.radius * z }; }
function frame(size) { if (size === 'board') { const w = 396, dpr = 2.625, h = boardHeight(w, 620, dpr), W = Math.round(w * dpr), H = Math.round(h * dpr); return { width: W, height: H, base: boardBase(W, H), radius: 10 * dpr, view: { offset: 0 } }; } const g = pipFrame(); return { ...g, radius: (CORNER_CSS * g.width) / 300, zoom: PIP_ZOOM }; }
/** name: a design's letter, null: none; app: by the app's own file. → what was drawn: { L, f, G, d, said: every text on the picture } */
export function paint(cv, id, name, size = 'pip', { app = false, opt = {}, live = true, z = 1 } = {}) {
  const m = moment(id)[size], model = live ? m : { ...m, live: false, status: 'offline' }, f = frameOf(size, z), c = cv.getContext('2d'), said = []; let seen = null; cv.width = f.width; cv.height = f.height;
  const own = c.fillText; c.fillText = function (s, ...a) { said.push([String(s), c.font, ...a]); return own.call(c, s, ...a); }; let d = null;
  try { if (app) return { L: plain(c, model, f), f, said }; d = name ? design(name, lanes(id), { size, live, ...opt }) : null; const ch = { ...d, front: (k, G) => { seen = G; d?.front?.(k, G); } }, L = drawPip(c, { ...model, ch }, f); return { L, f, d, said, G: seen }; } finally { c.fillText = own; }
}
/** A part of the picture, big. R's lanes k0 … k1 from `a` to `b` candles ago (b 0: the running one; −0.x: a little more at the right); up: so many lines of the chart above them too. */
export function part(cv, id, name, { size = 'pip', k0 = 0, k1 = 3, a = 12, b = 0, z = 4, up = 0, down = 0, names = false, opt = {} } = {}) {
  const big = document.createElement('canvas'), { G, d } = paint(big, id, name, size, { z, opt }), B = d.boxes(G), n = G.objs.length - 1, x0 = names ? 0 : Math.max(G.area.x, G.midOf(n - a) - G.slot / 2), x1 = Math.min(big.width, G.midOf(n - b) + G.slot / 2 + 0.02 * G.line), y0 = B.lanes[k0].y0 - (up + 0.04) * G.line, y1 = B.lanes[k1].y1 + (down + 0.04) * G.line;
  cv.width = Math.round(x1 - x0); cv.height = Math.round(y1 - y0); cv.getContext('2d').drawImage(big, x0, y0, x1 - x0, y1 - y0, 0, 0, cv.width, cv.height);
}
