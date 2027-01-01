/*
 * node mockups/key-line/tools/pictures.mjs : the key level's line with its tiles and the Break Watch, M1 to H4, as they are in the app, drawn by the app's own code at two real moments → docs/pip-key-line.png.
 */
import { page, HEAD } from '../../lean-meter/tools/server.mjs'; import { moments } from '../../lean-meter/tools/moments.mjs';
const OUT = new URL('../../../docs/pip-key-line.png', import.meta.url).pathname, AT = { line: '2026-07-10T16:25:12Z', breaks: '2026-06-09T13:35:12Z' };
const CSS = `*{box-sizing:border-box;margin:0}body{background:#05080f;color:#eef2f9;font:400 17px/1.5 'Hind Siliguri',sans-serif}.sheet{width:640px;padding:22px 20px;background:#05080f}h1{font-size:27px;line-height:1.25;margin-bottom:4px}p{color:#b3bfd4}
h2{font-size:19px;line-height:1.3;margin-bottom:9px}.c{background:#101725;border:1px solid #223050;border-radius:14px;padding:14px;margin-top:14px}.w{position:relative;margin-top:14px}canvas{display:block;width:100%;border-radius:12px;border:1px solid #223050}
.n{display:inline-block;width:25px;height:25px;border-radius:50%;background:#f5b83d;color:#101725;font:800 15px/25px Inter,sans-serif;text-align:center}.w .n{position:absolute;transform:translate(-50%,-50%)}.k{display:grid;grid-template-columns:25px 1fr;gap:10px 13px;align-items:start;color:#d5dcea}.k b,.t b{color:#fff}
.t{display:grid;grid-template-columns:104px 1fr;gap:12px 14px;align-items:center;color:#d5dcea}.q{background:#130e22;border:1px solid #4d3f78;border-radius:6px;padding:3px 7px 6px;font:800 13px/17px Inter,sans-serif;text-align:center;width:62px}.q i{display:block;height:3px;background:#b28cff}.q s{display:block;height:11px}.q u{display:block;height:3px;background:#737c8e}.q em{display:block;width:16px;height:2px;margin:7px auto 5px;background:#5b6478}
.b{font:800 13px/16px Inter,sans-serif}.b svg{display:block}`;
const n = (i, style = '') => `<span class="n" style="${style}">${i}</span>`, LINE = '<i></i>', wall = (c) => `<s style="background:${c}"></s>`, BLUE = '#7fe3ff', BROKEN = 'repeating-linear-gradient(90deg,#ffb02e 0 7px,transparent 7px 13.6px)', key = (list) => list.map(([a, b]) => `${a}<div>${b}</div>`).join('');
const beads = (ink, end, word) => `<div class="b" style="color:${ink}"><svg width="100" height="18"><path d="M4 9H92" stroke="${ink}" stroke-width="2"/>${[8, 28, 48, 68].map((x) => `<circle cx="${x}" cy="9" r="4.5" fill="${ink}"/>`).join('')}${end}</svg>${word}</div>`;
const SHEET = `<div class="sheet"><h1>Key লাইন ও Breakout লাইন</h1><p>M1 থেকে H4। অ্যাপের আসল ছবি, আসল বাজার: ১০ জুলাই ২০২৬, ১৬:২৫ UTC।</p>
<div class="w"><canvas data-id="line" data-to="0.45"></canvas>NUMBERS</div>
<div class="c k">${key([[n(1), '<b>Key লাইন</b> (বেগুনি কাটা লাইন): কাছের সবচেয়ে গুরুত্বপূর্ণ সাপোর্ট বা রেজিস্টেন্স। বাঁয়ের লেবেলে নাম, গুরুত্বের বিন্দু, অবস্থা, দাম আর ৩০ মিনিটে ছোঁয়ার %।'], [n(2), '<b>আটটি টাইল:</b> এই লেভেলে কতটা ধাক্কা এসেছে, আর লেভেল টিকেছে না ভেঙেছে।'], [n(3), '<b>ফোঁটা ফোঁটা লাইন:</b> আগের যে Key লেভেলটি ভেঙেছিল। লেখা বলে কোন টাইমফ্রেমে কী হলো।']])}</div>
<div class="c"><h2>টাইলের মানে</h2><div class="t">${key([
  [`<div class="q">H4${LINE}${wall(BLUE)}</div>`, '<b>নীল:</b> অনেক ধাক্কা এসেছে, তবু লেভেল টিকেছে। যত মোটা, তত বেশি ধাক্কা।'], [`<div class="q">H4${LINE}${wall(BROKEN)}</div>`, '<b>ভাঙা কমলা:</b> দাম লেভেল ভেঙে ওপারে বন্ধ হয়েছে।'],
  [`<div class="q">H4${LINE}<u></u></div>`, '<b>সরু ধূসর:</b> ধাক্কা কম, বা এখনো পরিষ্কার নয়।'], ['<div class="q" style="color:#8a96ab">H4<em></em></div>', '<b>ছোট দাগ:</b> ওই টাইমফ্রেমে কেউ লেভেলে আসেনি।'],
  [`<div class="q">H4${LINE}${wall(BLUE)}</div>`, '<b>বেগুনি দাগ ওপরে:</b> লেভেলটি সাপোর্ট। <b>নিচে</b> থাকলে রেজিস্টেন্স।']])}</div></div>
<div class="c"><h2>Breakout লাইনের মানে</h2><div class="t">${key([
  [beads('#b48cff', '<circle cx="88" cy="9" r="4.5" fill="#b48cff"/>', 'BREAK M15'), '<b>বেগুনি, BREAK:</b> M15 candle লেভেলের ওপারে বন্ধ হয়েছে। টিকবে কি না এখনো দেখা হচ্ছে। বড় ফোঁটা = ওপারে একটি close।'],
  [beads('#9aa1b3', '<path d="M83 4L93 14M83 14L93 4" stroke="#fff" stroke-width="3"/>', 'FAKE M1 M3 M5'), '<b>ধূসর, ✕ FAKE:</b> পরের ৬টি close-এর মধ্যেই দাম আগের পাশে ফিরে এসেছে। এখানে M1, M3 ও M5 তিনটিতেই।'],
  [beads('#ffffff', '<path d="M82 9L87 14L95 4" stroke="#fff" stroke-width="3" fill="none"/>', 'HELD H1'), '<b>সাদা, ✓ HELD:</b> ভাঙার পরের ৬টি H1 close-ই ওপারে, ভাঙন টিকেছে।']])}</div></div>
<div class="c"><h2>আরেকটি মুহূর্ত: ৯ জুন ২০২৬, ১৩:৩৫ UTC</h2><canvas data-id="breaks" data-to="0.45"></canvas><p style="margin-top:10px">দাম জোরে নেমে একটি সাপোর্ট ভেঙেছে। M3-তে একবার ফিরেছিল (<b style="color:#dfe3ec">FAKE M3</b>), কিন্তু M5, M15 ও M30 ওপারেই বন্ধ হয়েছে (<b style="color:#b48cff">BREAK M5 M15 M30</b>)। ওপরের লাইনগুলো H1, H2 ও H4-এর।</p></div></div>`;
const all = await moments(AT, async (_, model) => model);
const SCRIPT = `import { drawPip, METER_LINES, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, PIP_ZOOM } from '/src/ui/videoPip.js'; const all = ${JSON.stringify(all)};
await Promise.all([...['400', '600', '700'].map((w) => document.fonts.load(w + ' 16px "Hind Siliguri"', 'অA')), document.fonts.load('800 16px Inter')]); const g = pictureFrame(16 / 9, METER_LINES), f = { ...g, radius: (CORNER_CSS * g.width) / 300, zoom: PIP_ZOOM };
for (const e of document.querySelectorAll('canvas')) { const whole = document.createElement('canvas'); whole.width = f.width; whole.height = f.height; drawPip(whole.getContext('2d'), all[e.dataset.id], f); e.width = f.width; e.height = Math.round(f.height * e.dataset.to); e.getContext('2d').drawImage(whole, 0, 0); } window.ready = true;`;
const p = await page(`${HEAD}<style>${CSS}</style>${SHEET.replace('NUMBERS', n(1, 'left:96%;top:82%') + n(2, 'left:2.6%;top:88%') + n(3, 'left:96%;top:60%'))}<script type="module">${SCRIPT}</script>`, { viewport: { width: 640, height: 1200 }, deviceScaleFactor: 2 });
await p.pg.locator('.sheet').screenshot({ path: OUT }); await p.close(); console.log('docs/pip-key-line.png');
for (const [id, m] of Object.entries(all)) console.log(id, (m.breaks ?? []).map((w) => `${w.tf} ${w.word ?? 'BREAK'} ${w.price}`).join(', '));
