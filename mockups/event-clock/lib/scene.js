/* In the page: a real moment as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.em.js'; import { drawPip as plain } from '/src/ui/pipDraw.js'; import { frameOf } from '/mockups/footprint/lib/scene.js'; import { design, DESIGNS } from './draw.js'; export { DESIGNS };
let all = null; export const moment = (id) => all[id === 'off' ? 'cpi' : id];
export async function start() { all = await (await fetch('/mockups/event-clock/.data/moments.json')).json(); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
export function paint(cv, id, name, size = 'wide', { app = false, z = 1, ev } = {}) {
  const off = id === 'off', m = moment(id), base = m[size === 'board' ? 'board' : 'wide'], model = off ? { ...base, live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, move: null, dip: null, five: null, foot: null, absorb: null, touch: null, breaks: null } : base, f = frameOf(size, z), seen = {}, d = design(name, off ? null : ev === undefined ? m.ev : ev);
  cv.width = f.width; cv.height = f.height; const em = { front: (c, G) => { seen.G = G; d?.(c, G); } }; return { L: (app ? plain : drawPip)(cv.getContext('2d'), app ? model : { ...model, em }, f), f, seen };
}
/** A part of the picture, big. at: t(op), m(iddle: the Expected Move) or b(ottom of the chart) and l(eft), c(entre) or r(ight), strip: under the Footprint, or margin: where E3 stands; w, h: in lines, dy: lower by so many. */
export function part(cv, id, name, size = 'wide', { at = 'strip', w = 6.4, h = 2.1, z = 3, ev, dy = 0 } = {}) {
  const big = document.createElement('canvas'), { f, seen } = paint(big, id, name, size, { z, ev }), G = seen.G, u = G.line, W = Math.round(Math.min(w * u, f.width)), H = Math.round(h * u); cv.width = W; cv.height = H;
  const strip = at === 'strip'; if (strip) at = 'xl'; if (at === 'margin') { at = G.low ? 'br' : 'tr'; dy = G.low ? 0 : 0.9; } const x = at[1] === 'l' ? 0 : at[1] === 'c' ? (f.width - W) / 2 : f.width - W, y = strip ? Math.min(G.area.y + G.area.h - H, G.area.y + 3.6 * u) : at[0] === 't' ? 0 : at[0] === 'm' ? Math.min(f.height - H, Math.max(0, (G.move ? G.py(G.move.p) : G.area.y + G.area.h / 2) - H / 2)) : G.area.y + G.area.h - H; cv.getContext('2d').drawImage(big, Math.round(x), Math.round(y + dy * u), W, H, 0, 0, W, H);
}
