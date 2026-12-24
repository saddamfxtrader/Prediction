/*
 * The README's two pictures of the M1 / M15 rows, drawn by the app's own code (src/ui/pipDraw.js, src/ui/trendlineRow.js), nothing of the mockup's: docs/pip-trendline-rows.png (the whole floating
 * window on real candles, data/moments.json) and docs/pip-trendline-rows-learn.png (every sign and its meaning; those lines are made up).
 * ROWS_DATA=… node tools/docs.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> [folder to write to]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { page } from './server.mjs';
import { LEARN } from '../lib/learn.mjs';
import { TL_COLORS } from '../../../src/ui/trendDraw.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), repo = path.resolve(ROOT, '../..'), fonts = path.join(process.argv[2], 'node_modules/@fontsource'), to = process.argv[3] ?? path.join(repo, 'docs'), MOMENT = 'falsebreak', L = LEARN.D, W = Math.max(920, L.cut * 18 + 470);
const face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = `${[400, 600, 700].map((x) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${x}-normal.woff2`, x, 'NB') + face('inter', `inter-latin-${x}-normal.woff2`, x, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0c10;color:#eef0f4;font:15px/1.6 IN,NB,sans-serif;width:${W}px;padding:26px}h1{font-size:27px;margin:0 0 6px;line-height:1.4}h2{font-size:18.5px;margin:0 0 10px;font-weight:600}h3{font-size:15.5px;margin:0 0 2px;font-weight:600;line-height:1.5}
.sub{color:#a9afbc;font-size:15.5px;margin:0 0 18px}.card{background:#15171d;border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:18px;margin:0 0 18px}canvas{display:block;border-radius:8px}.grid{display:grid}.say{font-size:13.5px;line-height:1.55;color:#aab0bd}.say b{color:#e6e9ef;font-weight:600}p{margin:0 0 5px;color:#ccd1db}`;
const cv = (o, w) => `<canvas data-o='${JSON.stringify(o)}' style="width:${w}px"></canvas>`;
const learn = `<h1>M1 ও M15-এর Trendline সারি: শেখার পাতা</h1><p class="sub">একবার পড়ে নিলে সারিটি এক নজরে পড়া যাবে। চিহ্নগুলো M5 চার্টের মতোই, আলাদা ভাষা নয়। এই পাতার লাইনগুলো শেখার জন্য বানানো।</p>
<div class="card"><h2>আগে পুরো সারিটি পড়ি</h2>${cv({ rows: L.whole, s: L.wholeS, cut: L.wholeWide, high: 2.95 }, (L.wholeWide * L.wholeS) / 2)}<div style="margin-top:12px">${L.read.map((x) => `<p>${x}</p>`).join('')}</div></div>
${L.parts.map(([h, rows]) => `<div class="card"><h2>${h}</h2><div class="grid" style="grid-template-columns:${L.cut * 18}px 1fr;gap:12px 20px;align-items:center">${rows.map(([line, t, x]) => `${cv({ rows: line, s: 36, cut: L.cut, high: L.high }, L.cut * 18)}<div><h3>${t}</h3>${x ? `<p class="say" style="margin:0">${x}</p>` : ''}</div>`).join('')}</div></div>`).join('')}
<div class="card"><h2>রঙের মানে</h2><div class="grid" style="grid-template-columns:1fr 1fr;gap:6px 24px">${[[TL_COLORS.line, 'অ্যাকোয়া: Trendline এখনো টিকে আছে'], [TL_COLORS.bear, 'লাল: support ভেঙেছে বা ভাঙছে'], [TL_COLORS.bull, 'সবুজ: resistance ভেঙেছে বা ভাঙছে'], [TL_COLORS.dim, 'ধূসর: শেষ হয়ে যাওয়া কথা, যেমন মিথ্যা ভাঙন']].map(([c, t]) => `<p><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${c};margin-right:9px;vertical-align:-2px"></span>${t}</p>`).join('')}</div><p class="say" style="margin-top:6px">রং না দেখলেও চলবে: প্রতিটি অবস্থা আকারেও আলাদা।</p></div>
<div class="card"><h2>মনে রাখুন</h2><p>সারিটি শুধু বলে লাইনের এখন কী অবস্থা। দাম এখান থেকে ঘুরবে না ভাঙবে, তা বলে না। M1 আর M15-এ লাইনগুলো আসল না কাকতালীয়, সেই পরীক্ষা করা হয়নি।</p><p>ATR মানে ওই timeframe-এর একটি সাধারণ candle-এর মাপ। তাই M1-এর ১ ATR ছোট, M15-এর ১ ATR বড়।</p></div>`;
const client = `import { start, models, frameOf } from '/mockups/trendline-rows/lib/scene.js'; import { line } from '/mockups/trendline-rows/lib/sample.js'; import { drawPip, TREND_COLORS, COLORS } from '/app/ui/pipDraw.js'; import { trendlineRows, trendlineRowsOf } from '/app/ui/trendlineRow.js'; await start();
const font = (s) => '800 ' + s.toFixed(1) + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', measure = (c, t, s) => { c.font = font(s); return c.measureText(t).width; }, text = (c, t, x, y, s, color) => { c.font = font(s); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.setLineDash([]); c.lineWidth = 0.2 * s; c.strokeStyle = COLORS.bg; c.strokeText(t, x, y); c.fillStyle = color; c.fillText(t, x, y); return c.measureText(t).width; };
for (const el of document.querySelectorAll('canvas[data-o]')) { const { rows, s, cut, high } = JSON.parse(el.dataset.o), c = el.getContext('2d'); el.width = Math.round(cut * s); el.height = Math.ceil(high * s); c.fillStyle = COLORS.bg; c.fillRect(0, 0, el.width, el.height);
  trendlineRows(c, trendlineRowsOf(Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, r && { lines: r.lines.map(line) }]))), { area: { x: 0.25 * s, y: -1.017 * s, w: 40 * s, h: 20 * s }, right: 40 * s, line: s / 0.3, measure, text, colors: { ...TREND_COLORS, bg: COLORS.bg } }); }
window.whole = (id) => { const m = models[id], f = frameOf('16:9', 300), el = Object.assign(document.createElement('canvas'), { width: f.width, height: f.height }); drawPip(el.getContext('2d'), { ...m.model, trendlineRows: m.rows }, f); return el.toDataURL(); };
await new Promise((r) => setTimeout(r, 200)); window.ready = true;`;
const p = await page(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css}</style><body>${learn}<script type="module">${client}</script></body></html>`, { extra: { data: process.env.ROWS_DATA, app: path.join(repo, 'src') }, viewport: { width: W, height: 600 }, deviceScaleFactor: 2 });
const files = ['pip-trendline-rows.png', 'pip-trendline-rows-learn.png'].map((f) => path.join(to, f));
fs.writeFileSync(files[0], Buffer.from((await p.page.evaluate((id) => window.whole(id), MOMENT)).split(',')[1], 'base64')); await p.page.screenshot({ path: files[1], fullPage: true }); await p.close();
for (const f of files) process.stdout.write(execFileSync('python3', [path.join(ROOT, '../flow-force/tools/small.py'), f], { encoding: 'utf8' })); console.log(files.map((f) => `${f} ${(fs.statSync(f).size / 1024).toFixed(0)} kB`).join('\n'));
