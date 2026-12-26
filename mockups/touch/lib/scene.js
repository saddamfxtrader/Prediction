/* In the page: a real moment as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.em.js'; import { drawPip as plain } from '/src/ui/pipDraw.js'; import { frameOf } from '/mockups/footprint/lib/scene.js'; import { design, DESIGNS } from './draw.js'; export { DESIGNS };
let all = null; export const moment = (id) => all[id === 'off' ? 'cap' : id];
export async function start() { all = await (await fetch('/mockups/touch/.data/moments.json')).json(); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
export function paint(cv, id, name, size = 'wide', { app = false, z = 1 } = {}) {
  const off = id === 'off', m = moment(id), base = m[size === 'board' ? 'board' : 'wide'], model = off ? { ...base, live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, move: null, dip: null, five: null, foot: null, absorb: null } : base, f = frameOf(size, z), seen = {}, d = design(name, off ? null : m.touch);
  cv.width = f.width; cv.height = f.height; const em = { ...d, front: (c, G) => { seen.G = G; d?.front?.(c, G); } }; return { L: (app ? plain : drawPip)(cv.getContext('2d'), app ? model : { ...model, em }, f), f, seen };
}
/** A part of the picture, big: the key level's label (or the right end of its line). */
export function part(cv, id, name, size = 'wide', { w = 5.9, h = 1.5, z = 3, end = false } = {}) {
  const big = document.createElement('canvas'), { f, seen } = paint(big, id, name, size, { z }), G = seen.G, u = G.line, W = Math.round(w * u), H = Math.round(h * u), T = G.tab, mid = (T.y0 + T.y1) / 2, x = end ? f.width - W : Math.max(0, T.x0 - 0.15 * u), y = Math.min(G.area.y + G.area.h + 0.1 * u - H, Math.max(G.area.y - 0.1 * u, mid - 0.42 * H));
  cv.width = W; cv.height = H; cv.getContext('2d').drawImage(big, Math.round(x), Math.round(y), W, H, 0, 0, W, H);
}
