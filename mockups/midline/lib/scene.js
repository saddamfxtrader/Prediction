/* In the page: a real moment as the app draws it (its own drawPip), with a design's two cards on its top line (design null: the app as it is). */
import { drawPip, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, baseAspect, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight } from '/src/ui/chartBoard.js';
import { drawCards, roomOf, DESIGNS } from '/mockups/midline/lib/cards.js';
export { DESIGNS }; export const NAMES = Object.keys(DESIGNS); let all = null;
export async function start() { all = Object.fromEntries((await (await fetch('/mockups/midline/.data/models.json')).json()).map((m) => [m.id, m])); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
/** wide, tall: the floating window's pictures as the phone makes them; board: the page's chart on a phone 396 px wide (canvas px 2.625 a CSS px). */
export function frameOf(size) {
  if (size === 'board') { const w = 396, dpr = 2.625, h = boardHeight(w, 620, dpr); return { width: Math.round(w * dpr), height: Math.round(h * dpr), base: Math.round(h * dpr), radius: 10 * dpr, view: { offset: 0 } }; }
  const f = pictureFrame(baseAspect(size === 'tall' ? 9 / 16 : 16 / 9, 2), 2); return { ...f, radius: (CORNER_CSS * f.width) / (size === 'tall' ? 220 : 300), zoom: PIP_ZOOM };
}
export const moment = (id) => all[id === 'off' ? 'now' : id];
/** id: a moment's, or 'off': not live. */
export function paint(cv, id, design, size = 'wide') {
  const m = moment(id), off = id === 'off', src = m.same ? all[m.same] : m, model = off ? { ...src.wide, live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, dip: null, five: null } : src[size === 'board' ? 'board' : 'wide'];
  const f = frameOf(size); cv.width = f.width; cv.height = f.height; const c = cv.getContext('2d'), L = drawPip(c, model, f); let b = null, at = null;
  if (design) { at = roomOf(c, L, model.status === 'live' ? 'LIVE' : 'OFFLINE'); b = drawCards(c, design, off ? null : m.count, at); } return { L, b, at, f };
}
/** Only the picture's top line; half: only its left part, up to the badge's end, so it is seen bigger. */
export function head(cv, id, design, size = 'wide', half = false) {
  const big = document.createElement('canvas'), r = paint(big, id, design, size), H = r.L.head, h = Math.ceil(H.y + H.h), pad = Math.round(0.12 * H.h), x0 = half ? Math.round(H.x - 0.3 * H.h) : 0, w = half ? Math.round(big.width * 0.62) - x0 : big.width;
  cv.width = w; cv.height = h + pad; const c = cv.getContext('2d'); c.fillStyle = '#05070b'; c.fillRect(0, 0, w, h + pad); c.drawImage(big, x0, 0, w, h, 0, 0, w, h); return r;
}
