/*
 * The test of data/plan.json (written before any follow-through was measured): the head & shoulders,
 * the flags and the engulfing candles of the engines in src/analyzers against their placebos, on the
 * 1-minute path, with day-cluster bootstrap CIs (95% and the plan's Bonferroni 98.3%).
 *   node mockups/patterns/tools/test.mjs [--write]      development data only (mockups/doubles/.data/dev.json)
 * The sealed hold-out is read only by tools/holdout.mjs, once, through run() below.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hsHistory, HS_ARM, HS_CONFIRM, HS_RUN, HS_PIVOT } from '../../../src/analyzers/headShoulders.js';
import { flagHistory, FL_ARM, FL_CONFIRM, FL_RUN, FL_BACK } from '../../../src/analyzers/flags.js';
import { engulfHistory, EG_BODY, EG_PREV, EG_OPEN, EG_LEG, EG_LOW, EG_KEEP } from '../../../src/analyzers/engulfing.js';
import { atrSeries } from '../../../src/analyzers/range.js';
import { group } from '../../doubles/lib/candles.js';

const M5 = 300_000;
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const SHIFTS = [-48, -24, 24, 48];
const MOVES = [0.5, 1, -0.5, -1];

/** Everything the plan asks, for 1m rows [t, o, h, l, c, v]. */
export function run(m1, { boot = 2000, seed = 7 } = {}) {
  const m5 = group(m1, M5), n = m5.length;
  const atr = atrSeries(m5, 14);
  const at1 = new Map(m1.map((r, i) => [r[0], i]));
  const day = (e) => Math.floor(m5[e].t / 86_400_000);

  /** 1 win, 0 loss, null undecided: `fav` ATR the way `dir` before `adv` ATR against, within `bars` M5 candles after candle e's close. */
  function follow(e, dir, fav, adv, bars) {
    const entry = m5[e].c, a = atr[e], t0 = m5[e].t + M5;
    let i = at1.get(t0);
    if (i == null || !(a > 0)) return null;
    const up = dir > 0 ? entry + fav * a : entry + adv * a, dn = dir > 0 ? entry - adv * a : entry - fav * a;
    for (let k = 0; k < bars * 5; k++, i++) {
      const r = m1[i];
      if (!r || r[0] !== t0 + k * 60_000) return null;
      const hiHit = r[2] >= up, loHit = r[3] <= dn;
      const win = dir > 0 ? hiHit : loHit, loss = dir > 0 ? loHit : hiHit;
      if (loss) return 0;
      if (win) return 1;
    }
    return null;
  }
  const ev = (kind, dir, e, own, extra = {}) => ({ kind, dir, e, day: day(e), ft: follow(e, dir, 1, 1, 12), rr2: follow(e, dir, 2, 1, 24), own, ...extra });

  /**
   * A break by the engines' rule (s-space, beyond = under the line `line(i)`, as a head & shoulders
   * top breaks down): a close `atr` ATR beyond, or the `closes`-th close beyond in a row, in candles
   * from..to; void at a close where `voidAt(i, cv)` says so. The confirming index, or null.
   */
  function breakOf(s, line, a, from, to, rule, voidAt) {
    let beyond = 0;
    for (let i = from; i <= Math.min(n - 1, to); i++) {
      const cv = s * m5[i].c, v = line(i);
      if (voidAt(i, cv)) return null;
      if (cv < v - rule.atr * a || (cv < v && beyond + 1 >= rule.closes)) return i;
      beyond = cv < v ? beyond + 1 : 0;
    }
    return null;
  }

  // ---- head & shoulders: s +1 a top (breaks down), −1 an inverse one; dir = −s
  const H = hsHistory(m5, { all: true }).pats;
  const hsArm = (p) => Math.min(HS_ARM[1], Math.max(HS_ARM[0], p.bi - p.hi));
  const neckOf = (p) => { const k = (p.s * p.p2 - p.s * p.p1) / (p.m2 - p.m1); return (i) => p.s * p.p1 + k * (i - p.m1); };
  /** The pattern's own end from the break at c: 1 the move (height h beyond the line where it broke) reached, 0 a close back at the line, null neither in HS_RUN. */
  function hsOwn(s, c, line, h) {
    const goal = line(c) - h;
    if (opp(m5[c], s) <= goal) return 1;
    for (let i = c + 1; i < Math.min(n, c + 1 + HS_RUN); i++) {
      if (opp(m5[i], s) <= goal) return 1;
      if (s * m5[i].c >= line(i)) return 0;
    }
    return null;
  }
  const hs = { real: [], plac: [] };
  for (const p of H) {
    if (p.ci == null) continue;
    const e = Math.max(p.ci, p.born);
    if (e + 1 >= n) continue;
    hs.real.push(ev('real', -p.s, e, hsOwn(p.s, p.ci, neckOf(p), p.h), { s: p.s, why: p.why }));
  }
  for (const p of H) {
    const s = p.s, neck = neckOf(p), a = p.a, va = s * p.ap, vb = s * p.bp, low = Math.min(va, vb);
    for (const d of MOVES) {
      const line = (i) => neck(i) + d * a;
      if (line(p.bi) >= low - 0.25 * a) continue;
      const c = breakOf(s, line, a, p.bi + 1, p.bi + hsArm(p), HS_CONFIRM, (i, cv) => cv > vb);
      if (c == null) continue;
      const e = Math.max(c, p.born);
      if (e + 1 >= n) continue;
      hs.plac.push(ev('neck', -s, e, hsOwn(s, c, line, s * p.hp - line(p.hi)), { s, shift: d }));
    }
  }
  const hsLives = H.map((p) => [p.fi, p.end ?? p.bi + hsArm(p) + HS_RUN]);
  for (const p of H) {
    const s = p.s, span = p.bi - p.fi, arm = hsArm(p);
    for (const d of SHIFTS) {
      const b = p.bi + d;
      if (b - span < 1 || b + arm + HS_RUN + 2 >= n) continue;
      if (hsLives.some(([x0, x1]) => x0 <= b + arm && x1 >= b - span)) continue;
      let vn = Infinity, top = -Infinity;
      for (let i = b - span; i <= b; i++) { vn = Math.min(vn, opp(m5[i], s)); top = Math.max(top, ext(m5[i], s)); }
      const a = atr[b];
      if (!(a > 0) || top - vn <= 0) continue;
      const c = breakOf(s, () => vn, a, b + 1, b + arm, HS_CONFIRM, (i, cv) => cv > top);
      if (c == null) continue;
      const e = Math.max(c, b + HS_PIVOT);
      if (e + 1 >= n) continue;
      hs.plac.push(ev('moved', -s, e, hsOwn(s, c, () => vn, top - vn), { s, shift: d }));
    }
  }

  // ---- flags: s +1 a bull flag (breaks up), −1 a bear flag; dir = s
  const F = flagHistory(m5, { all: true }).pats;
  const upOf = (p) => { const k = (p.s * p.bp - p.s * p.tp1) / (p.bi - p.ti); return (i) => p.s * p.tp1 + k * (i - p.ti); };
  /** The flag's own end from the break at c: 1 the move (the pole's length L over the line where it broke) reached, 0 a close back at the line, null neither in FL_RUN. */
  function flOwn(s, c, up, L) {
    const goal = up(c) + L;
    if (ext(m5[c], s) >= goal) return 1;
    for (let i = c + 1; i < Math.min(n, c + 1 + FL_RUN); i++) {
      if (ext(m5[i], s) >= goal) return 1;
      if (s * m5[i].c <= up(i)) return 0;
    }
    return null;
  }
  const fl = { real: [], plac: [] };
  for (const p of F) {
    if (p.ci == null) continue;
    const e = Math.max(p.ci, p.born);
    if (e + 1 >= n) continue;
    fl.real.push(ev('real', p.s, e, flOwn(p.s, p.ci, upOf(p), p.L), { s: p.s, why: p.why }));
  }
  for (const p of F) {
    const s = p.s, up0 = upOf(p), a = p.a, deep = s * p.tp1 - FL_BACK * p.L;
    for (const d of MOVES) {
      const up = (i) => up0(i) + d * a, low = (i) => up(i) - p.w;
      // the helper breaks under a line: a flag breaks over its edge (s-space), so it reads the mirror (−s)
      const c = breakOf(-s, (i) => -up(i), a, p.bi + 1, p.born + FL_ARM, FL_CONFIRM, (i, cv) => -cv < low(i) || -cv < deep);
      if (c == null) continue;
      const e = Math.max(c, p.born);
      if (e + 1 >= n) continue;
      fl.plac.push(ev('edge', s, e, flOwn(s, c, up, p.L), { s, shift: d }));
    }
  }
  const flLives = F.map((p) => [p.fi, p.end ?? p.born + FL_ARM + FL_RUN]);
  for (const p of F) {
    const s = p.s, span = p.born - p.ti;
    for (const d of SHIFTS) {
      const b = p.born + d;
      if (b - span < 1 || b + FL_ARM + FL_RUN + 2 >= n) continue;
      if (flLives.some(([x0, x1]) => x0 <= b + FL_ARM && x1 >= b - span)) continue;
      let top = -Infinity, low = Infinity;
      for (let i = b - span; i <= b; i++) { top = Math.max(top, ext(m5[i], s)); low = Math.min(low, opp(m5[i], s)); }
      const a = atr[b];
      if (!(a > 0) || top - low <= 0) continue;
      const c = breakOf(-s, () => -top, a, b + 1, b + FL_ARM, FL_CONFIRM, (i, cv) => -cv < low);
      if (c == null || c + 1 >= n) continue;
      fl.plac.push(ev('moved', s, c, flOwn(s, c, () => top, (p.L / p.a) * a), { s, shift: d }));
    }
  }

  // ---- engulfing: s +1 bullish, −1 bearish; dir = s
  const G = engulfHistory(m5, { all: true }).pats;
  /** The two candles' own end: 1 a close beyond their far end the engulfing's way, 0 beyond their near end, null neither in EG_KEEP.fresh candles. */
  function egOwn(s, e, hi, lo) {
    const far = s > 0 ? hi : -lo, near = s > 0 ? lo : -hi;
    for (let i = e + 1; i < Math.min(n, e + 1 + EG_KEEP.fresh); i++) {
      const cv = s * m5[i].c;
      if (cv > far) return 1;
      if (cv < near) return 0;
    }
    return null;
  }
  const pairOf = (j) => ({ hi: Math.max(m5[j - 1].h, m5[j].h), lo: Math.min(m5[j - 1].l, m5[j].l) });
  const eg = { real: [], plac: [] };
  const realAt = new Set(G.map((p) => `${p.s}:${p.i}`)), anyAt = G.map((p) => p.i);
  for (const p of G) {
    if (p.i + 1 >= n) continue;
    eg.real.push(ev('real', p.s, p.i, egOwn(p.s, p.i, p.hi, p.lo), { s: p.s }));
  }
  for (const p of G) {
    for (const d of SHIFTS) {
      const j = p.i + d;
      if (j < 1 || j + 25 >= n || anyAt.some((i) => Math.abs(i - j) <= 2)) continue;
      const { hi, lo } = pairOf(j);
      eg.plac.push(ev('moved', p.s, j, egOwn(p.s, j, hi, lo), { s: p.s, shift: d }));
    }
  }
  // the same shape out of context: rules 1–2 of src/analyzers/engulfing.js, not rules 3–4
  for (let j = Math.max(EG_LEG.candles + 1, EG_LOW - 1); j + 1 < n; j++) {
    const a = atr[j - 1];
    if (!(a > 0)) continue;
    const q = m5[j - 1], b = m5[j];
    for (const s of [1, -1]) {
      const pb = s * (q.c - q.o), bb = s * (b.c - b.o);
      if (!(pb <= -EG_PREV * a) || !(bb >= EG_BODY * a) || !(bb > -pb)) continue;
      if (!(s * b.c > s * q.o) || !(s * b.o <= s * q.c + EG_OPEN * a)) continue;
      if (realAt.has(`${s}:${j}`)) continue;
      const { hi, lo } = pairOf(j);
      eg.plac.push(ev('alike', s, j, egOwn(s, j, hi, lo), { s }));
    }
  }

  // ---- day-cluster bootstrap of real − placebo (each comparison from the same seed)
  function compare(key, real, P) {
    let st = seed;
    const rnd = () => ((st = (st * 1103515245 + 12345) % 2147483648) / 2147483648);
    const R = real.filter((x) => x[key] != null), Q = P.filter((x) => x[key] != null);
    const share = (xs) => xs.filter((x) => x[key] === 1).length / Math.max(1, xs.length);
    const days = [...new Set([...R, ...Q].map((x) => x.day))];
    const by = (xs) => { const m = new Map(days.map((d) => [d, [0, 0]])); for (const x of xs) { const v = m.get(x.day); v[0]++; v[1] += x[key]; } return m; };
    const r = by(R), q = by(Q), diffs = [];
    for (let k = 0; k < boot; k++) {
      let rn = 0, rk = 0, qn = 0, qk = 0;
      for (let j = 0; j < days.length; j++) {
        const d = days[Math.floor(rnd() * days.length)], x = r.get(d), y = q.get(d);
        rn += x[0]; rk += x[1]; qn += y[0]; qk += y[1];
      }
      if (rn && qn) diffs.push(rk / rn - qk / qn);
    }
    diffs.sort((x, y) => x - y);
    const pc = (x) => (x == null ? null : +(100 * x).toFixed(1)), q_ = (f) => pc(diffs[Math.min(diffs.length - 1, Math.max(0, Math.floor(f * diffs.length)))]);
    return { real: { n: R.length, pct: pc(share(R)) }, placebo: { n: Q.length, pct: pc(share(Q)) }, diffPP: pc(share(R) - share(Q)),
      ci95: [q_(0.025), q_(0.975)], ci983: [q_(0.025 / 3), q_(1 - 0.025 / 3)] };
  }
  const und = (xs, k) => +(100 * xs.filter((x) => x[k] == null).length / Math.max(1, xs.length)).toFixed(1);
  const side = (xs, s) => { const d = xs.filter((x) => x.s === s && x.ft != null); return { n: d.length, pct: +(100 * d.filter((x) => x.ft === 1).length / Math.max(1, d.length)).toFixed(1) }; };
  function report(T, kinds, names) {
    const groups = { all: T.plac, ...Object.fromEntries(kinds.map((k) => [k, T.plac.filter((x) => x.kind === k)])) };
    const out = { events: { real: T.real.length, ...Object.fromEntries(kinds.map((k) => [k, groups[k].length])) } };
    for (const key of ['ft', 'rr2', 'own']) out[key] = Object.fromEntries(Object.entries(groups).map(([g, P]) => [g, compare(key, T.real, P)]));
    out.describe = {
      ftBySide: { [names[0]]: side(T.real, 1), [names[1]]: side(T.real, -1) },
      undecidedPct: { real: und(T.real, 'ft'), placebo: und(T.plac, 'ft') },
      atrBpsMedian: +median(T.real.map((x) => (1e4 * atr[x.e]) / m5[x.e].c)).toFixed(1),
    };
    return out;
  }
  return {
    data: { from: new Date(m5[0].t).toISOString(), to: new Date(m5.at(-1).t).toISOString(), days: +(n / 288).toFixed(1), hs: H.length, flag: F.length, eg: G.length },
    hs: report(hs, ['neck', 'moved'], ['tops', 'inverse']),
    flag: report(fl, ['edge', 'moved'], ['bull', 'bear']),
    eg: report(eg, ['moved', 'alike'], ['bullish', 'bearish']),
  };
}
function median(xs) { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? NaN; }

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const D = JSON.parse(fs.readFileSync(path.join(here, '../../doubles/.data/dev.json')));
  const out = run(D.M1);
  console.log(JSON.stringify(out, null, 1));
  if (process.argv.includes('--write')) fs.writeFileSync(path.join(here, '../data/test-dev.json'), JSON.stringify(out, null, 1));
}
