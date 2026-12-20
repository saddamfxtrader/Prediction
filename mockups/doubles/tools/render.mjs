/*
 * Renders the mockup sheets to PNG (headless Chromium, the same canvas code the phone runs).
 *   node mockups/doubles/tools/render.mjs              all sheets
 *   node mockups/doubles/tools/render.mjs life live    some
 * Writes mockups/doubles/png/<name>.png at 2× pixel density.
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../../tools/serve.mjs';

const NAMES = { overview: '00-before-after', life: '01-pattern-life-no-repaint', live: '02-running-vs-closed', sizes: '03-shapes-phone-frozen', legend: '04-legend-colour-vision', alternatives: '05-alternatives' };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(NAMES);
const { browser, url, root, close } = await start();
const outDir = path.join(root, 'mockups/doubles/png');
fs.mkdirSync(outDir, { recursive: true });
try {
  for (const id of want) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: +(process.env.DSF ?? 2) });
    page.on('pageerror', (e) => console.error('pageerror:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    await page.goto(`${url}/mockups/doubles/sheet.html?s=${id}`);
    await page.waitForFunction('window.sheetReady === true', null, { timeout: 300000 });
    const file = path.join(outDir, `${NAMES[id]}.png`);
    await page.locator('#sheet').screenshot({ path: file });
    console.log('wrote', path.relative(root, file));
    await page.close();
  }
} finally {
  await close();
}
