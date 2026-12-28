/* In the page: a real moment as the app draws it, with one of the designs' card (null: the app as it is). */
import { drawPip } from '/src/ui/pipDraw.card.js'; import { drawPip as plain, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, baseAspect, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight } from '/src/ui/chartBoard.js'; import { DESIGNS } from './cards.js'; import { SAMPLES, old } from './sample.js';
let all = null; export async function start() { all = await (await fetch('/mockups/pattern-engine/data/moments.json')).json(); await document.fonts.load('800 24px Inter'); for (const w of [400, 600, 700]) await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.ready; }
/** wide: the floating window as it opens; tall: made narrow; board: the page's chart on a phone 412 px wide. lines: the engine lines the floating picture is made taller for (2: RSI and FLOW, as today; 3: the card too). */
export function frameOf(size, lines = 2) {
  if (size === 'board') { const w = 396, dpr = 2.625, h = boardHeight(w, 700, dpr); return { width: Math.round(w * dpr), height: Math.round(h * dpr), base: Math.round(h * dpr), radius: 10 * dpr, view: { offset: 0 } }; }
  const f = pictureFrame(size === 'tall' ? baseAspect(9 / 16, lines) : 16 / 9, lines); return { ...f, radius: (CORNER_CSS * f.width) / (size === 'tall' ? 220 : 300), zoom: PIP_ZOOM };
}
/** state: bull, bear, clash, calm, old (the bullish one, not live any more) or wait. */
export function paint(cv, state, id, size = 'wide', { lines = id ? 3 : 2, z = 1 } = {}) {
  const at = state === 'old' || state === 'wait' ? 'bull' : state, M = all[at], base = size === 'board' ? { ...M.pip, ...M.board } : M.pip, off = state === 'old', first = state === 'wait';
  const model = { ...base, ...(off ? { live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, move: null, dip: null, five: null, foot: null, whale: null, absorb: null, touch: null, breaks: null, event: null, heat: null, odds: null, liquidity: null, smcSignal: null } : {}), ...(id ? { patternScore: null } : {}) };
  const f = frameOf(size, lines), D = id && DESIGNS[id], m = off ? old(SAMPLES.bull) : SAMPLES[first ? 'wait' : state]; if (z !== 1) for (const k of ['width', 'height', 'base', 'radius']) f[k] *= z; cv.width = f.width; cv.height = f.height;
  globalThis.PSC = D ? { h: D.h, at: D.at, draw: (c, r, u, kit) => D.draw(c, r, u, kit, m) } : null; const L = (D ? drawPip : plain)(cv.getContext('2d'), model, f); globalThis.PSC = null; return { L, f };
}
/** Only the card, z times as big. */
export function card(cv, state, id, size = 'wide', { pad = id === 'B' ? 0.02 : -0.03, z = 2 } = {}) { const big = document.createElement('canvas'), { L } = paint(big, state, id, size, { z }), u = L.line, r = L.card, y = Math.round(r.y - pad * u), h = Math.round(r.h + 2 * pad * u); cv.width = big.width; cv.height = h; cv.getContext('2d').drawImage(big, 0, y, big.width, h, 0, 0, big.width, h); }
