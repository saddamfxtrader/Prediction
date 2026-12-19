/*
 * Renders the mockup sheets to mockups/png/*.png with headless Chromium (Playwright), using the app's
 * real drawing code (src/ui/pipDraw.js). No network needed (mockups/data/scenarios.json is checked in).
 *
 *   node mockups/tools/render.mjs            all sheets
 *   node mockups/tools/render.mjs A D        some
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from './serve.mjs';

const NAMES = { A: 'A-time-cards', B: 'B-hold-gauges', C: 'C-trigger-by-kind', D: 'D-recommended-state-cards' };
const want = process.argv.slice(2).length ? process.argv.slice(2) : [...Object.keys(NAMES), 'compare'];
const { browser, url, root, close } = await start();
const outDir = path.join(root, 'mockups/png');
fs.mkdirSync(outDir, { recursive: true });
try {
  for (const id of want) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error('pageerror:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
    await page.goto(`${url}/mockups/${id === 'compare' ? 'compare' : 'sheet'}.html${id === 'compare' ? '' : `?d=${id}`}`);
    await page.waitForFunction('window.sheetReady === true', null, { timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(outDir, `${id === 'compare' ? '00-compare' : NAMES[id]}.png`);
    await page.locator('#sheet').screenshot({ path: file });
    console.log('wrote', path.relative(root, file));
    await page.close();
  }
} finally {
  await close();
}
