/*
 * How still the rows stand, over every second of the archive: the distance as shown (0.1 ATR steps, held past the rounding's edge: lib/rowFeed.js HOLD) beside the same number only rounded,
 * and how often it goes there and back within 5 s; the words and marks the same way; and that nothing changes at the very turn of a candle, before its finished candle is here.
 * → data/calm.json     ROWS_DATA=… node tools/calm.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOT, structuresAt, secondsAt, second } from '../lib/market.mjs';
import { TrendlineRowFeed, ROWS, HOLD } from '../lib/rowFeed.js';
const LATE = 2000, FROM = Date.parse('2026-12-04T21:00Z'), TO = Date.parse('2026-12-19T19:44Z');
if (!isMainThread) {
  let now = workerData.from; const seconds = secondsAt(0); seconds.bars.get = (t) => (t + 1000 <= now && t >= now - 600_000 ? second(t) : undefined);
  const feed = new TrendlineRowFeed({ seconds, hold: +(process.env.HOLD ?? HOLD) }), out = Object.fromEntries(ROWS.map(({ id }) => [id, { minutes: 0, held: 0, heldBack: 0, plain: 0, plainBack: 0, words: 0, wordsBack: 0, turn: 0, turnMoved: 0 }])), old = {};
  // a value that changed: counted, and once more when it is what it was up to 5 s before
  const see = (o, key, v, count, back) => { const h = (old[key] ??= []); if (h.length && h.at(-1).v !== v) { o[count]++; if (h.length > 1 && h.at(-2).v === v && now - h.at(-1).t <= 5000) o[back]++; } if (!h.length || h.at(-1).v !== v) h.push({ v, t: now }); if (h.length > 3) h.shift(); };
  for (; now < workerData.to; now += 1000) {
    feed.structures = structuresAt(now, LATE); const R = feed.value({ now });
    for (const { id, ms } of ROWS) {
      const o = out[id], r = R[id]; o.minutes += 1 / 60; if (!r) continue;
      const S = feed.tf[id], sig = JSON.stringify(r), c = now % ms;
      // the same lines, only rounded
      const P = S.feed.prev;
      r.lines.forEach((L, i) => { const id2 = P.lines[i].id, key = `${id} ${id2}`; see(o, `${key} x`, L.x, 'held', 'heldBack'); see(o, `${key} r`, S.plain.get(id2), 'plain', 'plainBack'); see(o, `${key} w`, `${L.st} ${L.live} ${L.sure}`, 'words', 'wordsBack'); });
      if (c >= 1000 && c < LATE && S.last !== undefined) // (the closing candle's last second comes at 0: a price, not a flicker)
        { o.turn++; if (S.last !== sig) o.turnMoved++; }
      S.last = sig;
    }
    for (const k of Object.keys(old)) if (now - old[k].at(-1).t > 7_200_000) delete old[k];
  }
  parentPort.postMessage(out);
} else {
  const n = 4, step = Math.ceil((TO - FROM) / n / 900_000) * 900_000, t0 = performance.now(), sum = {};
  for (const r of await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { from: FROM + i * step, to: Math.min(TO, FROM + (i + 1) * step) } }); w.on('message', ok); w.on('error', no); })))) for (const [id, o] of Object.entries(r)) for (const [k, v] of Object.entries(o)) (sum[id] ??= {})[k] = (sum[id][k] ?? 0) + v;
  for (const o of Object.values(sum)) { o.minutes = Math.round(o.minutes); for (const k of ['held', 'heldBack', 'plain', 'plainBack', 'words', 'wordsBack']) o[`${k}PerMinute`] = Math.round((1000 * o[k]) / o.minutes) / 1000; }
  if (!process.env.HOLD) fs.writeFileSync(path.join(ROOT, 'data/calm.json'), JSON.stringify(sum, null, 1)); console.log(sum, ((performance.now() - t0) / 1000).toFixed(0), 's');
}
