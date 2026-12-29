/*
 * node research/ten/measure.mjs <folder> <name> : runs the app's own src/analyzers/ten.js at every M5 close of the flat files data.mjs made (<name>-m1.f64, -sec.f64, -oi.f64, -book.f64)
 * → <name>-ten.f64: a row a close: T, its price, then FIELDS. Nothing after T is read for it.
 */
import fs from 'node:fs'; import { tenMeasures } from '../../src/analyzers/ten.js';
export const FIELDS = ['side', 'near', 'quarter', 'rungs', 'ran', 'fair', 'push1', 'push4', 'area', 'hide', 'exit', 'book'], M1 = 60_000, M5 = 300_000;
const f64 = (f) => { const b = fs.readFileSync(f); return new Float64Array(b.buffer, b.byteOffset, b.length / 8); };
export function measure(dir, name, T0) {
  const a = f64(`${dir}/${name}-m1.f64`), sec = f64(`${dir}/${name}-sec.f64`), oi = f64(`${dir}/${name}-oi.f64`), book = f64(`${dir}/${name}-book.f64`), n = a.length / 6;
  const m1 = Array.from({ length: n }, (_, i) => ({ t: T0 + i * M1, o: a[6 * i], h: a[6 * i + 1], l: a[6 * i + 2], c: a[6 * i + 3], v: a[6 * i + 4] }));
  const group = (k) => Array.from({ length: Math.floor(n / k) }, (_, i) => { const g = m1.slice(i * k, i * k + k); return { t: g[0].t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g[k - 1].c, v: g.reduce((s, b) => s + b.v, 0) }; });
  const m5 = group(5), m15 = group(15), out = [];
  for (let i = 999; i <= m5.length; i++) {
    const T = T0 + i * M5, k = i * 5, s = { up: 0, down: 0, net: 0, all: 0 }; for (let j = k - 15; j < k; j++) { s.up += sec[4 * j]; s.down += sec[4 * j + 1]; s.net += sec[4 * j + 2]; s.all += sec[4 * j + 3]; }
    const q = tenMeasures({ T, m5: m5.slice(i - 999, i), m1: m1.slice(k - 300, k), m15: m15.slice(Math.max(0, Math.floor(i / 3) - 999), Math.floor(i / 3)), seconds: s, interest: [...oi.slice(i - 291, i + 1)], book: [...book.slice(i - 6, i + 1)] });
    out.push(T, m5[i - 1].c, ...FIELDS.map((f) => (q[f] === null ? NaN : Number(q[f]))));
  }
  fs.writeFileSync(`${dir}/${name}-ten.f64`, Buffer.from(new Float64Array(out).buffer)); return out.length / (2 + FIELDS.length);
}
if (process.argv[1] === new URL(import.meta.url).pathname) console.log(measure(process.argv[2], process.argv[3], Date.parse(process.argv[4])), 'closes');
