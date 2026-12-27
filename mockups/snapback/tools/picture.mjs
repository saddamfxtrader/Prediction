/* node tools/picture.mjs : data/btc.json, final.json, heat.json -> png/result.png */
import fs from 'node:fs'; import { createRequire } from 'node:module';
const HERE = new URL('../', import.meta.url).pathname, read = (n) => JSON.parse(fs.readFileSync(`${HERE}data/${n}.json`, 'utf8')), B = read('btc'), F = read('final'), H = read('heat');
const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]), num = (x) => bn(x.toFixed(1));
const T = [['BTC', '২০২৫', B['2025'].all, H['BTC 2025'], 0], ['BTC', '১ জানু – ১১ ফেব ২০২৬', B['1 January to 11 February 2026'].all, H['BTC 1 January to 11 February 2026'], 0], ['BTC', '১২ ফেব – ১৩ জুলাই ২০২৬', B['12 February to 13 July 2026'].all, H['BTC 12 February to 13 July 2026'], 0],
  ['ETH, SOL, XRP', '১ এপ্রিল – ৬ আগস্ট ২০২৬', Object.entries(F).find(([k]) => k.startsWith('before'))[1].all, H['ETH, SOL, XRP 2026-04-01 to 2026-08-06'], 0], ['ETH, SOL, XRP', '১৪ আগস্ট – ২০ ডিসে ২০২৬', Object.entries(F).find(([k]) => k.startsWith('after'))[1].all, H['ETH, SOL, XRP 2026-08-14 to 2026-12-20'], 1]];
const W = 1180, L = 330, R = 70, lo = 46, hi = 62, x = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R), row = 46;
function panel(y, title, sub, k, tone) {
  let s = `<text x="28" y="${y}" class="t">${title}</text><text x="28" y="${y + 27}" class="s">${sub}</text>`; const y0 = y + 52, y1 = y0 + T.length * row;
  for (let v = lo; v <= hi; v += 2) s += `<line x1="${x(v)}" x2="${x(v)}" y1="${y0}" y2="${y1}" stroke="${v === 50 ? '#8a96ab' : '#1e2633'}" stroke-width="${v === 50 ? 1.6 : 1}"/><text x="${x(v)}" y="${y1 + 20}" class="a" text-anchor="middle">${bn(v)}${v === 50 ? '%' : ''}</text>`;
  s += `<text x="${x(50)}" y="${y0 - 8}" class="a" text-anchor="middle">মুদ্রা ছোড়া</text>`;
  T.forEach((t, i) => { const q = t[k]['went back'], m = y0 + (i + 0.5) * row, c = tone(i);
    if (t[4]) s += `<rect x="14" y="${m - row / 2 + 2}" width="${W - 28}" height="${row - 4}" rx="7" fill="#ffffff" opacity="0.055"/>`;
    s += `<text x="28" y="${m - 3}" class="n">${t[1]}</text><text x="28" y="${m + 15}" class="a">${t[0]}</text><line x1="${x(q[1])}" x2="${x(q[2])}" y1="${m}" y2="${m}" stroke="${c}" stroke-width="2.5" stroke-linecap="round" opacity="0.75"/><circle cx="${x(q[0])}" cy="${m}" r="6.5" fill="${c}" stroke="#0a0e15" stroke-width="2"/><text x="${x(q[2]) + 12}" y="${m + 6}" class="v">${num(q[0])}%</text>`; });
  return s;
}
const blue = '#4c9aff', dead = '#ff9d4d', html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0a0e15}svg{display:block;font-family:'Noto Sans Bengali','Noto Sans',sans-serif}.t{font-size:23px;font-weight:700;fill:#f2f5fa}.s{font-size:15.5px;fill:#a9b4c6}.n{font-size:16.5px;fill:#e4e9f2}.a{font-size:13px;fill:#8a96ab}.v{font-size:17px;font-weight:700;fill:#f2f5fa}</style>
<svg width="${W}" height="720" viewBox="0 0 ${W} 720"><rect width="${W}" height="720" fill="#0a0e15"/>${panel(44, 'Settlement Snapback: আগস্টের পর আর নেই', 'শেষ ১০ সেকেন্ডের বড় ধাক্কার পরে পরের M5 ক্যান্ডেল কতবার উল্টো দিকে গেছে। দাগ: ৯৫% সীমা', 2, (i) => (i === 4 ? dead : blue))}
${panel(404, 'এক দিকে টানা গরম, তারপর উল্টো ফেরা: আগস্টের পরেও আছে', 'M1-এর টানা এক দিকের দৌড়ের পরে পরের M5 ক্যান্ডেল কতবার উল্টো দিকে গেছে। দাগ: ৯৫% সীমা', 3, () => blue)}</svg>`;
const b = await createRequire(import.meta.url)('playwright').chromium.launch(), p = await b.newPage({ viewport: { width: W, height: 720 }, deviceScaleFactor: 2 }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${HERE}png/result.png` }); await b.close();
