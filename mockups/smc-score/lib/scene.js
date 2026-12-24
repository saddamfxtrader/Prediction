/* In the page: a real moment as the app draws it (its own drawPip), with a design's percents in it (design null: the app as it is). */
import { drawPip, CORNER_CSS, engineExtra } from '/src/ui/pipDraw.js';
import { drawLine, ownRow, DESIGNS } from '/mockups/smc-score/lib/cards.js';
export { DESIGNS };
export let moments = null;
export async function start() { moments = Object.fromEntries((await (await fetch('/mockups/smc-score/data/moments.json')).json()).map((m) => [m.id, m])); await document.fonts.load('800 24px system-ui'); await document.fonts.load('600 15px NB', 'ক'); await document.fonts.ready; }
/** The pictures: the two sizes of the instruction, with the RSI and FLOW lines in them; css: the window's width on the phone. grow: the picture made taller for a row of its own, as the app does for its lines. */
export function frameOf(size, css, design = null, grow = false) {
  const [width, h] = size === 'tall' ? [720, 1280] : [1280, 862], base = size === 'tall' ? 1280 - engineExtra(720, 1183, 2) : 720;
  const more = grow && design && ownRow(design, { width, height: h }) ? Math.round(0.76 * Math.round(Math.min(base * 0.11, width * 0.075))) : 0;
  return { width, height: h + more, base, radius: (CORNER_CSS * width) / css };
}
export function paint(cv, m, design, { size = 'wide', css = 300, grow = false, live = true } = {}) {
  const f = frameOf(size, css, design, grow); cv.width = f.width; cv.height = f.height; let took = null;
  globalThis.SMC_SCORE = design ? { own: (p) => ownRow(design, p), draw: (c, score, rows, r, own, line, kit) => { took = drawLine(c, design, score, rows, r, own, line, kit); } } : null;
  const L = drawPip(cv.getContext('2d'), { ...m.model, live, score: m.score }, f); globalThis.SMC_SCORE = null; return { L, took, f };
}
/** Only the bottom of the picture: `lines` of its lines. */
export function foot(cv, m, design, { lines = 2.3, ...o } = {}) {
  const big = document.createElement('canvas'), r = paint(big, m, design, o), h = Math.round(lines * r.L.line); cv.width = big.width; cv.height = h; cv.getContext('2d').drawImage(big, 0, big.height - h, big.width, h, 0, 0, big.width, h); return r;
}
