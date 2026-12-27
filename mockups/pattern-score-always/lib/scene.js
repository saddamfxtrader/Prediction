/* In the page: a real moment as the app drew it with PS6 (commit b27322c; design null), or with the tile that stays (PS7 … PS10): the app's own pipDraw.js with lib/draw.js in the place of its patternScoreDraw.js. */
import { drawPip as plain } from '/at/b27322c/src/ui/pipDraw.js'; import { frameOf } from '/mockups/footprint/lib/scene.js'; import { setDesign } from './draw.js';
let all = null, drawn = null; export const moment = (id) => all[id === 'off' ? 'up1' : id];
export async function start() {
  const J = async (f) => (await fetch(f)).json(); all = { ...await J('/mockups/pattern-score/.data/moments.json'), ...await J('/mockups/pattern-score-always/.data/moments.json') };
  let js = await (await fetch('/at/b27322c/src/ui/pipDraw.js')).text(); const put = (a, b) => { if (js.split(a).length !== 2) throw new Error('pipDraw.js has changed: ' + a); js = js.replace(a, () => b); };
  put("from './patternScoreDraw.js'", "from '/mockups/pattern-score-always/lib/draw.js'"); put('scoreFuse > 0 ? patternPlace(c, {', 'PS && oddsAt ? patternPlace(c, { v: PS, fuse: scoreFuse,');
  put('  const plate = { area, right, line, words: topWords,', '  globalThis.SEEN = { area, right, line, oddsAt, poolAt, fireAt, scoreAt, tab, py, objs, all: taken };\n  const plate = { area, right, line, words: topWords,');
  js = js.replace(/from '\.\.\/|from '\.\/|from '\/mockups/g, (x) => `from '${location.origin}${x.endsWith('/mockups') ? '/mockups' : x.endsWith('../') ? '/at/b27322c/src/' : '/at/b27322c/src/ui/'}`); drawn = (await import(URL.createObjectURL(new Blob([js], { type: 'text/javascript' })))).drawPip;
  await document.fonts.load('800 24px system-ui'); for (const w of [400, 600, 700]) { await document.fonts.load(`${w} 15px NB`, 'ক'); await document.fonts.load(`${w} 15px IN`, 'a'); } await document.fonts.ready;
}
/** What Pattern Score says at the moment: what the app's feed gives now (only when it speaks), or, for the tile that stays, always. */
export function own(id, always) {
  const { said, at } = moment(id); if (always && id === 'wait') return { wait: true }; if (!always && (!said.speaks || id === 'wait')) return null;
  return { side: said.side, pct: Math.round(said.pct), speaks: said.speaks, strong: said.strong, parts: Object.fromEntries(Object.entries(said.parts).map(([k, x]) => [k, x.says])), t: Math.floor((Date.parse(at) - 1000) / 3e5) * 3e5 };
}
export function paint(cv, id, name, size = 'wide', { z = 1, wide = null, more = {} } = {}) {
  const off = id === 'off', base = moment(id)[size === 'board' ? 'board' : 'wide'], f = wide ?? frameOf(size, z), model = { ...base, ...(off ? { live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, midline: { buy: null, sell: null }, move: null, dip: null, five: null, foot: null, whale: null, absorb: null, touch: null, breaks: null, event: null, heat: null, odds: null, liquidity: null } : {}), patternScore: own(id, name !== null), ...more };
  cv.width = f.width; cv.height = f.height; if (name) setDesign(name); globalThis.SEEN = null; const L = (name === null ? plain : drawn)(cv.getContext('2d'), model, f); return { L, f, G: globalThis.SEEN };
}
/** The top right end with the clock, big: w by h lines. */
export function part(cv, id, name, { w = 7.2, h = 2.1, z = 4, size = 'wide' } = {}) { const big = document.createElement('canvas'), { L } = paint(big, id, name, size, { z }), u = L.line, W = Math.round(w * u), H = Math.round(h * u); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(big, big.width - W, 0, W, H, 0, 0, W, H); }
