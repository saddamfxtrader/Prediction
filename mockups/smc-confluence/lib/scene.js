/* In the page: a real moment as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.em.js'; import { drawPip as plain, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, baseAspect, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight } from '/src/ui/chartBoard.js';
import { design, DESIGNS } from './draw.js'; export { DESIGNS };
let all = null; export const moment = (id) => all[id === 'off' ? 'none' : id]; export const ids = () => Object.keys(all);
export async function start() { all = await (await fetch('/mockups/smc-confluence/.data/moments.json')).json(); await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready; }
/** wide: the floating window as it opens (1280 x 862); tall: made narrow (720 x 1377); a number: a window of that shape; board: the page's chart on a phone 396 px wide; desk: on a computer, 862 wide. more: rows a design adds; the window keeps its shape, so everything in it gets smaller. */
export function frameOf(size, z = 1, more = 0) {
  let f; const two = (a) => pictureFrame(a, 2), w0 = two(size === 'tall' ? 9 / 16 : Number.isFinite(size) ? size : 16 / 9);
  if (size === 'board' || size === 'desk') { const [w, room, dpr] = size === 'board' ? [396, 620, 2.625] : [862, 578, 2], h = boardHeight(w, room, dpr); f = { width: Math.round(w * dpr), height: Math.round(h * dpr), base: Math.round(h * dpr), radius: 10 * dpr, view: { offset: 0 } }; }
  else { const p = more ? pictureFrame(baseAspect(w0.width / w0.height, 2 + more), 2 + more) : w0; f = { ...p, radius: (CORNER_CSS * p.width) / (size === 'tall' ? 220 : 300), zoom: PIP_ZOOM }; }
  return z === 1 ? f : { ...f, width: f.width * z, height: f.height * z, base: f.base * z, radius: f.radius * z };
}
export function modelOf(id, size) {
  const m = moment(id), base = m[size === 'board' || size === 'desk' ? 'board' : 'wide']; if (id !== 'off') return base;
  return { ...base, live: false, status: 'offline', smcSignal: null, market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, move: null, dip: null, five: null, foot: null, whale: null, absorb: null, touch: null, breaks: null, event: null, heat: null, odds: null, liquidity: null, patternScore: null };
}
/** → { L: the layout, f: the frame, seen: { G: the chart's geometry, boxes: what the design put down } } */
export function paint(cv, id, name, size = 'wide', { app = false, z = 1, change = null, ghost = false } = {}) {
  let model = modelOf(id, size); if (change) model = change(model); const real = name === 'APP', d = real ? null : design(name, model.live === false ? null : moment(id).smc), f = frameOf(size, z, d?.lines ?? 0), seen = { boxes: [], lines: [] };
  cv.width = Math.round(f.width); cv.height = Math.round(f.height); const c = cv.getContext('2d'); if (!real) model = { ...model, smcSignal: undefined }; if (app) return { L: plain(c, model, f), f, seen };
  if (real) { const T = (globalThis.SMC_TEST = { ghost, seen }); try { return { L: plain(c, model, f), f, seen }; } finally { globalThis.SMC_TEST = null; } } // (the app's own src/ui/smcDraw.js; tools/server.mjs has it tell what it puts down)
  // (ghost: the design keeps its places but draws nothing, so that what it draws can be told from the words that moved for it)
  const sizes = (seen.sizes = new Set()), told = (fn) => (cc, str, x, y, size, color, o = {}) => { const w = seen.G ? seen.G.measure(cc, str, size) : 0; sizes.add(Math.round(100 * size * (o.maxW && w > o.maxW ? o.maxW / w : 1)) / 100); return fn(cc, str, x, y, size, color, o); };
  const ink = { box: (b) => seen.boxes.push(b), rule: (b) => seen.lines.push(b) }, em = { place: (cc, G) => { seen.G = G; return d?.place?.(cc, { ...G, ink }) ?? []; } }; for (const k of ['back', 'front', 'strip', 'rows']) if (d?.[k]) em[k] = (cc, G) => { if (!ghost) d[k](cc, { ...G, text: told(G.text), rimmed: G.rimmed && told(G.rimmed), ink }); };
  return { L: drawPip(c, { ...model, em, ...(d?.lines ? { lines: Array.from({ length: d.lines }, () => [{ text: ' ', color: '#000' }]) } : {}) }, f), f, seen };
}
/** A part of the picture, big: w by h lines round a place. at: [x, y] as parts of the picture (0 … 1) of the part's middle. */
export function part(cv, id, name, size = 'wide', { at = [0.5, 0.5], w = 6, h = 3, z = 3 } = {}) {
  const big = document.createElement('canvas'), { L, f, seen } = paint(big, id, name, size, { z }), u = L.line, W = Math.round(Math.min(w * u, f.width)), H = Math.round(Math.min(h * u, f.height)), x = Math.min(f.width - W, Math.max(0, at[0] * f.width - W / 2)), y = Math.min(f.height - H, Math.max(0, at[1] * f.height - H / 2));
  cv.width = W; cv.height = H; cv.getContext('2d').drawImage(big, Math.round(x), Math.round(y), W, H, 0, 0, W, H); return seen;
}
