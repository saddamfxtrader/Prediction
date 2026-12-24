/* In the page: a real moment as the app draws it (its own drawPip), with a design's rows in it. */
import { drawPip, CORNER_CSS, COLORS, TREND_COLORS } from '/src/ui/pipDraw.js';
import { pictureFrame } from '/src/ui/videoPip.js';
import { drawRows, ROWS_OF, C_HALF, B_HALF } from '/mockups/trendline-rows/lib/draw.js';
import { roomFor } from '/mockups/trendline-rows/lib/room.js';
export const SHAPES = { '16:9': 16 / 9, '1:1': 1, '9:16': 9 / 16 };
export let models = null;
export async function start() { models = await (await fetch('/data/models.json')).json(); await document.fonts.load('800 24px system-ui'); await document.fonts.ready; }
/** The rows' place, from what pipDraw knows as it draws. */
export const gridOf = (c, g) => { const s = 0.3 * g.line * g.k; return { x: g.area.x, right: g.right, y: g.area.y + 0.17 * g.line, pitch: 0.36 * g.line, s, colors: g.colors, width: (str) => g.measure(c, str, s), text: (str, x, y, color) => g.rimmed(c, str, x, y, s, color) }; };
export const frameOf = (shape, css) => { const f = pictureFrame(SHAPES[shape], 2); return { ...f, radius: (CORNER_CSS * f.width) / css }; };
/** Paints a model on a canvas; design null: the app as it is. room: the choice "make room" ('words': only the CHoCH / BOS words step aside). → { L, box (the rows' box), G } */
export function paint(cv, m, rows, design, { shape = '16:9', css = 300, room = false, width, height, radius, base, view } = {}) {
  const f = width ? { width, height, radius, base } : frameOf(shape, css); cv.width = f.width; cv.height = f.height;
  let box = null, G = null, geo = null; const c = cv.getContext('2d');
  globalThis.ROWS_ROOM = design && room ? roomFor(design, room === 'words' ? 'words' : 'all') : null;
  globalThis.ROWS_DRAW = (cc, g) => { geo = g; if (!design) return; G = gridOf(cc, g); box = drawRows(cc, design, rows, G); };
  const L = drawPip(c, m, { ...f, view }); globalThis.ROWS_ROOM = globalThis.ROWS_DRAW = null; return { L, box, G, geo, f };
}
/** A part of the picture: from `top` lines above the chart (null: from the picture's top edge) to `lines` lines into it, `share` of its width. */
export function crop(cv, m, rows, design, { lines = 4.6, share = 0.62, top = null, ...o } = {}) {
  const big = document.createElement('canvas'), r = paint(big, m, rows, design, o), w = Math.round(share * big.width), y = top == null ? 0 : Math.round(r.L.chart.y - top * r.L.line), h = Math.round(r.L.chart.y + lines * r.L.line) - y;
  cv.width = w; cv.height = h; cv.getContext('2d').drawImage(big, 0, y, w, h, 0, 0, w, h); return r;
}
export { drawRows, COLORS, TREND_COLORS };
