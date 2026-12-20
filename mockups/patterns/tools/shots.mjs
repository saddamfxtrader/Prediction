/*
 * Draws real moments (data/moments.json) with the app's own code into one sheet, for a look:
 *   node mockups/patterns/tools/shots.mjs <out.png> <key[:n]> [key[:n] ...] [--shape=16:9] [--css=260] [--before]
 * Each cell: the picture "after" (and "before" with --before), under a caption of the key and moment.
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../../tools/serve.mjs';

const args = process.argv.slice(2);
const out = args.shift();
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const keys = args.filter((a) => !a.startsWith('--'));
const { browser, url, close } = await start();
try {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await page.goto(`${url}/mockups/patterns/data/moments.json`);
  await page.evaluate(async ({ base, keys, opt }) => {
    const { makeSim } = await import(`${base}/mockups/trendlines/lib/sim.js`);
    const { modelsAt, paint, frameOf } = await import(`${base}/mockups/patterns/lib/pictures.js`);
    const data = await (await fetch(`${base}/mockups/doubles/data/candles.json`)).json();
    const M = await (await fetch(`${base}/mockups/patterns/data/moments.json`)).json();
    const sim = makeSim(data);
    document.body.innerHTML = '';
    document.body.style.cssText = 'margin:0;background:#0b0f17;color:#cfd6e4;font:13px system-ui;display:flex;flex-wrap:wrap;gap:10px;padding:10px;width:1780px';
    const frame = frameOf(opt.shape ?? '16:9', +(opt.css ?? 260));
    const cssW = +(opt.w ?? 420);
    for (const kn of keys) {
      const [k, n = '2'] = kn.split(':');
      for (const mo of (M.pick[k] ?? []).slice(0, +n)) {
        const ms = modelsAt(sim, Date.parse(mo.T), mo.m);
        for (const which of opt.before ? ['before', 'after'] : ['after']) {
          const cell = document.createElement('div');
          const cv = document.createElement('canvas');
          paint(cv, which, ms, frame);
          cv.style.width = `${cssW}px`;
          cell.append(Object.assign(document.createElement('div'), { textContent: `${k} ${which} ${mo.T.slice(5, 16)} m${mo.m} ${ms.patterns?.pat?.id ?? ''} ${ms.engulfing?.pat?.st ?? ''}` }), cv);
          document.body.append(cell);
        }
      }
    }
  }, { base: url, keys, opt });
  await page.locator('body').screenshot({ path: out });
  console.log('wrote', out);
} finally {
  await close();
}
