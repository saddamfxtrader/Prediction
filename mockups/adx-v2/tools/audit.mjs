/*
 * Step 1: measures the present engine as data/plan.json says, on Train and Validation (Final stays sealed).
 *   node mockups/adx-v2/tools/audit.mjs M5     → data/audit-M5.json   (run the three timeframes at the same time)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, GAP, load, trendless, objects } from '../lib/candles.js';
import { engineNets } from '../lib/engine.js';
import { SIZES, atrRef, measureTruth, truthOf, runs, median } from '../lib/truth.js';
import * as S from '../lib/score.js';
import { lifeAt } from '../../../src/analyzers/trendLife.js';
import { TREND_LEAN, TREND_BEHIND, trendReading, trendStrength, trendTools, trendNets } from '../../../src/analyzers/trend.js';

const tf = process.argv[2] ?? 'M5', k = load(tf), ref = atrRef(k), P = S.parts(k), DEPTHS = ['micro', 'middle', 'main'];
const col = (x, d) => { const v = new Int8Array(x.length / 3); for (let i = 0; i < v.length; i++) v[i] = x[3 * i + d]; return v; };
const nets = await engineNets(tf), V = DEPTHS.map((_, d) => col(nets, d)), side = V.map((v) => S.sidesOf(v.map((x) => (x === -128 ? 0 : x)), TREND_LEAN));
const yard = measureTruth(k, ref), T = Object.fromEntries(Object.keys(SIZES).map((id) => [id, truthOf(k, ref, yard[id])]));
const out = { tf, candles: k.n, scored: P.all.reduce((s, [a, b]) => s + b - a, 0), yard, truth: {} };
for (const id of Object.keys(SIZES)) out.truth[id] = { trends: T[id].trends.length, lasts: median(T[id].trends.map((r) => r.to - r.from + 1)), sideways: S.pct(T[id].side.reduce((s, x) => s + (x ? 0 : 1), 0), k.n) };

// 1. every depth against every size: which trend does it really follow?
out.matrix = Object.fromEntries(DEPTHS.map((d, j) => [d, Object.fromEntries(['now3', 'now7', 'now12', 'middle', 'main'].map((id) => [SIZES[id], S.shares(S.counts(side[j], T[id].side, P.all))]))]));

// 2. each depth against the trend it should show
const ranged = (a, b, f) => S.boot(k, P.all, (r) => f(S.counts(a, b, r)));
const natr = Float64Array.from(ref, (x, i) => x / k.c[i]), cut = (() => { const s = natr.filter(Number.isFinite).sort(); return [s[Math.floor(s.length / 3)], s[Math.floor((2 * s.length) / 3)]]; })();
const month = {}; k.t.forEach((t, i) => { (month[new Date(t).toISOString().slice(0, 7)] ??= [i, i])[1] = i; });
const way = new Int8Array(k.n);
for (const [a, b] of Object.values(month)) { const r = k.c[b] / k.o[a] - 1; way.fill(r > 0.05 ? 1 : r < -0.05 ? -1 : 0, a, b + 1); }
const slices = { quiet: natr.map((x) => (x <= cut[0] ? 1 : 0)), wild: natr.map((x) => (x >= cut[1] ? 1 : 0)), risingMonths: way.map((x) => (x > 0 ? 1 : 0)), fallingMonths: way.map((x) => (x < 0 ? 1 : 0)) };
out.target = {}; out.own = {}; out.against = {};
DEPTHS.forEach((d, j) => {
  const t = T[d], s = side[j], c = S.counts(s, t.side, P.all);
  out.target[d] = { size: SIZES[d], ...S.shares(c), confusion: c,
    range95: { right: ranged(s, t.side, (x) => [x.right, x.right + x.wrong + x.blind]), wrong: ranged(s, t.side, (x) => [x.wrong, x.right + x.wrong + x.blind]), false: ranged(s, t.side, (x) => [x.fake, x.fake + x.flat]) },
    timing: S.timing(s, t.trends, k, P.all),
    train: S.shares(S.counts(s, t.side, P.train)), val: S.shares(S.counts(s, t.side, P.val)),
    slices: Object.fromEntries(Object.entries(slices).map(([n, use]) => [n, S.shares(S.counts(s, t.side, P.all, use))])) };
  const own = ['now3', 'now7', 'now12'][j];
  out.own[d] = { size: SIZES[own], ...S.shares(S.counts(s, T[own].side, P.all)), timing: S.timing(s, T[own].trends, k, P.all) };
  // the same share of false sides, asked of EMA(L)'s slope
  const f = S.shares(S.counts(s, t.side, P.train)).false, e = S.emaSlope(k, ref, SIZES[d]), es = S.sidesOf(e, S.limitFor(e, t.side, P.train, f)), rs = S.randomSides(s);
  out.against[d] = { ema: { ...S.shares(S.counts(es, t.side, P.all)), timing: S.timing(es, t.trends, k, P.all), stable: S.stability(es, P.all) }, random: S.shares(S.counts(rs, t.side, P.all)) };
});

// 3. the lines themselves
out.stable = Object.fromEntries(DEPTHS.map((d, j) => [d, S.stability(side[j], P.all)]));
out.after = Object.fromEntries(DEPTHS.map((d, j) => [d, S.after(side[j], k, ref, SIZES[d], P.all)]));
const both = (a, b) => { let n = 0, same = 0; for (const [x, y] of P.all) for (let i = x; i < y; i++) if (side[a][i] && side[b][i]) { n++; if (side[a][i] === side[b][i]) same++; } return S.pct(same, n); };
const lead = (a, b) => { // a new side of the larger one: how many candles before did the smaller one start the same way (0: with it; null: not on that side)
  const v = []; let not = 0, n = 0;
  for (const r of runs(side[b], P.all[0][0], P.all[0][1])) { n++; let i = r.from; if (side[a][i] !== r.dir) { not++; continue; } while (side[a][i - 1] === r.dir) i--; v.push(r.from - i); }
  return { median: median(v), within3: S.pct(v.filter((x) => x <= 3).length, n), notOnIt: S.pct(not, n) };
};
out.apart = { lastsRatio: { middleToMicro: +(out.stable.middle.lasts / out.stable.micro.lasts).toFixed(2), mainToMiddle: +(out.stable.main.lasts / out.stable.middle.lasts).toFixed(2) },
  same: { microMiddle: both(0, 1), middleMain: both(1, 2), microMain: both(0, 2) }, lead: { microBeforeMiddle: lead(0, 1), middleBeforeMain: lead(1, 2) } };

// 4. "about to": came true, how long before (trendLife.js); true: about to start: of all, a true trend that way was on; about to end: of those in a true trend, it ended within L/4 candles
out.early = Object.fromEntries(DEPTHS.map((d, j) => {
  const life = []; let prev = null;
  for (let i = P.all[0][0]; i < k.n; i++) life[i] = prev = lifeAt(prev, V[j][i]);
  const sig = (name) => { let n = 0, hit = 0, truly = 0, of = 0; const ahead = [];
    for (const [a, b] of P.all) for (let i = a + 1; i < b - 40; i++) {
      const q = life[i], p = life[i - 1];
      if (q.phase !== name || (p.phase === name && p.dir === q.dir)) continue;
      n++;
      const want = name === 'build' ? (x) => x.side === q.dir : (x) => x.side !== q.side;
      let w = 1; while (w <= 40 && !want(life[i + w])) w++;
      if (w <= 3) { hit++; ahead.push(w); }
      if (name === 'build') { of++; if (T[d].side[i] === q.dir) truly++; } else if (T[d].side[i] === q.side) { of++; let e = i; while (e < b && T[d].side[e] === q.side) e++; if (e - i <= SIZES[d] / 4) truly++; }
    }
    return { n, cameTrue: S.pct(hit, n), candlesBefore: median(ahead), true: S.pct(truly, of), of }; };
  return [d, { aboutToStart: sig('build'), aboutToEnd: sig('fade') }];
}));

// 5. the ladder laid on the number
const step = (v) => { const a = Math.abs(v); return Math.sign(v) * (a >= 60 ? 3 : a >= 35 ? 2 : a >= 15 ? 1 : 0); };
out.ladder = Object.fromEntries(DEPTHS.map((d, j) => { let moves = 0, jumps = 0, big = 0, n = 0; for (const [a, b] of P.all) for (let i = a + 1; i < b; i++) { const x = Math.abs(step(V[j][i]) - step(V[j][i - 1])); n++; if (x) moves++; if (x > 1) jumps++; if (x > 2) big++; } return [d, { stepsPer100: +((100 * moves) / n).toFixed(1), skipped: S.pct(jumps, moves), skipped2: S.pct(big, moves) }]; }));

// 6. no trend at all: the same candles mirrored at random
const noise = trendless(k, 7), nn = await engineNets(tf, 7), nref = atrRef(noise);
out.noise = Object.fromEntries(DEPTHS.map((d, j) => {
  const v = col(nn, j), s = S.sidesOf(v.map((x) => (x === -128 ? 0 : x)), TREND_LEAN), t = truthOf(noise, nref, yard[d]), abs = (x) => median(Float64Array.from(x.subarray(P.all[0][0])).map(Math.abs));
  return [d, { stable: S.stability(s, P.all), against: S.shares(S.counts(s, t.side, P.all)), medianNumber: { real: abs(V[j]), noise: abs(v) }, strong60: { real: S.pct(V[j].reduce((q, x) => q + (Math.abs(x) >= 60 && x !== -128 ? 1 : 0), 0), k.n), noise: S.pct(v.reduce((q, x) => q + (Math.abs(x) >= 60 && x !== -128 ? 1 : 0), 0), k.n) } }];
}));

// 7. why: what a wrong or a short-lived side really was
out.why = Object.fromEntries(DEPTHS.map((d, j) => {
  let wrong = 0, small = 0; // wrong against the size asked for, but right about a smaller move
  for (const [a, b] of P.all) for (let i = a; i < b; i++) { const t = T[d].side[i]; if (t && side[j][i] === -t) { wrong++; if (['now3', 'now7', 'now12', 'middle'].some((id) => SIZES[id] < SIZES[d] && T[id].side[i] === side[j][i])) small++; } }
  let n = 0, barely = 0, spike = 0, dips = 0, gaps = 0;
  const R = runs(side[j], P.all[0][0], P.all[0][1]);
  R.forEach((r, q) => {
    if (r.to - r.from + 1 <= 3) {
      n++;
      let peak = 0; for (let i = r.from; i <= r.to; i++) peak = Math.max(peak, Math.abs(V[j][i]));
      if (peak < 25) barely++;
      const L = [3, 7, 12][j]; let path = 0, big = 0; for (let i = r.from - L + 1; i <= r.from; i++) { const x = Math.abs(k.c[i] - k.c[i - 1]); path += x; big = Math.max(big, x); }
      if (big > 0.6 * path) spike++;
    }
    const p = R[q - 1];
    if (p && p.dir === r.dir && r.from - p.to - 1 <= 3) { gaps++; let low = 99; for (let i = p.to + 1; i < r.from; i++) low = Math.min(low, r.dir * V[j][i]); if (low >= 5) dips++; }
  });
  return [d, { wrongButRightAboutASmallerMove: S.pct(small, wrong), shortLived: n, barelyOverTheLimit: S.pct(barely, n), oneBigCandle: S.pct(spike, n), cameBack: gaps, cameBackAfterASmallDip: S.pct(dips, gaps) }];
}));

// 8. the card's one reading, the app's own code at every 197th / 41st / 23rd candle (M1 / M5 / M15) (README: 55 – 61 % leaning without a trend)
{
  const s = new Int8Array(k.n), use = new Uint8Array(k.n), every = { M1: 197, M5: 41, M15: 23 }[tf], states = {}; let q = 0;
  for (const [a, b] of P.all) for (let i = a; i < b; i += every) { const r = trendReading(trendStrength(objects(k, i - TREND_BEHIND, i + 1))); s[i] = r.dir; use[i] = 1; q++; states[r.state] = (states[r.state] ?? 0) + 1; }
  out.reading = { candles: q, states: Object.fromEntries(Object.entries(states).map(([n, x]) => [n, S.pct(x, q)])), ...Object.fromEntries(['now12', 'middle', 'main'].map((id) => [SIZES[id], S.shares(S.counts(s, T[id].side, P.all, use))])) };
}

// 10. does a bigger number mean a truer trend? per strength: how often a true trend that way was on, and the move after (L candles, ATRref)
out.strength = Object.fromEntries(DEPTHS.map((d, j) => [d, [[15, 35], [35, 60], [60, 100]].map(([lo, hi]) => {
  const own = T[['now3', 'now7', 'now12'][j]].side, L = SIZES[d]; let n = 0, asked = 0, mine = 0, against = 0, went = 0, sum = 0;
  for (const [a, b] of P.all) for (let i = a; i < b - L; i++) { const v = V[j][i], x = Math.abs(v); if (x < lo || x >= hi) continue; const s = Math.sign(v), z = (s * (k.c[i + L] - k.c[i])) / ref[i]; n++; if (T[d].side[i] === s) asked++; if (T[d].side[i] === -s) against++; if (own[i] === s) mine++; if (z > 0) went++; sum += z; }
  return { from: lo, n, trueTrend: S.pct(asked, n), against: S.pct(against, n), trueOfOwnSize: S.pct(mine, n), wentItsWay: S.pct(went, n), move: +(sum / n).toFixed(3) };
})]));

// 11. the limit: how big a number has to be to come up only 10 % of the time without any trend
out.limit = Object.fromEntries(DEPTHS.map((d, j) => { const v = Float64Array.from(col(nn, j).subarray(P.all[0][0]), Math.abs).sort(); return [d, { now: TREND_LEAN, noiseMedian: v[v.length >> 1], noise90: v[Math.floor(0.9 * v.length)] }]; }));

// 12. another twin without a trend (another seed): is the likeness chance?
if (tf !== 'M1') { const n2 = await engineNets(tf, 8); out.noise2 = Object.fromEntries(DEPTHS.map((d, j) => [d, S.stability(S.sidesOf(col(n2, j).map((x) => (x === -128 ? 0 : x)), TREND_LEAN), P.all)])); }

// 13. opened again: are the chart's closed candles drawn as before? (the M5 lines: a fresh list of 999 candles against the one that ran on)
if (tf === 'M5') {
  let n = 0, number = 0, sideDiff = 0, phase = 0; const life = DEPTHS.map(() => []);
  DEPTHS.forEach((_, j) => { let p = null; for (let i = GAP; i < k.n; i++) life[j][i] = p = lifeAt(p, V[j][i]); });
  for (let q = 0; q < 60; q++) {
    const e = 5000 + Math.floor(((k.n - 5000) * q) / 60), first = e - 998, rows = trendNets(trendTools(objects(k, first, e + 1)), {}), p = [null, null, null];
    rows.forEach((r) => { const i = first + Math.round((r.t - k.t[first]) / 300_000); DEPTHS.forEach((d, j) => { p[j] = lifeAt(p[j], r[d]); if (i < e - 60) return; n++; const w = life[j][i]; if (w.v !== r[d]) number++; if (w.side !== p[j].side) sideDiff++; if (w.phase !== p[j].phase) phase++; }); });
  }
  out.reload = { shownCandles: n, numberDiffers: S.pct(number, n), sideDiffers: S.pct(sideDiff, n), phaseDiffers: S.pct(phase, n) };
}

// 9. does the yardstick decide? the same shares with another ZigZag and another sideways limit
out.sensitivity = Object.fromEntries(DEPTHS.map((d, j) => [d, Object.fromEntries([['m x0.8', 0.8, 1], ['m x1.25', 1.25, 1], ['limit x0.75', 1, 0.75], ['limit x1.25', 1, 1.25]].map(([n, a, l]) => {
  const y = truthOf(k, ref, { ...yard[d], m: yard[d].m * a }, l); return [n, S.shares(S.counts(side[j], y.side, P.all))]; }))]));
fs.writeFileSync(path.join(ROOT, `data/audit-${tf}.json`), JSON.stringify(out, null, 1));
console.log(tf, 'done');
