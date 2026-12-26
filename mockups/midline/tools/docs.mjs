/*
 * node mockups/midline/tools/docs.mjs : the README's picture → docs/pip-midline.png. Real moments, counted by the app's own engine (src/analyzers/midline.js, the
 * sources' own read() of src/data/midlineFeed.js) and drawn by its own code (src/ui/pipDraw.js). Reads .data/ (tools/fetch.mjs, tools/fast.mjs). The past of the order
 * book, the options, the open interest and the liquidations is not to be had: 17 votes then, 24 at the newest moment.
 */
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { page } from './server.mjs'; import { load, M5 } from '../lib/votes.mjs'; import { modelsAt } from '../lib/app.mjs';
import { ownMarks, ethMarks, advanceMark, premiumMark, ownAverage, countVotes, mark } from '../../../src/analyzers/midline.js'; import { SOURCES } from '../../../src/data/midlineFeed.js';
const DATA = new URL('../.data/', import.meta.url).pathname, read = (n) => JSON.parse(fs.readFileSync(`${DATA}${n}.json`, 'utf8')), bar = ([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv }), DAY = 864e5;
const D = load(), A = read('fast'), was = Object.fromEntries(['usdc', 'coinbase', 'dvol'].map((k) => [k, new Map(A[k])])), eth = new Map(D.E.map((k) => [k.t, k.c])), K = { M1: read('btc-M1').map(bar), M5: D.C, M15: read('btc-M15').map(bar) }, NEWEST = D.C.at(-1).t + M5;
function marksAt(T) {
  const i = D.at.get(T - M5), C = D.C.slice(i - 999, i + 1), list = (k, n) => Array.from({ length: n }, (_, j) => was[k].get(T - (n - j) * M5) ?? null), us = list('usdc', 48);
  const M = { ...ownMarks(C, T), ...ethMarks(C, C.slice(-300).map((b) => eth.get(b.t))), 18: ownAverage(list('dvol', 9), 9), 20: advanceMark(D.coins.map((m) => ({ openPrice: m.get(T - M5 - DAY), lastPrice: m.get(T - M5) }))), 26: premiumMark(C, list('coinbase', 48), us), 35: ownAverage(us, 20) };
  if (T !== NEWEST) return M;
  const now = D.NOW, ask = (name, said, kept = null) => SOURCES[name].read(JSON.parse(D.live[said]), { now, T, C, kept }), b = read('before'), o = ask('options', 'Options');
  Object.assign(M, ask('book', 'Order book').marks, ask('liquidations', 'Liquidations').marks, ask('perpetual', 'BTC perpetual', { at: T - M5, now: b }).marks, o.marks, SOURCES.funding.read({ result: { data: A.funding.map(([timestamp, interest_8h]) => ({ timestamp, interest_8h })) } }, { T }).marks); if (o.flip) M[19] = mark(C.at(-1).c, o.flip);
  return M;
}
const shown = [['buy', Date.UTC(2026, 11, 24, 6, 30), 132], ['sell', Date.UTC(2026, 11, 23, 14, 35), 78], ['equal', Date.UTC(2026, 11, 25, 18, 50), 160], ['now', NEWEST, 104]].map(([id, T, s]) => {
  const f = `${DATA}s-${T}.json`; if (!fs.existsSync(f) || JSON.parse(fs.readFileSync(f)).at(-1)[0] < T + s * 1000 - 5000) fs.writeFileSync(f, execFileSync('curl', ['-sS', '-m', '30', '--compressed', `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1s&limit=300&startTime=${T}`]));
  const M = marksAt(T), own = Object.fromEntries(Object.entries(ownMarks(D.C.slice(D.at.get(T - M5) - 999, D.at.get(T - M5) + 1), T))), secs = JSON.parse(fs.readFileSync(f)).map((k) => bar([k[0], +k[1], +k[2], +k[3], +k[4], +k[5], +k[9]]));
  return { id, count: countVotes(M), own: countVotes(own), wide: modelsAt(K, secs, T + s * 1000).wide };
});
shown.push({ id: 'part', count: shown.at(-1).own, wide: shown.at(-1).wide }); fs.writeFileSync(`${DATA}docs.json`, JSON.stringify(shown)); console.log(shown.map((m) => `${m.id} ${m.count.buy}/${m.count.sell}`).join(' · '));
const F = '/mockups/midline/.data/fonts/node_modules/@fontsource/', face = (dir, file, w, n) => `@font-face{font-family:${n};font-weight:${w};src:url(${F}${dir}/files/${file})}`;
const html = `<!doctype html><meta charset="utf-8"><style>${[400, 600, 700].map((w) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${w}-normal.woff2`, w, 'NB') + face('inter', `inter-latin-${w}-normal.woff2`, w, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0e14;font:400 16px/1.5 IN,NB,sans-serif}#s{width:1240px;padding:26px;display:grid;grid-template-columns:1fr 1fr;gap:18px 22px}figure{margin:0}figcaption{color:#aeb6c6;margin:0 0 6px}figcaption b{color:#fff}canvas{display:block;width:100%;border-radius:8px}</style><div id="s"></div><script type="module">
import * as S from '/mockups/midline/lib/scene.js'; import { drawPip } from '/src/ui/pipDraw.js'; await S.start(); const all = Object.fromEntries((await (await fetch('/mockups/midline/.data/docs.json')).json()).map((m) => [m.id, m])), at = (id) => all[id === 'off' ? 'now' : id];
const NONE = { bull: null, bear: null, neutral: null, lit: null };
const paint = (cv, id, whole) => { const off = id === 'off', m = at(id), base = off ? { ...m.wide, live: false, status: 'offline', market: NONE, dip: null, five: null } : m.wide, f = S.frameOf('wide'), big = document.createElement('canvas'); big.width = f.width; big.height = f.height;
  const L = drawPip(big.getContext('2d'), { ...base, midline: off ? null : m.count }, f), H = L.head, x = whole ? 0 : Math.round(H.x - 0.3 * H.h), w = whole ? f.width : Math.round(f.width * 0.62) - x, h = whole ? f.height : Math.ceil(H.y + 1.12 * H.h); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.fillStyle = '#05070b'; c.fillRect(0, 0, w, h); c.drawImage(big, x, 0, w, h, 0, 0, w, h); };
const say = { buy: 'BUY অনেক এগিয়ে', sell: 'SELL অনেক এগিয়ে', equal: 'দুটি সমান: কোনো কার্ড জ্বলে না', now: 'এখনকার মতো: ২৪টির ডেটা আছে', part: 'বাইরের সব উৎস বন্ধ: অ্যাপের নিজের ১১টি', off: 'ডেটা LIVE নয়' };
const add = (id, whole) => { const f = document.createElement('figure'), c = at(id).count, cv = document.createElement('canvas'); f.innerHTML = '<figcaption><b>' + say[id] + '</b>' + (id === 'off' ? '' : ' · BUY ' + c.buy + ', SELL ' + c.sell) + '</figcaption>'; paint(cv, id, whole); f.append(cv); document.getElementById('s').append(f); };
add('buy', true); add('sell', true); for (const id of ['equal', 'now', 'part', 'off']) add(id, false); window.ready = true;</script>`;
const { pg, close } = await page(html); await pg.locator('#s').screenshot({ path: new URL('../../../docs/pip-midline.png', import.meta.url).pathname }); await close();
