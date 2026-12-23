/*
 * Every piece of evidence tried, at every row (tools/rows.mjs), read as a BUY's: + is the agreed direction's side. The families are those of data/plan.json.
 *   leg (g, x]   the push up to X, the best price     dip (x, lo]   the way back from it, without the closing candle     turn   after its end, up to the closing candle i
 * A delta is given in units of its own usual size (the mean |delta| of the last USUAL candles before the close), a volume against the normal of its hour (rv).
 */
import { USUAL } from './flow.js';

export const FAMILIES = {
  dry: ['dryMean', 'drySum', 'dryEnd', 'dryLevel', 'dryNoSupply', 'drySlope', 'dryPeak'],
  result: ['effDip', 'effFall', 'effSides', 'effWorst'],
  delta: ['dDip', 'dDipMean', 'dWorst', 'dLast3', 'dAll'],
  cvd: ['cvdBack', 'cvdLag', 'cvdHidden', 'cvd48'],
  absorbed: ['absDip', 'absDipQ', 'absAll', 'absAllQ', 'absLast3'],
  impact: ['impNow', 'impSides', 'impIll', 'impDip'],
  turn: ['turnVol', 'turnDelta', 'turnFlow', 'turnRaw', 'turnJump', 'turnRes', 'turnResQ', 'turnEase', 'turnGrow', 'turnSum'],
  inside: ['inLast2', 'inTurn', 'inLate', 'inCount', 'inFlip', 'inLead', 'inRes5', 'inRes15', 'mnDry', 'mnDryEnd', 'mnDip', 'mnTurn', 'mnJump', 'mnGrow', 'mnEase', 'mnEaseLeg', 'mnBought', 'mnLag', 'mnRes', 'mnResTurn'],
  size: ['szDip', 'szNow', 'szTurn', 'szSides', 'szCount', 'szCountDip'],
  oneway: ['one12', 'one48', 'oneDip', 'one30m'],
  clock: ['ck1', 'ck3', 'ck6', 'ckMove', 'ckEase'],
  awake: ['aw12', 'aw48', 'awHour', 'aw15'],
  push: ['puVol', 'puDelta', 'puFlow', 'puTop', 'puTopDelta', 'puRes', 'puClimax', 'puFade'],
  classic: ['vwLeg', 'vwDip', 'vwAll', 'vw48', 'osMfi', 'osMfiLow', 'osSide12', 'osSideDip', 'osObv'],
  high: ['hiDelta', 'hiHour', 'hiVol'],
};
export const NAMES = Object.values(FAMILIES).flat();
export const FAMILY = Object.fromEntries(Object.entries(FAMILIES).flatMap(([f, x]) => x.map((k) => [k, f])));

