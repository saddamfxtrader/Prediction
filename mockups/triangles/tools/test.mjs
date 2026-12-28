/*
 * The test of data/plan.json (written before any outcome was measured): what price did after real breaks of the triangles and wedges, the pennants and the
 * triple tops against placebo breaks, on the 1-minute path. The engines are the app's own (src/analyzers/).
 *   node mockups/triangles/tools/test.mjs dev      the development data → data/dev.json
 *   node mockups/triangles/tools/test.mjs holdout  the hold-out, once (data/holdout.json there already: only printed)
 * Needs mockups/divergence-rows/.data/btc-m1.f64 (its tools/fetch.sh). About a quarter of a minute.
 */
import fs from 'node:fs';
import { triangleHistory, TR_ARM, TR_ROOM } from '../../../src/analyzers/triangles.js';
import { pennantHistory, PN_ARM, PN_BACK } from '../../../src/analyzers/pennants.js';
import { tripleHistory, TP_ARM } from '../../../src/analyzers/triples.js';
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
/** The engines' own break of an upper and a lower edge (functions of the candle) in candles from..to: { ci, s } or null. */
function breakOf(up, lo, from, to, a, stop = () => false) {
  let beyond = 0;
  for (let i = from; i <= Math.min(n - 2, to); i++) {
    const c = bars[i].c, s = c > up(i) ? 1 : c < lo(i) ? -1 : 0;
    beyond = s && Math.sign(beyond) === s ? beyond + s : s;
    if (s && ((s > 0 ? c - up(i) : lo(i) - c) > 0.25 * a || Math.abs(beyond) >= 2)) return { ci: i, s };
    if (stop(c)) return null;
  }
  return null;
}
const ev = (e, s, more = {}) => ({ e, s, day: day(e), one: follow(e, s, 1, 1, 60), two: follow(e, s, 2, 1, 120), ...more });
const real = (pats, dir) => pats.filter((P) => P.ci != null && Math.max(P.ci, P.born) < n - 1).map((P) => ev(Math.max(P.ci, P.born), dir(P), { form: P.form }));
const SHIFT = [0.5, 1, -0.5, -1], MOVE = [-48, -24, 24, 48];
const busy = (pats, from) => { const B = new Uint8Array(n); for (const P of pats) B.fill(1, from(P), (P.end ?? n - 1) + 1); return (a, b) => { for (let i = Math.max(0, a); i <= Math.min(n - 1, b); i++) if (B[i]) return true; return false; }; };
/** Lines of slopes ku, kl laid round candles x0..x1: no high over the upper one, no low under the lower one. */
function round(x0, x1, ku, kl) {
  let u = -Infinity, l = Infinity;
  for (let m = x0; m <= x1; m++) { u = Math.max(u, bars[m].h - ku * (m - x0)); l = Math.min(l, bars[m].l - kl * (m - x0)); }
  return { up: (i) => u + ku * (i - x0), lo: (i) => l + kl * (i - x0) };
}

