/* Writes data/winner.json: who won (nobody) and the rules the sealed parts are opened with, their cuts as numbers from the learning years. After tools/search.mjs, nearest.mjs, exhaust.mjs, sources.mjs.   node tools/freeze.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { kept, readJson, writeJson, ROOT, RSI_ROOT } from '../lib/candles.js';
import { market, real, twin, other, added, series } from '../lib/flow.js';
import { evidence } from '../lib/evidence.js';
import { bench, sheet } from '../lib/search.js';
import { freeze } from '../lib/judge.js';
import { load } from '../lib/candles.js';

const F = readJson('search.json'), N = readJson('nearest.json'), M = market('work'), R = kept('work-rows'), atr = kept('work-state', RSI_ROOT).atr, B = bench(R);
const V = sheet(evidence(series(M, real(M), atr), R, atr), B), T = sheet(evidence(series(M, twin(M), atr), R, atr), B), source = (w) => JSON.parse(fs.readFileSync(path.join(ROOT, '.work', `source-${w}.json`))), K = other(M, load('F5')), src = readJson('sources.json'), frozen = (w, X) => ({ ...freeze(source(w).best.rule, sheet(evidence(series(M, X, atr), R, atr), B)), learned: src[w]['learning gap'], check: src[w]['check gap'], 'beats % of its shuffles': src[w]['beats % of them'], shuffles: src[w].shuffles });
const s = F.support, w = F.warn, L = N.support.big.learn, C = N.support.big.check, e = N.support.entries;
writeJson('winner.json', {
  written: '2026-12-23, before the sealed parts (2018 .. 2020 and 2026-06 .. 11) were downloaded',
  winner: null,
  why: [`the best rule of the search beats only ${s.against['beats % of them']} % of the best rules found on shuffled days (95 % needed)`, `on the check half-year it is not above the rest: ${C.gap} points (95 % limits ${C['95 %'].join(' .. ')})`, `on the RSI engine's entries: ${e.learn.gap} points in the learning years, ${e.check.gap} in the check half-year`, `the warning track: beats ${w.against['beats % of them']} % (97.5 % needed)`],
  tries: { support: F.tries.support, warn: F.tries.warn, 'exhaustion hints': 25, 'other sources': ['spot', 'futures', 'both', 'fdusd'].reduce((a, x) => a + source(x).tries, 0), references: 7, ceiling: 12, request: 16 },
  'opened once with': {
    nearest: freeze(s.best.rule, V), 'nearest, its price twin': freeze(s.best.rule, T), warn: freeze(w.best.rule, V), 'warn, its price twin': freeze(w.best.rule, T),
    futures: frozen('futures', K), both: frozen('both', added({ ...real(M), m1: null }, K)),
    clue: "the closing candle's delta is against its own direction (the request's 5-kha)", awake: { name: 'aw15', tail: 'hi', lo: null, hi: V.cut('aw15', 0.25)[1], note: 'the last hour in the busiest quarter against the day: the strongest single evidence, but it is the RSI engine\'s PUSH again (less than half is left beside it)' },
    'own entry': 'the first close of a setup with the three gates and the nearest rule\'s support', exhaustion: 'the 25 hints of the plan again; none won in the learning years', 'old FLOW': 'its words at the same closes' },
}); console.log(fs.readFileSync(path.join(ROOT, 'data', 'winner.json'), 'utf8').slice(0, 3500));
