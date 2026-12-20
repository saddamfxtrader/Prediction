/*
 * Draws the README's pictures of the head & shoulders, the flags and the engulfing candles, with the
 * app's own code (src/ui/pipDraw.js, src/ui/patternDraw.js, src/ui/engulfDraw.js and the engines):
 *   docs/pip-patterns.png        two floating-window pictures (16:9) of real moments: an inverse head &
 *                                shoulders and a flag, each confirmed (data/moments.json)
 *   docs/pip-patterns-marks.png  what each shape and mark of the two means (lib/legend.js)
 *   docs/pip-engulfing.png       one floating-window picture with an engulfing candle's frame
 *   docs/pip-engulfing-marks.png the frame's states
 *
 *   node mockups/patterns/tools/make-docs.mjs [out dir=docs]
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../../tools/serve.mjs';

const [outArg = 'docs'] = process.argv.slice(2);
const REAL = { hs: { T: '2026-12-19T04:20:00.000Z', m: 2 }, flag: { T: '2026-12-15T10:10:00.000Z', m: 2 }, eg: { T: '2026-12-08T22:20:00.000Z', m: 2 } };

const MARKS = [
  ['hs', 'dev', {}, 'Head & Shoulders: গঠনরত (চলতি)', 'ডান কাঁধ এখনো নিশ্চিত নয়: পুরো আকৃতি ড্যাশে, ডান কাঁধের "=" ফাঁপা আর শ্বাস নেয় (LIVE বিন্দুর মতো)। neckline ড্যাশে ডান কিনারা পর্যন্ত। কখনো জমা থাকে না।'],
  ['hs', 'armed', {}, 'দাঁড়িয়েছে', 'বাঁ কাঁধ, মাথা, ডান কাঁধ বন্ধ ক্যান্ডেলে নিশ্চিত (সুইং)। রেখা ভরাট, তিন কুঁজে হালকা আভা, দুই কাঁধে "=" দাগ (দুই কাঁধ সমান)। দুই খাদের মধ্য দিয়ে neckline (হেলতে পারে), ড্যাশে ডানে: এটি ভাঙলে নিশ্চিত হবে।'],
  ['hs', 'confirmed', {}, 'নিশ্চিত', 'বন্ধ ক্যান্ডেল neckline ০.২৫ ATR পেরিয়েছে (বা পরপর দুটি ক্লোজ ওপারে)। ডান পা neckline-এ নামে, সেখানে ভরাট শেভরন ভাঙার দিকে; ড্যাশ রেখায় মাপা দূরত্ব (মাথার উচ্চতা), শেষে ছোট টিক।'],
  ['hs', 'done', {}, 'শেষ (মাপা দূরত্ব ছোঁয়া)', 'উইক মাপা দূরত্বে পৌঁছেছে: পুরো প্যাটার্ন ম্লান, টিক ভরাট। ২৪ ক্যান্ডেলে না পৌঁছালেও শেষ (টিক ড্যাশ থাকে)। ৬ ক্যান্ডেল পরে সরে যায়।'],
  ['hs', 'failed', {}, 'ব্যর্থ', 'নিশ্চিত হওয়ার পর বন্ধ ক্যান্ডেল neckline-এ ফিরেছে: সব ধূসর, শেভরন ফাঁপা।'],
  ['hs', 'void', {}, 'বাতিল', 'ভাঙার আগেই দাম ডান কাঁধ ছাড়িয়ে বন্ধ, তৃতীয় কাঁধ এসেছে, বা সময় পেরিয়েছে: ধূসর ড্যাশ, যেখানে বাতিল সেখানে ছোট ×। ৩ ক্যান্ডেল পরে সরে যায়।'],
  ['hs', 'confirmed', { bottom: true }, 'Inverse Head & Shoulders, নিশ্চিত', 'একই ভাষা উল্টো দিকে: মাথা নিচে, শেভরন ওপরমুখী। Top আর Inverse আকৃতিতেই আলাদা, রঙে নয়।'],
  ['flag', 'dev', {}, 'Bull Flag: গঠনরত (চলতি)', 'খুঁটি (pole) আর চ্যানেল ড্যাশে; দ্বিতীয় চূড়ার "=" ফাঁপা, শ্বাস নেয়। কখনো জমা থাকে না।'],
  ['flag', 'armed', {}, 'দাঁড়িয়েছে', 'খুঁটি: আভাসহ মোটা রেখা, পায়া থেকে চূড়া। পতাকা: খুঁটির উল্টো দিকে হেলে থাকা সরু চ্যানেল, হালকা ভরাট, দুই সমান্তরাল কিনারা। ওপরের কিনারা ড্যাশে ডানে: এটি ভাঙলে নিশ্চিত।'],
  ['flag', 'confirmed', {}, 'নিশ্চিত', 'বন্ধ ক্যান্ডেল ওপরের কিনারা ০.২৫ ATR পেরিয়েছে (বা পরপর দুটি ক্লোজ ওপারে): কিনারার ওপরে ভরাট শেভরন, ওপরমুখী; ড্যাশ রেখায় মাপা দূরত্ব (খুঁটির দৈর্ঘ্য), শেষে টিক।'],
  ['flag', 'failed', {}, 'ব্যর্থ', 'নিশ্চিত হওয়ার পর বন্ধ ক্যান্ডেল ওপরের কিনারার (টেনে নেওয়া) নিচে ফিরেছে: ধূসর, শেভরন ফাঁপা। (শেষ/ম্লান: Head & Shoulders-এর মতোই।)'],
  ['flag', 'void', {}, 'বাতিল', 'নিচের কিনারার নিচে বন্ধ (বা খুঁটির অর্ধেকের বেশি ফেরত), বা জন্মের ১০ ক্যান্ডেলে ভাঙেনি: ধূসর ড্যাশ, যেখানে বাতিল সেখানে ×।'],
  ['flag', 'confirmed', { bottom: true }, 'Bear Flag, নিশ্চিত', 'উল্টো দিকে: খুঁটি নিচে, চ্যানেল ওপরে হেলে থাকে, শেভরন নিচমুখী।'],
  ['hs', 'break', {}, 'ভাঙছে? (চলতি)', 'চলতি ক্যান্ডেল neckline (Flag-এ ওপরের কিনারা) পেরিয়ে: চলতি ক্যান্ডেলে ফাঁপা শ্যাম্পেন শেভরন। বন্ধ না হলে কিছুই নয়।'],
  ['flag', 'back', {}, 'ফিরছে? (চলতি)', 'নিশ্চিত প্যাটার্নে চলতি ক্যান্ডেল আবার ভেতরে: ফাঁপা ধূসর শেভরন।'],
  ['hs', 'over', {}, 'কাঁধ ছাড়াচ্ছে? (চলতি)', 'দাঁড়ানো প্যাটার্নে চলতি ক্যান্ডেল ডান কাঁধের ওপারে (Flag-এ নিচের কিনারার নিচে): ফাঁপা ধূসর ×।'],
  ['flag', 'hit', {}, 'মাপা দূরত্ব ছুঁচ্ছে (চলতি)', 'চলতি ক্যান্ডেলের উইক মাপা দূরত্বে: শ্যাম্পেন রিং।'],
];
const EG_MARKS = [
  ['eg', 'fresh', {}, 'Bullish Engulfing', 'দুই ক্যান্ডেলের (গিলে ফেলা আর গিলে নেওয়া) চারপাশে সরু গোলকোণা ফ্রেম, নরম সাদা কালি, হালকা ভরাট। কোনো তীর বা সবুজ-লাল নেই: দিক বলে ক্যান্ডেলের নিজের রঙ। ১২ ক্যান্ডেল থাকে।'],
  ['eg', 'failed', {}, 'ব্যর্থ', 'পরে কোনো বন্ধ ক্যান্ডেল দুই ক্যান্ডেলের দূরের প্রান্ত পেরিয়েছে (দাম আগের দিকেই চলেছে): ফ্রেম ধূসর ড্যাশ, ৩ ক্যান্ডেল পরে সরে যায়।'],
  ['eg', 'fresh', { bottom: true }, 'Bearish Engulfing', 'একই ফ্রেম; ক্যান্ডেল উল্টো দিকে।'],
];

const { browser, url, root, close } = await start();
try {
  const outDir = path.resolve(root, outArg);
  fs.mkdirSync(outDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}/mockups/patterns/data/moments.json`);
  const got = await page.evaluate(async ({ base, REAL }) => {
    const { makeSim } = await import(`${base}/mockups/trendlines/lib/sim.js`);
    const { modelsAt, paint, frameOf } = await import(`${base}/mockups/patterns/lib/pictures.js`);
    const data = await (await fetch(`${base}/mockups/doubles/data/candles.json`)).json();
    const sim = makeSim(data), out = {};
    for (const [k, s] of Object.entries(REAL)) {
      const ms = modelsAt(sim, Date.parse(s.T), s.m), cv = document.createElement('canvas');
      paint(cv, 'after', ms, frameOf('16:9'));
      out[k] = { png: cv.toDataURL('image/png'), pat: ms.patterns?.pat ? `${ms.patterns.pat.kind} ${ms.patterns.pat.id} ${ms.patterns.pat.st}` : null, eg: ms.engulfing?.pat?.st ?? null };
    }
    return out;
  }, { base: url, REAL });
  for (const [k, v] of Object.entries(got)) console.log(k, v.pat, v.eg);
  // two pictures side by side (each as the app draws it, 1401 px wide), on the page's dark ground
  const pair = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  await pair.setContent(`<body style="margin:0;background:#0b0f17;display:flex;gap:14px;padding:14px;width:max-content">
    <img src="${got.hs.png}" style="width:700px"><img src="${got.flag.png}" style="width:700px"></body>`);
  const both = path.join(outDir, 'pip-patterns.png');
  await pair.locator('body').screenshot({ path: both });
  fs.writeFileSync(path.join(outDir, 'pip-engulfing.png'), Buffer.from(got.eg.png.split(',')[1], 'base64'));
  console.log('wrote', path.relative(root, both), path.join(outArg, 'pip-engulfing.png'));

  // the legends: one column, 900 CSS px at 1.5× (readable where GitHub shows a README picture about 880 px wide)
  for (const [file, rows] of [['pip-patterns-marks.png', MARKS], ['pip-engulfing-marks.png', EG_MARKS]]) {
    const sheet = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1.5 });
    sheet.on('pageerror', (e) => console.error('pageerror:', e.message));
    await sheet.goto(`${url}/mockups/patterns/data/moments.json`);
    await sheet.evaluate(async ({ base, rows }) => {
      const { drawLegend } = await import(`${base}/mockups/patterns/lib/legend.js`);
      document.head.innerHTML = '<meta charset="utf-8">';
      document.body.innerHTML = '';
      document.body.style.cssText = 'margin:0;background:#0b0f17;color:#cfd6e4;font:15px/1.6 system-ui, "Noto Sans Bengali", sans-serif';
      const g = document.createElement('div');
      g.id = 'legend';
      g.style.cssText = 'display:grid;grid-template-columns:250px 1fr;gap:12px 18px;align-items:center;width:900px;padding:6px 18px 6px 6px';
      for (const [pattern, kind, o, name, txt] of rows) {
        const cv = document.createElement('canvas');
        cv.width = 600; cv.height = 264;
        cv.style.cssText = 'width:250px;height:110px;border:1px solid #232a38;border-radius:10px';
        drawLegend(cv, pattern, kind, o);
        const d = document.createElement('div');
        d.innerHTML = `<b style="color:#eef2f8">${name}</b><div style="color:#9aa4b6;font-size:13.5px">${txt}</div>`;
        g.append(cv, d);
      }
      document.body.append(g);
    }, { base: url, rows });
    await sheet.waitForTimeout(300);
    const out = path.join(outDir, file);
    await sheet.locator('#legend').screenshot({ path: out });
    console.log('wrote', path.relative(root, out));
  }
} finally {
  await close();
}
