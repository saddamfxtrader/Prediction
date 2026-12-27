/* In the page: a real moment as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.em.js'; import { drawPip as plain } from '/src/ui/pipDraw.js'; import { frameOf } from '/mockups/footprint/lib/scene.js'; import { design, DESIGNS } from './draw.js'; export { DESIGNS };
let all = null; export const moment = (id) => all[id === 'off' ? 'up1' : id];
export async function start() { all = await (await fetch('/mockups/pattern-score/.data/moments.json')).json(); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
export function paint(cv, id, name, size = 'wide', { app = false, z = 1 } = {}) {
  const off = id === 'off', m = moment(id), base = m[size === 'board' ? 'board' : 'wide'], d = design(name, off ? null : m), model = off ? { ...base, live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, move: null, dip: null, five: null, foot: null, whale: null, absorb: null, touch: null, breaks: null, event: null, heat: null, odds: null, liquidity: null } : base, f = frameOf(size, z), seen = {};
  cv.width = f.width; cv.height = f.height; const em = { place: d?.place ? (q) => d.place(q) : undefined, front: (c, G) => { seen.G = G; d?.front?.(c, G); } }; return { L: (app ? plain : drawPip)(cv.getContext('2d'), app ? model : { ...model, em }, f), f, seen };
}
/** A part of the picture, big, w by h lines. at: top (the right end with the clock), r (the right end round the design's mark), last (round the running candle), foot (the strip's lower end). */
export function part(cv, id, name, size = 'wide', { at = 'top', w = 4.2, h = 1.9, z = 4 } = {}) {
  const big = document.createElement('canvas'), { f, seen } = paint(big, id, name, size, { z }), G = seen.G, u = G.line, W = Math.round(Math.min(w * u, f.width)), H = Math.round(h * u), end = G.area.y + G.area.h; cv.width = W; cv.height = H;
  const y = at === 'top' ? 0 : at === 'foot' ? Math.min(end + 0.35 * u - H, (G.markY ?? end) - 0.75 * H) : Math.min(end + 0.1 * u - H, Math.max(G.area.y - 0.1 * u, (G.markY ?? G.py(G.price)) - H / 2)); const left = at === 'foot' ? 0 : at === 'last' ? Math.round(Math.max(0, f.width - W)) : f.width - W; cv.getContext('2d').drawImage(big, left, Math.round(y), W, H, 0, 0, W, H);
}
