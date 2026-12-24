/*
 * Part 6: what already lies where the rows would go, on real moments (the middle of every fourth M5 candle, 2026-12-04 21:00 … 12-19 19:40 UTC), in the floating window (16:9) and on the
 * dashboard of a 412 px phone; and how far "make room" would move the chart. → data/clash.json      ROWS_DATA=… node tools/clash.mjs   (four workers, about a minute)
 */
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOT, modelAt, structuresAt, secondsAt } from '../lib/market.mjs';
import { TrendlineRowFeed } from '../lib/rowFeed.js';
import { drawRows, ROWS_OF } from '../lib/draw.js';
import { roomFor } from '../lib/room.js';
const FROM = Date.parse('2026-12-04T21:00Z'), TO = Date.parse('2026-12-19T19:40Z'), STEP = 1_200_000, IDS = Object.keys(ROWS_OF);
if (!isMainThread) {
  const { pip, recorder, hits } = await import('../lib/record.mjs'), { pictureFrame } = await import('../../../src/ui/videoPip.js');
  const f = pictureFrame(16 / 9, 2), radius = (28 * f.width) / 300, SHAPE = { pip: { ...f, radius }, dash: { width: 1040, height: 1654, radius: 26.25, base: 1654, view: { offset: 0 } } };
  const out = [];
  const feed = new TrendlineRowFeed();
  for (let now = workerData.from; now < workerData.to; now += STEP) {
    Object.assign(feed, { structures: structuresAt(now, 2000), seconds: secondsAt(now) }); const rows = feed.value({ now });
    for (const [shape, opts] of Object.entries(SHAPE)) {
      const m = modelAt(now, { board: shape === 'dash' }), c = recorder(); let g = null; globalThis.ROWS_ROOM = null; globalThis.ROWS_DRAW = (_, q) => { g = q; };
      pip.drawPip(c, m, opts); const drawn = c.out, s = 0.3 * g.line * g.k, rec = { now, shape, k: g.k, s, fits: {}, at: {} };
      for (const d of IDS) {
        const cc = recorder(), G = { x: g.area.x, right: g.right, y: g.area.y + 0.17 * g.line, pitch: 0.36 * g.line, s, colors: g.colors, width: (str) => g.measure(cc, str, s), text: (str) => g.measure(cc, str, s) };
        const b = drawRows(cc, d, rows, G), seen = { candle: 0, word: 0, level: 0, mark: 0 }, words = []; let cover = 0;
        for (const o of drawn) if (o.kind !== 'text' && !(o.x1 - o.x0 > 0.95 * opts.width && !o.line) && hits(o, b)) { seen[o.kind]++; if (o.kind === 'word') words.push(o.str); if (o.kind === 'candle') cover += (Math.min(o.x1, b.x1) - Math.max(o.x0, b.x0)) * (Math.min(o.y1, b.y1) - Math.max(o.y0, b.y0)); }
        rec.fits[d] = [(b.x1 - b.x0) / s, (G.right - G.x) / s]; rec.at[d] = { ...seen, words, cover: cover / ((b.x1 - b.x0) * (b.y1 - b.y0)) };
        // "make room": the same moment on the pressed scale
        const c2 = recorder(); let g2 = null; globalThis.ROWS_ROOM = roomFor(d); globalThis.ROWS_DRAW = (_, q) => { g2 = q; }; pip.drawPip(c2, m, opts); globalThis.ROWS_ROOM = null;
        const move = g.list.flatMap((q) => [q.h, q.l].map((p) => Math.abs(g2.py(p) - g.py(p)))), px = (q) => q.py(0) - q.py(1), left = c2.out.filter((o) => (o.kind === 'candle' || o.kind === 'word') && hits(o, b)).length;
        const still = c2.out.filter((o) => o.kind !== 'text' && !(o.x1 - o.x0 > 0.95 * opts.width && !o.line) && hits(o, b)); rec.at[d].room = { line: still.some((o) => o.kind === 'level'), mark: still.some((o) => o.kind === 'mark'), max: Math.max(...move) / g.line, mean: move.reduce((x, y) => x + y, 0) / move.length / g.line, press: 1 - px(g2) / px(g), left };
        // only the words step aside: which were moved, which found no place any more, and does anything else move
        if (d === 'D') {
          const c3 = recorder(); globalThis.ROWS_ROOM = roomFor(d, 'words'); globalThis.ROWS_DRAW = null; pip.drawPip(c3, m, opts); globalThis.ROWS_ROOM = null;
          const key = (o) => `${o.str} ${Math.round(o.x0)} ${Math.round(o.y0)}`, W0 = drawn.filter((o) => o.kind === 'word'), W3 = c3.out.filter((o) => o.kind === 'word'), had = new Set(W0.map(key)), now3 = new Set(W3.map(key)), bodies = (xs) => JSON.stringify(xs.filter((o) => o.kind === 'candle'));
          rec.words = { before: W0.length, after: W3.length, moved: W0.filter((o) => !now3.has(key(o))).length, came: W3.filter((o) => !had.has(key(o))).length, left: c3.out.filter((o) => o.kind === 'word' && hits(o, b)).length, candles: bodies(drawn) === bodies(c3.out) ? 0 : 1 };
        }
      }
      out.push(rec);
    }
  }
  parentPort.postMessage(out);
} else {
  const n = 4, step = Math.ceil((TO - FROM) / n / STEP) * STEP, t0 = performance.now();
  const all = (await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { from: FROM + 150_000 + i * step, to: Math.min(TO, FROM + (i + 1) * step) } }); w.on('message', ok); w.on('error', no); })))).flat();
  const pc = (xs, f) => Math.round((1000 * xs.filter(f).length) / xs.length) / 10, q = (xs, p) => { const y = [...xs].sort((a, b) => a - b); return Math.round(100 * y[Math.min(y.length - 1, Math.floor(p * y.length))]) / 100; };
  const sum = { moments: all.length / 2, from: FROM, to: TO, everyMinutes: STEP / 60_000 };
  for (const shape of ['pip', 'dash']) { const xs = all.filter((r) => r.shape === shape); sum[shape] = { letter: xs[0].s, shrunk: pc(xs, (r) => r.k < 1), designs: Object.fromEntries(IDS.map((d) => { const at = xs.map((r) => r.at[d]); return [d, {
    candle: pc(at, (a) => a.candle), candleOverTenth: pc(at, (a) => a.cover > 0.1), candleAreaMean: Math.round(1000 * at.reduce((x, a) => x + a.cover, 0) / at.length) / 10, word: pc(at, (a) => a.word), level: pc(at, (a) => a.level), otherMarks: pc(at, (a) => a.mark), clear: pc(at, (a) => !a.candle && !a.word && !a.level && !a.mark), noCandleNoWord: pc(at, (a) => !a.candle && !a.word),
    width: { median: q(xs.map((r) => r.fits[d][0]), 0.5), p95: q(xs.map((r) => r.fits[d][0]), 0.95), max: q(xs.map((r) => r.fits[d][0]), 1), of: q(xs.map((r) => r.fits[d][1]), 0) },
    room: { moved: pc(at, (a) => a.room.press > 0.001), pressMedian: q(at.map((a) => 100 * a.room.press), 0.5), pressMean: q([at.reduce((x, a) => x + 100 * a.room.press, 0) / at.length], 0), pressMax: q(at.map((a) => 100 * a.room.press), 1), maxMoveMedian: q(at.map((a) => a.room.max), 0.5), maxMoveP95: q(at.map((a) => a.room.max), 0.95), meanMove: q([at.reduce((x, a) => x + a.room.mean, 0) / at.length], 0), stillCovered: pc(at, (a) => a.room.left), levelLeft: pc(at, (a) => a.room.line), marksLeft: pc(at, (a) => a.room.mark) } }]; })) }; }
  for (const shape of ['pip', 'dash']) { const xs = all.filter((r) => r.shape === shape).map((r) => r.words), add = (k) => xs.reduce((a, x) => a + x[k], 0); sum[shape].wordsStepAside = { design: 'D', moments: xs.length, changed: pc(xs, (x) => x.moved), words: add('before'), movedWords: add('moved'), lostWords: add('before') - add('after'), stillOnRows: pc(xs, (x) => x.left), candlesMoved: add('candles') }; }
  sum.words = {}; for (const r of all.filter((x) => x.shape === 'pip')) for (const w of new Set(r.at.A.words)) sum.words[w] = (sum.words[w] ?? 0) + 1;
  fs.writeFileSync(path.join(ROOT, 'data/clash.json'), JSON.stringify(sum, null, 1)); console.log(JSON.stringify(sum, null, 1).replace(/\n {5,}/g, ' ')); console.log(((performance.now() - t0) / 1000).toFixed(0), 's');
}
