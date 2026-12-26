/* In the page: a real moment as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.em.js'; import { drawPip as plain } from '/src/ui/pipDraw.js'; import { frameOf } from '/mockups/footprint/lib/scene.js'; import { design, DESIGNS } from './draw.js'; export { DESIGNS };
let all = null; export const moment = (id) => all[id === 'off' ? 'buy' : id];
export async function start() { all = await (await fetch('/mockups/whale-tracker/.data/moments.json')).json(); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
export function paint(cv, id, name, size = 'wide', { app = false, z = 1 } = {}) {
  const off = id === 'off', m = moment(id), base = m[size === 'board' ? 'board' : 'wide'], d = design(name, off ? null : m), model = off ? { ...base, live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, move: null, dip: null, five: null, foot: null, absorb: null, touch: null, breaks: null, event: null } : d?.moves ? { ...base, event: null } : base, f = frameOf(size, z), seen = {};
  const draw = (mod, dd) => { cv.width = f.width; cv.height = f.height; const em = { back: (c, G) => dd?.back?.(c, G), front: (c, G) => { seen.G = G; dd?.front?.(c, G); } }; return (app ? plain : drawPip)(cv.getContext('2d'), app ? mod : { ...mod, em }, f); };
  let L = draw(model, d); if (seen.G?.low) { seen.low = true; L = draw(base, d); } // (the event's plate beside the volatility instead)
  return { L, f, seen };
}
/** A part of the picture, big, w by h lines. at: r(ight) end of the chart round the price p; strip: the Footprint's column; foot: the strip's lower end. */
export function part(cv, id, name, size = 'wide', { at = 'r', p, w = 5.2, h = 2.2, z = 3 } = {}) {
  const big = document.createElement('canvas'), { f, seen } = paint(big, id, name, size, { z }), G = seen.G, u = G.line, W = Math.round(Math.min(w * u, f.width)), H = Math.round(Math.min(h * u, G.area.h + 0.2 * u)); cv.width = W; cv.height = H;
  const end = G.area.y + G.area.h, y = at === 'strip' ? G.area.y : at === 'foot' ? Math.min(end - H, G.area.y + 3.35 * u) : at === 'bottom' ? end - H : Math.min(end - H + 0.1 * u, Math.max(G.area.y - 0.1 * u, G.py(p ?? G.price) - H / 2)); cv.getContext('2d').drawImage(big, at === 'strip' || at === 'foot' ? 0 : f.width - W, Math.round(y), W, H, 0, 0, W, H);
}
