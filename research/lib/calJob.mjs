/* Calibration without any outcome: how often a break "fails" for each limit, and what the slot does next (job of tools/calibrate.mjs). */
import { prepare, START, SLOTS, lifeOf, withCfg } from './structureScore.js';
export function run(C, { from, to }) {
  const P = prepare(C, START), out = { fail: {}, q: {}, base: {} };
  for (const s of SLOTS) {
    const X = P.X[s.tf], ev = P.S[s.id].events, mine = ev.filter((e) => e.t >= from && e.t < to && e.A > 0 && Number.isFinite(e.nextAt));
    out.base[s.id] = [mine.length, mine.filter((e) => ev[e.n + 1].side !== e.side).length];
    out.q[s.id] = mine.map((e) => [e.body, e.pen, e.clv, e.adj]);
    for (const F of [1, 2, 3, 4, 5, 6, 8]) for (const fail of [0.25, 0.35, 0.5, 0.75, 1]) {
      const cfg = withCfg({ m: { F: { I: F, E: F }, fail, atBreak: false } }); let n = 0, opp = 0, back = 0, sf = 0, sfOpp = 0;
      for (const e of mine) {
        const L = lifeOf(e, X, cfg, Math.min(X.n - 1 - e.i, F + 14)), f = L.find((r) => r.state === 'FAILED' || r.state === 'STRUCTURE_FAILURE'); if (!f) continue;
        n++; const o = ev[e.n + 1].side !== e.side; if (o) opp++; if (L.some((r) => r.state === 'RECLAIMED')) back++; if (f.state === 'STRUCTURE_FAILURE') { sf++; if (o) sfOpp++; }
      }
      out.fail[`${s.id}|${F}|${fail}`] = [n, opp, back, sf, sfOpp];
    }
  }
  return out;
}
