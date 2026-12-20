/*
 * How often each engine finds its pattern on the development data (descriptive: births, ends, and
 * what the chart would show per close). Never reads the hold-out.
 *   node mockups/patterns/tools/scan.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hsHistory } from '../../../src/analyzers/headShoulders.js';
import { flagHistory } from '../../../src/analyzers/flags.js';
import { engulfHistory } from '../../../src/analyzers/engulfing.js';
import { group } from '../../doubles/lib/candles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const D = JSON.parse(fs.readFileSync(path.join(here, '../../doubles/.data/dev.json')));
const m5 = group(D.M1, 300_000), days = m5.length / 288;
const count = (xs, f) => xs.reduce((m, x) => { const k = f(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});
const t0 = performance.now();
const hs = hsHistory(m5, { all: true }).pats, t1 = performance.now();
const fl = flagHistory(m5, { all: true }).pats, t2 = performance.now();
const eg = engulfHistory(m5, { all: true }).pats, t3 = performance.now();
const show = (name, P) => console.log(name, { n: P.length, perDay: +(P.length / days).toFixed(2), bySide: count(P, (p) => p.s), st: count(P, (p) => `${p.st}:${p.why ?? ''}`), confirmed: P.filter((p) => p.ci != null).length });
console.log('M5', m5.length, 'days', days.toFixed(1));
show('H&S', hs);
show('flag', fl);
console.log('engulfing', { n: eg.length, perDay: +(eg.length / days).toFixed(2), bySide: count(eg, (p) => p.s), st: count(eg, (p) => p.st) });
console.log('ms', { hs: (t1 - t0).toFixed(0), fl: (t2 - t1).toFixed(0), eg: (t3 - t2).toFixed(0) });
