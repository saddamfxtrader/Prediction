/* What the engine sees in the real market: breaks, their quality, what became of them, how often each rule speaks (job of tools/audit.mjs). */
import { prepare, scoreAt, START, SLOTS, indexAt } from './structureScore.js';
import { FINAL } from './final.js';
export function run(C, { from, to, cfgName, step = 5 }) {
  const cfg = cfgName === 'FINAL' ? FINAL : START, P = prepare(C, cfg), out = { slots: {}, rules: {}, items: 0, live: {}, jumps: [], m1: [], str: [], bull: [], chop: {}, ages: {} };
  for (const s of SLOTS) {
    const ev = P.S[s.id].events.filter((e) => e.t >= from && e.t < to), F = cfg.m.F[s.scope], S = { n: ev.length, Q: [], body: [], pen: [], clv: [], choch: 0, first: 0, thin: 0, end: {}, ever: {}, gap: [], pow: [], age: [], sure: 0, quick: 0, prot: 0, nProt: 0, mss: 0, hh: [0, 0, 0], multi: 0, eq: 0, spike: 0 };
    ev.forEach((e) => {
      S.Q.push(e.Q); S.body.push(e.body); S.pen.push(e.pen); S.clv.push(e.clv); S.pow.push(e.pow); S.age.push(e.age0);
      if (e.type === 'choch') { S.choch++; if (e.sureAt < Infinity) S.sure++; if (e.sureAt - e.i <= cfg.rho.fastWithin[s.scope]) S.quick++; if (e.Q >= 1.25) S.mss++; if (e.protBroken != null) { S.nProt++; if (e.protBroken) S.prot++; } }
      if (e.pen < 0.15) S.thin++; S.hh[e.hh + 1]++; if (e.multi >= 2) S.multi++; if (e.eq) S.eq++; if (e.body > 3) S.spike++;
      const seen = new Set(e.life.map((r) => r.state)); if (seen.has('FAILED') || seen.has('STRUCTURE_FAILURE')) seen.add('EITHER'); for (const q of seen) S.ever[q] = (S.ever[q] ?? 0) + 1;
      if (Number.isFinite(e.nextAt)) S.gap.push(e.nextAt - e.i);
    });
    out.slots[s.id] = S;
  }
  let was = null;
  const only = ['M5', 'M15'];
  for (let t = from; t < to; t += step * 60_000) {
    const r = scoreAt(P, t, { detail: true }); if (r.status !== 'ok') { was = null; continue; }
    if (was != null) out.jumps.push(Math.abs(r.bull - was)); was = r.bull;
    out.str.push(r.strength); out.bull.push(r.bull);
    if ((t / 60_000) % 15 === 0) {
      out.m1.push(Math.abs(r.bull - scoreAt(P, t, { only }).bull));
      for (const q of r.ledger) {
        if (!(q.v > 0.01) && q.m > 0) continue; out.items++;
        for (const x of q.reasons) out.rules[x] = (out.rules[x] ?? 0) + 1; out.rules[q.whyR] = (out.rules[q.whyR] ?? 0) + 1;
        if (q.type !== 'Transfer' && q.type !== 'Sweep') { const L = (out.live[q.slot] ??= {}); L[q.state] = (L[q.state] ?? 0) + 1; }
      }
      for (const s of SLOTS) { const Z = P.S[s.id], i = indexAt(P.X[s.tf], t), g = i - Z.lastBos[i]; (out.chop[s.id] ??= []).push(g); }
    }
  }
  const f = (a) => Float32Array.from(a); for (const S of Object.values(out.slots)) for (const k of ['Q', 'body', 'pen', 'clv', 'gap', 'pow', 'age']) S[k] = f(S[k]);
  return { ...out, jumps: f(out.jumps), m1: f(out.m1), str: f(out.str), bull: f(out.bull), chop: Object.fromEntries(Object.entries(out.chop).map(([k, v]) => [k, f(v)])) };
}
