/* The candles kept by tools/fetch.mjs, as columns; the split of data/plan.json; the trendless twin of real candles. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MS = { M1: 60_000, M5: 300_000, M15: 900_000 };
export const TFS = ['M1', 'M5', 'M15'];
/** Train ends and Validation starts here (Final is sealed and never in these files). */
export const VAL = Date.UTC(2025, 11, 1);
/** Candles not scored after the start and after the split. */
export const GAP = 1000;

/** { n, t, o, h, l, c, v }: Train and Validation of one timeframe. */
export function load(tf) {
  const raw = fs.readFileSync(path.join(ROOT, '.data', `${tf}.f64`));
  const x = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), n = x.length / 6;
  const col = (k) => Float64Array.from({ length: n }, (_, i) => x[6 * i + k]);
  return { tf, n, t: col(0), o: col(1), h: col(2), l: col(3), c: col(4), v: col(5) };
}

/** A small seeded random generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The same candles, each one turned upside down or not at random (around the close before it): the sizes, wicks and the quiet and wild times stay, any trend is gone. */
export function trendless(k, seed = 7) {
  const r = rng(seed), out = { ...k, o: new Float64Array(k.n), h: new Float64Array(k.n), l: new Float64Array(k.n), c: new Float64Array(k.n) };
  let base = Math.log(k.o[0]), was = base;
  for (let i = 0; i < k.n; i++) {
    const s = r() < 0.5 ? 1 : -1, at = (p) => Math.exp(base + s * (Math.log(p) - was));
    out.o[i] = at(k.o[i]); out.c[i] = at(k.c[i]);
    out.h[i] = at(s > 0 ? k.h[i] : k.l[i]); out.l[i] = at(s > 0 ? k.l[i] : k.h[i]);
    base = Math.log(out.c[i]); was = Math.log(k.c[i]);
  }
  return out;
}

/** Candles first … last as the app's objects. */
export const objects = (k, a = 0, b = k.n) => Array.from({ length: b - a }, (_, i) => ({ t: k.t[a + i], o: k.o[a + i], h: k.h[a + i], l: k.l[a + i], c: k.c[a + i], v: k.v[a + i] }));
