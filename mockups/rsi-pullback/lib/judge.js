/* Counting: right % (+1 ATR first against −1 ATR first), by year and by part, with 95 % limits from whole days drawn again; the three to beat. */
import { kept, placeOf } from './candles.js';
import { DAY, SPLIT } from './lab.js';

export const YEARS = ['2021', '2022', '2023', '2024', '2025'];
/** The part of a time: a learning year, 'check', or 'S2019' / 'S2020'. */
export const partOf = (t) => { const y = new Date(t).getUTCFullYear(); return y < 2021 ? `S${y}` : t >= SPLIT.check ? 'check' : String(y); };

/** A signal list as plain facts: { t, win, gross, day } columns. src: a table or a view with .t .win; idx: rows. */
export function facts(src, idx) {
  const n = idx.length, F = { n, t: new Float64Array(n), win: new Int8Array(n), gross: new Float64Array(n), day: new Int32Array(n) };
  idx.forEach((i, q) => { F.t[q] = src.t[i]; F.win[q] = src.win[i]; F.gross[q] = src.gross ? src.gross[i] : src.win[i] || src.m6[i]; F.day[q] = Math.floor(src.t[i] / DAY); });
  return F;
}
export const join = (a, b) => { const F = { n: a.n + b.n }; for (const k of ['t', 'win', 'gross', 'day']) { F[k] = new a[k].constructor(F.n); F[k].set(a[k]); F[k].set(b[k], a.n); } return F; };
/** { n, right %, gross } of the signals whose part is wanted. */
export function count(F, want = () => true) {
  let n = 0, w = 0, l = 0, g = 0;
  for (let q = 0; q < F.n; q++) { if (!want(partOf(F.t[q]))) continue; n++; if (F.win[q] > 0) w++; else if (F.win[q] < 0) l++; g += F.gross[q]; }
  return { n, right: (100 * w) / (w + l), gross: g / n };
}
export const LEARN = (p) => YEARS.includes(p), CHECK = (p) => p === 'check', SEALED = (p) => p[0] === 'S';

/** Per day [first +1, first −1] of a part. */
export function daily(F, want, from, days) {
  const w = new Float64Array(days), l = new Float64Array(days);
  for (let q = 0; q < F.n; q++) { if (!want(partOf(F.t[q]))) continue; const d = F.day[q] - from; if (F.win[q] > 0) w[d]++; else if (F.win[q] < 0) l[d]++; }
  return { w, l };
}
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const SPAN = { learn: [Math.floor(SPLIT.warm / DAY), Math.floor(SPLIT.check / DAY)], check: [Math.floor(SPLIT.check / DAY), Math.floor(SPLIT.end / DAY)], sealed: [Math.floor(Date.UTC(2019, 0, 13) / DAY), Math.floor(Date.UTC(2021, 0, 1) / DAY)] };
export const WANT = { learn: LEARN, check: CHECK, sealed: SEALED };
/** Day weights of `draws` bootstrap draws for a part (the same draws for every rule, so differences are paired). */
const kept2 = {};
export function draws(part, many = 1000) {
  const [a, b] = SPAN[part], n = b - a, key = `${part}${many}`; if (kept2[key]) return kept2[key];
  const r = rng(11), W = new Uint8Array(n * many); for (let k = 0; k < many; k++) for (let q = 0; q < n; q++) W[k * n + Math.floor(r() * n)]++;
  return (kept2[key] = { W, n, many, from: a });
}
/** right % of every draw. */
export function drawn(F, part, many = 1000) {
  const D = draws(part, many), { w, l } = daily(F, WANT[part], D.from, D.n), out = new Float64Array(many);
  for (let k = 0; k < many; k++) { let a = 0, b = 0; const o = k * D.n; for (let q = 0; q < D.n; q++) { const m = D.W[o + q]; a += m * w[q]; b += m * l[q]; } out[k] = (100 * a) / (a + b); }
  return out;
}
const q = (x, p) => { const s = Float64Array.from(x).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
export const limits = (x) => [q(x, 0.025), q(x, 0.975)];
export const gap = (a, b) => a.map((v, i) => v - b[i]);
export const r1 = (x) => (Number.isFinite(x) ? Math.round(10 * x) / 10 : null), r2 = (x) => (Number.isFinite(x) ? Math.round(100 * x) / 100 : null);

/** The three to beat, as facts. */
export function toBeat(set, views) {
  const old = kept(`${set}-old`), all = [], b2 = [], b2lit = [], pb = [], watch = [], pbA = [];
  for (const V of views) {
    const ok = (i) => V.side[i] === 1 && V.E[i] === 1, a = [], two = [], lit = [], p = [], w = [], pa = [];
    let last = -99, arm = -99, armLit = false;
    for (let i = 1000; i < V.n; i++) {
      if (V.t[i] < SPLIT.warm && V.t[i] > Date.UTC(2020, 11, 31)) continue;
      const good = !Number.isNaN(V.win[i]);
      if (V.E[i] !== 1 || V.side[i] === -1) { last = -99; arm = -99; }
      if (ok(i)) { last = i; if (good) a.push(i); }
      const green = V.c[i] > V.o[i];
      if (arm > 0 && i > arm && green && i - arm <= 12 && ok(i)) { if (good) two.push(i); arm = -99; }
      if (armLit && green) { if (ok(i) && good) lit.push(i); armLit = false; }
      if (V.r3[i] < 20 && i - last <= 12) { arm = i; armLit = ok(i) || armLit; }
      if (old.dir[i] === V.d) {
        if (old.state[i] === 1 && !(old.state[i - 1] === 1 && old.dir[i - 1] === V.d) && good) { p.push(i); if (ok(i)) pa.push(i); }
        if (old.state[i] === 2 && !(old.state[i - 1] === 2 && old.dir[i - 1] === V.d) && good) w.push(i);
      }
    }
    all.push(facts(V, a)); b2.push(facts(V, two)); b2lit.push(facts(V, lit)); pb.push(facts(V, p)); watch.push(facts(V, w)); pbA.push(facts(V, pa));
  }
  const two = (x) => join(x[0], x[1]);
  return { B1: two(all), B2: two(b2), B2lit: two(b2lit), 'B3 bounce': two(pb), 'B3 bounce, agreeing': two(pbA), 'B3 watch': two(watch) };
}
/** One line for a rule. */
export function line(F, B1 = null) {
  const learn = count(F, LEARN), chk = count(F, CHECK), out = { n: learn.n, day: r2(learn.n / (SPAN.learn[1] - SPAN.learn[0])), right: r2(learn.right), gross: r2(learn.gross * 100) / 100, years: YEARS.map((y) => r1(count(F, (p) => p === y).right)), check: r1(chk.right), checkN: chk.n };
  if (B1) out.over = r2(learn.right - count(B1, LEARN).right);
  return out;
}
