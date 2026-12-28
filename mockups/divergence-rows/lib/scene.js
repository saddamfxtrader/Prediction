/* In the page: a real moment as the app draws it, with one of the designs of the two new rows (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.dv.js'; import { drawPip as plain, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight } from '/src/ui/chartBoard.js'; import { DESIGNS } from './draw.js'; export { DESIGNS };
let all = null; export const ids = () => Object.keys(all), moment = (id) => all[id];
/** Every state there is, for the sheets' tables: put in place of a moment's own two rows. */
export const STATES = { off: { M1: null, M5: null }, blank: { M1: {}, M5: {} } };
export async function start() { all = await (await fetch('/mockups/divergence-rows/.data/moments.json')).json(); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
/** wide: the floating window as it opens; tall: made narrow; board: the page's chart on a phone 396 px wide; desk: on a computer. */
export function frameOf(size, z = 1) {
  let f; if (size === 'board' || size === 'desk') { const [w, room, dpr] = size === 'board' ? [396, 620, 2.625] : [862, 578, 2], h = boardHeight(w, room, dpr); f = { width: Math.round(w * dpr), height: Math.round(h * dpr), base: Math.round(h * dpr), radius: 10 * dpr, view: { offset: 0 } }; }
  else { const p = pictureFrame(size === 'tall' ? 9 / 16 : 16 / 9, 2); f = { ...p, radius: (CORNER_CSS * p.width) / (size === 'tall' ? 220 : 300), zoom: PIP_ZOOM }; }
  return z === 1 ? f : { ...f, width: f.width * z, height: f.height * z, base: f.base * z, radius: f.radius * z };
}
/** → what was seen: the chart's area, line, the level's label, every place taken, and rows: what the design put down (boxes). div: other rows than the moment's. */
export function paint(cv, id, name, size = 'wide', { app = false, z = 1, div = null } = {}) {
  const m = all[id], f = frameOf(size, z), model = m[size === 'board' || size === 'desk' ? 'board' : 'wide'], seen = (globalThis.DV_SEEN = { rows: [] }); cv.width = Math.round(f.width); cv.height = Math.round(f.height); const c = cv.getContext('2d');
  if (app) { plain(c, model, f); return seen; } const draw = name && DESIGNS[name], told = (G, fn) => (cc, str, x, y, s, color, o) => { const w = G.measure(cc, str, s); seen.rows.push({ str, x0: x, x1: x + w, y0: y - 0.37 * s, y1: y + 0.37 * s, s }); return fn(cc, str, x, y, s, color, o); };
  seen.L = drawPip(c, { ...model, dv: draw ? (cc, G) => (seen.at = draw(cc, div ?? m.div, { ...G, text: told(G, G.text), plain: told(G, G.plain) })) : null }, f); seen.f = f; globalThis.DV_SEEN = null; return seen;
}
/** The chart's top left, big: from the volatility's row to under the new rows. w by h in lines. */
export function part(cv, id, name, size = 'wide', { w = 7.2, h = 3.1, z = 3, div = null } = {}) {
  const big = document.createElement('canvas'), S = paint(big, id, name, size, { z, div }), u = S.line, x = Math.max(0, S.area.x - 0.35 * u), y = Math.max(0, S.area.y - 0.2 * u); cv.width = Math.round(w * u); cv.height = Math.round(h * u); cv.getContext('2d').drawImage(big, x, y, w * u, h * u, 0, 0, cv.width, cv.height); return S;
}
