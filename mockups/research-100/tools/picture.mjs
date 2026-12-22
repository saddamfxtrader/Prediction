/* data/results.json → png/1-methods.png.   node picture.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), fonts = path.join(process.argv[2], 'node_modules/@fontsource'), D = JSON.parse(fs.readFileSync(path.join(here, 'data/results.json')));
const bn = (s) => String(s).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
const NAME = { kalman: 'Kalman filter', hmm: 'Hidden Markov (regime)', quickest: 'CUSUM, Shiryaev–Roberts', bocpd: 'Bayesian change point', jump: 'Statistical jump model', scan: 'Trend scanning', cta: 'EWMAC, breakout (CTA)', dc: 'Directional change', l1: 'L1 trend filter', regime: 'Variance ratio, entropy', smooth: 'Ehlers, Hull, Savitzky–Golay', signature: 'Path signature', clock: 'দিনের সময়', flow: 'Taker ও futures চাপ', bigger: 'আরো বড় ট্রেন্ড' };
const T = D.ninePlaces.trials, find = (n) => T.find((x) => x.name === n), rows = Object.entries(NAME).map(([k, label]) => ({ label, plus: find(`eight+${k}`)?.times, alone: find(k)?.times, right: find(k)?.develop.right }));
const all = T.filter((x) => x.name.startsWith('rel+kalman'))[0], extra = [['সব ১৪টি একসাথে', all.times], ['দ্বিতীয় বিচারক (meta-labeling)', D.secondJudge.at(-1).times]]; const m = T.find((x) => x.name === 'minirocket'), n = Object.fromEntries(D.sixPlaces.trials.map((x) => [x.name, x.times]));
if (n.gru) extra.push(['নিউরাল নেটওয়ার্ক GRU, একা*', n.gru], ['নিউরাল নেটওয়ার্ক TCN, একা*', n.tcn]);
if (m) extra.push(['MiniRocket, একা', m.times]);
if (n['everything + gru + tcn, mean']) extra.push(['সব + নিউরাল নেটওয়ার্ক*', n['everything + gru + tcn, mean']]);
rows.sort((a, b) => b.plus - a.plus); extra.sort((a, b) => b[1] - a[1]);
const X0 = 300, W = 560, MAX = 1.2, x = (v) => X0 + (W * v) / MAX, H = 27, list = [['h', 'এখনকার সূত্রের সাথে যোগ করলে'], ...rows.map((r) => [r.label, r.plus]), ['h', 'সব মিলিয়ে, আর একেবারে অন্য রকম সূত্র'], ...extra];
let y = 34, s = ''; const top = 22;
for (const [a, v] of list) {
  if (a === 'h') { y += 12; s += `<text x="0" y="${y + 13}" class="h">${v}</text>`; y += 30; continue; }
  const w = x(v) - X0; s += `<text x="${X0 - 12}" y="${y + 14}" class="l" text-anchor="end">${a}</text><path d="M${X0} ${y + 2}h${w - 4}a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h${-(w - 4)}z" fill="#338ced"/><text x="${x(1.1) + 14}" y="${y + 15}" class="v">×${bn(v.toFixed(2))}</text>`; y += H;
}
const line = (v, t, c, dx, an) => `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${y}" stroke="${c}" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${x(v) + dx}" y="14" class="v" text-anchor="${an}">${t}</text>`;
s = `<line x1="${X0}" x2="${X0}" y1="${top}" y2="${y}" stroke="#4a4a4a"/>` + s + line(1, `এখনকার সূত্র ×${bn(1)}`, '#b4b4b4', -4, 'end') + line(1.1, `জেতার সীমা ×${bn('1.10')}`, '#efefef', 4, 'start');
const face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = `${[400, 600, 700].map((w) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${w}-normal.woff2`, w, 'NB') + face('inter', `inter-latin-${w}-normal.woff2`, w, 'IN')).join('')}*{box-sizing:border-box}body{margin:0;background:#191919;color:#efefef;font:15px/1.5 IN,NB,sans-serif;padding:26px 28px;width:1000px}h1{font-size:23px;margin:0 0 4px}p{color:#b4b4b4;margin:0 0 14px}svg{display:block;overflow:visible}text{font-family:IN,NB;fill:#efefef}.l{font-size:14px;fill:#d6d6d6}.v{font-size:14px;fill:#d6d6d6}.h{font-size:15px;font-weight:700}`;
const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1000, height: 400 }, deviceScaleFactor: 2 });
await pg.setContent(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css}</style><h1>কোনো পদ্ধতিই জেতার সীমায় পৌঁছায়নি</h1><p>একই সঠিকতায় (প্রায় ৮৯%) CONFIRMED কতটা বেশি সময় জ্বলে। ২০২১ – নভেম্বর ২০২৫, না-দেখা ব্লকে মাপা।</p><svg width="944" height="${y + 6}">${s}</svg>${n.gru ? '<p style="margin:10px 0 0">* শুধু M5 ও M15-এ মাপা (ছয় জায়গা), বাকি সব নয় জায়গায়।</p>' : ''}`);
await pg.evaluate(() => document.fonts.ready); fs.mkdirSync(path.join(here, 'png'), { recursive: true }); await pg.screenshot({ path: path.join(here, 'png/1-methods.png'), fullPage: true }); await b.close();
