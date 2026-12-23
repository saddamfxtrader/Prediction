/*
 * The mixtures of data/plan.json: an additive score of small whole numbers. Atoms = plain yes/no evidence with round limits; one point at a time goes to
 * the atom that lifts the link between score and result most (it must help in every training year); the entry limit is the highest that keeps enough
 * signals a day. Judged on the year left out each time.   node mix.mjs [signals a day] [most points] [group,group|all] [min depth]
 */
import { view, table, entries, SPLIT, DAY } from '../lib/lab.js';
import { facts, count, LEARN, CHECK, YEARS, r1, r2, partOf, toBeat } from '../lib/judge.js';

export function atoms(T) {
  const A = [], add = (group, name, f) => { const y = new Uint8Array(T.n); for (let i = 0; i < T.n; i++) y[i] = f(i) ? 1 : 0; A.push({ group, name, y }); };
  const over = (g, k, l, name = k) => l.forEach((v) => add(g, `${name} ≥ ${v}`, (i) => T[k][i] >= v)), under = (g, k, l, name = k) => l.forEach((v) => add(g, `${name} ≤ ${v}`, (i) => T[k][i] <= v));
  over('impulse', 'vol', [1.25, 1.5, 1.75, 2, 2.5]); over('impulse', 'imp', [1.1, 1.25, 1.5, 1.75, 2]); over('impulse', 'impx', [1.25, 1.5, 1.75, 2]); over('m15', 'h14', [60, 65, 70, 75]); over('m15', 'h7', [65, 70, 75, 80]); under('m15', 'h14', [57]);
  over('leg', 'leg', [6, 8, 10]); over('leg', 'best', [48, 96]); add('leg', 'first pullback', (i) => T.nth[i] === 0); over('leg', 'top14', [70, 75, 80]); over('leg', 'top7', [80, 85, 90]);
  under('reset', 'min3', [15, 20, 30]); under('reset', 'min7', [35, 40, 45, 50]); under('reset', 'g7', [0.5, 0.8]); under('reset', 'g8', [0.5, 0.7]); under('reset', 'pc7', [20, 30]); under('reset', 'pc3', [10, 20]); under('reset', 'crsi', [15, 25]); under('reset', 'kmin', [20, 30]);
  add('reset', 'smooth RSI 7 ≤ 45, turning', (i) => T.s7[i] <= 45 && T.s7up[i]); add('reset', 'smooth RSI 7 ≤ 40, turning', (i) => T.s7[i] <= 40 && T.s7up[i]); add('reset', 'smooth RSI 14 ≤ 50, turning', (i) => T.s14[i] <= 50 && T.s14up[i]); add('reset', 'smooth RSI 14 ≤ 52, turning', (i) => T.s14[i] <= 52 && T.s14up[i]);
  over('kept', 'r14', [65, 70, 75]); over('kept', 's14', [65, 70]); over('kept', 'min14', [55, 60, 65]); over('kept', 'pc14', [50, 75]);
  over('return', 'r3', [60, 70, 80]); over('return', 'd7', [5, 8, 12]); over('return', 'a7', [10, 20]); over('return', 'q14', [55, 60]); over('return', 'f3', [5]); over('return', 'f7', [5]); over('return', 'g5n', [0.8]);
  over('candle', 'body', [0.3, 0.5, 0.8]); over('candle', 'cpos', [0.7]); add('candle', 'beyond the candle before', (i) => T.over[i]); add('candle', 'second attempt', (i) => T.over[i] && T.tries[i] >= 2);
  over('shape', 'bars', [3, 6]); under('shape', 'bars', [5, 12]); under('shape', 'back', [0.38, 0.5]); over('shape', 'depth', [1.5, 2, 3]); under('shape', 'depth', [1.5, 2]); under('shape', 'late', [0.75, 1, 1.5]); under('shape', 'calm', [0.7, 0.85]); under('shape', 'hit', [0.5, 0.75, 1]);
  for (const p of [3, 7, 14]) { add('divergence', `hidden ${p}`, (i) => T[`hid${p}`][i]); add('divergence', `regular ${p}`, (i) => T[`reg${p}`][i]); }
  return A;
}
/** Points for the atoms: [{ atom, points }], from the rows `use` with their years. */
export function learn(T, A, use, years, most, same = 0.9) {
  const n = use.length, Y = Float64Array.from(use, (i) => (T.win[i] > 0 ? 1 : 0)), yr = Uint8Array.from(use, (i) => years.indexOf(partOf(T.t[i])));
  const S = new Float64Array(n), points = new Map(), corr = (y) => { let a = 0, b = 0, ab = 0, aa = 0, c = 0; for (let q = 0; q < n; q++) { if (y !== undefined && yr[q] !== y) continue; c++; a += S2[q]; b += Y[q]; ab += S2[q] * Y[q]; aa += S2[q] * S2[q]; } const v = aa / c - (a / c) ** 2, w = (b / c) * (1 - b / c); return v > 1e-9 ? (ab / c - (a * b) / c / c) / Math.sqrt(v * w) : 0; };
  let S2 = S, now = 0; const cols = A.map((a) => Uint8Array.from(use, (i) => a.y[i]));
  const slope = cols.map((c) => { const o = []; for (let y = 0; y < years.length; y++) { let n1 = 0, w1 = 0, n0 = 0, w0 = 0; for (let q = 0; q < n; q++) if (yr[q] === y) { if (c[q]) { n1++; w1 += Y[q]; } else { n0++; w0 += Y[q]; } } o.push(w1 / n1 - w0 / n0); } return o; });
  S2 = new Float64Array(n);
  for (let step = 0; step < most; step++) {
    let best = null;
    for (let k = 0; k < A.length; k++) {
      const s = slope[k].every((x) => x > 0) ? 1 : slope[k].every((x) => x < 0) ? -1 : 0; if (!s) continue;
      for (let q = 0; q < n; q++) S2[q] = S[q] + s * cols[k][q];
      const r = corr(); if (!best || r > best.r) best = { r, k, s };
    }
    if (!best || best.r < now * (1 + 0.02)) break;
    now = best.r; for (let q = 0; q < n; q++) S[q] += best.s * cols[best.k][q]; points.set(best.k, (points.get(best.k) ?? 0) + best.s);
  }
  return [...points].map(([k, p]) => ({ atom: A[k], points: p }));
}
export const scoreOf = (T, P) => { const s = new Int8Array(T.n); for (const { atom, points } of P) for (let i = 0; i < T.n; i++) s[i] += points * atom.y[i]; return s; };

