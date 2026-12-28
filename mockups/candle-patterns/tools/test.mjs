/*
 * The test of data/plan.json (written before any outcome was measured): what price did after the pin bars, the stars and the breaks of the inside bars against
 * placebos, on the 1-minute path. The engine is the app's own (src/analyzers/candlePatterns.js).
 *   node mockups/candle-patterns/tools/test.mjs dev      the development data → data/dev.json
 *   node mockups/candle-patterns/tools/test.mjs holdout  the hold-out, once (data/holdout.json there already: only printed)
 * Needs mockups/divergence-rows/.data/btc-m1.f64 (its tools/fetch.sh). About a quarter of a minute.
 */
import fs from 'node:fs';
import { candleHistory, PIN, STAR, INSIDE } from '../../../src/analyzers/candlePatterns.js';
import { atrSeries } from '../../../src/analyzers/range.js';

const PARTS = { dev: [Date.UTC(2025, 8, 1), Date.UTC(2026, 6, 13)], holdout: [Date.UTC(2024, 11, 1), Date.UTC(2025, 8, 1)] }, part = process.argv[2];
if (!PARTS[part]) throw new Error('dev or holdout');
const HERE = new URL('../', import.meta.url).pathname, OUT = `${HERE}data/${part}.json`;
if (part === 'holdout' && fs.existsSync(OUT)) { console.log('read once already:\n' + fs.readFileSync(OUT, 'utf8')); process.exit(0); }
const raw = fs.readFileSync(`${HERE}../divergence-rows/.data/btc-m1.f64`), F = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8);
const i0 = (PARTS[part][0] - F[0]) / 6e4, i1 = (PARTS[part][1] - F[0]) / 6e4, bars = [];
for (let i = i0; i < i1; i += 5) {
  if (F[7 * (i + 4)] - F[7 * i] !== 240_000) throw new Error('a gap');
  let h = -Infinity, l = Infinity;
  for (let q = i; q < i + 5; q++) { h = Math.max(h, F[7 * q + 2]); l = Math.min(l, F[7 * q + 3]); }
  bars.push({ t: F[7 * i], o: F[7 * i + 1], h, l, c: F[7 * i + 32] });
}
const n = bars.length, atr = atrSeries(bars, 14), day = (e) => Math.floor(bars[e].t / 864e5);

