/* Dev helper: screenshots replay.html with the given query. node mockups/trendlines/tools/shoot.mjs out.png "query" [width] */
import { start } from '../../tools/serve.mjs';
const [out, query = '', width = '1500'] = process.argv.slice(2);
const { browser, url, close } = await start();
try {
  const page = await browser.newPage({ viewport: { width: +width, height: 1000 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  page.on('console', (msg) => { if (msg.type() === 'error') console.error('console:', msg.text()); });
  await page.goto(`${url}/mockups/trendlines/replay.html?${query}`);
  await page.waitForFunction('window.ready === true', null, { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, fullPage: true });
} finally { await close(); }
