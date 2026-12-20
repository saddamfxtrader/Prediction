/*
 * The engine's descriptive numbers over real M5 candles, the way the app reads them: at every close
 * the newest 999 finished candles (src/data/timeframeEngine.js downloads 1000 with the running one),
 * and per minute of the running candle the frame's reading (the running candle made of the real M1
 * candles so far). A description of the past, no forecast.
 *   node mockups/doubles/tools/measure.mjs [--write]        development data (.data/dev.json)
 * Writes data/measures.json with --write. Never reads the sealed hold-out.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { doubleHistory, doubleReading } from '../../../src/analyzers/doubles.js';
import { group } from '../lib/candles.js';
import { efficiency } from '../../../src/analyzers/trendlines.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = process.env.DB_DATA ?? path.join(here, '../.data/dev.json');
if (file.includes('.sealed')) throw new Error('measure.mjs never reads the sealed hold-out: use tools/holdout.mjs');
const D = JSON.parse(fs.readFileSync(file));
const m1 = D.M1, m5 = group(m1, 300_000);
const KEPT = 999;
const days = m5.length / 288;

// one long run: every pattern ever born, and its life
const all = doubleHistory(m5, { all: true }).pats;
const count = (f) => all.filter(f).length;
const pc = (a, b) => +(100 * a / Math.max(1, b)).toFixed(1);
const confirmed = all.filter((p) => p.ci != null);
const life = {
  born: all.length, perDay: +(all.length / days).toFixed(2), tops: count((p) => p.s > 0), bottoms: count((p) => p.s < 0),
  confirmed: confirmed.length, confirmedPct: pc(confirmed.length, all.length),
  void: { over: count((p) => p.why === 'over'), third: count((p) => p.why === 'third'), time: count((p) => p.why === 'time') },
  failed: count((p) => p.st === 'failed'), failedPctOfConfirmed: pc(count((p) => p.st === 'failed'), confirmed.length),
  hit: count((p) => p.why === 'hit'), hitPctOfConfirmed: pc(count((p) => p.why === 'hit'), confirmed.length),
  stall: count((p) => p.why === 'stall'),
  confirmedAtBirth: count((p) => p.ci != null && p.ci <= p.born),
};
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };
const shape = {
  spanCandles: [0.1, 0.5, 0.9].map((p) => q(all.map((x) => x.bi - x.ai), p)),
  heightATR: [0.1, 0.5, 0.9].map((p) => +q(all.map((x) => x.h / x.a), p).toFixed(2)),
  armedToConfirm: [0.1, 0.5, 0.9].map((p) => q(confirmed.map((x) => x.ci - x.bi), p)),
};

// per close (rolling 999 windows) and per minute: what the chart shows
const minuteIdx = new Map(m1.map((r, i) => [r[0], i]));
const shown = { closes: 0, none: 0, armed: 0, confirmed: 0, finished: 0, devMinutes: 0, minutes: 0, live: { break: 0, over: 0, back: 0, hit: 0 } };
const byEr = { low: [0, 0], mid: [0, 0], high: [0, 0] }; // [closes, closes with a pattern]
let changes = 0, prevId = null, ms = 0, boxedCloses = 0;
let lastDev = null, bornShown = 0, bornSeenForming = 0; // a pattern shown at its birth, and whether its forming M was on the chart in the minute before
const devIds = new Set(); // second tops seen forming (by their first top), and whether a pattern with that first top was born
for (let e = KEPT; e < m5.length; e++) {
  const t0 = performance.now();
  const H = doubleHistory(m5.slice(e - KEPT, e));
  ms += performance.now() - t0;
  const R = doubleReading(H, null);
  const P = R?.pat ?? null;
  shown.closes++;
  if (!P) shown.none++; else if (P.st === 'armed') shown.armed++; else if (P.st === 'confirmed') shown.confirmed++; else shown.finished++;
  if ((P?.id ?? null) !== prevId) changes++;
  if (P?.st === 'armed' && H.pats.find((x) => x.id === P.id)?.born === H.n - 1) { bornShown++; if (lastDev === P.id.split('-')[0]) bornSeenForming++; }
  prevId = P?.id ?? null;
  if (H.pats.some((x) => x.s > 0 && x.st === 'armed') && H.pats.some((x) => x.s < 0 && x.st === 'armed')) boxedCloses++;
  const er = efficiency(m5, e - 1, 12) ?? 0, k = er < 0.15 ? 'low' : er < 0.4 ? 'mid' : 'high';
  byEr[k][0]++; if (P && (P.st === 'armed' || P.st === 'confirmed')) byEr[k][1]++;
  // the running candle, minute by minute
  const T = m5[e].t, i0 = minuteIdx.get(T);
  lastDev = null;
  if (i0 == null) continue;
  let prev = R, run = null;
  for (let m = 0; m < 5; m++) {
    const r = m1[i0 + m];
    if (!r || r[0] !== T + m * 60_000) break;
    run = run ? { t: T, o: run.o, h: Math.max(run.h, r[2]), l: Math.min(run.l, r[3]), c: r[4] } : { t: T, o: r[1], h: r[2], l: r[3], c: r[4] };
    const F = doubleReading(H, run, prev);
    shown.minutes++;
    if (F?.pat?.st === 'dev') { shown.devMinutes++; devIds.add(F.pat.id); }
    if (F?.pat?.live) shown.live[F.pat.live]++;
    prev = F;
  }
  lastDev = prev?.pat?.st === 'dev' ? prev.pat.id.split('-')[0] : null;
}
const bornByFirst = new Set(all.map((p) => p.id.split('-')[0]));
const devBecame = [...devIds].filter((id) => bornByFirst.has(id.split('-')[0])).length;
const out = {
  data: { from: new Date(m5[0].t).toISOString(), to: new Date(m5.at(-1).t).toISOString(), m5: m5.length, days: +days.toFixed(1) },
  life, shape,
  shown: {
    closes: shown.closes, nonePct: pc(shown.none, shown.closes), armedPct: pc(shown.armed, shown.closes), confirmedPct: pc(shown.confirmed, shown.closes),
    finishedPct: pc(shown.finished, shown.closes), devPctOfMinutes: pc(shown.devMinutes, shown.minutes),
    devEpisodes: devIds.size, devBecamePattern: devBecame, devBecamePct: pc(devBecame, devIds.size),
    bornShown, bornSeenFormingPct: pc(bornSeenForming, bornShown),
    livePctOfMinutes: Object.fromEntries(Object.entries(shown.live).map(([k, v]) => [k, pc(v, shown.minutes)])),
    changesPer100Closes: +(100 * changes / shown.closes).toFixed(1), boxedPct: pc(boxedCloses, shown.closes),
    aliveShownByEfficiency: Object.fromEntries(Object.entries(byEr).map(([k, [n, w]]) => [k, { closes: n, pct: pc(w, n) }])),
  },
  speed: { historyMsPerClose: +(ms / shown.closes).toFixed(3) },
};
console.log(JSON.stringify(out, null, 1));
if (process.argv.includes('--write')) fs.writeFileSync(path.join(here, '../data/measures.json'), JSON.stringify(out, null, 1));
