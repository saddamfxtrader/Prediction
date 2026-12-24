/* The research's candles: 24 whole months of BTCUSDT Spot M1 (tools/fetch.sh), M5 and M15 made of whole groups of them. */
import fs from 'node:fs';
import path from 'node:path';
import { groupCandles, M1_MS, M5_MS, M15_MS } from '../../src/analyzers/levels.js';
export const DIR = process.env.SMC_DATA ?? new URL('../.data', import.meta.url).pathname;
/** Groups with the taker-buy volume kept (levels.js's groupCandles leaves it out). */
export function group(m1, ms) {
  const out = groupCandles(m1, M1_MS, ms), t0 = m1[0].t;
  for (const b of out) { let bv = 0; const i = Math.round((b.t - t0) / M1_MS); for (let k = 0; k < ms / M1_MS; k++) bv += m1[i + k].bv; b.bv = bv; }
  return out;
}
/** from / to: a part of the time (ms), to keep a quick check quick. */
export function load({ from = -Infinity, to = Infinity } = {}) {
  const raw = fs.readFileSync(path.join(DIR, 'm1.f64')), a = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), M1 = [];
  for (let i = 0; i < a.length; i += 7) if (a[i] >= from && a[i] < to) M1.push({ t: a[i], o: a[i + 1], h: a[i + 2], l: a[i + 3], c: a[i + 4], v: a[i + 5], bv: a[i + 6] });
  return { M1, M5: group(M1, M5_MS), M15: group(M1, M15_MS) };
}
/** Candles like a market with no memory: each M1 close a random step from the last (seeded), its wicks too. */
export function randomMarket(minutes, seed = 1, { from = 1_735_689_600_000, price = 60_000, vol = 0.0006 } = {}) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const M1 = []; let c = price, q = 1;
  for (let i = 0; i < minutes; i++) {
    q = Math.exp(0.97 * Math.log(q) + 0.12 * gauss()); // quiet and wild hours, no direction
    const o = c, step = price * vol * q / 2; let h = o, l = o;
    for (let k = 0; k < 4; k++) { c = Math.max(100, c + step * gauss()); if (c > h) h = c; if (c < l) l = c; }
    const r = (x) => Math.round(x * 100) / 100, v = Math.round(1e4 * q * (0.5 + rnd())) / 1e3;
    M1.push({ t: from + i * M1_MS, o: r(o), h: r(h), l: r(l), c: r(c), v, bv: Math.round(v * (0.3 + 0.4 * rnd()) * 1e3) / 1e3 });
    c = r(c);
  }
  return { M1, M5: group(M1, M5_MS), M15: group(M1, M15_MS) };
}
