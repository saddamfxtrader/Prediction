/*
 * The candles kept by tools/fetch.mjs, with their volume, as columns; and columns kept on disk between the tools (.work, not in git).
 * Sets: 'work' (2021-01 .. 2026-05) · 'old' (2018 .. 2020, sealed) · 'now' (2026-06 .. 2026-11, sealed). The state and the price path of every
 * M5 close come from the RSI work's own tools' code (tools/state.mjs here), kept where that bench (../rsi-pullback/lib/lab.js) reads them.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RSI_ROOT = path.join(ROOT, '..', 'rsi-pullback');
export const MS = { M1: 60_000, M5: 300_000, M15: 900_000 };
export const DIR = { work: '.data', old: '.sealed/old', now: '.sealed/now' };
export const floats = (file) => { const raw = fs.readFileSync(file); return new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8); };

/** Candles of one name (M1 M5 M15 F5 D5) as columns { n, t, o, h, l, c, v, bv, cnt }. */
export function load(id, set = 'work') {
  const x = floats(path.join(ROOT, DIR[set], `${id}.f64`)), n = x.length / 8;
  const col = (k) => { const y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = x[8 * i + k]; return y; };
  return { n, t: col(0), o: col(1), h: col(2), l: col(3), c: col(4), v: col(5), bv: col(6), cnt: col(7) };
}
/** Candles a .. b−1 as the app's objects. */
export const objects = (k, a = 0, b = k.n) => { const out = new Array(b - a); for (let i = a; i < b; i++) out[i - a] = { t: k.t[i], o: k.o[i], h: k.h[i], l: k.l[i], c: k.c[i], v: k.v[i], bv: k.bv[i], n: k.cnt[i] }; return out; };

/** Keeps named columns (all as long) in <root>/.work/<name>.f64 with their names in .json. */
export function keep(name, cols, root = ROOT) {
  fs.mkdirSync(path.join(root, '.work'), { recursive: true });
  const names = Object.keys(cols), n = cols[names[0]].length, all = new Float64Array(n * names.length);
  names.forEach((k, j) => all.set(cols[k], j * n));
  fs.writeFileSync(path.join(root, '.work', `${name}.f64`), Buffer.from(all.buffer));
  fs.writeFileSync(path.join(root, '.work', `${name}.json`), JSON.stringify({ n, names }));
}
export function kept(name, root = ROOT) {
  const { n, names } = JSON.parse(fs.readFileSync(path.join(root, '.work', `${name}.json`))), x = floats(path.join(root, '.work', `${name}.f64`));
  return Object.assign(Object.fromEntries(names.map((k, j) => [k, x.subarray(j * n, (j + 1) * n)])), { n });
}
/** The first place in a sorted column whose value is ≥ x. */
export function placeOf(a, x) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; }
export const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f)));
/** Writes data/<f>, arrays of plain values on one line. */
export const writeJson = (f, o) => fs.writeFileSync(path.join(ROOT, 'data', f), JSON.stringify(o, null, 1).replace(/\[\s+([^\][{}]*?)\s+\]/g, (m, x) => `[${x.replace(/\s+/g, ' ')}]`));