if (process.argv[1].endsWith('mix.mjs')) {
  const per = Number(process.argv[2] ?? 1.5), most = Number(process.argv[3] ?? 6), groups = (process.argv[4] ?? 'all').split(','), depth = Number(process.argv[5] ?? 1);
  const views = [view('work', 1), view('work', -1)], T = table(views, {}), A = atoms(T).filter((a) => groups[0] === 'all' || groups.includes(a.group));
  const gate = (i) => T.strict[i] && T.depth[i] >= depth && T.body[i] >= 0.1 && !Number.isNaN(T.win[i]) && T.win[i] !== 0, days = { 2021: 353, 2022: 365, 2023: 365, 2024: 366, 2025: 334 };
  const limit = (s, years) => { const D = years.reduce((a, y) => a + days[y], 0); let lim = 20; for (; lim > -5; lim--) { const n = count(facts(T, entries(T, (i) => T.depth[i] >= depth && T.body[i] >= 0.1 && s[i] >= lim)), (p) => years.includes(p)).n; if (n / D >= per) break; } return lim; };
  let W = 0, L = 0, N = 0; const ys = [], txt = [];
  for (const out of YEARS) {
    const years = YEARS.filter((y) => y !== out), use = []; for (let i = 0; i < T.n; i++) if (gate(i) && years.includes(partOf(T.t[i]))) use.push(i);
    const P = learn(T, A, use, years, most), s = scoreOf(T, P), lim = limit(s, years), F = facts(T, entries(T, (i) => T.depth[i] >= depth && T.body[i] >= 0.1 && s[i] >= lim));
    let w = 0, l = 0; for (let q = 0; q < F.n; q++) if (partOf(F.t[q]) === out) { N++; if (F.win[q] > 0) w++; else if (F.win[q] < 0) l++; } W += w; L += l; ys.push(r1((100 * w) / (w + l)));
    txt.push(`   without ${out}: ${P.map((p) => `${p.points > 0 ? '+' : ''}${p.points} ${p.atom.name}`).join(', ')} | limit ${lim}`);
  }
  console.log(`${groups} | ≥ ${per} a day, ≤ ${most} points, depth ≥ ${depth}: left-out right ${r2((100 * W) / (W + L))} (${N}, ${r2(N / 1783)}/day) ${ys.join(' ')}`); console.log(txt.join('\n'));
}
