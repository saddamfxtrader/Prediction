/*
 * Three checks of the ground under the pictures → data/agree.json      ROWS_DATA=… node tools/agree.mjs
 *  1. the brief's own table (how many lines at the last 1,501 closes, does a line ever move), made again with the untouched engine;
 *  2. every minute made of its 1-second candles against the exchange's own M1 candle;
 *  3. what the rows say (lib/rowFeed.js) against the engine called directly, the running candle made here another way: 60 stretches of 300 seconds, right across the closes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, C, MS, second, finished, structuresAt, secondsAt } from '../lib/market.mjs';
import { TrendlineRowFeed } from '../lib/rowFeed.js';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';
const out = { table: {}, minutes: { compared: 0, different: 0, secondsWithoutTrade: 0 }, rows: { seconds: 0, lines: 0, live: 0, different: 0, distanceOff: 0 } };
for (const id of ['M1', 'M15']) {
  const k = C[id], t = { none: 0, one: 0, two: 0, three: 0, moved: 0 }; let prev = new Map();
  for (let e = k.length - 1500; e <= k.length; e++) {
    const H = trendlineHistory(k.slice(Math.max(0, e - 999), e)), now = new Map(H.lines.map((x) => [x.id, [x.ap, x.bp, x.slope].join()]));
    t[['none', 'one', 'two', 'three'][trendlineReading(H)?.lines.length ?? 0]]++; for (const [i, v] of now) if (prev.has(i) && prev.get(i) !== v) t.moved++; prev = now;
  }
  out.table[id] = t;
}
/** The candle over [t0, end) from the seconds alone. */
const made = (t0, end) => { let o = null, h = -Infinity, l = Infinity, c = null; for (let t = t0; t < end; t += 1000) { const b = second(t); if (!b) return null; if (!b.n) { out.minutes.secondsWithoutTrade += end - t0 === 60_000 && !out.rows.seconds ? 1 : 0; continue; } o ??= b.o; h = Math.max(h, b.h); l = Math.min(l, b.l); c = b.c; } return c === null ? null : { o, h, l, c }; };
for (const k of C.M1) { const b = second(k.t) && made(k.t, k.t + 60_000); if (!b) continue; out.minutes.compared++; if (b.o !== k.o || b.h !== k.h || b.l !== k.l || b.c !== k.c) out.minutes.different++; }
const from = Date.parse('2026-12-04T21:00Z'), step = Math.floor((Date.parse('2026-12-19T19:30Z') - from) / 60_000 / 60) * 60_000;
for (let s = 0; s < 60; s++) {
  const feed = new TrendlineRowFeed(), prev = {}, H = {}, a = from + s * step + (s % 4) * 37_000;
  for (let now = a; now < a + 300_000; now += 1000) {
    Object.assign(feed, { structures: structuresAt(now, 2000), seconds: secondsAt(now) }); const rows = feed.value({ now }); out.rows.seconds++;
    for (const id of ['M1', 'M15']) {
      const list = finished(id, now - 2000), t = list.at(-1).t; if (H[id]?.t !== t) { H[id] = { t, h: trendlineHistory(list) }; prev[id] = null; }
      const open = t + MS[id], run = now > open ? made(open, Math.min(now, open + MS[id])) : null, R = trendlineReading(H[id].h, run, prev[id]); prev[id] = R;
      const said = (rows[id]?.lines ?? []).map((L) => [L.d, L.st, L.n, L.sure, L.live, L.fails, L.brk, L.rt].join()).join('|'), is = (R?.lines ?? []).map((L) => [L.d, L.st, L.touches.length, L.sure, L.live, L.fails.length, L.brk, L.rt].join()).join('|');
      if (said !== is) out.rows.different++;
      (R?.lines ?? []).forEach((L, i) => { out.rows.lines++; if (L.live) out.rows.live++; const x = ((run ? run.c : H[id].h.c) - (L.p0 + L.s * (L.b0 + (run ? 1 : 0)))) / R.a; if (!L.live && Math.abs(x - rows[id].lines[i].x) > 0.1501) out.rows.distanceOff++; }); // (rounded to 0.1 and held for one step)
    }
  }
}
fs.writeFileSync(path.join(ROOT, 'data/agree.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
