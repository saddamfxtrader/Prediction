/*
 * node mockups/lean-meter/tools/app.mjs : the meter as it is in the app, drawn by the app's own code at two real moments → docs/pip-meter.png (the floating window and how it is read), docs/pip-meter-page.png (the page on a phone).
 */
import { page, HEAD } from './server.mjs'; import { moments } from './moments.mjs';
const OUT = new URL('../../../docs/', import.meta.url).pathname;
const CSS = `*{box-sizing:border-box;margin:0}body{background:#05080f;color:#eef2f9;font:400 17px/1.5 'Hind Siliguri',sans-serif}.sheet{width:640px;padding:22px 20px;background:#05080f}h1{font-size:27px;line-height:1.25;margin-bottom:4px}p{color:#b3bfd4}
h2{font-size:19px;line-height:1.3;margin-bottom:9px}.c{background:#101725;border:1px solid #223050;border-radius:14px;padding:14px;margin-top:14px}.w{position:relative;margin-top:14px;padding-left:32px}canvas{display:block;width:100%;border-radius:12px;border:1px solid #223050}
.n{display:inline-block;width:25px;height:25px;border-radius:50%;background:#f5b83d;color:#101725;font:800 15px/25px Inter,sans-serif;text-align:center}.w .n{position:absolute;left:0;transform:translateY(-50%)}.k{display:grid;grid-template-columns:25px 1fr;gap:10px 13px;align-items:start;color:#d5dcea}.k b{color:#fff}
.t{display:grid;grid-template-columns:116px 1fr;gap:9px 14px;align-items:center;color:#d5dcea}.q{font:800 14px/26px Inter,sans-serif;text-align:center;border-radius:5px;color:#fff}.o{display:grid;grid-template-columns:54px 1fr 54px 1fr;gap:5px 10px;align-items:baseline;font-size:16px;color:#d5dcea}.o b{font:800 15px Inter,sans-serif;color:#fff}.up{color:#22c58b}.dn{color:#ff5367}.or{color:#ffb02e}`;
const at = [[.028, 1], [.3, 2], [.587, 3], [.633, 4], [.713, 5], [.86, 7], [.96, 8]], n = (i, y) => `<span class="n"${y ? ` style="top:${100 * y}%"` : ''}>${i}</span>`, q = (text, style) => `<div class="q" style="${style}">${text}</div>`;
const SHEET = `<div class="sheet"><h1>মিটার কীভাবে পড়বেন</h1><p>২৯ মে ২০২৬, ১৪:২০ UTC: দাম জোরে নেমেছে। অ্যাপের আসল ছবি।</p><div class="w"><canvas></canvas>${at.map(([y, i]) => n(i, y)).join('')}<span class="n" style="left:auto;right:-13px;top:67.4%">6</span></div>
<div class="c k">${[
  '<b>ওপরের লাইন:</b> বাজার কতটা অস্থির (VOL), LIVE, সামনের ১৫ মিনিটে দাম সাধারণত কতটা নড়ে (±0.5%), ক্যান্ডেলের বাকি সময়। বড় খবর কাছে এলে সেটিও এখানে।',
  '<b>চার্ট:</b> ক্যান্ডেল, Range-এর ঘর, M5 trendline, I/E CHoCH ও BOS, বেগুনি Key লাইন ও তার আটটি টাইল, আর ফোঁটা ফোঁটা Breakout লাইন (M1 থেকে H4)।',
  '<b>SMC ইঞ্জিন:</b> আগে যেমন ছিল, ঠিক তেমনই, চার্টে তার Zone-এর ঘরও। মিটারের হিসাবে নেই।',
  '<b>NOW:</b> ১৭টি সিগন্যালের গড়। এখানে ঝোঁক <b class="dn">নিচে, NOW_V</b>। ছোট লেখা: NOW_DOWNটি নিচে, NOW_UPটি ওপরে। ঘর পুরো রঙিন হলে ঝোঁক জোরালো।',
  '<b class="or">RETURN:</b> যে ৪টি বলে “দাম বেশি ছুটেছে, ফিরতে পারে”, তাদের গড়। এখানে <b class="up">ওপরে ফেরার টান, BACK_V</b>।',
  '<b>চার দল:</b> প্রতিটি সিগন্যাল আলাদা। দণ্ড ওপরে উঠলে ঝোঁক ওপরে, নিচে নামলে নিচে; সংখ্যা যত বড়, ঝোঁক তত বেশি।',
  '<b>টেবিল:</b> M1 থেকে H4, এক নজরে। একটি কলাম = একটি টাইমফ্রেম। ডানে ALL = সব টাইমফ্রেম মিলিয়ে। সাদা ঘেরা কলামটি M5, চার্টের নিজের।',
  '<b>প্যাটার্ন, M1 থেকে H4:</b> ছোট নামে (মানে নিচে)। ALSO = ওই টাইমফ্রেমের দ্বিতীয় প্যাটার্ন। ডানে মোট: স্কোর, আর কতটি ▲ ও কতটি ▼।',
].map((t, i) => `${n(i + 1)}<div>${t}</div>`).join('')}</div>
<div class="c"><h2>টেবিলের রং</h2><div class="t">${[
  [q('▼ 94 %', 'background:#ff5367;color:#05070b'), 'পুরো রং: নিশ্চিত (CONFIRMED), জোরালো'],
  [q('▼ BOS 3', 'background:#6b2531'), 'হালকা রং: দিক আছে, সাধারণ জোর। ৩ = ৩ ক্যান্ডেল আগে'],
  [q('△ CHoCH 19', 'border:2px solid #22c58b;line-height:22px'), 'ফাঁপা: CHoCH হয়েছে, BOS এখনো নিশ্চিত করেনি'],
  [q('▽ CHoCH 11', 'border:2px solid #ffb02e;line-height:22px'), 'কমলা ঘের: CHoCH-এর পরেই আবার CHoCH, দোলাচল'],
  [q('– 56 %', 'background:#1a2130;color:#8a96ab'), 'ধূসর: দিক নেই, বা খুব কম'],
].map(([a, b]) => `${a}<div>${b}</div>`).join('')}</div></div>
<div class="c"><h2>প্যাটার্নের ছোট নাম</h2><div class="o">${[
  ['DBL', 'Double Top / Bottom'], ['ENG', 'Engulfing'], ['TPL', 'Triple Top / Bottom'], ['PIN', 'Hammer / Shooting Star'], ['H&amp;S', 'Head &amp; Shoulders'], ['STAR', 'Morning / Evening Star'], ['FLAG', 'Bull / Bear Flag'], ['INS', 'Inside Bar'],
  ['PENN', 'Pennant'], ['SQZ', 'Squeeze, দাম চেপে আছে'], ['TRI', 'Triangle'], ['BRK', 'Breakout'], ['WDG', 'Wedge'], ['FAKE', 'ভাঙন টেকেনি'], ['SWP', 'চূড়া/তলা ছুঁয়ে ফেরা'],
].map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('')}</div><p style="margin-top:9px">▲ সবুজ = ওপরে, ▼ লাল = নিচে। ভরাট = নিশ্চিত, ফাঁপা = এখনো নয়।</p></div></div>`;
const all = await moments(['down', 'soft'], async (pg, model) => { return { model, shot: (await pg.screenshot()).toString('base64') }; });
const SCRIPT = `import { drawPip, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pipFrame, PIP_ZOOM } from '/src/ui/videoPip.js';
await Promise.all([...['400', '600', '700'].map((w) => document.fonts.load(w + ' 16px "Hind Siliguri"', 'অA')), document.fonts.load('800 16px Inter')]); const g = pipFrame(), f = { ...g, radius: (CORNER_CSS * g.width) / 300, zoom: PIP_ZOOM }, e = document.querySelector('canvas'); e.width = f.width; e.height = f.height; drawPip(e.getContext('2d'), ${JSON.stringify(all.down.model)}, f); window.ready = true;`;
const bn = (v) => String(Math.abs(Math.round(v))).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]), { now, back } = all.down.model.meter, SAID = { NOW_V: now.v, NOW_DOWN: now.down, NOW_UP: now.up, BACK_V: back.v };
const p = await page(`${HEAD}<style>${CSS}</style>${SHEET.replace(/NOW_V|NOW_DOWN|NOW_UP|BACK_V/g, (k) => bn(SAID[k]))}<script type="module">${SCRIPT}</script>`, { viewport: { width: 640, height: 1200 }, deviceScaleFactor: 2 });
await p.pg.locator('.sheet').screenshot({ path: `${OUT}pip-meter.png` }); await p.close();
(await import('node:fs')).writeFileSync(`${OUT}pip-meter-page.png`, Buffer.from(all.soft.shot, 'base64')); console.log('docs/pip-meter.png, docs/pip-meter-page.png');
