/*
 * Would other markets' volume help? The whole search again (M5 and M15 evidence only) with BTCUSDT futures, spot + futures, BTCFDUSD spot (from 2023-08),
 * beside the same search with spot alone, each against its own shuffled days.   node tools/sources.mjs <source> <shuffles> [from]  → .work/source-<source>.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { kept, load, ROOT, RSI_ROOT } from '../lib/candles.js';
import { market, real, twin, other, added, shuffled, series, zeroFee } from '../lib/flow.js';
import { evidence } from '../lib/evidence.js';
import { bench, sheet, search, maskOf, worth, LEARN } from '../lib/search.js';

const [what = 'spot', times = '0', from = '0'] = process.argv.slice(2), M = market('work'), R = kept('work-rows'), atr = kept('work-state', RSI_ROOT).atr;
const spot = { ...real(M), m1: null }, F = { spot: () => spot, 'spot-late': () => spot, futures: () => other(M, load('F5')), both: () => added(spot, other(M, load('F5'))), fdusd: () => other(M, load('D5')) }[what]();
const late = Date.UTC(2023, 8, 15), want = (t) => t >= LEARN[0] && t < LEARN[1] && !zeroFee(t) && (!['fdusd', 'spot-late'].includes(what) || t >= late); // FDUSD's first six weeks warm up
const B = bench(R, { want }), T = sheet(evidence(series(M, { ...twin(M), m1: null }, atr), R, atr), B), rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const E = evidence(series(M, F, atr), R, atr), V = sheet(E, B), a = search(B, V, T), fake = [];
for (let q = +from; q < +from + +times; q++) fake.push(search(B, sheet(evidence(series(M, shuffled(M, F, rng(5000 + q)), atr), R, atr), B), T).best?.value ?? 0);
fs.writeFileSync(path.join(ROOT, '.work', `fake-${what}-${from}.json`), JSON.stringify(fake)); if (+from) process.exit(); // more shuffles, side by side: tools/source-table.mjs puts them together
fake.sort((x, y) => x - y); const C = bench(R, { want: (t) => t >= LEARN[1] });
// the winner's cuts, frozen, on the check half-year
let check = null; if (a.best) { const m = new Uint8Array(C.n), cuts = a.best.rule.parts.map(([f, tail, p]) => [f, tail === 'hi' ? 1 : -1, p, ...V.cut(f, p)]); C.rows.forEach((k, i) => { let s = 0; for (const [f, g, p, lo, hi] of cuts) { const v = E[f][k], x = v >= hi && (p < 0.5 || v > lo) ? g : v <= lo ? -g : 0; s += a.best.rule.how === 'sum' ? x : +(x === 1); } m[i] = +(a.best.rule.how === 'sum' ? s >= a.best.rule.at : a.best.rule.how === 'any' ? s > 0 : s === cuts.length); }); const w = worth(C, m); check = w && { n: C.n, share: w.share, gap: w.gap }; }
const out = { source: what, rows: B.n, tries: a.tries, best: a.best, check, shuffles: fake.length, 'beats % of them': fake.length ? (100 * fake.filter((x) => x < (a.best?.value ?? 0)).length) / fake.length : null, 'their 95 %': fake[Math.floor(0.95 * fake.length)] ?? null };
fs.writeFileSync(path.join(ROOT, '.work', `source-${what}.json`), JSON.stringify(out)); console.log(JSON.stringify(out));
