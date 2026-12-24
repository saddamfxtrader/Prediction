/*
 * The README's two pictures of the RSI line: docs/pip-rsi.png (the whole floating window, 1:1) and docs/pip-rsi-states.png (the RSI line, state after
 * state). The app of now (src/), real BTCUSDT candles of May 2026 (.work/pictures.json: node pictures-data.mjs).   node docs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from './server.mjs';
const p = await page(`<!doctype html><body><script type="module">
import { MOMENTS as FIRST } from '/mockups/rsi-pullback/design/scene.js'; import { makeSim } from '/now/mockups/trendlines/lib/sim.js'; import { modelsAt, frameOf } from '/now/mockups/doubles/lib/pictures.js';
import { drawPip, chartOf } from '/now/src/ui/pipDraw.js'; import { rsiHistory } from '/now/src/analyzers/rsi.js'; import { RsiFeed } from '/now/src/data/rsiFeed.js';
const MOMENTS = { ...FIRST, 'SELL pullback': ['2026-05-11T07:20Z', 1], 'BUY setup': ['2026-05-03T14:35Z', 1], 'SELL setup of before': ['2026-05-04T01:10Z', 1], 'BUY setup developing': ['2026-05-04T17:00Z', 4] }; // (with the setups, which came after that mockup)
const sim = makeSim(await (await fetch('/mockups/rsi-pullback/.work/pictures.json')).json()), bare = (x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c });
window.draw = (name, shape) => { const [at, m] = MOMENTS[name] ?? MOMENTS['none differ'], T = Date.parse(at), B = modelsAt(sim, T, m), x = sim.candle(T), f = frameOf(shape, 300), cv = document.createElement('canvas'); cv.width = f.width; cv.height = f.height;
  const rsi = name === 'no data' ? null : new RsiFeed({ structures: { state: { M15: { candles: sim.finished('M15', T).map(bare) } } } }).value({ now: T + m * 60_000, m5: { history: rsiHistory(sim.finished('M5', T).map(bare), 300_000), running: bare(B.running) } });
  const L = drawPip(cv.getContext('2d'), { ...B.after, chart: chartOf(x.recent, B.running, 'M5', x.ranges, B.after.chart.left, x.smc), adx: sim.adxAt(T, B.running), rsi }, { width: f.width, height: f.height, radius: f.radius, base: f.base }); return { cv, L, rsi }; };
window.states = (names) => { const all = names.map((n) => window.draw(n, '16:9')), { L, cv } = all[0], y0 = Math.floor(L.rows[2].y) - 2, h = Math.ceil(L.rows[2].y + L.rows[2].h) + 2 - y0, out = document.createElement('canvas'), c = out.getContext('2d'); out.width = cv.width; out.height = all.length * (h + 4) - 4; c.fillStyle = '#2a2e38'; c.fillRect(0, 0, out.width, out.height); all.forEach((a, i) => c.drawImage(a.cv, 0, y0, cv.width, h, 0, i * (h + 4), cv.width, h)); return { url: out.toDataURL(), said: all.map((a) => JSON.stringify(a.rsi)) }; };
window.one = (n) => window.draw(n, '1:1').cv.toDataURL(); window.ready = true;</script>`);
const save = (url, f) => { const file = path.join(ROOT, '../../docs', f); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', file); };
save(await p.page.evaluate(() => window.one('BUY entry')), 'pip-rsi.png');
const { url, said } = await p.page.evaluate(() => window.states(['BUY waiting', 'BUY pullback', 'SELL pullback', 'BUY setup developing', 'BUY setup', 'SELL setup of before', 'BUY developing', 'SELL entry', 'SELL running', 'BUY weak', 'BUY cancelled', 'none differ', 'no data']));
save(url, 'pip-rsi-states.png'); console.log(said.join('\n')); await p.close();
