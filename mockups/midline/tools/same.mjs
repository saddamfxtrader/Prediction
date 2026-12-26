/* node mockups/midline/tools/same.mjs : the app's own cards (src/ui/midlineDraw.js) against mockup E, pixel by pixel, at every size and state. */
import { page } from './server.mjs';
const { pg, close } = await page(`<!doctype html><script type="module">import * as S from '/mockups/midline/lib/scene.js'; import { drawPip } from '/src/ui/pipDraw.js'; await S.start();
window.go = () => { const rows = []; for (const size of ['wide', 'tall', 'board']) for (const id of ['buy', 'sell', 'equal', 'now', 'part', 'off']) {
  const a = document.createElement('canvas'), b = document.createElement('canvas'); S.paint(a, id, 'E', size); const m = S.moment(id), src = m.same ? S.moment(m.same) : m, f = S.frameOf(size), off = id === 'off'; b.width = f.width; b.height = f.height;
  const base = off ? { ...src.wide, live: false, status: 'offline', market: { bull: null, bear: null, neutral: null, lit: null }, dip: null, five: null } : src[size === 'board' ? 'board' : 'wide'];
  drawPip(b.getContext('2d'), { ...base, midline: off ? { buy: null, sell: null } : m.count }, f);
  const A = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, B = b.getContext('2d').getImageData(0, 0, a.width, a.height).data; let n = 0, most = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d > 8) n++; if (d > most) most = d; } rows.push({ size, id, over8: n, most }); } return rows; }; window.ready = true;</script>`);
const rows = await pg.evaluate(() => window.go()); await close(); console.table(rows); process.exit(rows.some((r) => r.over8) ? 1 : 0);
