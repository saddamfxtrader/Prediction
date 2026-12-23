/*
 * The whole selection of data/plan.json as one function, so that it can be run again from start to end on shuffled days (tools/search.mjs).
 *   bench()    the learning rows with their outcomes          sheet()   one volume's evidence, ready to be cut into parts
 *   search()   singles → the best of every family → pairs → scores → one winner, with every try counted
 * A part is +1 in its good tail, −1 in the opposite tail, 0 between them or where the evidence is silent.
 */
import { FAMILIES } from './evidence.js';
import { zeroFee } from './flow.js';

export const LEARN = [Date.UTC(2021, 0, 13), Date.UTC(2025, 11, 1)];
export const SHARES = [0.25, 0.33, 0.5], MIN = 0.15, MAX = 0.6, MORE = 0.3, PARTS = 5;
/** What the price and the RSI engine know already at a row: the columns a volume rule is adjusted for. */
export const KNOWN = ['depth', 'bars', 'since', 'late', 'leg', 'back', 'body', 'cpos', 'imp', 'impx', 'r3', 'r7', 'r14', 'min7', 'h14', 'h7', 'best', 'nth', 'inner', 'd', 'score'];

/** Least squares of y on the known columns, their squares and the years; returns the residuals and the fit. */
export function known(R, rows, y, year, years) {
  const cols = []; for (const k of KNOWN) { const raw = rows.map((r) => (k === 'best' || k === 'back' ? Math.log(Math.max(1e-3, R[k][r])) : R[k][r])), m = raw.reduce((a, b) => a + b, 0) / raw.length, s = Math.sqrt(raw.reduce((a, b) => a + (b - m) ** 2, 0) / raw.length) || 1, z = Float64Array.from(raw, (v) => Math.max(-4, Math.min(4, (v - m) / s))); cols.push(z); if (!['inner', 'd'].includes(k)) cols.push(z.map((v) => v * v)); }
  for (let q = 0; q < years; q++) cols.push(Float64Array.from(year, (v) => +(v === q)));
  const p = cols.length, n = rows.length, A = Array.from({ length: p }, () => new Float64Array(p + 1));
  for (let a = 0; a < p; a++) { for (let b = a; b < p; b++) { let s = 0; const u = cols[a], v = cols[b]; for (let i = 0; i < n; i++) s += u[i] * v[i]; A[a][b] = A[b][a] = s; } let s = 0; for (let i = 0; i < n; i++) s += cols[a][i] * y[i]; A[a][p] = s; A[a][a] += 1e-3 * n; }
  for (let a = 0; a < p; a++) { let m = a; for (let b = a + 1; b < p; b++) if (Math.abs(A[b][a]) > Math.abs(A[m][a])) m = b; [A[a], A[m]] = [A[m], A[a]]; for (let b = 0; b < p; b++) { if (b === a || !A[a][a]) continue; const f = A[b][a] / A[a][a]; if (f) for (let c = a; c <= p; c++) A[b][c] -= f * A[a][c]; } }
  const w = A.map((r, a) => (r[a] ? r[p] / r[a] : 0)), out = new Float64Array(n); for (let i = 0; i < n; i++) { let f = 0; for (let a = 0; a < p; a++) f += w[a] * cols[a][i]; out[i] = y[i] - f; }
  return out;
}

