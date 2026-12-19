/*
 * Draws the README's trendline pictures from real BTCUSDT M5 candles (data/candles.json), with the
 * app's own code (src/ui/pipDraw.js, src/ui/trendDraw.js, src/analyzers/trendlines.js):
 *   docs/pip-trendlines.png        one floating-window picture (16:9, 1280 px wide) at the "up" moment
 *   docs/pip-trendlines-marks.png  what each line and mark means (sheet.html?s=legend, its cells, in one column)
 *
 *   node mockups/trendlines/tools/make-docs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../../tools/serve.mjs';

const { browser, url, root, close } = await start();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}/mockups/trendlines/data/picks.json`);
  const png = await page.evaluate(async (base) => {
    const { makeSim } = await import(`${base}/mockups/trendlines/lib/sim.js`);
    const { modelsAt, paint, frameOf } = await import(`${base}/mockups/trendlines/lib/pictures.js`);
    const data = await (await fetch(`${base}/mockups/trendlines/data/candles.json`)).json();
    const picks = await (await fetch(`${base}/mockups/trendlines/data/picks.json`)).json();
    const sim = makeSim(data);
    const cv = document.createElement('canvas');
    paint(cv, 'after', modelsAt(sim, picks.up.T, 3), frameOf('16:9'));
    return cv.toDataURL('image/png');
  }, url);
  const one = path.join(root, 'docs/pip-trendlines.png');
  fs.writeFileSync(one, Buffer.from(png.split(',')[1], 'base64'));
  console.log('wrote', path.relative(root, one));

  // one column, 900 CSS px at 1.5×: readable where GitHub shows a README picture about 880 px wide
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 });
  sheet.on('pageerror', (e) => console.error('pageerror:', e.message));
  await sheet.goto(`${url}/mockups/trendlines/sheet.html?s=legend`);
  await sheet.waitForFunction('window.sheetReady === true', null, { timeout: 180000 });
  await sheet.addStyleTag({ content: '#sheet { width: 900px; } .legend { grid-template-columns: 250px 1fr; padding: 6px 18px 6px 6px; }' });
  const marks = path.join(root, 'docs/pip-trendlines-marks.png');
  await sheet.locator('.legend').first().screenshot({ path: marks });
  console.log('wrote', path.relative(root, marks));
} finally {
  await close();
}
