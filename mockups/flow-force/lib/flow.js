/*
 * The volume side of the bench. One set of three columns per timeframe (v: volume, b: taker buy volume, n: trades) goes in, the series every
 * piece of evidence reads come out, so the same code runs on the real volumes, on their price twins (twin) and on shuffled days (shuffled).
 */
import { load, placeOf, MS } from './candles.js';

const HOUR = 3_600_000, DAY = 86_400_000;
export const WEEK = 672;
/** M15 candles the level is taken from: 8 hours, twice the longest leg + pullback, so a setup does not become its own normal (data/baseline.json: misses less than 24 hours). */
export const LEVEL = 32;
/** ln of the normal M15 volume before each M15 candle: its hour's mean of ln(volume) over 7 days + the mean excess over that of the last L candles. */
export function geoLevel(m15, v, L = LEVEL) {
  const n = m15.n, out = new Float64Array(n).fill(NaN), ln = new Float64Array(n), ex = new Float64Array(n), sum = new Float64Array(24), cnt = new Int32Array(24);
  let lev = 0;
  for (let j = 0; j < n; j++) {
    const h = Math.floor(m15.t[j] / HOUR) % 24, prof = cnt[h] ? sum[h] / cnt[h] : NaN;
    ln[j] = v[j] > 0 ? Math.log(v[j]) : j ? ln[j - 1] : 0;
    if (j >= WEEK + L) out[j] = prof + lev / L;
    ex[j] = Number.isFinite(prof) ? ln[j] - prof : 0;
    lev += ex[j]; if (j >= L) lev -= ex[j - L];
    sum[h] += ln[j]; cnt[h]++;
    if (j >= WEEK) { const o = j - WEEK, g = Math.floor(m15.t[o] / HOUR) % 24; sum[g] -= ln[o]; cnt[g]--; }
  }
  return out;
}

