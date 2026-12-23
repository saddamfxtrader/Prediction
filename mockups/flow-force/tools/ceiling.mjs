/* Hands the learning rows to tools/ceiling.py: y, year, day, then what the price and the RSI engine know, spot evidence, twin evidence, futures evidence, one shuffle's evidence. */
import fs from 'node:fs';
import path from 'node:path';
import { kept, load, ROOT, RSI_ROOT } from '../lib/candles.js';
import { market, real, twin, other, shuffled, series } from '../lib/flow.js';
import { evidence, NAMES } from '../lib/evidence.js';
import { bench, KNOWN } from '../lib/search.js';
const M = market('work'), R = kept('work-rows'), atr = kept('work-state', RSI_ROOT).atr, F = real(M), B = bench(R), ev = (X) => evidence(series(M, X, atr), R, atr);
let a = 77; const rnd = () => { a = (a * 48271) % 2147483647; return a / 2147483647; };
const sets = { known: Object.fromEntries(KNOWN.map((k) => [k, R[k]])), spot: ev(F), twin: ev(twin(M)), futures: ev(other(M, load('F5'))), shuffled: ev(shuffled(M, F, rnd)) }, cols = [B.y, Float64Array.from(B.year), Float64Array.from(B.rows, (k) => Math.floor(R.t[k] / 86400000))], names = ['y', 'year', 'day'];
for (const [s, X] of Object.entries(sets)) for (const k of s === 'known' ? KNOWN : NAMES) { cols.push(Float64Array.from(B.rows, (q) => X[k][q])); names.push(`${s}.${k}`); }
const all = new Float64Array(B.n * cols.length); cols.forEach((c, j) => all.set(c, j * B.n)); fs.writeFileSync(path.join(ROOT, '.work', 'ceiling.f64'), Buffer.from(all.buffer)); fs.writeFileSync(path.join(ROOT, '.work', 'ceiling.json'), JSON.stringify({ n: B.n, names }));
