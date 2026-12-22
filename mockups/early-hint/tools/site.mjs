/* The interactive page: the pictures of tools/shots.mjs as light webp files (the whole picture as the app draws it now, and only the box in each look), the sounds and the day in its script.   node site.mjs <shots folder> */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const src = process.argv[2], here = new URL('..', import.meta.url), S = JSON.parse(fs.readFileSync(path.join(src, 'seen.json'))), out = new URL('page/img/', here), url = (n) => `data:image/png;base64,${fs.readFileSync(path.join(src, `${n}.png`)).toString('base64')}`;
const b = await createRequire(import.meta.url)('playwright').chromium.launch(), p = await b.newPage(), boxes = {};
const webp = (u, x, y, w, h, q) => p.evaluate(async ([u, x, y, w, h, q]) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, -x, -y); return c.toDataURL('image/webp', q); }, [u, x, y, w, h, q]);
for (const m of ['bear-plain', 'bear-hint', 'bear-sure', 'bull-plain', 'bull-hint', 'bull-sure']) for (const l of [0, 1, 2, 3]) {
  const n = `${m}-${l}-16x9`, { box: q, w, h } = S[n], x = Math.floor(q.x) - 5, y = Math.floor(q.y) - 4, bw = Math.ceil(q.w) + 10, bh = Math.ceil(q.h) + 8; boxes[m] = [x / w, y / h, bw / w, bh / h].map((v) => +v.toFixed(5));
  if (!l) fs.writeFileSync(new URL(`${m}.webp`, out), Buffer.from((await webp(url(n), 0, 0, w, h, 0.86)).split(',')[1], 'base64'));
  fs.writeFileSync(new URL(`${m}-${l}.webp`, out), Buffer.from((await webp(url(n), x, y, bw, bh, 0.95)).split(',')[1], 'base64'));
}
await b.close();
const day = JSON.parse(fs.readFileSync(new URL('data/day.json', here))), tones = fs.readFileSync(new URL('lib/tones.js', here), 'utf8').replace(/export /g, '');
const html = fs.readFileSync(new URL('page/page.tpl.html', here), 'utf8').replace('/*TONES*/', () => tones).replace('/*BOXES*/', () => JSON.stringify(boxes)).replace('/*DAY*/', () => JSON.stringify(day.candles.map(([t, c, s, , l, d]) => [c, s * (l + 1), d])));
fs.writeFileSync(new URL('page/index.html', here), html); console.log(html.length, fs.readdirSync(out).reduce((a, f) => a + fs.statSync(new URL(f, out)).size, 0));
