/* In the page: a real moment as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.em.js'; import { drawPip as plain, CORNER_CSS, lineOf } from '/src/ui/pipDraw.js'; import { pictureFrame, baseAspect, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight } from '/src/ui/chartBoard.js'; import { DESIGNS as FIRST } from './draw.js'; import { RAILS } from './rail.js';
const DESIGNS = { ...FIRST, ...RAILS }; export { FIRST, RAILS, DESIGNS }; let all = null; export const moment = (id) => all[id === 'off' ? 'quiet' : id];
export async function start() { all = Object.fromEntries((await (await fetch('/mockups/expected-move/.data/moments.json')).json()).map((m) => [m.id, m])); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
/** wide: the floating window as it opens; tall: made narrow; board: the page's chart on a phone 396 px wide. more: one line more under the chart (the picture grows by it). */
export function frameOf(size, more = false, z = 1) { if (z !== 1) { const f = frameOf(size, more); return { ...f, width: f.width * z, height: f.height * z, base: f.base * z, radius: f.radius * z }; }
  if (size === 'board') { const w = 396, dpr = 2.625, h = boardHeight(w, 620, dpr), W = Math.round(w * dpr), H = Math.round(h * dpr); return { width: W, height: H + (more ? lineOf(W, H).line : 0), base: H, radius: 10 * dpr, view: { offset: 0 } }; }
  const n = more ? 3 : 2, f = pictureFrame(size === 'tall' ? baseAspect(9 / 16, n) : 16 / 9, n); return { ...f, radius: (CORNER_CSS * f.width) / (size === 'tall' ? 220 : 300), zoom: PIP_ZOOM };
}
export function paint(cv, id, design, size = 'wide', app = false, opt = undefined, z = 1) {
  const off = id === 'off', m = moment(id), base = m[size === 'board' ? 'board' : 'wide'], model = off ? { ...base, live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, dip: null, five: null } : base, f = frameOf(size, design === 'E', z);
  cv.width = f.width; cv.height = f.height; return { L: (app ? plain : drawPip)(cv.getContext('2d'), design ? { ...model, em: DESIGNS[design](off ? null : m.move, opt) } : model, f), f };
}
/** Only the right edge of the chart, big: w × h in lines. */
export function edge(cv, id, design, size = 'wide', { w = 2.1, h = 5.9, z = 3, opt } = {}) { const big = document.createElement('canvas'), { L, f } = paint(big, id, design, size, false, opt, z), W = Math.round(w * L.line), H = Math.round(Math.min(h * L.line, L.chart.h)); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(big, f.width - W, Math.round(L.chart.y), W, H, 0, 0, W, H); }