/** The rows the search learns from: the big sample, decided, the zero-fee months out. good: the outcome searched for (+1 the agreed side came first, −1: the other). */
export function bench(R, { want = (t) => t >= LEARN[0] && t < LEARN[1] && !zeroFee(t), which = 'big', win = R.win, good = 1, skip = null } = {}) {
  const rows = []; for (let k = 0; k < R.n; k++) if (R[which][k] && win[k] && want(R.t[k]) && new Date(R.t[k]).getUTCFullYear() !== skip) rows.push(k);
  const names = [...new Set(rows.map((k) => new Date(R.t[k]).getUTCFullYear()))].sort(), year = Uint8Array.from(rows, (k) => names.indexOf(new Date(R.t[k]).getUTCFullYear()));
  const y = Float64Array.from(rows, (k) => +(win[k] === good)), rest = known(R, rows, y, year, names.length), B = { n: rows.length, rows, year, names, y, rest, Y: names.length, N: new Float64Array(names.length), W: new Float64Array(names.length), A: 0 };
  for (let i = 0; i < B.n; i++) { B.N[year[i]]++; B.W[year[i]] += y[i]; B.A += rest[i]; }
  return B;
}
/** What a mask over the bench's rows is worth: gap in points, z, the least year, the gap after what is known already. */
export function worth(B, mask) {
  const n = new Float64Array(B.Y), w = new Float64Array(B.Y); let a = 0, ns = 0, ws = 0, W = 0;
  for (let i = 0; i < B.n; i++) if (mask[i]) { const q = B.year[i]; n[q]++; w[q] += B.y[i]; a += B.rest[i]; }
  let least = Infinity; for (let q = 0; q < B.Y; q++) { ns += n[q]; ws += w[q]; W += B.W[q]; const g = n[q] && n[q] < B.N[q] ? w[q] / n[q] - (B.W[q] - w[q]) / (B.N[q] - n[q]) : 0; least = Math.min(least, g); }
  const nr = B.n - ns; if (!ns || !nr) return null;
  const p = W / B.n, gap = ws / ns - (W - ws) / nr;
  return { share: ns / B.n, right: (100 * ws) / ns, gap: 100 * gap, z: gap / Math.sqrt(p * (1 - p) * (1 / ns + 1 / nr)), least: 100 * least, own: 100 * (a / ns - (B.A - a) / nr) };
}
/** The evidence of one set of volumes on a bench: its cuts and its parts. */
export function sheet(E, B) {
  const got = new Map(), ready = {}, col = (f) => (ready[f] ??= (() => { const v = Float64Array.from(B.rows, (k) => E[f][k]), s = v.filter(Number.isFinite).sort(); return { v, s }; })());
  const cut = (f, p) => { const { s } = col(f); return [s[Math.max(0, Math.ceil(p * s.length) - 1)], s[Math.min(s.length - 1, Math.floor((1 - p) * s.length))]]; }; // [low tail ≤, high tail ≥]
  return { cut, part(f, tail, p) {
    const key = `${f} ${tail} ${p}`; let P = got.get(key); if (P) return P;
    const { v } = col(f), [lo, hi] = cut(f, p), g = tail === 'hi' ? 1 : -1; P = new Int8Array(B.n);
    for (let i = 0; i < B.n; i++) P[i] = v[i] >= hi && (p < 0.5 || v[i] > lo) ? g : v[i] <= lo ? -g : 0;
    got.set(key, P); return P;
  } };
}
/** A rule: { parts: [[name, tail, share]…], how: 'all' | 'any' | 'sum', at } → the mask of its support on a sheet (−at: of the opposite). */
export function maskOf(S, B, rule, side = 1) {
  const P = rule.parts.map((x) => S.part(...x)), m = new Uint8Array(B.n), k = P.length;
  for (let i = 0; i < B.n; i++) { let s = 0; for (let q = 0; q < k; q++) s += rule.how === 'sum' ? P[q][i] : +(P[q][i] === side); m[i] = +(rule.how === 'sum' ? side * s >= rule.at : rule.how === 'any' ? s > 0 : s === k); }
  return m;
}
/** The whole selection. V, T: the sheets of the volumes and of their price twin. */
export function search(B, V, T, { log = null } = {}) {
  let tries = 0; const all = [];
  const judge = (rule) => {
    tries++; const w = worth(B, maskOf(V, B, rule)); if (!w) return null;
    if (log) { log.push({ rule, ...w }); w.at = log.length - 1; }
    if (!(w.gap > 0 && w.least > 0 && w.own >= w.gap / 2)) return null;
    const t = worth(B, maskOf(T, B, rule)), twin = t ? t.gap : 0; if (log) log[w.at].twin = twin; if (!(w.gap > twin)) return null; // better than the same rule on the price
    const x = { rule, ...w, twin, value: w.z - MORE * (rule.parts.length - 1) }; if (w.share >= MIN && w.share <= MAX) all.push(x); return x;
  };
  const top = []; // the best variant of every family
  for (const names of Object.values(FAMILIES)) { let b = null; for (const f of names) for (const tail of ['hi', 'lo']) for (const p of SHARES) { const x = judge({ parts: [[f, tail, p]], how: 'all' }); if (x && (!b || x.z > b.z)) b = x; } if (b) top.push(b); }
  top.sort((a, b) => b.z - a.z);
  const part = (x) => x.rule.parts[0];
  for (let a = 0; a < top.length; a++) for (let b = a + 1; b < top.length; b++) for (const how of ['all', 'any']) judge({ parts: [part(top[a]), part(top[b])], how });
  for (const first of top.slice(0, 3)) {
    let parts = [part(first)], z = first.z;
    while (parts.length < PARTS) { let b = null; for (const x of top) { if (parts.includes(part(x))) continue; for (let at = 1; at <= Math.min(3, parts.length + 1); at++) { const y = judge({ parts: [...parts, part(x)], how: 'sum', at }); if (y && y.share >= MIN && y.share <= MAX && (!b || y.z > b.z)) b = y; } } if (!b || b.z < z + MORE) break; parts = b.rule.parts; z = b.z; }
  }
  all.sort((a, b) => b.value - a.value || a.rule.parts.length - b.rule.parts.length);
  return { tries, families: top.length, best: all[0] ?? null, next: all.slice(1, 12), single: top[0] ?? null };
}
