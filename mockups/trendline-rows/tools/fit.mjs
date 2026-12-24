/* The room for the rows in every shape of the window (in the ADX row's letters), and the widest each design ever gets: over every second of the archive, and in the worst case that could be. → data/fit.json   ROWS_DATA=… node tools/fit.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, structuresAt, secondsAt, modelAt } from '../lib/market.mjs';
import { TrendlineRowFeed } from '../lib/rowFeed.js';
import { drawRows, ROWS_OF } from '../lib/draw.js';
import { pip, recorder } from '../lib/record.mjs';
import { pictureFrame } from '../../../src/ui/videoPip.js';
const now = Date.parse('2026-12-06T06:58:20Z'), m = modelAt(now), b = modelAt(now, { board: true }), out = { shapes: {}, widest: {} };
const shapes = { ...Object.fromEntries([['2.39:1', 2.39], ['16:9', 16 / 9], ['1:1', 1], ['3:4', 0.75], ['9:16', 9 / 16], ['1:2.39', 1 / 2.39]].flatMap(([n, a]) => [300, 200].map((css) => { const f = pictureFrame(a, 2), w = a >= 1 ? css : css * 0.75; return [`${n} window ${w} px`, [m, { ...f, radius: (28 * f.width) / w }, w]]; }))),
  'dashboard 412 px phone': [b, { width: 1040, height: 1654, base: 1654, radius: 26, view: { offset: 0 } }, 396], 'dashboard 360 px phone': [b, { width: 1032, height: 1602, base: 1602, radius: 30, view: { offset: 0 } }, 344] };
let G0 = null;
for (const [name, [model, o, css]] of Object.entries(shapes)) { const c = recorder(); let g = null; globalThis.ROWS_ROOM = null; globalThis.ROWS_DRAW = (_, q) => { g = q; }; pip.drawPip(c, model, o); const s = 0.3 * g.line * g.k; out.shapes[name] = { adxShrunk: Math.round(1000 * g.k) / 1000, letterPx: Math.round((100 * s * css) / o.width) / 100, room: Math.round((10 * (g.right - g.area.x)) / s) / 10 }; G0 ??= { g, s }; }
const wide = (d, rows) => { const cc = recorder(), { g, s } = G0, G = { x: 0, right: 1e4, y: 0, pitch: 1.2 * s, s, colors: g.colors, width: (t) => g.measure(cc, t, s), text: (t) => g.measure(cc, t, s) }; const x = drawRows(cc, d, rows, G); return (x.x1 - x.x0) / s; };
const L = (o) => ({ d: 1, st: 'strong', n: 7, x: -0.6, live: 'pierce', sure: false, fails: 2, main: true, k: 0.1, b0: 20, at: [20, 9], brk: null, rt: null, bad: [], ...o }), worst = { lines: [L(), L({ d: -1, x: 0.6 }), L({ st: 'retest', live: null, sure: true, x: -18.3, brk: 5, rt: 2 })] };
for (const d of Object.keys(ROWS_OF)) out.widest[d] = { seen: 0, worst: Math.round(10 * wide(d, { M1: worst, M15: worst })) / 10 };
const feed = new TrendlineRowFeed(); // every 20th second (a line's words and numbers stand longer than that)
for (let t = Date.parse('2026-12-04T21:00:07Z'); t < Date.parse('2026-12-19T19:44Z'); t += 20_000) { Object.assign(feed, { structures: structuresAt(t, 2000), seconds: secondsAt(t) }); const rows = feed.value({ now: t }); for (const d of Object.keys(ROWS_OF)) { const w = wide(d, rows); if (w > out.widest[d].seen) out.widest[d].seen = Math.round(10 * w) / 10; } }
fs.writeFileSync(path.join(ROOT, 'data/fit.json'), JSON.stringify(out, null, 1)); console.table(out.shapes); console.table(out.widest);
