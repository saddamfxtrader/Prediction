/*
 * Draws the README's double top / bottom pictures from real BTCUSDT M5 candles (data/candles.json),
 * with the app's own code (src/ui/pipDraw.js, src/ui/doubleDraw.js, src/analyzers/doubles.js):
 *   docs/pip-doubles.png        one floating-window picture (16:9) at a story's moment (data/stories.json)
 *   docs/pip-doubles-marks.png  what each shape and mark means (sheet.html?s=legend, its cells, in one column)
 *
 *   node mockups/doubles/tools/make-docs.mjs [story=top] [out dir=docs]
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../../tools/serve.mjs';

const [story = 'top', outArg = 'docs'] = process.argv.slice(2);
const { browser, url, root, close } = await start();
try {
  const outDir = path.resolve(root, outArg);
  fs.mkdirSync(outDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}/mockups/doubles/data/stories.json`);
  const got = await page.evaluate(async ({ base, story }) => {
    const { makeSim } = await import(`${base}/mockups/trendlines/lib/sim.js`);
    const { modelsAt, paint, frameOf } = await import(`${base}/mockups/doubles/lib/pictures.js`);
    const data = await (await fetch(`${base}/mockups/doubles/data/candles.json`)).json();
    const stories = await (await fetch(`${base}/mockups/doubles/data/stories.json`)).json();
    const s = stories[story];
    const sim = makeSim(data), T = Date.parse(s.T);
    const ms = modelsAt(sim, T, s.m);
    const cv = document.createElement('canvas');
    paint(cv, 'after', ms, frameOf('16:9'));
    return { png: cv.toDataURL('image/png'), T: s.T, m: s.m, pat: ms.reading?.pat ?? null };
  }, { base: url, story });
  const one = path.join(outDir, 'pip-doubles.png');
  fs.writeFileSync(one, Buffer.from(got.png.split(',')[1], 'base64'));
  console.log('wrote', path.relative(root, one), got.T, `m ${got.m}`, JSON.stringify(got.pat));

  // one column, 900 CSS px at 1.5×: readable where GitHub shows a README picture about 880 px wide
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 });
  sheet.on('pageerror', (e) => console.error('pageerror:', e.message));
  await sheet.goto(`${url}/mockups/doubles/sheet.html?s=legend`);
  await sheet.waitForFunction('window.sheetReady === true', null, { timeout: 180000 });
  await sheet.addStyleTag({ content: '#sheet { width: 900px; } .legend { grid-template-columns: 250px 1fr; padding: 6px 18px 6px 6px; } .legend canvas { width: 250px; height: 110px; }' });
  const marks = path.join(outDir, 'pip-doubles-marks.png');
  await sheet.locator('.legend').first().screenshot({ path: marks });
  console.log('wrote', path.relative(root, marks));
} finally {
  await close();
}
