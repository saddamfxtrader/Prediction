/* In the page: a real moment (those of ../../ten-engines/data/moments.json) as the app draws it, with one of the designs (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.trust.js'; import { drawPip as plain, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, baseAspect, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight } from '/src/ui/chartBoard.js'; import { DESIGNS } from './draw.js';
export let all = null;
export async function start() { all = await (await fetch('/mockups/ten-engines/data/moments.json')).json(); await document.fonts.load('800 24px Inter'); await document.fonts.ready; }
/** wide: the floating window as it opens; tall: made narrow; board: the page's chart on a phone 396 px wide. */
export function frameOf(size) { if (size === 'board') { const w = 396, dpr = 2.625, h = boardHeight(w, 700, dpr); return { width: Math.round(w * dpr), height: Math.round(h * dpr), base: Math.round(h * dpr), radius: 10 * dpr, view: { offset: 0 } }; } const f = pictureFrame(size === 'tall' ? baseAspect(9 / 16, 3) : 16 / 9, 3); return { ...f, radius: (CORNER_CSS * f.width) / (size === 'tall' ? 220 : 300), zoom: PIP_ZOOM }; }
export function paint(cv, state, id, size = 'wide', { app = false, z = 1 } = {}) {
  const M = all[state], model = size === 'board' ? { ...M.pip, ...M.board } : M.pip, f = frameOf(size); if (z !== 1) for (const k of ['width', 'height', 'base', 'radius']) f[k] *= z; cv.width = f.width; cv.height = f.height; globalThis.TRUST = id ? DESIGNS[id] : null;
  try { return (app ? plain : drawPip)(cv.getContext('2d'), model, f); } finally { globalThis.TRUST = null; }
}
/** The pixels a design changes, and that without one nothing does. */
export function check(id) { const cv = () => document.createElement('canvas'), out = []; for (const size of ['wide', 'tall', 'board']) for (const st of Object.keys(all)) { const a = cv(), b = cv(); paint(a, st, null, size, { app: true }); paint(b, st, id, size); const P = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, Q = b.getContext('2d').getImageData(0, 0, b.width, b.height).data; let n = 0; for (let i = 0; i < P.length; i += 4) if (P[i] !== Q[i] || P[i + 1] !== Q[i + 1] || P[i + 2] !== Q[i + 2]) n++; out.push({ id: id ?? 'app', size, st, changed: +((400 * n) / P.length).toFixed(2) }); } return out; }
