/* Dev helper: screenshots look.html for the given moments. node mockups/trendlines/tools/look.mjs out.png "T1,T2" [m] [shape] [frozen] */
import path from 'node:path';
import { start } from '../../tools/serve.mjs';
const [out, T, m = '3', shape = '16:9', frozen = '0', which = 'before,after', w = '640', dsf = '1'] = process.argv.slice(2);
const { browser, url, close } = await start();
try {
  const page = await browser.newPage({ viewport: { width: 1340, height: 800 }, deviceScaleFactor: +dsf });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  page.on('console', (msg) => { if (msg.type() === 'error') console.error('console:', msg.text()); });
  await page.goto(`${url}/mockups/trendlines/look.html?T=${T}&m=${m}&shape=${encodeURIComponent(shape)}&frozen=${frozen}&which=${which}&w=${w}`);
  await page.waitForFunction('window.ready === true', null, { timeout: 120000 });
  console.log(await page.locator('.cap').allTextContents());
  await page.screenshot({ path: out, fullPage: true });
} finally { await close(); }
