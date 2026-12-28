/*
 * The README's two pictures of the triangles and wedges, the pennants and the triple tops, drawn by the app's own code:
 *   docs/pip-triangles.png        four floating-window pictures of real moments (data/moments.json)
 *   docs/pip-triangles-marks.png  what each shape and state looks like: the engines' own readings of the made-up candles of tests/patternScenes.js
 *   node mockups/triangles/tools/make-docs.mjs [out dir=docs]
 * data/moments.json: the candles on the chart and the feed's reading at the moments of WANT, made of mockups/divergence-rows/.data/btc-m1.f64 when it is not there.
 */
import fs from 'node:fs';
import { page } from '../../divergence-rows/tools/server.mjs';
import { triangleHistory, triangleReading } from '../../../src/analyzers/triangles.js';
import { pennantHistory, pennantReading } from '../../../src/analyzers/pennants.js';
import { tripleHistory, tripleReading } from '../../../src/analyzers/triples.js';
import * as SC from '../../../tests/patternScenes.js';

const HERE = new URL('../', import.meta.url).pathname, OUT = `${process.cwd()}/${process.argv[2] ?? 'docs'}`, FILE = `${HERE}data/moments.json`, M5 = 300_000;
const ENGINE = { tri: [triangleHistory, triangleReading], pen: [pennantHistory, pennantReading], tpl: [tripleHistory, tripleReading] };
/** The newest finished candle of each moment (UTC); the next one is running, all of it seen but its last minute. */
const WANT = [['tri', '2026-04-23T16:50', 'Descending Triangle, নিচে ভেঙেছে'], ['tri', '2026-04-14T00:40', 'Falling Wedge, ওপরে ভেঙেছে'], ['pen', '2026-06-11T19:20', 'Bull Pennant, নিশ্চিত'], ['tpl', '2026-05-12T06:45', 'Triple Top, নিশ্চিত']];
if (!fs.existsSync(FILE)) {
  const raw = fs.readFileSync(`${HERE}../divergence-rows/.data/btc-m1.f64`), F = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8);
  const bar = (t, m = 5) => { const i = (t - F[0]) / 6e4; let h = -Infinity, l = Infinity; for (let q = i; q < i + m; q++) { h = Math.max(h, F[7 * q + 2]); l = Math.min(l, F[7 * q + 3]); } return { t, o: F[7 * i + 1], h, l, c: F[7 * (i + m - 1) + 4] }; };
  fs.writeFileSync(FILE, JSON.stringify(WANT.map(([kind, at, name]) => {
    const T = Date.parse(`${at}:00Z`), done = Array.from({ length: 999 }, (_, k) => bar(T - (998 - k) * M5)), running = bar(T + M5, 4), [history, reading] = ENGINE[kind];
    return { kind, at, name, list: [...done.slice(-60), running].map((b) => [b.t, b.o, b.h, b.l, b.c]), reading: reading(history(done), running) };
  })));
}
const moments = JSON.parse(fs.readFileSync(FILE, 'utf8'));
for (const m of moments) console.log(m.at, m.reading.pat && `${m.reading.pat.kind} ${m.reading.pat.form ?? ''} ${m.reading.pat.st} ${m.reading.pat.s}`);

