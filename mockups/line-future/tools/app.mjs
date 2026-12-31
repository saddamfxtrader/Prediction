/*
 * node mockups/line-future/tools/app.mjs : the app as it is now, with design R in it (its own code only, nothing of the mockup), at the mockup's real moments
 * → ../png/6-app.png, and the README's docs/pip-adx.png.
 */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module'; import { soonOf, stayOf } from '../../../src/analyzers/trendSoon.js';
const REPO = new URL('../../../', import.meta.url).pathname, TYPES = { '.js': 'text/javascript', '.json': 'application/json' };
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@800&family=Hind+Siliguri:wght@500;700&display=swap">';
const html = `<!doctype html><meta charset="utf-8">${FONTS}<script type="module">import { drawPip, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, PIP_ZOOM } from '/src/ui/videoPip.js';
const D = {}; for (const n of ['line-future', 'ten-engines']) D[n] = await (await fetch('/mockups/' + n + '/data/moments.json')).json(); await document.fonts.load('800 24px Inter');
window.shot = (n, st, z) => { const f = pictureFrame(16 / 9, 3), g = { ...f, radius: (CORNER_CSS * f.width) / 300, zoom: PIP_ZOOM }, c = document.createElement('canvas'); for (const k of ['width', 'height', 'base', 'radius']) g[k] *= z; c.width = g.width; c.height = g.height; drawPip(c.getContext('2d'), D[n][st].pip, g); return c.toDataURL('image/png'); };
window.ready = true;</script>`;
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(REPO, p);
  if (p === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html); return; }
  if (!f.startsWith(REPO) || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise((k) => server.listen(0, '127.0.0.1', k));
const proxy = process.env.HTTPS_PROXY, browser = await createRequire(import.meta.url)('playwright').chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1' } } : {});
const now = await browser.newPage(); now.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await now.goto(`http://127.0.0.1:${server.address().port}/`); await now.waitForFunction(() => window.ready);
const shot = (n, st, z) => now.evaluate(([a, b, c]) => window.shot(a, b, c), [n, st, z]);
fs.writeFileSync(path.join(REPO, 'docs/pip-adx.png'), Buffer.from((await shot('ten-engines', 'one', 1)).split(',')[1], 'base64'));
// parts, large: x, y, w, h of the 1280 px picture
const CHIP = [745, 790, 245, 82], cut = (url, [x, y, w, h], wide) => `<div class="cut" style="width:${wide}px;height:${(h * wide) / w}px;background:url(${url}) ${(-x * wide) / w}px ${(-y * wide) / w}px / ${(1280 * wide) / w}px auto"></div>`;
// (the numbers in the words are the app's own, read from the same moment)
const M = JSON.parse(fs.readFileSync(path.join(REPO, 'mockups/line-future/data/moments.json'))), bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]), soon = (st) => bn(soonOf(M[st].pip.adx.rows.at(-1).main).p);
const { rows, ahead } = M.run.pip.adx, circle = bn(stayOf('main', rows.at(-1).main, ahead[0].main, M.run.pip.chart.left).p);
const PARTS = [
  ['run', 'লাইন এখনই শুরু হতে যাচ্ছে (১২:১২)', `<b>▲৪৯%</b> = এখন আধাআধি। নিচের <b>দাগ</b> = ৩০ মিনিটের মধ্যে লাইন হওয়ার সম্ভাবনা ${soon('run')}%। <b>গোল ${circle}%</b> = চলতি ক্যান্ডেল বন্ধ হলেও শুরুটা থাকার সম্ভাবনা।`, [880, 245, 380, 215]],
  ['full', 'লাইন পুরো শক্তিতে (১৯:৫৫)', `দাগ প্রায় পুরো ভরা: লাইনটি আরও ৩০ মিনিট টিকে থাকার সম্ভাবনা ${soon('full')}%।`, [880, 225, 380, 215]],
  ['end', 'লাইন ফুরিয়ে আসছে (২২:১০)', `দাগ নেমে এসেছে: লাইনটি আরও ৩০ মিনিট টিকে থাকার সম্ভাবনা এখন ${soon('end')}%।`, [880, 290, 380, 215]],
];
let body = '<h1>নকশা R, এখন অ্যাপে</h1><p>আসল বাজার, ৩ সেপ্টেম্বর ২০২৬ (UTC)। <b>সংখ্যা</b> = এখন · <b>দাগ</b> = আরও ৩০ মিনিট · <b>গোল</b> = এই ক্যান্ডেল বন্ধ হওয়া পর্যন্ত।</p><div class="three">';
for (const [st, name, note, box] of PARTS) { const url = await shot('line-future', st, 3); body += `<div><h2>${name}</h2>${cut(url, box, 480)}${cut(url, CHIP, 300)}<p>${note}</p></div>`; }
body += `</div><h2>পুরো জানালা, এখন অ্যাপে</h2><img class="whole" src="${await shot('line-future', 'run', 2)}">`;
const sheet = await browser.newPage({ viewport: { width: 1550, height: 600 }, deviceScaleFactor: 2 });
await sheet.setContent(`<!doctype html><meta charset="utf-8">${FONTS}<style>body{margin:0;padding:26px;background:#10141d;color:#e8ecf4;font:19px/1.5 'Hind Siliguri',sans-serif}h1{font-size:32px;margin:0 0 4px}h2{font-size:22px;margin:18px 0 8px}p{margin:0;color:#c3cad8}b{color:#fff}.three{display:grid;grid-template-columns:repeat(3,480px);gap:28px}.cut{border-radius:10px;margin-bottom:10px;border:1px solid #2a3140}.whole{width:1100px;border-radius:14px;display:block;margin:0 auto}</style>${body}`);
await sheet.evaluate(() => document.fonts.ready); await sheet.screenshot({ path: new URL('../png/6-app.png', import.meta.url).pathname, fullPage: true });
await browser.close(); server.close();
