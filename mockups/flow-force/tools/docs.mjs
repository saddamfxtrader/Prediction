/*
 * The README's two pictures of the FLOW line: docs/pip-volume.png (the whole floating window, 1:1) and docs/pip-volume-states.png (the FLOW line and the RSI line under it, state after state). The app of
 * now (src/), real BTCUSDT candles of May 2026, spot and futures added up (tools/pictures-data.mjs first).   node tools/docs.mjs [folder]
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from './server.mjs';
const to = process.argv[2] ?? path.join(ROOT, '../../docs'), p = await page(`<!doctype html><body><script type="module">
import { MOMENTS } from '/mockups/flow-force/design/scene.js'; import * as now from '/mockups/flow-force/design/now.js'; await now.start();
const make = (name, shape) => { const [src, of = src] = name.split(': ').reverse().slice(0, 2).reverse(), [t, m, how] = MOMENTS[of], cv = document.createElement('canvas'), x = now.at(Date.parse(t), m, { src: src === 'spot' ? 'spot' : 'both', how }), { L } = now.draw(cv, x.model, 300, shape); return { cv, L, flow: x.model.flow }; };
window.states = (names) => { const all = names.map((n) => make(n, '16:9')), { L, cv } = all[0], y0 = Math.floor(L.rows[3].y) - 5, h = Math.ceil(L.rows[2].y + L.rows[2].h) + 5 - y0, out = document.createElement('canvas'), c = out.getContext('2d'); out.width = cv.width; out.height = all.length * (h + 5) - 5; c.fillStyle = '#2a2e38'; c.fillRect(0, 0, out.width, out.height); all.forEach((a, i) => c.drawImage(a.cv, 0, y0, cv.width, h, 0, i * (h + 5), cv.width, h)); return { url: out.toDataURL(), said: all.map((a, i) => names[i] + '  ' + JSON.stringify(a.flow)) }; };
window.one = (n) => make(n, '1:1').cv.toDataURL(); window.ready = true;</script>`);
const save = (url, f) => { const file = path.join(to, f); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', file); };
save(await p.page.evaluate(() => window.one('BUY entry')), 'pip-volume.png');
const { url, said } = await p.page.evaluate(() => window.states(['BUY waiting', 'BUY pullback', 'SELL absorbed', 'BUY developing', 'BUY entry', 'SELL quiet', 'SELL light', 'BUY running', 'SELL less', 'no side quiet', 'spot: BUY entry', 'BUY wait', 'BUY none']));
save(url, 'pip-volume-states.png'); console.log(said.join('\n')); await p.close();
