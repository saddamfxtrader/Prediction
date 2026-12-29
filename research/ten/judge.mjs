/*
 * node research/ten/judge.mjs <folder> <name> <from> <to> [horizon 5 | 15] [late 0: 5 s | 3: a minute after the close] : how often price was on the engines' side so many minutes after an M5 close from … to (closes, without `to`).
 * Entered at the price some seconds after the close (never at the close itself), ended at the close of the minute `horizon` minutes after the M5 close. A price that ends where it was entered: left out.
 * The 95 % limits: whole UTC days drawn again 2,000 times (a day's cases hang together), the same draw every time it is run.
 */
import fs from 'node:fs'; import { FIELDS } from './measure.mjs'; import { tenOf, TEN_KEYS } from '../../src/analyzers/ten.js';
const f64 = (f) => { const b = fs.readFileSync(f); return new Float64Array(b.buffer, b.byteOffset, b.length / 8); }, DAY = 86_400_000;
export function load(dir, name) {
  const R = f64(`${dir}/${name}-ten.f64`), W = 2 + FIELDS.length, rows = [];
  for (let i = 0; i < R.length; i += W) { const q = Object.fromEntries(FIELDS.map((k, j) => [k, Number.isNaN(R[i + 2 + j]) ? null : R[i + 2 + j]])); q.quarter = q.quarter === 1; const x = tenOf(q); rows.push({ T: R[i], c: R[i + 1], net: x.net, side: q.side, ...Object.fromEntries(TEN_KEYS.map((k) => [k, x.engines[k]?.on ?? null])) }); }
  return rows;
}
export function judge(rows, prices, T0, side, { from, to, horizon = 5, late = 0, draws = 2000 }) {
  const { m1, soon } = prices, D = new Map(); let n = 0, hit = 0, sum = 0;
  for (const r of rows) { if (r.T < from || r.T >= to) continue; const s = side(r); if (!s) continue; const j = (r.T - T0) / 60_000, a = soon[4 * j + late], b = m1[6 * (j + horizon - 1) + 3]; if (!(a > 0) || !(b > 0) || a === b) continue; const ok = Math.sign(b - a) === s ? 1 : 0, d = Math.floor(r.T / DAY), g = D.get(d) ?? D.set(d, [0, 0]).get(d); g[0]++; g[1] += ok; n++; hit += ok; sum += s * Math.log(b / a) * 1e4; }
  const days = [...D.values()], out = []; let q = 12345; const rnd = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 2 ** 32; };
  for (let k = 0; k < draws; k++) { let a = 0, b = 0; for (let i = 0; i < days.length; i++) { const g = days[Math.floor(rnd() * days.length)]; a += g[0]; b += g[1]; } out.push(b / a); } out.sort((a, b) => a - b);
  return { n, day: n / ((to - from) / DAY), hit: (100 * hit) / n, lo: 100 * out[Math.floor(0.025 * draws)], hi: 100 * out[Math.floor(0.975 * draws)], bp: sum / n };
}
export const prices = (dir, name) => ({ m1: f64(`${dir}/${name}-m1.f64`), soon: f64(`${dir}/${name}-late.f64`) });
export const GROUPS = [...TEN_KEYS.map((k) => [k, (r) => r[k]]), ...[[1, 1], [2, 2], [3, 3], [4, 10], [4, 5], [6, 10]].map(([a, b]) => [`net ${a}${b > a ? `-${b}` : ''}`, (r) => (Math.abs(r.net) >= a && Math.abs(r.net) <= b ? Math.sign(r.net) : 0)])];
export const line = (k, x) => `${k.padEnd(9)} ${String(x.n).padStart(6)}  ${x.day.toFixed(1).padStart(5)} a day   ${x.hit.toFixed(1)} % [${x.lo.toFixed(1)} – ${x.hi.toFixed(1)}]   ${x.bp >= 0 ? '+' : ''}${x.bp.toFixed(2)} bp`;
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [, , dir, name, from, to, h = '5', late = '0', t0] = process.argv, rows = load(dir, name), P = prices(dir, name), T0 = Date.parse(t0 ?? process.env.TEN_T0), o = { from: Date.parse(from), to: Date.parse(to), horizon: +h, late: +late }, L = rows.filter((r) => r.T >= o.from && r.T < o.to);
  console.log(`${from} → ${to}, ${h} minutes, entered ${['5 s', '10 s', '30 s', '1 minute'][+late]} after the close; closes: ${L.length}, none of the ten speaks: ${((100 * L.filter((r) => TEN_KEYS.every((k) => !r[k])).length) / L.length).toFixed(1)} %`);
  for (const [k, f] of GROUPS) console.log(line(k, judge(rows, P, T0, f, o)));
}
