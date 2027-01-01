/*
 * node mockups/stretch-channels/tools/check.mjs : what the brief asks for, looked at by the machine → data/check.json (it ends with an error when one is not kept)
 *  pictures: every design at every moment, in the floating window and on the page, live and not: no number on it that could be a price; every candle whole over the design; without a design the app's own picture to the pixel.
 *  final: what was told as sure at a close (states, farthest values, what came after, divergences sure and cancelled) is told the same later, at 120 moments spread over the 16 days.
 */
import fs from 'node:fs'; import { page, FACES } from './server.mjs'; import * as S from '../lib/signals.mjs'; import { lanesAt } from '../lib/lanes.mjs'; import { AT } from '../lib/moments.mjs';
const out = {}, bad = [];
const p = await page(`<!doctype html><meta charset="utf-8"><style>${FACES}</style><script type="module">import * as S from '/mockups/stretch-channels/lib/scene.js'; import { IDS } from '/mockups/stretch-channels/lib/draw.js'; await S.start();
const data = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, px = (s) => +/([\\d.]+)px/.exec(s)[1], COLORS = [[34, 197, 139], [255, 83, 103], [138, 147, 166], [255, 255, 255]];
window.look = (id, name, size, live) => { const cv = document.createElement('canvas'), R = S.paint(cv, id, name, size, { live }), G = R.G, base = S.paint(document.createElement('canvas'), id, null, size, { live }), D = data(cv), w = cv.width, said = R.said.map((s) => s[0]); let seen = 0, hidden = 0;
  const plain = base.said.map((s) => s[0]), own = R.said.filter((s) => { const i = plain.indexOf(s[0]); if (i >= 0) { plain.splice(i, 1); return false; } return true; });
  if (live) G.objs.forEach((b, i) => { const x = Math.round(G.midOf(i)), y0 = G.py(Math.max(b.o, b.c)), y1 = G.py(Math.min(b.o, b.c)); if (x < G.area.x + G.slot || x > G.right || y1 - y0 < 9) return; for (const k of [0.25, 0.5, 0.75]) for (const dx of [-0.3, 0, 0.3]) { const q = 4 * (Math.round(y0 + k * (y1 - y0)) * w + Math.round(x + dx * G.slot)); seen++; if (!COLORS.some((c) => c.every((v, j) => Math.abs(v - D[q + j]) < 3))) hidden++; } });
  return { price: said.filter((s) => /\\d{2,3}[,. ]\\d{3}|\\d{4,}/.test(s)), seen, hidden, words: own.length, small: own.length ? Math.min(...own.map((s) => px(s[1]))) : null, width: w, kept: 1 - G.area.h / base.G.area.h }; };
window.same = (id, size, live) => { const a = document.createElement('canvas'), b = document.createElement('canvas'); S.paint(a, id, null, size, { app: true, live }); S.paint(b, id, null, size, { live }); const A = data(a), B = data(b); return A.length === B.length && A.every((v, i) => v === B[i]); };
window.IDS = IDS; window.ready = true;</script>`);
let same = 0; for (const id of Object.keys(AT)) for (const size of ['pip', 'board']) for (const live of [true, false]) if (await p.pg.evaluate((a) => window.same(...a), [id, size, live])) same++; else bad.push(`without a design another picture than the app's: ${id} ${size}`);
out['without a design: the app\'s own picture, to the pixel'] = `${same} of ${Object.keys(AT).length * 4}`; out.designs = {};
for (const d of await p.pg.evaluate(() => window.IDS)) { const r = { pictures: 0, prices: 0, 'candle points looked at': 0, hidden: 0 }; for (const id of Object.keys(AT)) for (const size of ['pip', 'board']) for (const live of [true, false]) { const q = await p.pg.evaluate((a) => window.look(...a), [id, d, size, live]); r.pictures++; r.prices += q.price.length; r['candle points looked at'] += q.seen; r.hidden += q.hidden; if (q.price.length) bad.push(`${d} ${id} ${size}: ${q.price}`); if (q.hidden) bad.push(`${d} ${id} ${size}: ${q.hidden} of a candle hidden`);
    if (id === 'main' && live) { const k = size === 'pip' ? 'floating window' : 'page'; r[k] = { "% of the chart's height": Math.round(100 * q.kept), 'words added': q.words, 'smallest letters, px of the picture': +q.small.toFixed(1) }; } } out.designs[d] = r; }
await p.close();
const C = S.candlesOf(JSON.parse(fs.readFileSync(new URL('../../trendlines/data/candles.json', import.meta.url)))), n = C.M5.length, seen = { states: 0, spells: 0, after: 0, sure: 0, cancelled: 0 }, other = { ...seen }; for (const k in other) other[k] = 0;
for (let k = 0; k < 120; k++) {
  const i = 1560 + Math.floor((k * (n - 1560 - 40)) / 120), early = lanesAt(C, C.M5[i].t + (1 + (k % 4)) * S.M1 + 2000), late = lanesAt(C, C.M5[i + 7 + (k % 30)].t + 2000, { back: 170 });
  early.lanes.forEach((a, q) => { const b = late.lanes[q], at = (l, t) => l.v[(t - l.t) / S.M5]; a.v.forEach((v, j) => { const t = a.t + j * S.M5; if (t < b.t) return; seen.states++; if (at(b, t) !== v) other.states++; });
    for (const s of a.spells.filter((x) => x.ended && x.t0 > Math.max(a.t, b.t))) { seen.spells++; const z = b.spells.find((x) => x.t0 === s.t0); if (!z || z.t1 !== s.t1 || z.v !== s.v || z.peak !== s.peak) other.spells++; if (s.after) { seen.after++; if (z?.after?.pct !== s.after.pct || z.after.n !== s.after.n) other.after++; } }
    for (const d of a.divs.filter((x) => x.st !== 'dev' && x.i > Math.max(a.t, b.t) + 3 * S.M5)) { const w = d.st; seen[w]++; if (!b.divs.some((x) => x.d === d.d && x.i === d.i && x.j === d.j && x.st === w)) other[w]++; } });
}
out['told as final, then told otherwise later'] = Object.fromEntries(Object.keys(seen).map((k) => [k, `${other[k]} of ${seen[k]}`])); for (const k in other) if (other[k]) bad.push(`${k}: ${other[k]} changed later`);
fs.writeFileSync(new URL('../data/check.json', import.meta.url), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); for (const b of bad.slice(0, 20)) console.log('✗', b); process.exitCode = bad.length ? 1 : 0;