const at = (E, i) => E.p + E.k * (i - E.i), engines = {};
{
  const pats = triangleHistory(bars, { all: true }).pats, hit = busy(pats, (P) => P.x0), edge = [], time = [];
  const last = (P) => Math.min(P.x1 + TR_ARM, Math.floor(P.x0 + TR_ROOM * (P.tip - P.x0)));
  for (const P of pats) {
    for (const d of SHIFT) { const b = breakOf((i) => at(P.up, i) + d * P.a, (i) => at(P.lo, i) - d * P.a, P.x1 + 1, last(P), P.a); if (b) edge.push(ev(Math.max(b.ci, P.born), b.s)); }
    for (const d of MOVE) {
      const x0 = P.x0 + d, x1 = P.x1 + d, to = last(P) + d;
      if (x0 < 20 || to > n - 30 || hit(x0, to)) continue;
      const k = atr[x1] / P.a, L = round(x0, x1, P.up.k * k, P.lo.k * k), b = breakOf(L.up, L.lo, x1 + 1, to, atr[x1]);
      if (b) time.push(ev(Math.max(b.ci, x1 + 2), b.s));
    }
  }
  engines.triangles = { pats, real: real(pats, (P) => P.s), edge, time };
}
{
  const pats = pennantHistory(bars, { all: true }).pats, hit = busy(pats, (P) => P.fi), edge = [], time = [];
  for (const P of pats) {
    const ku = (P.bp - P.tp1) / (P.bi - P.ti), kl = (P.ep - P.dp) / (P.ei - P.di), to = Math.min(P.born + PN_ARM, Math.floor(P.tip)), deep = P.tp1 - P.s * PN_BACK * P.L;
    for (const d of SHIFT) {
      const one = (i) => P.tp1 + ku * (i - P.ti) + d * P.a, two = (i) => P.dp + kl * (i - P.di) + d * P.a, b = breakOf(P.s > 0 ? one : two, P.s > 0 ? two : one, P.x + 1, to, P.a, (c) => P.s * (c - deep) < 0);
      if (b?.s === P.s) edge.push(ev(Math.max(b.ci, P.born), b.s));
    }
    for (const d of MOVE) {
      const x0 = P.ti + d, x1 = P.x + d;
      if (x0 < 30 || to + d > n - 30 || hit(P.fi + d, to + d)) continue;
      const k = atr[x1] / P.a, L = round(x0, x1, (P.s > 0 ? ku : kl) * k, (P.s > 0 ? kl : ku) * k), b = breakOf(L.up, L.lo, x1 + 1, to + d, atr[x1]);
      if (b?.s === P.s) time.push(ev(Math.max(b.ci, x1 + 2), b.s));
    }
  }
  engines.pennants = { pats, real: real(pats, (P) => P.s), edge, time };
}
{
  const pats = tripleHistory(bars, { all: true }).pats, hit = busy(pats, (P) => P.fi), edge = [], time = [];
  for (const P of pats) {
    const s = P.s, tops = [P.p1, P.p2, P.p3].map((p) => s * p), hi = Math.max(...tops), lo = Math.min(...tops), arm = Math.min(TP_ARM[1], Math.max(TP_ARM[0], P.i3 - P.i2)), over = (top) => (c) => s * c > top;
    const run = (vn, top, from, to, a) => { const b = breakOf(s > 0 ? () => Infinity : () => -vn, s > 0 ? () => vn : () => -Infinity, from, to, a, over(top)); return b; };
    for (const d of SHIFT) { const vn = s * P.np + d * P.a; if (vn >= lo - 0.25 * P.a) continue; const b = run(vn, hi, P.i3 + 1, P.i3 + arm, P.a); if (b) edge.push(ev(Math.max(b.ci, P.born), -s)); }
    for (const d of MOVE) {
      const x0 = P.fi + d, x1 = P.i3 + d;
      if (x0 < 20 || x1 + arm > n - 30 || hit(x0, x1 + arm)) continue;
      const L = round(x0, x1, 0, 0), vn = s > 0 ? L.lo(x0) : -L.up(x0), top = s > 0 ? L.up(x0) : -L.lo(x0), b = run(vn, top, x1 + 1, x1 + arm, atr[x1]);
      if (b) time.push(ev(Math.max(b.ci, x1 + 2), -s));
    }
  }
  engines.triples = { pats, real: real(pats, (P) => -P.s), edge, time };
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
const BOOK = { asc: 1, fall: 1, desc: -1, rise: -1 }, out = { part, from: new Date(bars[0].t).toISOString(), to: new Date(bars[n - 1].t).toISOString(), days: n / 288 };
for (const [name, E] of Object.entries(engines)) {
  const count = {};
  for (const P of E.pats) for (const k of [`${P.st}${P.why ? ` ${P.why}` : ''}`, ...(P.form ? [P.form, ...(P.ci == null ? [] : [`${P.form} ${P.s > 0 ? 'up' : 'down'}`])] : [P.s > 0 ? 'top / bull' : 'bottom / bear'])]) count[k] = (count[k] ?? 0) + 1;
  const all = [...E.edge, ...E.time];
  out[name] = { born: E.pats.length, aDay: +(E.pats.length / out.days).toFixed(2), count, one: compare(E.real, all, 'one'), oneMovedEdge: compare(E.real, E.edge, 'one'), oneMovedTime: compare(E.real, E.time, 'one'), two: compare(E.real, all, 'two') };
  if (name === 'triangles') out[name].book = compare(E.real.filter((x) => BOOK[x.form] === x.s), E.real.filter((x) => BOOK[x.form] === -x.s), 'one');
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
for (const k of Object.keys(engines)) { const { born, aDay, count, ...m } = out[k]; console.log(`${k}: ${born} (${aDay} a day)`, JSON.stringify(count)); for (const [q, v] of Object.entries(m)) console.log(' ', q.padEnd(13), JSON.stringify(v)); }
