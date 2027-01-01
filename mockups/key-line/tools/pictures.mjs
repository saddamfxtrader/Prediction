/*
 * node mockups/key-line/tools/pictures.mjs [prefix] : the real app at two real moments with the key level's line back on the chart and its tiles from M1 to H4 → ../png/1-key-line.png (what it is and how it is read), ../png/2-phone.png (the page on a phone).
 * prefix: also write the floating window of both moments, before and now, as <prefix>was-held.png and so on. Nothing in src/ is changed: ../lib/swap.js says what is put in its place.
 */
import fs from 'node:fs'; import { page, HEAD } from '../../lean-meter/tools/server.mjs'; import { moments } from '../../lean-meter/tools/moments.mjs'; import { BEFORE, NOW } from '../lib/swap.js';
const OUT = new URL('../png/', import.meta.url).pathname, AT = { held: '2026-07-10T16:25:12Z', mixed: '2026-06-17T18:20:12Z' };
const all = await moments(AT, async (pg, model) => ({ model, shot: (await pg.screenshot()).toString('base64') }), { swap: NOW });
/** The floating window (16:9), drawn with the app's own code, before (M1, M5 and M15) or now. */
async function draw(swap) {
  const p = await page(`${HEAD}<script type="module">import { drawPip, METER_LINES, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, PIP_ZOOM } from '/src/ui/videoPip.js'; await document.fonts.load('800 16px Inter');
    const g = pictureFrame(16 / 9, METER_LINES), f = { ...g, radius: (CORNER_CSS * g.width) / 300, zoom: PIP_ZOOM }; window.pics = Object.entries(${JSON.stringify(Object.fromEntries(Object.entries(all).map(([id, x]) => [id, x.model])))}).map(([id, m]) => { const e = document.createElement('canvas'); e.width = f.width; e.height = f.height; drawPip(e.getContext('2d'), m, f); return [id, e.toDataURL()]; }); window.ready = true;</script>`, {}, swap);
  const pics = Object.fromEntries(await p.pg.evaluate(() => window.pics)); await p.close(); return pics;
}
const [was, now] = await Promise.all([draw({ '/src/ui/pipDraw.js': NOW['/src/ui/pipDraw.js'] }), draw(NOW)]);
if (process.argv[2]) for (const [k, v] of Object.entries({ was, now })) for (const [id, url] of Object.entries(v)) fs.writeFileSync(`${process.argv[2]}${k}-${id}.png`, Buffer.from(url.split(',')[1], 'base64'));
fs.writeFileSync(`${OUT}2-phone.png`, Buffer.from(all.held.shot, 'base64'));
const { sheet } = await import('../lib/sheet.js');
const p = await page(`${HEAD}${sheet(was, now)}<script type="module">await Promise.all(['400', '600', '700'].map((w) => document.fonts.load(w + ' 16px "Hind Siliguri"', 'অA'))); await document.fonts.load('800 16px Inter'); window.ready = true;</script>`, { viewport: { width: 640, height: 1200 }, deviceScaleFactor: 2 });
await p.pg.locator('.sheet').screenshot({ path: `${OUT}1-key-line.png` }); await p.close(); console.log('1-key-line.png, 2-phone.png');
