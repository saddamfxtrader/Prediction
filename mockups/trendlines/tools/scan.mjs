/*
 * Finds real moments for the mockup (M5 closes in mockups/trendlines/data/candles.json) and the
 * engine's measures over all of them. At every close the engine reads the newest 999 finished
 * candles, exactly as the app would (src/data/timeframeEngine.js downloads 1000 with the running one).
 *
 *   node mockups/trendlines/tools/scan.mjs            prints the picks and the measures
 *   node mockups/trendlines/tools/scan.mjs --write    also writes data/picks.json and data/measures.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { trendlineHistory, trendlineReading, TL_FAIL, TL_TOUCH } from '../../../src/analyzers/trendlines.js';
import { atrSeries } from '../../../src/analyzers/range.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const D = JSON.parse(fs.readFileSync(path.join(here, '../data/candles.json')));
const m5 = D.M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const M1_FROM = D.M1[0][0] + 1000 * 60_000; // the M1 engines need 999 finished M1 candles before T
const KEPT = 999;

// ---- every close: the reading (what the chart would show) ----
const steps = [];
for (let e = KEPT; e < m5.length; e++) {
  const H = trendlineHistory(m5.slice(e - KEPT, e));
  const R = trendlineReading(H, null);
  steps.push({ T: m5[e].t, e, H, R });
}

// ---- picks: moments that show each case, with the M1 data the full picture needs ----
const ok = (s) => s.T >= M1_FROM && s.e < m5.length - 1;
const pick = {};
const best = (name, s, score) => { if (ok(s) && score > (pick[name]?.score ?? -Infinity)) pick[name] = { T: s.T, score }; };
for (const s of steps) {
  const R = s.R, lines = R?.lines ?? [];
  const main = (d) => lines.find((L) => L.main && L.d === d);
  const er = s.H.er ?? 0;
  for (const d of [1, -1]) {
    const L = main(d), other = main(-d);
    if (L && !other && lines.length === 1 && L.touches.filter((b) => b < 28).length >= 3 && L.b0 < 26 && L.touches.at(-1) <= 2)
      best(d > 0 ? 'up' : 'down', s, L.touches.length * 10 + er * 20 - L.b0 * 0.2);
  }
  // a choppy market: inefficient closes, ranges, and the engine shows nothing (or a lone line)
  if (er < 0.12) best('chop', s, -lines.length * 10 - er * 50 + (s.e % 7 === 0 ? 0.1 : 0));
  for (const L of lines) {
    if (L.st === 'broken' && L.sure && L.brk != null && L.brk <= 2) {
      const H = s.H.lines.find((x) => x.id === L.id);
      const run = Math.abs(s.H.c - (H.ap + H.slope * (s.H.n - 1 - H.ai))) / s.H.atr;
      best('breakout', s, run * 10 + L.touches.length - L.brk * 2);
    }
    if (L.st === 'retest' && L.rt != null && L.rt <= 1) best('retest', s, L.touches.length * 5 - L.rt);
    if (L.main && L.fails.length && L.fails[0] <= 3 && L.fails[0] >= 1) best('falsebreak', s, L.touches.length * 5 - L.fails[0]);
  }
}

// ---- measures over every line the engine made (all closes, one long run) ----
const H = trendlineHistory(m5, { all: true });
const atr = atrSeries(m5);
const lines = H.lines;
let touchesAfterBirth = 0, held = 0, breaks = 0, fails = 0, retests = 0, real = 0;
for (const L of lines) {
  const priceAt = (i) => L.ap + L.slope * (i - L.ai);
  for (const i of L.touches.filter((x) => x > L.born)) {
    touchesAfterBirth++;
    // held: within 6 candles price went 1 ATR away from the line on its side before any close beyond it
    for (let k = i + 1; k <= Math.min(m5.length - 1, i + 6); k++) {
      const b = m5[k], v = priceAt(k), a = atr[k];
      if (L.d * (b.c - v) < 0) break;
      if (L.d * ((L.d > 0 ? b.h : b.l) - v) >= a) { held++; break; }
    }
  }
  fails += L.fails.length;
  breaks += L.fails.length + (L.brk != null || L.rt != null || (L.end != null && L.st === 'dead' && L.sure) ? 1 : 0);
  if (L.rt != null) retests++;
  if (L.sure) real++;
}
const shown = {};
let churn = 0, prev = {};
for (const s of steps) {
  const n = s.R?.lines.length ?? 0;
  shown[n] = (shown[n] ?? 0) + 1;
  for (const d of [1, -1]) {
    const id = s.R?.lines.find((L) => L.main && L.d === d)?.id ?? null;
    if (id && prev[d] && id !== prev[d]) churn++;
    prev[d] = id;
  }
}
const chop = steps.filter((s) => (s.H.er ?? 1) < 0.15), chopN = chop.reduce((a, s) => a + (s.R?.lines.filter((L) => L.main).length ?? 0), 0) / Math.max(1, chop.length);
const trendy = steps.filter((s) => (s.H.er ?? 0) >= 0.4), trendN = trendy.reduce((a, s) => a + (s.R?.lines.filter((L) => L.main).length ?? 0), 0) / Math.max(1, trendy.length);
const measures = {
  candles: m5.length, from: new Date(m5[0].t).toISOString(), to: new Date(m5.at(-1).t).toISOString(), closes: steps.length,
  lines: lines.length, perDay: +(lines.length / (m5.length / 288)).toFixed(1),
  touchesDist: lines.reduce((o, L) => ({ ...o, [L.touches.length]: (o[L.touches.length] ?? 0) + 1 }), {}),
  touchesAfterBirth, heldShare: +(held / Math.max(1, touchesAfterBirth)).toFixed(3),
  breaks, falseBreaks: fails, falseShare: +(fails / Math.max(1, breaks)).toFixed(3), realBreaks: real, retests, retestShare: +(retests / Math.max(1, real)).toFixed(3),
  shownPerClose: shown, mainChangesPer100: +((churn / steps.length) * 100).toFixed(1),
  mainLinesChoppy: +chopN.toFixed(2), mainLinesTrending: +trendN.toFixed(2), choppyCloses: chop.length, trendingCloses: trendy.length,
  touchTolATR: TL_TOUCH, failBars: TL_FAIL.bars,
};
console.log(JSON.stringify(measures, null, 1));
for (const [k, v] of Object.entries(pick)) console.log(k.padEnd(11), new Date(v.T).toISOString(), v.score.toFixed(1));
if (process.argv.includes('--write')) {
  fs.writeFileSync(path.join(here, '../data/picks.json'), JSON.stringify(pick, null, 1));
  fs.writeFileSync(path.join(here, '../data/measures.json'), JSON.stringify(measures, null, 1));
}
