/*
 * A quick look while designing: one real moment, before and after, to a PNG.
 *   node mockups/doubles/tools/shoot.mjs <T ISO> [m=3] [out.png] [shape=16:9] [extra query]
 */
import { start } from '../../tools/serve.mjs';
const [T, m = '3', out = '/tmp/look.png', shape = '16:9', extra = ''] = process.argv.slice(2);
const { browser, url, close } = await start();
try {
  const page = await browser.newPage({ viewport: { width: 1340, height: 900 } });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  page.on('console', (msg) => { if (msg.type() === 'error') console.error('console:', msg.text()); });
  await page.goto(`${url}/mockups/doubles/${T.includes(',') || T.includes('|') ? 'look2.html?m=' + encodeURIComponent(T) : 'look.html?T=' + encodeURIComponent(T) + '&m=' + m}&shape=${encodeURIComponent(shape)}&${extra}`);
  await page.waitForFunction('window.ready === true', null, { timeout: 120000 });
  console.log(JSON.stringify(await page.evaluate('window.info')));
  await page.locator('#w').screenshot({ path: out });
} finally { await close(); }