/** { name: Float64Array } for the rows R over the series S (lib/flow.js). NaN: cannot be said (the evidence is silent there). */
export function evidence(S, R, atr) {
  const n = R.n, { M, F, rv, d, q } = S, { m5, m1 } = M, out = Object.fromEntries(NAMES.map((k) => [k, new Float64Array(n).fill(NaN)]));
  const sum = (s, a, b) => s[b + 1] - s[a], five = F.m5; // a .. b, both in
  for (let k = 0; k < n; k++) {
    const i = R.i[k], s = R.d[k], x = R.x[k], lo = Math.min(R.lo[k], i), A = atr[i], g = Math.min(R.g[k], x - 1);
    if (i < 400 || !(A > 0) || !(rv[i] >= 0)) continue;
    const usual = sum(S.Sad, i - USUAL + 1, i) / USUAL, a = x + 1, z = Math.max(a, Math.min(lo, i - 1)), has = z < i && a <= i - 1; // the dip a .. z
    if (!(usual > 0)) continue;
    const set = (name, v) => { if (Number.isFinite(v)) out[name][k] = v; };
    const up = (j) => s * (m5.c[j] - m5.o[j]) > 0;
    const vol = (p, e) => sum(S.Sv, p, e), mrv = (p, e) => sum(S.Srv, p, e) / (e - p + 1), del = (p, e) => { const v = vol(p, e); return v > 0 ? (s * sum(S.Snet, p, e)) / v / usual : NaN; };
    const legRv = mrv(g + 1, x), legV = vol(g + 1, x), legNet = s * sum(S.Snet, g + 1, x), dipE = i - 1; // everything before the closing candle
    if (has) {
      const dipRv = mrv(a, z); let least = Infinity, peak = 0, most = 0, w = Infinity, upM = 0, upV = 0, dnM = 0, dnV = 0, upN = 0, dnN = 0, eff = 0;
      for (let j = a; j <= dipE; j++) {
        const against = !up(j), rr = Math.abs(m5.c[j] - m5.o[j]) / A;
        if (against) { least = Math.min(least, rv[j]); if (j <= z) { w = Math.min(w, (s * d[j]) / usual); eff = Math.max(eff, (Math.max(0, -s * d[j]) / usual) * rv[j] / ((m5.h[j] - m5.l[j]) / A + 0.2)); } dnM += rr; dnV += rv[j]; dnN += five.n[j]; most += five.v[j]; } else { upM += rr; upV += rv[j]; upN += five.n[j]; }
      }
      for (let j = g + 1; j <= x; j++) peak = Math.max(peak, rv[j]);
      const e0 = Math.max(a, i - 2), l3 = Math.max(a, i - 3), depth = R.depth[k], leg = R.leg[k];
      set('dryMean', dipRv / legRv); set('drySum', vol(a, z) / legV); set('dryEnd', mrv(e0, dipE) / legRv); set('dryLevel', dipRv); if (least < Infinity) set('dryNoSupply', least);
      if (z - a >= 1) { const mid = (a + z) >> 1; set('drySlope', mrv(mid + 1, z) / mrv(a, mid)); } set('dryPeak', mrv(l3, dipE) / peak);
      const srv = sum(S.Srv, a, z); set('effFall', depth / srv); set('effDip', depth / srv / (leg / sum(S.Srv, g + 1, x))); if (dnV > 0 && upV > 0 && dnM > 0) set('effSides', upM / upV / (dnM / dnV)); set('effWorst', eff);
      set('dDip', del(a, z)); set('dDipMean', (s * sum(S.Sd, a, z)) / (z - a + 1) / usual); if (w < Infinity) set('dWorst', w); set('dLast3', del(l3, dipE)); set('dAll', del(a, i));
      if (legNet > 0) { const back = -(s * sum(S.Snet, a, z)) / legNet; set('cvdBack', back); set('cvdLag', R.back[k] - back); }
      const len = z - a + 1; set('absDip', (s * sum(S.Sed, a, z)) / Math.sqrt(len)); set('absDipQ', (s * sum(S.Seq, a, z)) / Math.sqrt(len)); set('absLast3', s * sum(S.Seq, l3, dipE));
      const f = sum(S.Sq, a, z) * s; set('impDip', depth / (0.5 + Math.max(0, -f)));
      set('turnJump', (s * d[i]) / usual - (s * sum(S.Sd, a, z)) / len / usual); set('turnGrow', rv[i] / dipRv);
      set('szDip', vol(a, z) / sum(S.Sn, a, z) / (legV / sum(S.Sn, g + 1, x))); set('szTurn', five.v[i] / five.n[i] / (vol(a, z) / sum(S.Sn, a, z))); if (dnN > 0 && upN > 0) set('szSides', upV / upN / (dnV / dnN));
      set('szCountDip', sum(S.Sn, a, z) / len / (sum(S.Sn, g + 1, x) / (x - g)));
      set('oneDip', sum(S.Sab, a, z) / vol(a, z) / usual);
      const vw = (p, e) => sum(S.Spv, p, e) / vol(p, e) + S.base; set('vwDip', (s * (m5.c[i] - vw(a, i))) / A);
      let us = 0, all = 0; for (let j = a; j <= i; j++) { all += rv[j]; if (up(j)) us += rv[j]; } set('osSideDip', us / all);
    }
    // from the leg's start, the closing candle, and windows that end with it
    set('cvdHidden', (s * sum(S.Snet, g + 1, Math.max(lo, x))) / vol(g + 1, Math.max(lo, x)) / usual); set('cvd48', del(i - 47, i));
    const w = i - x; set('absAll', (s * sum(S.Sed, a, i)) / Math.sqrt(w)); set('absAllQ', (s * sum(S.Seq, a, i)) / Math.sqrt(w));
    set('impNow', S.B24[i] / S.Bq[i]); set('impIll', sum(S.Sil, i - 11, i) / 12 / (sum(S.Sil, i - USUAL + 1, i) / USUAL));
    { let u = 0, un = 0, e = 0, en = 0; for (let j = i - 23; j <= i; j++) { const il = rv[j] > 0 ? Math.min(20, Math.abs(S.r[j]) / rv[j]) : NaN; if (!(il >= 0)) continue; if (s * S.r[j] > 0) { u += il; un++; } else { e += il; en++; } } if (un > 2 && en > 2) set('impSides', u / un / (e / en)); }
    const body = (s * (m5.c[i] - m5.o[i])) / A; set('turnVol', rv[i]); set('turnDelta', (s * d[i]) / usual); set('turnFlow', (s * q[i]) / usual); set('turnRaw', s * d[i]); set('turnRes', s * S.ed[i]); set('turnResQ', s * S.eq[i]); set('turnEase', body / rv[i]);
    set('turnSum', (s * sum(S.Seq, Math.min(i, lo + 1), i)) / Math.sqrt(i - Math.min(i, lo + 1) + 1));
    set('szNow', five.v[i] / five.n[i] / (sum(S.Sv, i - USUAL + 1, i) / sum(S.Sn, i - USUAL + 1, i))); set('szCount', (five.n[i] * USUAL) / sum(S.Sn, i - USUAL + 1, i));
    set('one12', sum(S.Sab, i - 11, i) / vol(i - 11, i) / usual); set('one48', sum(S.Sab, i - 47, i) / vol(i - 47, i) / usual);
    set('aw12', mrv(i - 11, i)); set('aw48', mrv(i - 47, i)); set('awHour', mrv(i - 11, i) / mrv(i - USUAL + 1, i));
    const vwap = (p, e) => sum(S.Spv, p, e) / vol(p, e) + S.base; set('vwLeg', (s * (m5.c[i] - vwap(g + 1, x))) / A); set('vwAll', (s * (m5.c[i] - vwap(g + 1, i))) / A); set('vw48', (s * (m5.c[i] - vwap(i - 47, i))) / A);
    set('puVol', legRv); set('puDelta', legNet / legV / usual); set('puFlow', (s * sum(S.Sq, g + 1, x)) / Math.sqrt(x - g) / usual); set('puTop', Math.max(rv[x - 1], rv[x], rv[x + 1])); set('puTopDelta', (s * d[x]) / usual); set('puRes', (s * sum(S.Seq, g + 1, x)) / Math.sqrt(x - g)); set('puClimax', Math.max(rv[x - 1], rv[x]) / legRv);
    if (x - g >= 4) { const mid = (g + 1 + x) >> 1; set('puFade', mrv(mid + 1, x) / mrv(g + 1, mid)); }
    { // money flow index 14 (typical price × volume), its low in the dip, the up candles' share of the last 12, OBV of 24
      const tp = (j) => m5.h[j] + m5.l[j] + m5.c[j], mfi = (e) => { let u = 0, w2 = 0; for (let j = e - 13; j <= e; j++) { const f = five.v[j], t = tp(j) - tp(j - 1); if (s * t > 0) u += f; else if (t) w2 += f; } return u + w2 > 0 ? (100 * u) / (u + w2) : 50; };
      set('osMfi', mfi(i)); let low = 100; for (let j = a; j <= i; j++) low = Math.min(low, mfi(j)); set('osMfiLow', low);
      let u = 0, t = 0; for (let j = i - 11; j <= i; j++) { t += five.v[j]; if (up(j)) u += five.v[j]; } set('osSide12', u / t);
      let o = 0, ot = 0; for (let j = i - 23; j <= i; j++) { o += Math.sign(s * S.r[j]) * rv[j]; ot += rv[j]; } set('osObv', o / ot);
    }
    const h = M.done[i]; if (h >= 200) { const us = sum(S.A15, h - 47, h) / 48; set('hiDelta', (s * S.d15[h]) / us); set('hiHour', (s * sum(S.N15, h - 3, h)) / sum(S.S15, h - 3, h) / us); set('hiVol', S.rv15[h]); set('aw15', sum(S.S15, h - 3, h) / (sum(S.S15, h - 95, h) / 24)); }
    const j0 = M.one[i]; // the five M1 candles inside, and those before them
    if (F.m1 && j0 >= 800 && m1.t[j0 - 60] === m1.t[j0] - 3_600_000) {
      const v1 = F.m1.v, e = j0 + 4, u1 = sum(S.S1d, e - 719, e) / 720, D = (p, r) => { const v = sum(S.Sv1, p, r); return v > 0 ? (s * sum(S.Sn1, p, r)) / v / u1 : NaN; };
      set('inLast2', D(e - 1, e)); set('inTurn', D(e - 1, e) - D(j0, j0 + 2)); set('inLate', sum(S.Sv1, e - 1, e) / sum(S.Sv1, j0, e)); { let c = 0; for (let j = j0; j <= e; j++) if (s * S.d1[j] > 0) c++; set('inCount', c); }
      let cum = 0, low = Infinity, at = e, pl = Infinity, pat = e; for (let j = e - 29; j <= e; j++) { cum += s * S.net1[j]; if (cum <= low) { low = cum; at = j; } const p = s > 0 ? m1.l[j] : -m1.h[j]; if (p <= pl) { pl = p; pat = j; } } set('inFlip', e - at); set('inLead', pat - at);
      const atr1 = A / m5.c[i], res = (p, r) => (s * sum(S.Se1, p, r)) / atr1; set('inRes5', res(j0, e)); set('inRes15', res(e - 14, e));
      set('one30m', sum(S.Sa1, e - 29, e) / sum(S.Sv1, e - 29, e) / u1);
      const unit = five.v[i] / rv[i]; let got = 0, net = 0, j = e; for (const [name, want] of [['ck1', 1], ['ck3', 3], ['ck6', 6]]) { while (got < want * unit && j > e - 240) { got += v1[j]; net += s * S.net1[j]; j--; } set(name, net / got / usual); if (want === 3) { const mv = (s * (m1.c[e] - m1.o[j + 1])) / A; set('ckMove', mv); set('ckEase', mv - (net / got) * 3 * S.Bq[i]); } }
      // the same three parts to the minute: the leg up to X's own minute, the dip to its lowest minute, the turn from there to the close
      const jg = M.one[g], jx = M.one[x], hi = (j) => (s > 0 ? m1.h[j] : -m1.l[j]), lw = (j) => (s > 0 ? m1.l[j] : -m1.h[j]);
      if (jg >= 0 && jx >= 0 && e - jg < 300) {
        let xm = jx; for (let j = jx; j < jx + 5; j++) if (hi(j) >= hi(xm)) xm = j; let lm = Math.min(xm + 1, e); for (let j = lm; j <= e; j++) if (lw(j) <= lw(lm)) lm = j;
        let gm = jg; for (let j = jg; j < jg + 5; j++) if (lw(j) <= lw(gm)) gm = j;
        const V1 = (p, r) => (r >= p ? sum(S.Sv1, p, r) : 0), N1 = (p, r) => (r >= p ? s * sum(S.Sn1, p, r) : 0), len = lm - xm, back = e - lm, L = V1(gm + 1, xm) / Math.max(1, xm - gm), dv = V1(xm + 1, lm), fall = (hi(xm) - lw(lm)) / A, rise = (s * m1.c[e] - lw(lm)) / A;
        if (len >= 1 && xm > gm) {
          set('mnDry', dv / len / L); if (len >= 3) set('mnDryEnd', V1(lm - Math.floor(len / 3) + 1, lm) / Math.floor(len / 3) / L); set('mnDip', N1(xm + 1, lm) / dv / u1); set('mnEaseLeg', fall / dv / ((hi(xm) - lw(gm)) / A / V1(gm + 1, xm))); set('mnRes', res(xm + 1, lm) / Math.sqrt(len));
          if (back >= 1) {
            const tv = V1(lm + 1, e), unit5 = five.v[i] / rv[i] / usual;
            set('mnTurn', N1(lm + 1, e) / tv / u1); set('mnJump', N1(lm + 1, e) / tv / u1 - N1(xm + 1, lm) / dv / u1); set('mnGrow', tv / back / (dv / len)); set('mnEase', rise / tv / (fall / dv));
            set('mnBought', (N1(lm + 1, e) + N1(xm + 1, lm)) / (tv + dv) / u1); set('mnLag', rise / fall - Math.max(-2, Math.min(3, N1(lm + 1, e) / unit5 / Math.max(0.1, Math.abs(N1(xm + 1, lm)) / unit5)))); set('mnResTurn', res(lm + 1, e) / Math.sqrt(back));
          }
        }
      }
    }
  }
  return out;
}