/** 1 with, 0 against, null neither: `fav` ATR the way s before `adv` ATR against it within `m` minutes of candle e's close. */
function follow(e, s, fav, adv, m) {
  const p = bars[e].c, a = atr[e], from = i0 + 5 * (e + 1);
  for (let i = from; i < Math.min(i1, from + m); i++) {
    const h = F[7 * i + 2], l = F[7 * i + 3];
    if (s > 0 ? l <= p - adv * a : h >= p + adv * a) return 0;
    if (s > 0 ? h >= p + fav * a : l <= p - fav * a) return 1;
  }
  return null;
}
const ev = (e, s) => ({ e, s, day: day(e), one: follow(e, s, 1, 1, 60), two: follow(e, s, 2, 1, 120) }), MOVE = [-48, -24, 24, 48], inside = (e) => e >= 20 && e < n - 30;
const pats = candleHistory(bars, { all: true }).pats, kinds = {};
const near = (list, w) => { const B = new Uint8Array(n); for (const i of list) B.fill(1, Math.max(0, i - w), i + w + 1); return B; };
/** The shapes alone, by the engine's own numbers (the leg and the place left out). */
function pinShape(i, s) {
  const b = bars[i], a = atr[i - 1], high = b.h - b.l, body = Math.abs(b.c - b.o), tail = s > 0 ? Math.min(b.o, b.c) - b.l : b.h - Math.max(b.o, b.c), nose = high - tail - body;
  return high >= PIN.size * a && tail >= PIN.tail * high && tail >= PIN.body * body && nose <= PIN.nose * high;
}
function starShape(i, s) {
  const [x, y, z] = [bars[i - 2], bars[i - 1], bars[i]], a = atr[i - 3], first = -s * (x.c - x.o);
  return first >= STAR.body * a && s * (z.c - z.o) >= STAR.body * a && Math.abs(y.c - y.o) <= STAR.small * first && s * z.c > s * x.c + STAR.back * first;
}
for (const [kind, shape] of [['pin', pinShape], ['star', starShape]]) {
  const own = pats.filter((P) => P.kind === kind), B = near(own.map((P) => P.i), 2), is = new Set(own.map((P) => `${P.i} ${P.s}`)), time = [], look = [];
  for (const P of own) for (const d of MOVE) if (inside(P.i + d) && !B[P.i + d]) time.push(ev(P.i + d, P.s));
  for (let i = 20; i < n - 30; i++) for (const s of [1, -1]) if (shape(i, s) && !is.has(`${i} ${s}`)) look.push(ev(i, s));
  kinds[kind] = { own, real: own.filter((P) => inside(P.i)).map((P) => ev(P.i, P.s)), time, look };
}
{
  const own = pats.filter((P) => P.kind === 'in'), B = near(own.map((P) => P.i), INSIDE.wait), is = new Set(own.map((P) => P.i)), time = [], look = [];
  const leave = (i, hi, lo) => { for (let e = i + 1; e <= Math.min(n - 31, i + INSIDE.wait); e++) if (bars[e].c > hi || bars[e].c < lo) return ev(e, bars[e].c > hi ? 1 : -1); return null; };
  const pair = (i) => leave(i, Math.max(bars[i - 1].h, bars[i].h), Math.min(bars[i - 1].l, bars[i].l));
  for (const P of own) for (const d of MOVE) { const i = P.i + d, x = inside(i) && !B[i] ? pair(i) : null; if (x) time.push(x); }
  for (let i = 20; i < n - 30; i++) {
    const m = bars[i - 1], b = bars[i];
    if (is.has(i) || m.h - m.l < INSIDE.mother * atr[i - 2] || (b.h < m.h && b.l > m.l) || b.c >= m.h || b.c <= m.l) continue;
    const x = pair(i); if (x) look.push(x);
  }
  kinds.inside = { own, real: own.filter((P) => P.end != null && inside(P.end)).map((P) => ev(P.end, P.s)), time, look };
}

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), pc = (x) => +(100 * x).toFixed(1);
/** Shares of R and Q on a measure and their difference, with its 95 % and 98.3 % intervals by whole days. */
function compare(R, Q, key) {
  const a = R.filter((x) => x[key] != null), b = Q.filter((x) => x[key] != null), days = [...new Set([...a, ...b].map((x) => x.day))], of = new Map(days.map((d, i) => [d, i])), T = days.map(() => [0, 0, 0, 0]);
  for (const x of a) { const v = T[of.get(x.day)]; v[0]++; v[1] += x[key]; }
  for (const x of b) { const v = T[of.get(x.day)]; v[2]++; v[3] += x[key]; }
  const D = [];
  for (let k = 0; k < 2000; k++) { const s = [0, 0, 0, 0]; for (let j = 0; j < days.length; j++) { const v = T[Math.floor(rnd() * days.length)]; for (let q = 0; q < 4; q++) s[q] += v[q]; } if (s[0] && s[2]) D.push(s[1] / s[0] - s[3] / s[2]); }
  D.sort((x, y) => x - y);
  const q = (p) => pc(D[Math.min(D.length - 1, Math.floor(p * D.length))]), share = (xs) => xs.reduce((s, x) => s + x[key], 0) / xs.length;
  return { real: [pc(share(a)), a.length], placebo: [pc(share(b)), b.length], diff: pc(share(a) - share(b)), ci95: [q(0.025), q(0.975)], ci983: [q(0.0083), q(0.9917)] };
}
const out = { part, from: new Date(bars[0].t).toISOString(), to: new Date(bars[n - 1].t).toISOString(), days: n / 288 };
for (const [name, E] of Object.entries(kinds)) {
  const count = {}, all = [...E.time, ...E.look];
  for (const P of E.own) { const k = name === 'inside' ? (P.s > 0 ? 'broke up' : P.s < 0 ? 'broke down' : 'no break') : `${P.s > 0 ? 'bullish' : 'bearish'} ${P.st}`; count[k] = (count[k] ?? 0) + 1; }
  out[name] = { found: E.own.length, aDay: +(E.own.length / out.days).toFixed(2), count, one: compare(E.real, all, 'one'), oneMovedTime: compare(E.real, E.time, 'one'), oneLookAlike: compare(E.real, E.look, 'one'), two: compare(E.real, all, 'two') };
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
for (const k of Object.keys(kinds)) { const { found, aDay, count, ...m } = out[k]; console.log(`${k}: ${found} (${aDay} a day)`, JSON.stringify(count)); for (const [q, v] of Object.entries(m)) console.log(' ', q.padEnd(13), JSON.stringify(v)); }
