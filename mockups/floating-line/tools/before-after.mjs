/*
 * Before / after sheet of the floating line (the volatility at the right, the key level's reading at
 * the left): the very same real moments drawn by src/ui/pipDraw.js as it was at a git commit (default:
 * where this branch left origin/main) and as it is in the working tree, in Chromium, at the 16:9 window
 * with the RSI and volume lines (the phone's usual picture). Picks moments with a key level whose newest
 * candles are at the chart's low, where the line now floats over them. Also checks that every picture
 * keeps its size. Writes mockups/floating-line/png/00-before-after.png (the whole pictures, half size) and
 * 01-closeup.png (the bottom of the chart at full size, before over after).
 *   node mockups/floating-line/tools/before-after.mjs [commit] [moments=3]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { start } from '../../tools/serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const ref = process.argv[2] ?? git('merge-base', 'HEAD', 'origin/main');
const count = Number(process.argv[3] ?? 3);
const old = git('show', `${ref}:src/ui/pipDraw.js`);
// the old file beside the mockup, its imports pointed at src/
const dir = path.join(root, 'mockups/floating-line/.before');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'pipDraw.before.js'), old.replace(/from '\.\.\//g, "from '../../../src/").replace(/from '\.\//g, "from '../../../src/ui/"));
fs.writeFileSync(path.join(dir, 'blank.html'), '<!doctype html><meta charset="utf-8"><title>floating line</title>');

const { browser, url, close } = await start();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}/mockups/floating-line/.before/blank.html`);
  const out = await page.evaluate(async (count) => {
    const { drawPip: before } = await import('/mockups/floating-line/.before/pipDraw.before.js');
    const { drawPip: now } = await import('/src/ui/pipDraw.js');
    const { makeSim } = await import('/mockups/trendlines/lib/sim.js');
    const { modelsAt, frameOf } = await import('/mockups/patterns/lib/pictures.js');
    const data = await (await fetch('/mockups/doubles/data/candles.json')).json();
    const sim = makeSim(data);
    const m5 = sim.C.M5, first = m5.findIndex((b) => b.t >= data.replayFrom);
    const frame = frameOf('16:9');
    const draw = (fn, model) => {
      const cv = document.createElement('canvas');
      cv.width = frame.width; cv.height = frame.height;
      cv.L = fn(cv.getContext('2d'), model, { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base });
      return cv;
    };
    // moments with a key level whose running candle is the low of the candles shown (about the newest 33 at 16:9)
    const picks = [];
    const gap = Math.floor((m5.length - 2 - first) / count);
    for (let k = 0; k < count; k++) {
      for (let i = first + k * gap; i < Math.min(m5.length - 1, first + (k + 1) * gap); i++) {
        const ms = modelsAt(sim, m5[i].t, 4);
        const cs = ms.after.chart?.candles ?? [];
        if (!ms.after.level || cs.length < 33) continue;
        const shown = cs.slice(-33), low = Math.min(...shown.map((b) => b.l));
        if (shown.at(-1).l !== low) continue;
        picks.push({ T: m5[i].t, model: ms.after });
        break;
      }
    }
    const sizes = [];
    const pics = picks.map(({ T, model }) => {
      const a = draw(before, model), b = draw(now, model);
      sizes.push([a.width, a.height, b.width, b.height]);
      return { T, a, b };
    });
    // the sheet: one row per moment, before | after, at half size
    const k = 0.5, pw = frame.width * k, ph = frame.height * k, pad = 24, head = 56, lab = 34;
    const sheet = document.createElement('canvas');
    sheet.width = 2 * pw + 3 * pad;
    sheet.height = head + pics.length * (ph + lab + pad) + pad;
    const c = sheet.getContext('2d');
    c.fillStyle = '#0b0e14'; c.fillRect(0, 0, sheet.width, sheet.height);
    c.fillStyle = '#eef1f7'; c.font = '700 24px system-ui, sans-serif'; c.textBaseline = 'middle';
    c.fillText('BEFORE · its own strip under the candles', pad, head / 2);
    c.fillText('AFTER · floating over the chart', 2 * pad + pw, head / 2);
    pics.forEach(({ T, a, b }, i) => {
      const y = head + i * (ph + lab + pad);
      c.fillStyle = '#aab2c3'; c.font = '600 18px system-ui, sans-serif';
      c.fillText(`${new Date(T).toISOString().slice(0, 16).replace('T', ' ')} UTC · real BTCUSDT M5, 16:9 window`, pad, y + lab / 2);
      c.drawImage(a, pad, y + lab, pw, ph);
      c.drawImage(b, 2 * pad + pw, y + lab, pw, ph);
    });
    // the close-up: the chart's bottom (the lowest 2.6 lines of it and the gap under it) at full size, before over after
    const L = pics[0].b.L, y0 = Math.round(L.chart.y + L.chart.h - 2.6 * L.line), y1 = Math.round(L.chart.y + L.chart.h + 0.2 * L.line), ch = y1 - y0;
    const zoom = document.createElement('canvas');
    zoom.width = frame.width + 2 * pad;
    zoom.height = pics.length * (lab + 2 * (ch + lab) + pad) + pad;
    const z = zoom.getContext('2d');
    z.fillStyle = '#0b0e14'; z.fillRect(0, 0, zoom.width, zoom.height);
    z.textBaseline = 'middle';
    pics.forEach(({ T, a, b }, i) => {
      let y = pad + i * (lab + 2 * (ch + lab) + pad);
      z.fillStyle = '#eef1f7'; z.font = '700 22px system-ui, sans-serif';
      z.fillText(`${new Date(T).toISOString().slice(0, 16).replace('T', ' ')} UTC · the bottom of the chart, full size`, pad, y + lab / 2);
      y += lab;
      for (const [name, cv] of [['BEFORE', a], ['AFTER', b]]) {
        z.fillStyle = '#aab2c3'; z.font = '600 18px system-ui, sans-serif';
        z.fillText(name, pad, y + lab / 2);
        z.drawImage(cv, 0, y0, frame.width, ch, pad, y + lab, frame.width, ch);
        y += ch + lab;
      }
    });
    return { png: sheet.toDataURL('image/png'), zoom: zoom.toDataURL('image/png'), sizes, moments: picks.map((p) => new Date(p.T).toISOString()) };
  }, count);
  const outDir = path.join(root, 'mockups/floating-line/png');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, '00-before-after.png'), Buffer.from(out.png.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(outDir, '01-closeup.png'), Buffer.from(out.zoom.split(',')[1], 'base64'));
  const same = out.sizes.every(([w0, h0, w1, h1]) => w0 === w1 && h0 === h1);
  console.log(`base ${ref.slice(0, 12)} · moments ${out.moments.join(', ')} · picture sizes ${JSON.stringify(out.sizes)} · the same size before and after: ${same}`);
  process.exitCode = same && out.moments.length ? 0 : 1;
} finally {
  await close();
  fs.rmSync(dir, { recursive: true, force: true });
}
