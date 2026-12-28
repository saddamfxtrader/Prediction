/* node mockups/divergence-rows/tools/docs.mjs : docs/pip-divergence.png, the README's picture: the app's own drawing at real moments (tools/moments.mjs): the whole window with all three rows told, and close up: M15's not sure yet, M1's and M5's not sure yet, none. */
import fs from 'node:fs'; import { page } from './server.mjs';
const { pg, close } = await page(`<!doctype html><meta charset="utf-8"><body style="margin:0"><script type="module">
import * as S from '/mockups/divergence-rows/lib/scene.js'; import { drawPip } from '/src/ui/pipDraw.js'; await S.start();
const draw = (m, z) => { const M = S.moment(m), f = S.frameOf(z), cv = Object.assign(document.createElement('canvas'), { width: Math.round(f.width), height: Math.round(f.height) }); drawPip(cv.getContext('2d'), { ...M.wide, divRows: M.div }, f); return cv; };
const wide = draw('all', 'wide'), H = wide.height, W = wide.width, w = 620, h = Math.floor((H - 2 * 20) / 3), cv = Object.assign(document.createElement('canvas'), { width: W + w + 60, height: H + 40 }), c = cv.getContext('2d'); c.fillStyle = '#0f141c'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(wide, 20, 20);
['half', 'may', 'none'].forEach((m, i) => { const y = 20 + i * (h + 20); c.drawImage(draw(m, 'wide'), 0, 68, w, h, W + 40, y, w, h); c.strokeStyle = '#263042'; c.strokeRect(W + 39.5, y - 0.5, w + 1, h + 1); });
window.png = cv.toDataURL(); window.ready = true</script>`);
fs.writeFileSync(new URL('../../../docs/pip-divergence.png', import.meta.url), Buffer.from((await pg.evaluate(() => window.png)).split(',')[1], 'base64')); await close();
