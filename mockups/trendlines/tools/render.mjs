/*
 * Renders the mockup sheets to PNG (headless Chromium, as the phone draws them: the same canvas code).
 *
 *   node mockups/trendlines/tools/render.mjs              all sheets
 *   node mockups/trendlines/tools/render.mjs life live    some
 *
 * Writes mockups/trendlines/png/<n>-<name>.png at 2× pixel density.
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../../tools/serve.mjs';

const NAMES = { overview: '00-before-after', life: '01-line-life-no-repaint', live: '02-running-vs-closed', sizes: '03-shapes-phone-frozen', legend: '04-legend-colour-vision' };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(NAMES);
const { browser, url, root, close } = await start();
const outDir = path.join(root, 'mockups/trendlines/png');
fs.mkdirSync(outDir, { recursive: true });
try {
  for (const id of want) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: +(process.env.DSF ?? 2) });
    page.on('pageerror', (e) => console.error('pageerror:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    await page.goto(`${url}/mockups/trendlines/sheet.html?s=${id}`);
    await page.waitForFunction('window.sheetReady === true', null, { timeout: 180000 });
    const file = path.join(outDir, `${NAMES[id]}.png`);
    await page.locator('#sheet').screenshot({ path: file });
    console.log('wrote', path.relative(root, file));
    await page.close();
  }
} finally {
  await close();
}