/** A legend row: made-up candles (a tail of closes on them), read by the engine with a running candle that closes at c. */
const row = (kind, C, name, text, { c = null, h, l } = {}) => {
  const p = C.at(-1), x = c ?? p.c, running = { t: p.t + M5, o: p.c, h: h ?? Math.max(p.c, x) + 4, l: l ?? Math.min(p.c, x) - 4, c: x };
  return { name, text, list: [...C, running].map((b) => [b.t, b.o, b.h, b.l, b.c]), reading: ENGINE[kind][1](ENGINE[kind][0](C), running) };
};
const mid = (f, i) => (SC.triUp(f, i) + SC.triLo(f, i)) / 2, tri = (f, ...tail) => SC.tailed(SC.triangle(f), tail), up = (f, i, x = 8) => SC.triUp(f, i) + x, lo = (f, i, x = 8) => SC.triLo(f, i) - x, penOut = SC.penUp(49) + 8;
const ROWS = [
  row('tri', tri('asc'), 'Ascending Triangle, দাঁড়িয়েছে', 'ওপরের কিনারা সমান, নিচেরটি উঠছে। দুই কিনারা ভরাট রেখা, মাঝে হালকা রঙ; সামনে ড্যাশে দুই কিনারার মিলনের দিকে। যেকোনো দিকে ভাঙতে পারে, তাই কোনো দিক বলা হয় না।'),
  row('tri', tri('desc'), 'Descending Triangle, দাঁড়িয়েছে', 'নিচের কিনারা সমান, ওপরেরটি নামছে।'),
  row('tri', tri('sym'), 'Symmetrical Triangle, দাঁড়িয়েছে', 'ওপরেরটি নামছে, নিচেরটি উঠছে।'),
  row('tri', tri('rise'), 'Rising Wedge, দাঁড়িয়েছে', 'দুই কিনারাই উঠছে, নিচেরটি বেশি খাড়া: জায়গা কমছে।'),
  row('tri', tri('fall'), 'Falling Wedge, দাঁড়িয়েছে', 'দুই কিনারাই নামছে, ওপরেরটি বেশি খাড়া।'),
  row('tri', tri('sym', up('sym', 60), up('sym', 61, 14)), 'ওপরে ভেঙে নিশ্চিত', 'বন্ধ ক্যান্ডেল কিনারা ০.২৫ ATR পেরিয়েছে (বা পরপর দুটি ক্লোজ ওপারে)। যেদিকে ভেঙেছে সেদিকে ভরাট শেভরন; ড্যাশ রেখায় মাপা দূরত্ব (শুরুর চওড়া), শেষে ছোট টিক।'),
  row('tri', tri('sym', lo('sym', 60), lo('sym', 61, 14)), 'নিচে ভেঙে নিশ্চিত', 'একই ত্রিভুজ, উল্টো দিক: শেভরন নিচমুখী।'),
  row('tri', tri('sym', up('sym', 60), up('sym', 61, 12), mid('sym', 62), mid('sym', 63)), 'ব্যর্থ', 'ভাঙার পরে আবার ভেতরে বন্ধ: সব ধূসর, শেভরন ফাঁপা।'),
  row('tri', SC.triangle('sym').slice(0, 58), 'গঠনরত (চলতি)', 'শেষ ছোঁয়াটি এখনো নিশ্চিত নয়: দুই কিনারা ড্যাশে, গড়তে থাকা ছোঁয়ায় ফাঁপা "=" দাগ, শ্বাস নেয়। কখনো জমা থাকে না।', { c: mid('sym', 58), h: mid('sym', 58) + 3, l: mid('sym', 58) - 6 }),
  row('pen', SC.pennant(), 'Bull Pennant, দাঁড়িয়েছে', 'জোরালো পা (খুঁটি, মোটা রেখা), তারপর ছোট ত্রিভুজ। ওপরের কিনারা ড্যাশে ডানে: এটি ভাঙলে নিশ্চিত।'),
  row('pen', SC.tailed(SC.pennant(), [penOut, penOut + 14]), 'Bull Pennant, নিশ্চিত', 'খুঁটির দিকেই ভেঙেছে: ভরাট শেভরন; মাপা দূরত্ব খুঁটির দৈর্ঘ্য।'),
  row('pen', SC.tailed(SC.flip(SC.pennant()), [2000 - penOut, 1986 - penOut]), 'Bear Pennant, নিশ্চিত', 'একই ভাষা উল্টো দিকে।'),
  row('tpl', SC.triple(), 'Triple Top, দাঁড়িয়েছে', 'তিনটি সমান চূড়া, প্রতিটিতে "=" দাগ; দুই খাদের নিচুটিতে সমান neckline, ড্যাশে ডানে।'),
  row('tpl', SC.tailed(SC.triple(), [1040, 1022, 1000, 992]), 'Triple Top, নিশ্চিত', 'neckline ভেঙে বন্ধ: নিচমুখী ভরাট শেভরন; মাপা দূরত্ব চূড়া থেকে neckline।'),
  row('tpl', SC.tailed(SC.triple(), [1066, 1086]), 'Triple Top, বাতিল', 'ভাঙার আগেই দাম তিন চূড়া ছাড়িয়ে বন্ধ (বা চতুর্থ চূড়া, বা সময় শেষ): ধূসর ড্যাশ, ছোট ×।'),
  row('tpl', SC.tailed(SC.flip(SC.triple()), [960, 978, 1000, 1008]), 'Triple Bottom, নিশ্চিত', 'একই ভাষা উল্টো দিকে: তিনটি সমান তলা, শেভরন ওপরমুখী।'),
];
for (const r of ROWS) if (!r.reading.pat) throw new Error(`nothing read: ${r.name}`);

