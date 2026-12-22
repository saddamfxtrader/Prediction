/*
 * Step 2's bench: every tried setting of a layer is scored quarter by quarter on both yardsticks and kept
 * (.data/research/<layer>-<tf>-<depth>.json), so that choosing, walking forward and comparing need no second run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, load, trendless } from './candles.js';
import { atrRef } from './truth.js';
import { tools, spread } from './evidence.js';
import { setup, DEPTHS, TFS } from './setup.js';
import { table, match, read } from './line.js';

const DIR = path.join(ROOT, '.data/research');
/** The size of every depth (its truth's length), in candles. */
export const SIZE = { micro: 7, middle: 26, main: 110 };

/** A timeframe with its twin without a trend (Train's candles only, at most 150,000): unit(f) turns a measure into "ordinary noises". */
export function bench(tf) {
  const S = setup(tf, { second: true }), r = load(tf), n = Math.min(S.P.train[0][1], 150_000), cut = (x) => x.subarray(0, n);
  const twin = trendless({ ...r, n, t: cut(r.t), o: cut(r.o), h: cut(r.h), l: cut(r.l), c: cut(r.c), v: cut(r.v) }, 7), N = tools(twin, atrRef(twin));
  const unit = (f) => { const v = f(S.T), s = spread(f(N), 1000, n), out = new Float64Array(v.length); for (let i = 0; i < v.length; i++) out[i] = v[i] / s; return out; };
  return { ...S, unit, N, spreadOf: (f) => spread(f(N), 1000, n) };
}

/** One line scored: per quarter [table (9), new sides, candles] on the first yardstick and the table on the second. */
export function scoreLine(S, d, line) {
  const t = new Float64Array(9);
  return S.Q.map(([a, b]) => {
    const one = Array.from(table(line, S.truth[d], [[a, b]], t)), two = Array.from(table(line, S.truthB[d], [[a, b]], t));
    let c = 0; for (let i = a + 1; i < b; i++) if (line[i] && line[i] !== line[i - 1]) c++;
    return [one, two, c, b - a];
  });
}

/** Keeps the scores of a layer: rows [{ id (what it is), set (its numbers), q: scoreLine }]. */
export function keep(layer, tf, d, rows) {
  fs.mkdirSync(DIR, { recursive: true });
  if (process.env.LINES) return;
  fs.writeFileSync(path.join(DIR, `${layer}-${tf}-${d}.json`), JSON.stringify(rows));
}
export const kept = (layer, tf, d) => JSON.parse(fs.readFileSync(path.join(DIR, `${layer}-${tf}-${d}.json`)));

/** add(id, set, line) of a layer: scores the line, and keeps the line itself when it was chosen (tools/choose.mjs writes the choice). */
export function adder(layer, S, d, rows) {
  const f = path.join(DIR, `chosen-${layer}-${d}.json`), want = process.env.LINES && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : null;
  return (id, set, line) => {
    const j = rows.length; rows.push({ id, set, q: want ? null : scoreLine(S, d, line) });
    if (want?.some((x) => x.j === j)) fs.writeFileSync(lineFile(layer, S.tf, d, id), line);
  };
}
const lineFile = (layer, tf, d, id) => path.join(DIR, `line-${layer}-${tf}-${d}-${id.replace(/\+(?=\d)/g, 'plus').replace(/-(?=\d)/g, 'minus').replace(/[^a-z0-9]+/gi, '_')}.i8`);
export const lineOf = (layer, tf, d, id) => { const z = fs.readFileSync(lineFile(layer, tf, d, id)); return new Int8Array(z.buffer, z.byteOffset, z.length); };
export const choice = (layer, d, L) => fs.writeFileSync(path.join(DIR, `chosen-${layer}-${d}.json`), JSON.stringify(L));

/** Runs a layer's script part: argv tf depth. */
export const job = () => ({ tf: process.argv[2], ds: process.argv[3] ? process.argv[3].split(',') : DEPTHS });

/** Sums quarters. */
export function sum(q, use) {
  const a = new Array(9).fill(0), b = new Array(9).fill(0); let c = 0, n = 0;
  for (const j of use) { q[j][0].forEach((x, i) => { a[i] += x; }); q[j][1].forEach((x, i) => { b[i] += x; }); c += q[j][2]; n += q[j][3]; }
  return { ...read(a), exact: match(a), second: +match(b).toFixed(1), per100: +((100 * c) / n).toFixed(2) };
}
/** Which quarters are Train and which Validation: { train, val }. */
export const split = (tf) => (tf === 'M15' ? { train: [0, 1, 2, 3, 4, 5, 6, 7], val: [8, 9] } : { train: [0, 1, 2, 3], val: [4, 5] });
export { DEPTHS, TFS, match, read };
