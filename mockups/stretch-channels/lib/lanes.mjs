/* What the four channels know at a moment, from the candles that had closed by then and the running one's finished minutes: for tools/lanes.mjs (→ data/lanes.json) and tools/check.mjs. Pure. */
import * as S from './signals.mjs';
const r3 = (x) => (Number.isFinite(x) ? +x.toFixed(3) : null);
/** C: every candle there is; now: the moment; back: so many closed candles are told. Only what had closed by `now` is looked at. */
export function lanesAt(C, now, { back = 130, from = null } = {}) {
  const cut = { M1: C.M1.filter((b) => b.t + S.M1 <= now), M5: C.M5.filter((b) => b.t + S.M5 <= now), M15: C.M15.filter((b) => b.t + S.M15 <= now) }, open = Math.floor(now / S.M5) * S.M5, mins = cut.M1.filter((b) => b.t >= open);
  const run = mins.length ? mins.reduce((a, b) => ({ ...a, h: Math.max(a.h, b.h), l: Math.min(a.l, b.l), c: b.c, v: a.v + b.v, bv: a.bv + b.bv }), { ...mins[0], t: open }) : null, closed = cut.M5, n = closed.length, first = from ?? Math.max(870, n - back - 60);
  const R = S.readLanes(run ? { ...cut, M5: [...closed, run] } : cut, { from: first }), bars = R.bars, atr = S.atrSeries(bars), T = (i) => bars[i].t;
  const lanes = S.LANES.map((L) => {
    const x = R.X[L.id].slice(), live = run ? R.live[L.id][n][mins.length - 1] : NaN, told = Math.max(first, n - back), start = Math.max(first + 3, 1400 > n ? first + 3 : first + 3);
    const ok = x.findIndex((v, i) => i >= first && Number.isFinite(v)), begin = Math.max(start, ok + 3);
    const spells = S.spellsOf(bars, x, L, { from: Math.max(first, ok), to: n - 1 }).filter((s) => s.i1 >= told).map((s) => ({ side: s.side, t0: T(s.i0), t1: T(s.i1), x0: s.x0 === null ? null : T(s.x0), x1: s.x1 === null ? null : T(s.x1), peak: T(s.peak), v: r3(s.v), ended: s.ended, after: s.after && { pct: +s.after.pct.toFixed(2), n: s.after.n } }));
    let divs = S.divergencesOf(bars, atr, x, L, { from: begin, to: n - 1 });
    if (run && Number.isFinite(live)) { // the running candle: it may begin one or go on with one (developing); it makes nothing sure and cancels nothing, both only at its close
      const y = x.slice(0, n); y.push(live); const opt = { same: L.day ? S.sameDay(bars) : null, least: L.least };
      for (const d of [1, -1]) {
        const dev = divs.find((q) => q.st === 'dev' && q.d === d), hit = S.pairAt(bars, atr, y, d, n, n, opt);
        if (hit) { if (dev) divs.splice(divs.indexOf(dev), 1); divs.push({ d, i: hit.i, j: hit.j, from: dev?.from ?? n, st: 'dev', at: null }); }
      }
    }
    divs = divs.filter((q) => q.j >= told).map((q) => ({ d: q.d, i: T(q.i), j: T(q.j), st: q.st, at: q.at === null ? null : T(q.at) }));
    const gone = []; for (let i = Math.max(told, n - 12); i < n; i++) { const m = R.live[L.id][i].map((v) => S.stateOf(L, v)).filter((s) => Math.abs(s) === 2)[0]; if (m && S.stateOf(L, x[i]) !== m) gone.push({ t: T(i), side: Math.sign(m) }); }
    return { id: L.id, caution: L.caution, extreme: L.extreme, t: T(told), v: x.slice(told, n).map(r3), live: r3(live), spells, divs, gone };
  });
  return { now, open, lanes };
}
