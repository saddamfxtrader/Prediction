/* The candles kept by tools/fetch.mjs as columns, and columns kept on disk between the tools (.work, not in git). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MS = { M1: 60_000, M5: 300_000, M15: 900_000 };
const floats = (file) => { const raw = fs.readFileSync(file); return new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8); };

/** Candles of one timeframe as columns { n, t, o, h, l, c }. set: 'work' (2021-01 .. 2026-05) or 'sealed' (2019, 2020). */
export function load(tf, set = 'work') {
  const x = floats(path.join(ROOT, set === 'sealed' ? '.sealed' : '.data', `${tf}.f64`)), n = x.length / 5;
  const col = (k) => { const y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = x[5 * i + k]; return y; };
  return { n, t: col(0), o: col(1), h: col(2), l: col(3), c: col(4) };
}
/** Candles a .. b−1 as the app's objects. */
export const objects = (k, a = 0, b = k.n) => { const out = new Array(b - a); for (let i = a; i < b; i++) out[i - a] = { t: k.t[i], o: k.o[i], h: k.h[i], l: k.l[i], c: k.c[i] }; return out; };

/** Keeps named columns (Float64Array, all as long) in .work/<name>.f64 with their names in .work/<name>.json. */
export function keep(name, cols) {
  fs.mkdirSync(path.join(ROOT, '.work'), { recursive: true });
  const names = Object.keys(cols), n = cols[names[0]].length, all = new Float64Array(n * names.length);
  names.forEach((k, j) => all.set(cols[k], j * n));
  fs.writeFileSync(path.join(ROOT, '.work', `${name}.f64`), Buffer.from(all.buffer));
  fs.writeFileSync(path.join(ROOT, '.work', `${name}.json`), JSON.stringify({ n, names }));
}
/** The columns kept under a name. */
export function kept(name) {
  const { n, names } = JSON.parse(fs.readFileSync(path.join(ROOT, '.work', `${name}.json`))), x = floats(path.join(ROOT, '.work', `${name}.f64`));
  return Object.assign(Object.fromEntries(names.map((k, j) => [k, x.subarray(j * n, (j + 1) * n)])), { n });
}
/** The first place in a sorted column whose value is ≥ x. */
export function placeOf(a, x) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; }
