/*
 * node mockups/line-trust/tools/pictures.mjs : the pictures of ../README.md → ../png/ (1-how: how to read it, 2-designs: the five designs, 3-window: the whole window before and after, 4-sizes: the narrow window and the page's chart).
 * check: without a design the served copies draw the app's own very picture, and how much of it a design changes → ../data/check.json
 */
import fs from 'node:fs';
import { page, HEAD } from './server.mjs';

const OUT = new URL('../png/', import.meta.url).pathname;
const CSS = `*{box-sizing:border-box;margin:0}body{background:#05080f;color:#eef2f9;font:400 17px/1.5 'Hind Siliguri',sans-serif}.sheet{width:640px;padding:22px 20px;background:#05080f}
h1{font-size:27px;line-height:1.25;margin-bottom:4px}h2{font-size:18.5px;line-height:1.3;font-weight:700}p{color:#b3bfd4}.c{background:#101725;border:1px solid #223050;border-radius:14px;padding:12px;margin-top:14px}
.sheet canvas{display:block;width:100%;border-radius:6px}.g{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.t{color:#a9b5cb;font-size:15px;margin:2px 0 4px}.r{border-color:#f5b83d}
.b{display:inline-block;background:#f5b83d;color:#101725;border-radius:7px;padding:1px 9px;font-weight:700;margin-right:8px}.k{display:grid;grid-template-columns:104px 1fr;gap:9px 12px;align-items:center}.k b{font:800 22px Inter;text-align:right}`;
const SCRIPT = `import * as S from '/mockups/line-trust/lib/scene.js';
import { SHEETS } from '/mockups/line-trust/lib/sheets.js';
await S.start();
await Promise.all(['400', '600', '700'].map((w) => document.fonts.load(w + ' 16px "Hind Siliguri"', 'অA')));
document.body.innerHTML = Object.entries(SHEETS).map(([id, h]) => '<div class="sheet" id="s' + id + '">' + h + '</div>').join('');
for (const e of document.querySelectorAll('canvas[data-m]')) {
  const [id, st, size, a, b, c, d] = e.dataset.m.split(' '), o = document.createElement('canvas');
  S.paint(o, st, id === '0' ? null : id, size, { z: size === 'wide' ? 2 : 1 });
  e.width = Math.round((+c - +a) * o.width); e.height = Math.round((+d - +b) * o.height);
  e.getContext('2d').drawImage(o, -a * o.width, -b * o.height);
}
window.checks = (id) => S.check(id);
window.ready = true;`;

const p = await page(`${HEAD}<style>${CSS}</style><script type="module">${SCRIPT}</script>`, { viewport: { width: 640, height: 1200 }, deviceScaleFactor: 2 });
if (process.argv[2] === 'check') {
  const out = {};
  for (const id of [null, 'A', 'B', 'C', 'D', 'E', 'R']) {
    const all = (await p.pg.evaluate((q) => window.checks(q), id)).map((r) => r.changed);
    out[id ?? 'app'] = { pictures: all.length, leastPct: Math.min(...all), mostPct: Math.max(...all) };
  }
  fs.writeFileSync(new URL('../data/check.json', import.meta.url), JSON.stringify(out, null, 1));
  console.table(out);
  process.exitCode = out.app.mostPct ? 1 : 0;
} else {
  for (const e of await p.pg.$$('.sheet')) {
    const id = (await e.getAttribute('id')).slice(1), q = await e.boundingBox();
    await e.screenshot({ path: `${OUT}${id}.png` });
    console.log(id, q.width, Math.round(q.height));
  }
}
await p.close();
