/* The scores of many settings at every `step` minutes, with what came after (labels) and the simple rivals (job of lib/evaluate.mjs). */
import { prepare, scoreAt, SLOTS, indexAt, withCfg, START, lifeOf, weightOf } from './structureScore.js';
export function run(C, { from, to, end, step = 5, sets, base }) {
  const T = []; for (let t = from; t < to; t += step * 60_000) T.push(t);
  const n = T.length, f = () => new Float32Array(n).fill(NaN), out = { t: Float64Array.from(T), t1: new Int8Array(n), t1At: new Float64Array(n).fill(NaN), t2: new Int8Array(n), a: f(), c: f(), scores: {}, strength: {} };
  const P0 = prepare(C, START), X = P0.X, E = P0.S['M15-E'].events, m1 = X.M1, m15 = X.M15;
  let p = 0;
  for (let q = 0; q < n; q++) {
    const t = T[q];
    // T1: the way of the next break of M15's External (known only after t)
    while (p < E.length && E[p].t + 900_000 <= t) p++;
    if (p < E.length && E[p].t + 900_000 <= end) { out.t1[q] = E[p].side; out.t1At[q] = E[p].t + 900_000; }
    // T2: which came first in the next 4 hours, one M15 ATR up or down
    const i = indexAt(m1, t), j = indexAt(m15, t), A = m15.atr[j], c = m1.c[i];
    if (A > 0 && t + 144e5 <= end) for (let k = i + 1; k <= i + 240 && k < m1.n; k++) { const up = m1.h[k] >= c + A, dn = m1.l[k] <= c - A; if (up && dn) break; if (up || dn) { out.t2[q] = up ? 1 : -1; break; } }
    // the rivals: (a) how many of the six slots point up now, (c) where the price lies in the last 40 M15 candles
    let up = 0, known = 0; for (const s of SLOTS) { const d = P0.S[s.id].trend[indexAt(X[s.tf], t)]; if (d) { known++; if (d > 0) up++; } } out.a[q] = known ? up / known : NaN;
    let hi = -Infinity, lo = Infinity; for (let k = Math.max(0, j - 39); k <= j; k++) { if (m15.h[k] > hi) hi = m15.h[k]; if (m15.l[k] < lo) lo = m15.l[k]; } out.c[q] = hi > lo ? Math.min(1, Math.max(0, (c - lo) / (hi - lo))) : NaN;
  }
  // settings that share what `prepare` fixes share one preparation
  const kept = new Map(), key = (c) => JSON.stringify([c.q, c.m, c.sweep, c.d, c.c, c.rho.mssQ]);
  for (const [name, change] of Object.entries(sets)) {
    const cfg = withCfg(change, base ?? START), k = key(cfg); let P = kept.get(k); if (!P) { kept.clear(); kept.set(k, P = prepare(C, cfg)); }
    const W = Object.fromEntries(SLOTS.map((s) => [s.id, weightOf(s, cfg)])), Q = { ...P, cfg, W, total: Object.values(W).reduce((a, b) => a + b, 0) };
    const s = f(), g = f(); for (let q = 0; q < n; q++) { const r = scoreAt(Q, T[q]); if (r.status === 'ok') { s[q] = r.bull; g[q] = r.strength; } }
    out.scores[name] = s; out.strength[name] = g;
  }
  return out;
}