/** The three timeframes of a set and how they join: per M5 candle its first M1 (or −1), the M15 it opens in and the M15 finished at its close. */
export function market(set) {
  const m1 = load('M1', set), m5 = load('M5', set), m15 = load('M15', set), n = m5.n;
  const one = new Int32Array(n).fill(-1), inside = new Int32Array(n).fill(-1), done = new Int32Array(n).fill(-1);
  for (let i = 0, j = 0, k = 0; i < n; i++) {
    const t = m5.t[i]; while (j < m1.n && m1.t[j] < t) j++;
    if (j + 4 < m1.n && m1.t[j] === t && m1.t[j + 4] === t + 4 * MS.M1) one[i] = j;
    const q = Math.floor(t / MS.M15) * MS.M15; while (k < m15.n && m15.t[k] < q) k++;
    if (m15.t[k] === q) inside[i] = k;
    const due = Math.floor((t + MS.M5) / MS.M15) * MS.M15 - MS.M15, z = m15.t[k] === due ? k : placeOf(m15.t, due);
    if (m15.t[z] === due) done[i] = z;
  }
  return { set, m1, m5, m15, one, inside, done };
}
export const real = (M) => Object.fromEntries(['m1', 'm5', 'm15'].map((k) => [k, { v: M[k].v, b: M[k].bv, n: M[k].cnt }]));
/** Other markets' M5 volume (columns of load) on M's M5 candles, M15 added up from it; no M1. */
export function other(M, K) {
  const n = M.m5.n, five = { v: new Float64Array(n), b: new Float64Array(n), n: new Float64Array(n) }, high = { v: new Float64Array(M.m15.n), b: new Float64Array(M.m15.n), n: new Float64Array(M.m15.n) };
  for (let i = 0, j = 0; i < n; i++) { while (j < K.n && K.t[j] < M.m5.t[i]) j++; if (K.t[j] !== M.m5.t[i]) continue; five.v[i] = K.v[j]; five.b[i] = K.bv[j]; five.n[i] = K.cnt[j]; const q = M.inside[i]; if (q >= 0) { high.v[q] += K.v[j]; high.b[q] += K.bv[j]; high.n[q] += K.cnt[j]; } }
  return { m1: null, m5: five, m15: high };
}
/** Two sets of volumes added up (M5 and M15). */
export const added = (A, B) => ({ m1: null, ...Object.fromEntries(['m5', 'm15'].map((k) => [k, Object.fromEntries(['v', 'b', 'n'].map((c) => [c, A[k][c].map((x, i) => x + B[k][c][i])]))])) });
/** The price twin: a candle's range for its volume, its move (close − open) ÷ range for its delta, and for its trades the way its M1 candles went. */
export function twin(M) {
  const make = (K, way) => { const v = new Float64Array(K.n), b = new Float64Array(K.n), n = new Float64Array(K.n); for (let i = 0; i < K.n; i++) { v[i] = K.h[i] - K.l[i]; b[i] = v[i] > 0 ? (v[i] + K.c[i] - K.o[i]) / 2 : 0; n[i] = way ? way(i) : v[i]; } return { v, b, n }; };
  const m1 = M.m1, five = (i) => { const j = M.one[i]; if (j < 0) return M.m5.h[i] - M.m5.l[i]; let s = 0; for (let q = j; q < j + 5; q++) s += m1.h[q] - m1.l[q]; return s; };
  return { m1: make(m1), m5: make(M.m5, five), m15: make(M.m15) };
}
/** Where every candle's volume comes from after whole days were dealt again within each quarter of a year (working days among themselves, weekends too): the same minute of another day. */
export function shuffled(M, F, random) {
  const first = Math.floor(M.m5.t[0] / DAY), days = Math.floor(M.m5.t[M.m5.n - 1] / DAY) - first + 1, to = Int32Array.from({ length: days }, (_, d) => d), groups = new Map();
  for (let d = 0; d < days; d++) { const D = new Date((d + first) * DAY), w = D.getUTCDay(), key = `${D.getUTCFullYear()}.${Math.floor(D.getUTCMonth() / 3)}.${w === 0 || w === 6 ? 'w' : 'd'}.${zeroFee((d + first) * DAY) ? 'z' : ''}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(d); }
  for (const g of groups.values()) for (let a = g.length - 1; a > 0; a--) { const b = Math.floor(random() * (a + 1)), x = to[g[a]]; to[g[a]] = to[g[b]]; to[g[b]] = x; }
  const out = {};
  for (const [k, ms] of [['m1', MS.M1], ['m5', MS.M5], ['m15', MS.M15]]) {
    if (!F[k]) { out[k] = null; continue; }
    const K = M[k], per = DAY / ms, where = (M.places ??= {})[k] ??= (() => { const w = new Int32Array(days * per).fill(-1); for (let i = 0; i < K.n; i++) w[Math.round(K.t[i] / ms) - first * per] = i; return w; })();
    const v = new Float64Array(K.n), b = new Float64Array(K.n), n = new Float64Array(K.n);
    for (let i = 0; i < K.n; i++) { const s = Math.round(K.t[i] / ms) - first * per, d = Math.floor(s / per), j0 = where[to[d] * per + (s - d * per)], j = j0 < 0 ? i : j0; v[i] = F[k].v[j]; b[i] = F[k].b[j]; n[i] = F[k].n[j]; }
    out[k] = { v, b, n };
  }
  return out;
}
/** The months Binance took no fee for BTCUSDT spot (volume about five times as much): kept out of the learning years, shown on their own. */
export const ZERO = [Date.UTC(2022, 6, 8), Date.UTC(2023, 2, 22)];
export const zeroFee = (t) => t >= ZERO[0] && t < ZERO[1] + DAY;

const sums = (x) => { const s = new Float64Array(x.length + 1); for (let i = 0; i < x.length; i++) s[i + 1] = s[i] + (Number.isFinite(x[i]) ? x[i] : 0); return s; };
/** Candles the usual size of a delta, of a trade and of the price's answer to flow are taken from (12 hours of M5). */
export const USUAL = 144;
/** The slope of y on x over the N values before each place (through their means), and what x does not explain of y: { b, e }. */
function answer(y, x, N) {
  const n = y.length, b = new Float64Array(n).fill(NaN), e = new Float64Array(n); let sx = 0, sy = 0, sxy = 0, sxx = 0;
  const ok = (i) => Number.isFinite(x[i]) && Number.isFinite(y[i]);
  for (let i = 0; i < n; i++) {
    if (i >= N) { const v = sxx - (sx * sx) / N; if (v > 0) { b[i] = (sxy - (sx * sy) / N) / v; if (ok(i)) e[i] = y[i] - sy / N - b[i] * (x[i] - sx / N); } }
    if (ok(i)) { sx += x[i]; sy += y[i]; sxy += x[i] * y[i]; sxx += x[i] * x[i]; }
    if (i >= N && ok(i - N)) { const j = i - N; sx -= x[j]; sy -= y[j]; sxy -= x[j] * y[j]; sxx -= x[j] * x[j]; }
  }
  return { b, e };
}
const share = (F, n) => { const d = new Float64Array(n); for (let i = 0; i < n; i++) d[i] = F.v[i] > 0 ? (2 * F.b[i] - F.v[i]) / F.v[i] : 0; return d; };

/** Everything the evidence reads, from the volumes F over the market M and its ATR (per M5). */
export function series(M, F, atr) {
  const { m5, m15, m1 } = M, n = m5.n, E = geoLevel(m15, F.m15.v), rv = new Float64Array(n).fill(NaN), five = F.m5;
  for (let i = 0; i < n; i++) { const q = M.inside[i]; if (q >= 0) rv[i] = (3 * five.v[i]) / Math.exp(E[q]); }
  const d = share(five, n), q = new Float64Array(n), r = new Float64Array(n), ad = d.map(Math.abs), net = new Float64Array(n);
  for (let i = 0; i < n; i++) { q[i] = d[i] * rv[i]; net[i] = 2 * five.b[i] - five.v[i]; r[i] = i ? (m5.c[i] - m5.c[i - 1]) / atr[i] : 0; }
  const S = { M, F, rv, d, q, r, net, E, Sv: sums(five.v), Sn: sums(five.n), Snet: sums(net), Sab: sums(net.map(Math.abs)), Srv: sums(rv), Sd: sums(d), Sq: sums(q), Sad: sums(ad) };
  const pv = new Float64Array(n); for (let i = 0; i < n; i++) pv[i] = ((m5.h[i] + m5.l[i] + m5.c[i]) / 3 - m5.c[0]) * five.v[i]; S.Spv = sums(pv); S.base = m5.c[0];
  const A = answer(r, d, USUAL), B = answer(r, q, USUAL), A24 = answer(r, q, 24); S.Bq = B.b; S.B24 = A24.b; S.Sed = sums(A.e); S.Seq = sums(B.e); S.ed = A.e; S.eq = B.e;
  const il = new Float64Array(n); for (let i = 0; i < n; i++) il[i] = rv[i] > 0 ? Math.min(20, Math.abs(r[i]) / rv[i]) : NaN; S.Sil = sums(il);
  S.d15 = share(F.m15, m15.n); S.rv15 = new Float64Array(m15.n); for (let j = 0; j < m15.n; j++) S.rv15[j] = F.m15.v[j] / Math.exp(E[j]);
  S.S15 = sums(F.m15.v); S.N15 = sums(F.m15.v.map((v, j) => 2 * F.m15.b[j] - v)); S.A15 = sums(S.d15.map(Math.abs));
  if (F.m1) {
    const k = m1.n, d1 = share(F.m1, k), net1 = new Float64Array(k), r1 = new Float64Array(k);
    for (let j = 0; j < k; j++) { net1[j] = 2 * F.m1.b[j] - F.m1.v[j]; r1[j] = j ? (m1.c[j] - m1.c[j - 1]) / m1.c[j] : 0; }
    S.d1 = d1; S.net1 = net1; S.Sv1 = sums(F.m1.v); S.Sn1 = sums(net1); S.Sa1 = sums(net1.map(Math.abs)); S.S1d = sums(d1.map(Math.abs)); S.Se1 = sums(answer(r1, d1, 720).e);
  }
  return S;
}