const css = 'margin:0;background:#0b0f17;color:#cfd6e4;font:15px/1.55 system-ui,"Noto Sans Bengali",sans-serif';
const { pg, close } = await page(`<!doctype html><meta charset="utf-8"><body style='${css}'><div id="real" style="display:grid;grid-template-columns:700px 700px;gap:12px;padding:14px;width:max-content"></div>
<div id="legend" style="display:grid;grid-template-columns:235px 270px 235px 270px;gap:12px 16px;align-items:center;padding:12px;width:max-content"></div><script type="module">
import { drawPip, chartOf, statusOf, smcOf, volOf } from '/src/ui/pipDraw.js';
import { patternBack, patternFront } from '/src/ui/patternDraw.js';
const moments=${JSON.stringify(moments)}, rows=${JSON.stringify(ROWS)}, bars=(L)=>L.map(([t,o,h,l,c])=>({t,o,h,l,c}));
for (const m of moments) { const L=bars(m.list), run=L.pop(), cv=document.createElement('canvas'), d=document.createElement('div'); cv.width=1401; cv.height=788; cv.style.cssText='width:700px;display:block;border-radius:14px';
  drawPip(cv.getContext('2d'), { live:true, status:statusOf({connection:'live',session:true,synced:true,stale:false}), chart:chartOf(L,run,'M5',[],62,null), smc:smcOf(null), vol:volOf(null), patterns:m.reading }, { width:1401, height:788, radius:80, base:788 });
  d.innerHTML='<b style="color:#eef2f8">'+m.name+'</b> <span style="color:#9aa4b6">('+m.at.replace('T',' ')+' UTC)</span>'; d.append(cv); document.getElementById('real').append(d); }
for (const r of rows) { const L=bars(r.list), cv=document.createElement('canvas'), c=cv.getContext('2d'), n=L.length, first=26, W=600, H=290; cv.width=W; cv.height=H; cv.style.cssText='width:235px;border:1px solid #232a38;border-radius:10px;display:block';
  const area={x:8,y:14,w:W-16,h:H-28}, slot=area.w/(n-first+5), midOf=(i)=>area.x+(i-first+.5)*slot, hi=Math.max(...L.slice(first).map((b)=>b.h)), lo=Math.min(...L.slice(first).map((b)=>b.l)), P=r.reading.pat, py=(p)=>area.y+(hi-p)/(hi-lo)*area.h;
  c.fillStyle='#05070b'; c.fillRect(0,0,W,H);
  const G={list:L,running:true,midOf,py,area,right:area.x+area.w,slot,line:79,left:0}; patternBack(c,r.reading,G);
  for (const [i,b] of L.entries()) if (i>=first) { c.fillStyle=b.c>=b.o?'#22c58b':'#ff5367'; c.fillRect(midOf(i)-1,py(b.h),2.4,py(b.l)-py(b.h)); c.fillRect(midOf(i)-slot*.31,py(Math.max(b.o,b.c)),slot*.62,Math.max(1.5,Math.abs(py(b.o)-py(b.c)))); }
  patternFront(c,r.reading,G);
  const d=document.createElement('div'); d.innerHTML='<b style="color:#eef2f8">'+r.name+'</b><div style="color:#9aa4b6;font-size:13px">'+r.text+'</div>'; document.getElementById('legend').append(cv,d); }
await document.fonts.ready; window.ready=true</script>`, { deviceScaleFactor: 1.5 });
for (const [id, file] of [['real', 'pip-triangles.png'], ['legend', 'pip-triangles-marks.png']]) { await (await pg.$(`#${id}`)).screenshot({ path: `${OUT}/${file}` }); console.log('wrote', file); }
await close();
