/* The downloaded seconds (tools/fetch.py) by day. */
import fs from 'node:fs'; export const DIR = new URL('../.data/', import.meta.url).pathname, DAY = 864e5;
export const dayOf = (t) => new Date(t).toISOString().slice(0, 10), days = () => fs.readdirSync(`${DIR}s`).filter((f) => f.endsWith('.f32')).map((f) => f.slice(0, 10)).sort();
/** The packed day: a Float32Array of 86400 × [o h l c v bv]. */
export function packed(day) { const b = fs.readFileSync(`${DIR}s/${day}.f32`); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); }
export function barsOf(P, t0, i, n) { const out = new Array(n); for (let k = 0; k < n; k++) { const j = 6 * (i + k); out[k] = { t: t0 + (i + k) * 1000, o: P[j], h: P[j + 1], l: P[j + 2], c: P[j + 3], v: P[j + 4], bv: P[j + 5] }; } return out; }
/** Candles of `sec` seconds of one day. */
export function candlesOf(P, t0, sec) { const out = []; for (let i = 0; i < 86400; i += sec) { let j = 6 * i; const b = { t: t0 + i * 1000, o: P[j], h: P[j + 1], l: P[j + 2], c: 0, v: 0, bv: 0 }; for (let k = 0; k < sec; k++, j += 6) { if (P[j + 1] > b.h) b.h = P[j + 1]; if (P[j + 2] < b.l) b.l = P[j + 2]; b.c = P[j + 3]; b.v += P[j + 4]; b.bv += P[j + 5]; } out.push(b); } return out; }
