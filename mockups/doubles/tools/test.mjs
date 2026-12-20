/*
 * The test of data/plan.json (written before any outcome was measured): real confirmed double tops
 * and bottoms against two placebos, on the 1-minute path, with day-cluster bootstrap CIs.
 *   node mockups/doubles/tools/test.mjs [--write]      development data only (.data/dev.json)
 * The sealed hold-out is read only by tools/holdout.mjs, once, through run() below.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { doubleHistory, DB_ARM, DB_CONFIRM, DB_RUN, DB_PIVOT } from '../lib/doubles.js';
import { atrSeries } from '../../../src/analyzers/range.js';
import { group } from '../lib/candles.js';

const M5 = 300_000;
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const armOf = (bi, ai) => Math.min(DB_ARM[1], Math.max(DB_ARM[0], bi - ai));

/** Everything the plan asks, for 1m rows [t, o, h, l, c, v]. */
export function run(m1, { boot = 2000, seed = 7 } = {}) {
  const m5 = group(m1, M5), n = m5.length;
  const atr = atrSeries(m5, 14);
  const at1 = new Map(m1.map((r, i) => [r[0], i]));
  const pats = doubleHistory(m5, { all: true }).pats;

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
  /** The pattern rule's own end on a neckline vn (s-space) of height h from candle c on: 1 the move reached, 0 back inside, null neither in DB_RUN. */
  function own(s, c, vn, h) {
    if (opp(m5[c], s) <= vn - h) return 1;
    for (let i = c + 1; i < Math.min(n, c + 1 + DB_RUN); i++) {
      if (opp(m5[i], s) <= vn - h) return 1;
      if (s * m5[i].c >= vn) return 0;
    }
    return null;
  }
  /** A break of neckline vn (s-space) by the engine's rule in candles from..to, void at a close above `top`: the confirming index or null. */
  function confirmOn(s, vn, top, a, from, to) {
    let beyond = 0;
    for (let i = from; i <= Math.min(n - 1, to); i++) {
      const cv = s * m5[i].c;
      if (cv > top) return null;
      if (cv < vn - DB_CONFIRM.atr * a || (cv < vn && beyond + 1 >= DB_CONFIRM.closes)) return i;
      beyond = cv < vn ? beyond + 1 : 0;
    }
    return null;
  }
  const day = (e) => Math.floor(m5[e].t / 86_400_000);
  const ev = (kind, s, e, c, vn, h, extra = {}) => ({ kind, s, e, day: day(e), ft: follow(e, -s, 1, 1, 12), rr2: follow(e, -s, 2, 1, 24), own: own(s, c, vn, h), ...extra });

  // the real ones: the close at which the app first shows the pattern confirmed
  const real = [];
  for (const p of pats) {
    if (p.ci == null) continue;
    const e = Math.max(p.ci, p.born);
    if (e + 1 >= n) continue;
    real.push(ev('real', p.s, e, p.ci, p.s * p.np, p.h, { why: p.why }));
  }
  // placebo 1: the neckline moved ±0.5 / ±1 ATR
  const plac = [];
  for (const p of pats) {
    const s = p.s, va = s * p.ap, vb = s * p.bp, a = p.a, lo = Math.min(va, vb), top = Math.max(va, vb);
    for (const d of [0.5, 1, -0.5, -1]) {
      const vn = s * p.np + d * a;
      if (vn >= lo - 0.25 * a) continue;
      const h = (va + vb) / 2 - vn;
      const c = confirmOn(s, vn, top, a, p.bi + 1, p.bi + armOf(p.bi, p.ai));
      if (c == null) continue;
      const e = Math.max(c, p.born);
      if (e + 1 >= n) continue;
      plac.push(ev('neck', s, e, c, vn, h, { shift: d }));
    }
  }
  // placebo 2: the pattern moved in time (its width, a neckline at that stretch's extreme)
  const lives = pats.map((p) => [p.fi, p.end ?? p.bi + armOf(p.bi, p.ai) + DB_RUN]);
  for (const p of pats) {
    const s = p.s, L = p.bi - p.fi, arm = armOf(p.bi, p.ai);
    for (const d of [-48, -24, 24, 48]) {
      const b = p.bi + d;
      if (b - L < 1 || b + arm + DB_RUN + 2 >= n) continue;
      if (lives.some(([x0, x1]) => x0 <= b + arm && x1 >= b - L)) continue;
      let vn = Infinity, top = -Infinity;
      for (let i = b - L; i <= b; i++) { vn = Math.min(vn, opp(m5[i], s)); top = Math.max(top, ext(m5[i], s)); }
      const a = atr[b];
      if (!(a > 0) || top - vn <= 0) continue;
      const c = confirmOn(s, vn, top, a, b + 1, b + arm);
      if (c == null) continue;
      const e = Math.max(c, b + DB_PIVOT);
      if (e + 1 >= n) continue;
      plac.push(ev('moved', s, e, c, vn, top - vn, { shift: d }));
    }
  }

  // day-cluster bootstrap of real − placebo
  let st = seed;
  const rnd = () => ((st = (st * 1103515245 + 12345) % 2147483648) / 2147483648);
  function compare(key, P) {
    const R = real.filter((x) => x[key] != null), Q = P.filter((x) => x[key] != null);
    const share = (xs) => xs.filter((x) => x[key] === 1).length / Math.max(1, xs.length);
    const days = [...new Set([...R, ...Q].map((x) => x.day))];
    const by = (xs) => { const m = new Map(days.map((d) => [d, [0, 0]])); for (const x of xs) { const v = m.get(x.day); v[0]++; v[1] += x[key]; } return m; };
    const r = by(R), q = by(Q), diffs = [];
    for (let k = 0; k < boot; k++) {
      let rn = 0, rk = 0, qn = 0, qk = 0;
      for (let j = 0; j < days.length; j++) {
        const d = days[Math.floor(rnd() * days.length)], a = r.get(d), b = q.get(d);
        rn += a[0]; rk += a[1]; qn += b[0]; qk += b[1];
      }
      if (rn && qn) diffs.push(rk / rn - qk / qn);
    }
    diffs.sort((x, y) => x - y);
    const pc = (x) => +(100 * x).toFixed(1);
    return { real: { n: R.length, pct: pc(share(R)) }, placebo: { n: Q.length, pct: pc(share(Q)) }, diffPP: pc(share(R) - share(Q)),
      ci95: [pc(diffs[Math.floor(0.025 * diffs.length)]), pc(diffs[Math.floor(0.975 * diffs.length)])] };
  }
  const groups = { all: plac, neck: plac.filter((x) => x.kind === 'neck'), moved: plac.filter((x) => x.kind === 'moved') };
  const out = { data: { from: new Date(m5[0].t).toISOString(), to: new Date(m5.at(-1).t).toISOString(), days: +(n / 288).toFixed(1), patterns: pats.length },
    events: { real: real.length, neck: groups.neck.length, moved: groups.moved.length } };
  for (const key of ['ft', 'rr2', 'own']) out[key] = Object.fromEntries(Object.entries(groups).map(([g, P]) => [g, compare(key, P)]));
  // description: by side, undecided shares, ATR in bps
  const und = (xs, k) => +(100 * xs.filter((x) => x[k] == null).length / Math.max(1, xs.length)).toFixed(1);
  out.describe = {
    ftBySide: { tops: compare('ft', []).real && share2(real.filter((x) => x.s > 0)), bottoms: share2(real.filter((x) => x.s < 0)) },
    undecidedPct: { real: und(real, 'ft'), placebo: und(plac, 'ft') },
    atrBpsMedian: +median(real.map((x) => (1e4 * atr[x.e]) / m5[x.e].c)).toFixed(1),
  };
  return out;
}
function share2(xs) { const d = xs.filter((x) => x.ft != null); return { n: d.length, pct: +(100 * d.filter((x) => x.ft === 1).length / Math.max(1, d.length)).toFixed(1) }; }
function median(xs) { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? NaN; }

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const D = JSON.parse(fs.readFileSync(path.join(here, '../.data/dev.json')));
  const out = run(D.M1);
  console.log(JSON.stringify(out, null, 1));
  if (process.argv.includes('--write')) fs.writeFileSync(path.join(here, '../data/test-dev.json'), JSON.stringify(out, null, 1));
}
