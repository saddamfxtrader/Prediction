/*
 * SMC Confluence: the 28 conditions, the 10 layers, the score, the setup's order and the signal. Pure: finished candles in, the answer out; whoever asks may hand back what an earlier close left (RUN below), and the answer is the same without it.
 * Everything runs off two lists, CONDITIONS and LAYERS: score, counting, picture and the touch list all read them; 28 and 10 are written nowhere else.
 * The percent is how much of SMC's conditions is met, not a chance to win. A signal says that SMC's order of events is complete; nothing here was measured against what price did afterwards.
 */
import { sessionInstances } from '../session/tradingSessions.js';
import { scoreHistory } from './structureScore.js';
import { poolsOf } from './liquidity.js';
import { SMC, MS, indexAt, displacementAt, gapsOf, breaksOf, rangesOf, rangeAt, placeIn, fade, sameLeg, volumeGapsOf, voidsOf, filledOf } from './smcContext.js';
import { poolsKnown, poolsOfQuarters, sessionsOf, sweepsOf, inducementAt } from './smcLiquidity.js';
import { zonesOf, touches, stateAt, touchedLately, strengthAt, knownAt, balanced, BLOCKS, GAPS } from './smcZones.js';
import { hoursOf, biasAt, crtAt, clockAt, earlyIn, threeAt, midnightAt, smtOf, deltaAt, minuteAt } from './smcStory.js';

const arrow = (s) => (s > 0 ? '▲' : s < 0 ? '▼' : '–'), clip1 = (x) => Math.min(1, x);
/** The last of a list sorted by `key` whose key is at most T (−1: none). */
const lastBy = (list, key, T) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m][key] <= T) lo = m + 1; else hi = m; } return lo - 1; };

/** The columns of a timeframe's candles with their displacements, gaps and breaks. H: scoreHistory's of these candles; scopes: whose breaks. */
function partsOf(H, scopes = ['I', 'E']) {
  const X = H.X, disp = Array.from({ length: X.n }, (_, i) => (i ? displacementAt(X, i) : null)), gaps = gapsOf(X, disp);
  return { H, X, disp, gaps, breaks: Object.fromEntries(scopes.map((k) => [k, breaksOf(H, k, disp, gaps)])) };
}
/** What M1's candles say by themselves: only its internal breaks are asked for. */
export const minutesOf = (m1, H = null) => ({ list: m1, ...partsOf(H ?? scoreHistory(m1, 'M1'), ['I']) });
/** What M15's candles say by themselves: the same until the next of them has closed, so whoever asks at every M5 close may keep it. */
export function quartersOf(m15, H = null) {
  const P = partsOf(H ?? scoreHistory(m15, 'M15')), both = [...P.breaks.I, ...P.breaks.E], zones = zonesOf(P.X, 'M15', { disp: P.disp, gaps: P.gaps, breaks: both }), start = new Map(m15.map((b, i) => [b.t, i]));
  for (const b of both) if (b.shiftAt < Infinity) failOf(P.X, b, P.gaps, zones);
  const last = m15.length ? m15.at(-1).t + MS.M15 : 0, clock = m15.length ? sessionInstances(m15[0].t, last + MS.D1) : [];
  const range = rangesOf(P.X, P.breaks.E), sessions = sessionsOf(m15, clock.filter((s) => s.start < last));
  return { list: m15, ...P, zones, range, clock, sessions, pools: poolsOfQuarters({ m15, X15: P.X, range15: range, sessions }), hours: { H1: hoursOf(m15, 'H1'), H4: hoursOf(m15, 'H4') }, at: (t) => m15[start.get(t)] ?? null };
}

/**
 * Everything the candles hold, each thing with the time it is known from. m1, m5, m15: finished candles { t, o, h, l, c, v, bv }; eth: ETH's M5 (null: not known); days: BTC's daily ones (null: not known).
 * histories: scoreHistory's of these very lists where they are kept already; minutes, quarters: minutesOf's and quartersOf's of these very lists, the same way.
 * level(T), lines(T), news(T), pools(T): what the app's own engines say at a close (level, lines and news may be missing; pools: worked out here then).
 */
export function world({ m1, m5, m15, eth = null, days = null, histories = {}, minutes = null, quarters = null, level = null, lines = null, news = null, pools = null }) {
  const M1 = minutes?.list === m1 ? minutes : minutesOf(m1, histories.M1), Q = quarters?.list === m15 ? quarters : quartersOf(m15, histories.M15), M5 = partsOf(histories.M5 ?? scoreHistory(m5, 'M5')), tfs = { M1, M5, M15: Q }, each = (key) => Object.fromEntries(Object.entries(tfs).map(([tf, P]) => [tf, P[key]]));
  const W = { m1, m5, m15, level, lines, news, poolsAt: pools, H: each('H'), X: each('X'), disp: each('disp'), gaps: each('gaps'), breaks: each('breaks'), R5: rangesOf(M5.X, M5.breaks.E), R15: Q.range, clock: Q.clock, sessions: Q.sessions, hours: Q.hours, m15At: Q.at }, X5 = M5.X, both = [...M5.breaks.I, ...M5.breaks.E];
  W.pools = poolsKnown({ m5, m15, X5, X15: Q.X, range15: W.R15, sessions: W.sessions, days, quarters: Q.pools });
  Object.assign(W, sweepsOf(X5, W.pools, both));
  W.zones = { M5: touches(zonesOf(X5, 'M5', { disp: M5.disp, gaps: M5.gaps, breaks: both, sweeps: W.sweeps }), X5), M15: touches(Q.zones.map((z) => ({ ...z })), X5) };
  for (const b of both) if (b.shiftAt < Infinity) failOf(X5, b, M5.gaps, W.zones.M5);
  withEth(W, eth);
  W.shifts = shiftsOf(both);
  W.outside = W.sweeps.filter((w) => w.external); W.inside = W.sweeps.filter((w) => !w.external); W.ofSession = W.sweeps.filter((w) => w.sessions.length); W.rejections = W.zones.M5.filter((z) => z.kind === 'REJ');
  return W;
}
/** M5's shifts, of either structure, by when they are known. Two on one candle are one, the one known first; only a CHoCH known later than a BOS of the same candle is told as well, from its own time on (or an answer already given would change). */
export function shiftsOf(breaks) {
  const out = [], first = new Map();
  for (const b of breaks.filter((x) => x.shiftAt < Infinity).sort((x, y) => x.shiftAt - y.shiftAt || x.i - y.i)) {
    const choch = b.type === 'choch', e = first.get(`${b.side}:${b.i}`);
    if (e && (e.choch || !choch)) continue; if (e?.shiftAt === b.shiftAt) { e.choch = true; continue; }
    const x = { ...b, choch }; first.set(`${b.side}:${b.i}`, x); out.push(x);
  }
  return out;
}
/** ETH's M5 candles put to a world (null: not known): they come by themselves, and only the SMT divergence reads them. */
export const withEth = (W, eth) => Object.assign(W, { eth: eth?.length ? columnsOf(eth) : null });
/** The same world a minute later: only M1's candles are others. */
export const withMinutes = (W, M1) => ({ ...W, m1: M1.list, H: { ...W.H, M1: M1.H }, X: { ...W.X, M1: M1.X }, disp: { ...W.disp, M1: M1.disp }, gaps: { ...W.gaps, M1: M1.gaps }, breaks: { ...W.breaks, M1: M1.breaks } });
/** Columns of candles without a structure (ETH's). */
function columnsOf(list) { const col = (f) => Float64Array.from(list, f), X = { n: list.length, ms: MS.M5, t: col((b) => b.t), h: col((b) => b.h), l: col((b) => b.l), c: col((b) => b.c), atr: new Float64Array(list.length).fill(NaN) }; let a = NaN, sum = 0; for (let i = 0; i < X.n; i++) { const tr = i ? Math.max(X.h[i] - X.l[i], Math.abs(X.h[i] - X.c[i - 1]), Math.abs(X.l[i] - X.c[i - 1])) : X.h[i] - X.l[i]; if (i < 14) { sum += tr; if (i === 13) a = sum / 14; } else a = (a * 13 + tr) / 14; X.atr[i] = a; } return X; }
/** A shift fails only when price closes beyond every zone its move left: coming back into them is the return. */
function failOf(X, b, gaps, zones) {
  const s = b.side; let edge = s > 0 ? Infinity : -Infinity; const take = (z) => { const f = s > 0 ? z.lo : z.hi; if (s * (edge - f) > 0) edge = f; };
  let lo = 0, hi = gaps.length; while (lo < hi) { const m = (lo + hi) >> 1; if (gaps[m].i < b.extAt) lo = m + 1; else hi = m; }
  for (let q = lo; q < gaps.length && gaps[q].i <= b.i; q++) if (gaps[q].side === s && !gaps[q].implied) take(gaps[q]);
  for (let q = lastBy(zones, 'born', b.shiftAt); q >= 0 && zones[q].born >= b.close; q--) if (zones[q].brk === b && zones[q].kind === 'OB') take(zones[q]);
  const from = indexAt(X, b.shiftAt) + 1; for (let i = from; i < X.n && i < from + 480; i++) if (s * (X.c[i] - edge) < 0) { b.failAt = X.t[i] + X.ms; return; }
}

/* ---------- the zones a setup returns to ---------- */

/** The points of interest of a setup at T, the best first: { rank, side, tf, kinds, lo, hi, far, born, state, tags, members }. */
export function poisAt(W, S, T) {
  const s = S.side, X5 = W.X.M5, leg = S.shift.leg, own = knownAt(W.zones.M5, T, T - leg.t0 + MS.M5).filter((z) => z.side === s && z.born >= leg.t0 && (BLOCKS.includes(z.kind) || GAPS.includes(z.kind)) && sameLeg(z.leg, leg));
  const q = indexAt(X5, T); let top = S.shift.ext; for (let i = S.shift.extAt; i <= q; i++) { const p = s > 0 ? X5.h[i] : X5.l[i]; if (s * (p - top) > 0) top = p; }
  const big = S.model === 'CONTINUATION' ? knownAt(W.zones.M15, T, SMC.life.M15).filter((z) => z.side === s && (BLOCKS.includes(z.kind) || GAPS.includes(z.kind)) && s * ((s > 0 ? z.lo : z.hi) - S.shift.ext) >= 0 && s * (top - (s > 0 ? z.hi : z.lo)) >= 0) : [];
  const all = [...own, ...big].filter((z) => { const st = stateAt(z, T); return st !== 'INVALID' && st !== 'EXPIRED'; }), out = [], block = (z) => BLOCKS.includes(z.kind);
  const make = (members, lo, hi, rank) => {
    const far = s > 0 ? Math.min(...members.map((z) => z.lo)) : Math.max(...members.map((z) => z.hi)), born = Math.max(...members.map((z) => z.born)), one = members.length === 1 ? members[0] : null, tf = members.every((z) => z.tf === 'M15') ? 'M15' : 'M5';
    const p = { rank, side: s, tf, kinds: members.map((z) => z.kind), frames: [...new Set(members.map((z) => z.tf))], lo, hi, far, born, members, tags: [...new Set([...members.flatMap((z) => z.tags), ...(members.some((z) => balanced(z, knownAt(W.zones[z.tf], T, SMC.life[z.tf]).filter((o) => o.badAt > T), T)) ? ['BPR'] : [])])] };
    p.tapI = -1; for (let i = Math.max(0, indexAt(X5, Math.max(born, S.shift.shiftAt)) + 1); i <= q; i++) if (X5.l[i] <= hi && X5.h[i] >= lo) { p.tapI = i; break; }
    if (one) p.state = stateAt(one, T) === 'MITIGATED' ? 'MITIGATED' : p.tapI >= 0 ? 'TAPPED' : 'FRESH';
    else { p.state = p.tapI >= 0 ? 'TAPPED' : 'FRESH'; const X = W.X[tf], mid = (lo + hi) / 2; for (let i = indexAt(X, born) + 1; i < X.n && X.t[i] + X.ms <= T; i++) if (s * (X.c[i] - mid) < 0) { p.state = 'MITIGATED'; break; } }
    out.push(p);
  };
  for (let a = 0; a < all.length; a++) {
    const z = all[a]; make([z], z.lo, z.hi, z.kind === 'MIT' ? 6 : block(z) ? 4 : 5);
    for (let b = a + 1; b < all.length; b++) {
      const y = all[b], lo = Math.max(z.lo, y.lo), hi = Math.min(z.hi, y.hi); if (!(hi > lo) || hi - lo < SMC.overlap * Math.min(z.hi - z.lo, y.hi - y.lo)) continue;
      const pair = [z, y], has = (k) => pair.some((x) => x.kind === k), gap = pair.some((x) => GAPS.includes(x.kind)); if (z.tf === y.tf && block(z) === block(y)) continue; // (two of a kind say the same)
      make(pair, lo, hi, z.tf !== y.tf ? 1 : has('BRK') && gap ? 2 : has('OB') && gap ? 3 : 6);
    }
  }
  const start = (p) => s * p.far; return out.sort((a, b) => a.rank - b.rank || start(a) - start(b) || a.born - b.born || s * ((s > 0 ? a.hi : a.lo) - (s > 0 ? b.hi : b.lo)) || (`${a.kinds}${a.frames}` < `${b.kinds}${b.frames}` ? -1 : 1));
}

/* ---------- the conditions ---------- */

const none = (why = '') => ({ d: 0, r: 0, why }), missing = (why) => ({ missing: true, d: 0, r: 0, why });
const cut = (k) => (k ? SMC.score.whipsaw : 1);
/** A reversal is against the old trend by its nature: that is a warning, not a refusal. */
const turned = (c, d) => (c.S?.model === 'REVERSAL' && d === -c.S.side ? SMC.score.against : 1);
const structure = (tf) => (c) => {
  const q = tf === 'M15' ? c.q15 : c.q5, r = rangeAt(tf === 'M15' ? c.W.R15 : c.W.R5, q); if (!r) return missing('NO BREAK YET');
  const X = c.W.X[tf], whip = c.W.H[tf].slots.E.run[q] >= 2, b = c.W.breaks[tf].E[r.at], word = r.sure === SMC.range.sure ? 'BOS' : r.sure === SMC.range.early ? 'EARLY CHoCH AGAINST' : 'JUST TURNED';
  return { d: r.dir, r: r.sure * cut(whip) * turned(c, r.dir), why: `${word}${whip ? ' WHIPSAW' : ''}`, leg: b?.leg ?? { side: r.dir, t0: X.t[r.t0], t1: X.t[q] + X.ms } };
};
/** The latest sweep. A candle that took both sides says what the heavier pool says; of two as heavy, nothing. */
const lately = (list, c) => { const k = lastBy(list, 't', c.T), w = list[k], v = list[k - 1]; if (!w || c.q5 - w.i > SMC.age.most) return null; return v?.i !== w.i ? w : v.w === w.w ? null : v.w > w.w ? v : w; };
const ago = (n) => (n ? `${n} AGO` : 'NOW');
/** The standing zones of a kind that the last three M5 candles reached, the best of each way; the better way speaks. */
function reached(c, tf, kinds, worth) {
  const best = { 1: null, [-1]: null };
  for (const z of c.near[tf]) { if (!kinds.includes(z.kind)) continue; const st = stateAt(z, c.T), r = worth(z, st); if (!best[z.side] || r > best[z.side].r) best[z.side] = { d: z.side, r, why: `${z.kind} ${st}`, leg: z.leg, zone: z }; }
  const u = best[1], n = best[-1]; if (!u && !n) return none(); if (u && n && Math.abs(u.r - n.r) < 1e-9) return none('BOTH SIDES'); return !n || u?.r > n.r ? u : n;
}
const FACTOR = { OB: 1, BRK: 0.9, MIT: 0.7, FVG: 1, IFVG: 0.9, IMPL: SMC.gap.implied };
const zoneRead = (tf, kinds) => (c) => reached(c, tf, kinds, (z, st) => clip1((st === 'MITIGATED' ? 0.4 : 0.9) * FACTOR[z.kind] * (GAPS.includes(z.kind) && balanced(z, c.near[tf], c.T) ? 1.1 : 1)));
const bias = (tf) => (c) => { const b = biasAt(c.W.hours[tf], c.T); return b.n < SMC.htf.least ? missing('TOO FEW HOURS') : b.side ? { d: b.side, r: 0.8 * turned(c, b.side), why: `${tf} ${arrow(b.side)}`, leg: b.leg } : none(); };
/** Untouched pools on the way are targets; standing opposite zones never reached are what is in the way. */
function wayTo(c, side, price) { let n = 0; for (const tf of ['M5', 'M15']) for (const z of c.open[tf]) if (z.side === -side && (BLOCKS.includes(z.kind) || GAPS.includes(z.kind)) && z.kind !== 'IMPL' && stateAt(z, c.T) === 'FRESH') { const p = side > 0 ? z.lo : z.hi; if (side * (p - c.price) > 0 && side * (price - p) > 0) n++; } return n; }

/** layer: under which layer the touch list shows it. */
export const CONDITIONS = Object.freeze([
  { id: 1, group: 'STRUCTURE', layer: 'STRUCT', name: 'M15 External', weight: 8, read: structure('M15') },
  { id: 2, group: 'STRUCTURE', layer: 'STRUCT', name: 'M15 Internal', weight: 3, read: (c) => { const Z = c.W.H.M15.slots.I, b = c.W.breaks.M15.I[Z.last[c.q15]]; if (!b) return missing('NO BREAK YET'); if (b.failAt <= c.T) return none('BREAK FAILED'); const whip = Z.run[c.q15] >= 2; return { d: b.side, r: (b.type === 'bos' ? 0.8 : 0.6) * cut(whip) * turned(c, b.side), why: `${b.type === 'bos' ? 'BOS' : 'CHoCH'}${whip ? ' WHIPSAW' : ''}`, leg: b.leg }; } },
  { id: 3, group: 'STRUCTURE', layer: 'STRUCT', name: 'M5 External', weight: 6, read: structure('M5') },
  { id: 4, group: 'STRUCTURE', layer: 'SHIFT', name: 'M5 Internal / MSS', weight: 5, read: (c) => { const Z = c.W.H.M5.slots.I, b = c.W.breaks.M5.I[Z.last[c.q5]]; if (!b) return missing('NO BREAK YET'); if (b.failAt <= c.T) return none('BREAK FAILED'); const A = SMC.age, shift = b.shiftAt <= c.T, age = c.q5 - b.i, old = age > A.turn ? Math.max(A.end, 1 - ((1 - A.end) * (age - A.turn)) / A.most) : 1, whip = Z.run[c.q5] >= 2; return { d: b.side, r: (shift ? 1 : b.type === 'bos' ? 0.7 : 0.6) * old * cut(whip), why: `${shift && b.type === 'choch' ? 'MSS' : b.type === 'bos' ? 'BOS' : 'CHoCH'} ${ago(age)}`, leg: b.leg }; } },
  { id: 5, group: 'STRUCTURE', layer: 'M1', name: 'M1 Shift', weight: 3, read: (c) => (c.noM1 ? missing('NO M1') : c.minute?.shift ? { d: c.S.side, r: c.minute.shift.mss ? 1 : 0.9, why: c.minute.shift.mss ? 'MSS IN POI' : 'CHoCH IN POI', key: 'M1', leg: c.minute.shift.leg } : none()) },
  { id: 6, group: 'LIQUIDITY', layer: 'LIQ', name: 'External Sweep', weight: 8, read: (c) => { const w = lately(c.W.outside, c); return w ? { d: w.side, r: w.w * fade(c.q5 - w.i), why: `${w.names[0]} SWEPT ${ago(c.q5 - w.i)}`, key: w.key } : none(); } },
  { id: 7, group: 'LIQUIDITY', layer: 'LIQ', name: 'Inducement / Internal Sweep', weight: 4, read: (c) => {
    const w = lately(c.W.inside, c), m = c.S?.idm, i = m?.state === 'TAKEN' && m.at <= c.T ? m.i : -1; if (i >= 0 && (!w || i >= w.i) && c.q5 - i <= SMC.age.most) return { d: c.S.side, r: 0.8 * fade(c.q5 - i), why: `IDM TAKEN ${ago(c.q5 - i)}`, key: `IDM:${m.price}:${m.at}` };
    return w ? { d: w.side, r: 0.8 * fade(c.q5 - w.i) * (c.S?.touchI >= 0 && m?.state === 'NONE' ? 0.8 : 1), why: `${w.names[0]} SWEPT ${ago(c.q5 - w.i)}`, key: w.key } : none(); } },
  { id: 8, group: 'LIQUIDITY', layer: 'TIME', name: 'Session', weight: 3, read: (c) => { if (c.clock.weekend) return none('WEEKEND'); const w = lately(c.W.ofSession, c); return w ? { d: w.side, r: 0.8 * fade(c.q5 - w.i) * (earlyIn(w.t, c.W.clock) ? 1 : 0.8), why: `${w.names.find((x) => /^(AS|LO|NY)/.test(x))} TAKEN ${ago(c.q5 - w.i)}`, key: w.key } : none(); } },
  { id: 9, group: 'LIQUIDITY', layer: 'TARGET', name: 'Draw and room', weight: 2, read: (c) => {
    const up = c.pools?.up.find((p) => p > c.price), dn = c.pools?.down.find((p) => p < c.price); if (!up || !dn) return missing('NO POOL ON ONE SIDE');
    const a = up - c.price, b = c.price - dn, share = Math.abs(a - b) / (a + b), side = a > b ? 1 : -1; if (share < SMC.room.least) return none('EVEN ROOM');
    const n = wayTo(c, side, side > 0 ? up : dn), hard = n >= 2 ? SMC.room.hard : n ? SMC.room.mid : 1; return { d: side, r: clip1(share * SMC.room.times) * hard, why: `ROOM ${arrow(side)} ${n >= 2 ? 'HARD' : n ? 'ONE ZONE' : 'CLEAN'}`, key: 'DRAW' }; } },
  { id: 10, group: 'ORDER FLOW', layer: 'POI', name: 'M15 Block', weight: 5, read: zoneRead('M15', BLOCKS) },
  { id: 11, group: 'ORDER FLOW', layer: 'POI', name: 'M5 Block', weight: 5, read: zoneRead('M5', BLOCKS) },
  { id: 12, group: 'ORDER FLOW', layer: 'LIQ', name: 'Rejection', weight: 2, read: (c) => { const k = lastBy(c.W.rejections, 'born', c.T), z = c.W.rejections[k]; if (z && c.W.rejections[k - 1]?.born === z.born) return none('BOTH SIDES'); return z && c.q5 - z.sweep.i <= SMC.age.most && z.badAt > c.T ? { d: z.side, r: 0.8 * fade(c.q5 - z.sweep.i), why: `WICK ${ago(c.q5 - z.sweep.i)}`, key: z.sweep.key } : none(); } },
  { id: 13, group: 'IMBALANCE', layer: 'POI', name: 'M15 FVG / IFVG', weight: 4, read: zoneRead('M15', GAPS) },
  { id: 14, group: 'IMBALANCE', layer: 'POI', name: 'M5 FVG / IFVG', weight: 4, read: zoneRead('M5', GAPS) },
  { id: 15, group: 'IMBALANCE', layer: 'SHIFT', name: 'Displacement', weight: 3, read: (c) => { const X = c.W.X.M5; for (let i = c.q5; i >= Math.max(0, c.q5 - SMC.age.most); i--) { const d = c.W.disp.M5[i]; if (d) return { d: d.side, r: fade(c.q5 - i) * (d.weak ? SMC.disp.weak : 1), why: `${d.size.toFixed(1)} ATR ${ago(c.q5 - i)}${d.weak ? ' WEAK' : ''}`, leg: { side: d.side, t0: X.t[d.i0], t1: X.t[i] + X.ms } }; } return none(); } },
  { id: 16, group: 'LOCATION', layer: 'LOC', name: 'Premium / Discount', weight: 6, read: (c) => { const p = c.place; if (!Number.isFinite(p)) return missing('NO RANGE'); const d = p < SMC.range.low ? 1 : p > SMC.range.high ? -1 : 0; return { d, r: clip1(Math.abs(p - 0.5) * 4), why: `${d > 0 ? 'DISCOUNT' : d < 0 ? 'PREMIUM' : 'MIDDLE'} ${Math.round(100 * p)}%`, key: 'LOC' }; } },
  { id: 17, group: 'LOCATION', layer: 'LOC', name: 'OTE / Fibonacci', weight: 4, read: (c) => { const o = c.ote, O = SMC.ote; return o && o.back >= O.from && o.back <= O.to ? { d: o.side, r: 1 - ((1 - O.side) * Math.abs(o.back - O.best)) / (o.back > O.best ? O.to - O.best : O.best - O.from), why: `OTE ${Math.round(100 * o.back)}%`, key: c.S?.model === 'CONTINUATION' ? 'LOC' : 'OTE' } : none(); } },
  { id: 18, group: 'ZONES', layer: 'PROOF', name: 'Supply / Demand', weight: 3, read: (c) => { const w = (z, st) => (SMC_STRENGTH[strengthAt(z, c.W.X.M5, c.T)] ?? 0) * (st === 'MITIGATED' ? 0.4 : 1), a = reached(c, 'M5', ['DEM', 'SUP'], w), b = reached(c, 'M15', ['DEM', 'SUP'], w); return a.d && b.d && a.d !== b.d && a.r === b.r ? none('BOTH SIDES') : b.r > a.r ? b : a; } },
  { id: 19, group: 'ZONES', layer: 'PROOF', name: 'Major S/R and Role Reversal', weight: 3, read: (c) => { const L = c.W.level?.(c.T); if (L === undefined) return missing('LEVELS NOT KNOWN'); if (!L) return none(); const r = { REJECT: 0.9, SWEPT: 0.9, RETEST: 0.8, TESTING: 0.5 }[L.st] ?? 0; return { d: r ? (L.role === 'SUP' || L.role === 'SSL' ? 1 : -1) : 0, r, why: `${L.role} ${L.st}`, key: `LEVEL:${L.price}` }; } },
  { id: 20, group: 'ZONES', layer: 'PROOF', name: 'Dynamic S/R', weight: 2, read: (c) => { const R = c.W.lines?.(c.T); if (R === undefined) return missing('LINES NOT KNOWN'); let best = none(); for (const l of R?.lines ?? []) { const now = (n) => n != null && n <= 2, fail = l.st !== 'broken' && l.fails.some(now), x = l.st === 'retest' && now(l.rt) ? { d: -l.d, r: 0.8, why: 'RETEST' } : fail ? { d: l.d, r: 0.8, why: 'ITS STOPS TAKEN' } : l.st === 'strong' && l.touches.some(now) ? { d: l.d, r: 0.9, why: 'STRONG' } : l.st === 'active' && l.touches.some(now) ? { d: l.d, r: 0.7, why: 'ACTIVE' } : null; if (x && x.r > best.r) best = { ...x, key: `LINE:${l.id}` }; } return best; } },
  { id: 21, group: 'HTF', layer: 'HTF', name: 'H4 Bias', weight: 4, read: bias('H4') },
  { id: 22, group: 'HTF', layer: 'HTF', name: 'H1 Bias', weight: 4, read: bias('H1') },
  { id: 23, group: 'STORY', layer: 'PROOF', name: 'Power of Three', weight: 2, read: (c) => { const p = c.three; return p.side ? { d: p.side, r: 0.8, why: 'DISTRIBUTION', key: p.sweep.key } : none(p.state); } },
  { id: 24, group: 'STORY', layer: 'PROOF', name: 'CRT', weight: 1, read: (c) => { const a = crtAt(c.W.hours.H4, c.T), b = crtAt(c.W.hours.H1, c.T), x = a ?? b; if (!x) return none(); const w = c.W.sweeps.slice(Math.max(0, lastBy(c.W.sweeps, 't', x.t1) - 40), lastBy(c.W.sweeps, 't', x.t1) + 1).findLast((k) => k.t > x.t0 && k.side === x.side); return { d: x.side, r: a ? 0.8 : 0.6, why: a ? 'H4' : 'H1', key: w?.key ?? `CRT:${x.t0}` }; } },
  { id: 25, group: 'PROOF', layer: 'PROOF', name: 'SMT Divergence', weight: 2, read: (c) => { if (!c.W.eth) return missing('NO ETH'); const s = c.S?.shift ?? c.W.shifts[lastBy(c.W.shifts, 'shiftAt', c.T)]; if (!s || c.q5 - s.i > SMC.age.most) return none(); const d = smtOf(c.W.X.M5, c.W.eth, s.extAt, s.side); return d === null ? missing('NO ETH') : d ? { d, r: 0.8 * fade(c.q5 - s.i), why: 'ETH DISAGREES', key: 'SMT' } : none(); } },
  { id: 26, group: 'PROOF', layer: 'PROOF', name: 'Delta', weight: 2, read: (c) => { if (!(c.S?.touchI >= 0)) return none(); const x = deltaAt(c.W.X.M5, c.S.touchI, c.q5); return !x ? missing('NO VOLUME') : x.side ? { d: x.side, r: clip1(0.5 + 5 * x.by), why: x.side > 0 ? 'BUYERS' : 'SELLERS', key: 'DELTA' } : none(); } },
  { id: 27, group: 'STRUCTURE', layer: 'M1', name: 'CISD', weight: 1, read: (c) => (c.noM1 ? missing('NO M1') : c.minute?.cisd ? { d: c.S.side, r: 0.7, why: 'CISD', key: 'M1' } : none()) },
  { id: 28, group: 'STRUCTURE', layer: 'STRUCT', name: 'Swing Order', weight: 1, read: (c) => { const Z = c.W.H.M5.slots.E, b = c.W.breaks.M5.E[Z.last[c.q5]]; if (!b) return missing('NO SWINGS'); if (Z.weak[c.q5]) return { d: -Z.trend[c.q5], r: 0.4, why: 'FAILURE SWING', leg: { ...b.leg, side: -Z.trend[c.q5] } }; return b.order ? { d: b.side * b.order, r: 0.7, why: b.side * b.order > 0 ? 'HH HL' : 'LH LL', leg: { ...b.leg, side: b.side * b.order } } : none('MIXED'); } },
].map(Object.freeze));
const SMC_STRENGTH = { 1: 0.5, 2: 0.75, 3: 1 };
/** Those only a candle of M1 can change between two M5 closes. */
const MINUTE = new Set([5, 27]);

/** A part of the context that not every close asks for: worked out at its first reading. */
const later = (c, key, make) => Object.defineProperty(c, key, { configurable: true, get: () => { const value = make(); Object.defineProperty(c, key, { value }); return value; } });
/** What the conditions are read from at the M5 close T. S: the setup, or null. minute: up to this M1 close (T when not given). */
function contextOf(W, T, S, Tm = T) {
  const { M1: X1, M5: X5, M15: X15 } = W.X, q5 = indexAt(X5, T), q15 = indexAt(X15, T), price = X5.c[q5], c = { W, T, S, q5, q15, price, atr: X5.atr[q5] };
  c.noM1 = !(X1.n && X1.t[X1.n - 1] + MS.M1 >= Tm); c.r15 = rangeAt(W.R15, q15); c.r5 = rangeAt(W.R5, q5);
  c.open = Object.fromEntries(['M5', 'M15'].map((tf) => [tf, knownAt(W.zones[tf], T, SMC.life[tf]).filter((z) => z.badAt > T)])); later(c, 'near', () => Object.fromEntries(['M5', 'M15'].map((tf) => [tf, c.open[tf].filter((z) => touchedLately(z, X5, q5))])));
  later(c, 'clock', () => clockAt(T, W.clock)); later(c, 'pools', () => poolsFor(W, T, q5, q15));
  later(c, 'three', () => { const a = lastBy(W.ofSession, 't', T); return threeAt(T, { X5, m15At: W.m15At, all: W.clock, sweeps: W.ofSession.slice(Math.max(0, a - 20), a + 1) }); });
  const legOf = (side, from, ext) => { let top = ext; for (let i = from; i <= q5; i++) { const p = side > 0 ? X5.h[i] : X5.l[i]; if (side * (p - top) > 0) top = p; } return { side, lo: Math.min(ext, top), hi: Math.max(ext, top), back: Math.abs(top - ext) > 0 ? (side * (top - price)) / Math.abs(top - ext) : NaN }; };
  if (S?.shift) c.ote = legOf(S.side, S.shift.extAt, S.shift.ext); else for (let i = q5; i >= Math.max(0, q5 - SMC.age.most) && !c.ote; i--) { const d = W.disp.M5[i]; if (d) c.ote = legOf(d.side, d.i0, d.side > 0 ? X5.l[d.i0] : X5.h[d.i0]); }
  c.place = S?.model === 'CONTINUATION' && S.shift ? placeIn(c.ote, price) : placeIn(c.r15, price);
  later(c, 'minute', () => (S?.touchI >= 0 && !c.noM1 ? minuteAt(X1, W.breaks.M1.I, { side: S.side, touch: S.touch, edge: S.side > 0 ? S.poi.hi : S.poi.lo, T: Tm }) : null));
  return c;
}
/** The untouched M15 pools at T, the nearest first: the app's own (liquidity.js), as kept for this close or of the candles closed by it. */
function poolsFor(W, T, q5, q15) {
  const kept = W.poolsAt?.(T); if (kept !== undefined) return kept;
  if (q15 < 0) return null;
  const { M5: X5, M15: X15 } = W.X, since = q5 + 1 - (X15.t[q15] + MS.M15 - X5.t[0]) / MS.M5; return since >= 0 ? poolsOf(W.m15.slice(0, q15 + 1), W.m5.slice(q5 + 1 - since, q5 + 1)) : null; // (the M5 candles after the last M15 one)
}

/* ---------- one event, one count; the numbers ---------- */

/** Which conditions tell the same event: the heaviest stands for it, the next counts half, the rest nothing (SHARED). Sets u and root. */
function shareOut(list) {
  for (const s of [1, -1]) {
    const events = []; for (const x of list.filter((k) => k.d === s && k.r >= SMC.score.least).sort((a, b) => b.w * b.r - a.w * a.r || a.id - b.id)) {
      let e = events.find((k) => (x.key && x.key === k.key) || (x.leg && k.leg && sameLeg(x.leg, k.leg))); if (!e) events.push((e = { key: x.key, leg: x.leg, n: 0, root: x.key ?? `LEG:${x.leg.t0}:${x.leg.t1}` }));
      x.u = SMC.score.share[Math.min(e.n++, 2)]; x.root = e.root; x.state = x.u ? (s > 0 ? 'BULL' : 'BEAR') : 'SHARED';
    }
  }
}
/** The conditions as numbers. raw: each condition's reading. */
export function scoreOf(raw) {
  const { K, least, known } = SMC.score, list = raw.map(({ id, group, layer, name, weight, x }) => ({ id, group, layer, name, w: weight, d: x.d, r: Math.round(x.r * 1e9) / 1e9, u: 0, why: x.why, key: x.key, leg: x.leg, zone: x.zone, root: null, state: x.missing ? 'MISSING' : 'NEUTRAL' }));
  for (const x of list) if (!x.d || x.r < least) { if (x.state !== 'MISSING') x.state = 'NEUTRAL'; } shareOut(list);
  let B = 0, S = 0, have = 0; for (const x of list) { if (x.state !== 'MISSING') have += x.w; if (x.u) { if (x.d > 0) B += x.w * x.u * x.r; else S += x.w * x.u * x.r; } }
  const n = (st) => list.filter((x) => x.state === st).length, bull = (100 * (B + K)) / (B + S + 2 * K), lead = bull > 50 ? 1 : bull < 50 ? -1 : 0, ok = have >= known, total = list.length - n('MISSING'), bullish = n('BULL'), bearish = n('BEAR'), word = lead > 0 ? 'BULL' : 'BEAR';
  return { sumBull: B, sumBear: S, exact: bull, known: have, bull: ok ? wholeOf(bull) : null, bear: ok ? 100 - wholeOf(bull) : null, evidence: have ? Math.round((100 * (B + S)) / have) : null, total, bullish, bearish, neutral: total - bullish - bearish, lead, matched: lead ? n(word) : Math.max(bullish, bearish), events: new Set(list.filter((x) => x.state === word).map((x) => x.root)).size, conditions: list };
}
/** Whole percents that mirror: the larger one is rounded. */
const wholeOf = (bull) => { const big = Math.round(Math.max(bull, 100 - bull)); return bull >= 50 ? big : 100 - big; };

/* ---------- the layers ---------- */

const P = 'PASS', H = 'PART', F = 'FAIL', U = 'UNKNOWN';
const says = (c, id, s) => { const x = c.by.get(id); return x.d === s && x.r >= SMC.score.least; }, lay = (state, why) => ({ state, why });
/** Each layer: whether it is full for side s. c: the context with the conditions (c.by). Only PASS counts. */
export const LAYERS = Object.freeze([
  { id: 1, name: 'HTF', read: (c, s) => { const a = biasAt(c.W.hours.H4, c.T), b = biasAt(c.W.hours.H1, c.T); if (a.n < SMC.htf.least) return lay(U, 'TOO FEW HOURS'); const why = `H4 ${arrow(a.side)} H1 ${arrow(b.side)}`, rev = c.S?.model === 'REVERSAL'; return lay(a.side === s && (rev || b.side === s) ? P : a.side === s || b.side === s ? H : F, why); } },
  { id: 2, name: 'STRUCT', read: (c, s) => { const { r15, r5 } = c, I = c.W.H.M15.slots.I.trend[c.q15], E = c.W.H.M15.slots.E.trend[c.q15]; if (!r15 || !r5) return lay(U, 'NO BREAK YET'); const why = `M15 ${arrow(r15.dir)} M5 ${arrow(r5.dir)}`; if (c.S?.model === 'REVERSAL') return I === s || E === s ? lay(P, `M15 TURNING ${arrow(s)}`) : lay(r5.dir === s || c.W.H.M5.slots.I.trend[c.q5] === s ? H : F, why); return lay(r15.dir === s && r5.dir === s ? P : r5.dir === s ? H : F, why); } },
  { id: 3, name: 'LIQ', read: (c, s) => { const S = c.S; if (S) { if (S.sweep) return lay(P, `${S.sweep.names[0]} SWEPT`); return S.idm?.state === 'TAKEN' ? lay(P, 'IDM TAKEN') : lay(S.idm?.state === 'WAITING' ? H : F, `IDM ${S.idm?.state ?? 'NONE'}`); } const x = c.by.get(6); return x.d === s && x.r >= SMC.score.least ? lay(P, x.why) : lay(says(c, 7, s) ? H : F, says(c, 7, s) ? c.by.get(7).why : 'NOTHING TAKEN'); } },
  { id: 4, name: 'SHIFT', setup: true, read: (c) => (c.S?.shift ? lay(P, `M5 ${c.S.shift.choch ? 'MSS' : 'BOS'}`) : lay(c.broke ? H : F, c.broke ? 'NO DISPLACEMENT OR GAP' : 'NOT YET')) },
  { id: 5, name: 'POI', setup: true, read: (c) => { const p = c.S?.poi; if (!p) return lay(F, 'NONE'); const n = `${p.frames.join('+')} ${p.kinds.join('+')}`; return c.S.touchI >= 0 && p.state === 'TAPPED' ? lay(P, `${n} TAPPED`) : lay(H, `${n} ${p.state}`); } },
  { id: 6, name: 'LOC', read: (c, s) => { const p = c.place; if (!Number.isFinite(p)) return lay(U, 'NO RANGE'); const { from, to } = SMC.ote, ote = c.ote?.side === s && c.ote.back >= from && c.ote.back <= to, at = s > 0 ? p : 1 - p, why = `${Math.round(100 * p)}% OF ${c.S?.model === 'CONTINUATION' && c.S.shift ? 'M5 LEG' : 'M15 RANGE'}${ote ? ' OTE' : ''}`; return lay(at < SMC.range.low || ote ? P : at <= SMC.range.high ? H : F, why); } },
  { id: 7, name: 'TIME', read: (c) => (c.clock.zone ? lay(P, c.clock.zone) : lay(c.clock.open ? H : F, c.clock.open ? 'SESSION OPEN' : c.clock.weekend ? 'WEEKEND' : 'NO SESSION')) },
  { id: 8, name: 'M1', setup: true, minute: true, read: (c) => (c.noM1 ? lay(U, 'NO M1') : c.minute?.shift ? lay(P, c.minute.shift.mss ? 'M1 MSS' : 'M1 CHoCH') : lay(c.minute?.cisd ? H : F, c.minute?.cisd ? 'CISD' : 'NOT YET')) },
  { id: 9, name: 'PROOF', read: (c, s) => { const S = c.S, big = [10, 13].map((k) => c.by.get(k)).find((x) => x.d === s && x.r >= SMC.score.least && x.zone && (!S?.poi || (!S.poi.frames.includes('M15') && x.zone.lo < S.poi.hi && x.zone.hi > S.poi.lo))), w = [says(c, 25, s) && 'SMT', says(c, 26, s) && 'DELTA', (says(c, 12, s) && 'WICK') || (says(c, 24, s) && 'CRT') || (says(c, 23, s) && 'PO3'), big && `M15 ${big.zone.kind}`, (says(c, 18, s) && (s > 0 ? 'DEMAND' : 'SUPPLY')) || (says(c, 19, s) && 'LEVEL') || (says(c, 20, s) && 'LINE')].filter(Boolean); return lay(w.length >= 2 ? P : w.length ? H : F, w.join(' ') || 'NONE'); } },
  { id: 10, name: 'TARGET', setup: true, read: (c) => { const g = c.goal; if (!g) return lay(F, 'NONE'); const ok = g.risk >= SMC.stop.least && g.risk <= SMC.stop.most, why = `${g.times.toFixed(1)}R, STOP ${g.risk.toFixed(1)} ATR`; return lay(ok && g.times >= SMC.target.full ? P : ok && g.times >= SMC.target.part ? H : F, why); } },
].map(Object.freeze));

/* ---------- judging a setup at a close ---------- */

/** The price that ends a setup: beyond the sweep's farthest price (or the inducement's) and the zone's far edge, the farther of the two, by 0.1 ATR. */
function stopOf(c) { const { S } = c, s = S.side, a = S.sweep ? S.sweep.price : S.idm?.state === 'TAKEN' ? S.idm.low : S.shift.ext, b = S.poi?.far ?? a; return (s > 0 ? Math.min(a, b) : Math.max(a, b)) - s * SMC.stop.beyond * c.atr; }
function goalOf(c) { const { S, price } = c; if (!S?.shift || !Number.isFinite(S.target) || !S.poi) return null; const stop = stopOf(c), risk = Math.abs(price - stop), room = S.side * (S.target - price); return { stop, target: S.target, risk: risk / c.atr, times: risk > 0 ? room / risk : 0 }; }
/** What forbids a new signal although its layers are full, or null. */
function vetoOf(c) {
  const { W, S, T } = c, s = S.side, X5 = W.X.M5;
  for (let q = lastBy(W.shifts, 'shiftAt', T); q >= 0 && W.shifts[q].shiftAt > S.shift.shiftAt; q--) if (W.shifts[q].side === -s && W.shifts[q].choch) return 'OPPOSITE MSS';
  const step2 = S.sweep?.t ?? S.idm?.at ?? S.shift.shiftAt; for (let q = lastBy(W.outside, 't', T); q >= 0 && W.outside[q].t > step2; q--) if (W.outside[q].side === -s) return 'OPPOSITE SWEEP';
  const g = c.goal; if (g) {
    const reach = c.price + s * g.risk * c.atr; for (const z of c.open.M15) if (z.side === -s && (BLOCKS.includes(z.kind) || GAPS.includes(z.kind)) && z.kind !== 'IMPL' && stateAt(z, T) === 'FRESH') { const p = s > 0 ? z.lo : z.hi; if (s * (p - c.price) > 0 && s * (reach - p) > 0) return 'M15 ZONE IN THE WAY'; }
    if (g.times <= 0) return 'TARGET TAKEN'; for (let i = S.targetI + 1; i <= c.q5; i++) if (s * ((s > 0 ? X5.h[i] : X5.l[i]) - g.target) >= 0) return 'TARGET TAKEN';
  }
  if (W.H.M5.slots.E.run[c.q5] >= 2 && W.H.M15.slots.E.run[c.q15] >= 2) return 'WHIPSAW';
  if (W.news?.(T)) return 'NEWS';
  return null;
}
const WEIGHTY = { CONTINUATION: [1, 3, 6, 10, 16], REVERSAL: [6, 10, 16] };

/** The signal a touched setup gives: 0 none, 1 plain, 2 STRONG, 3 with all layers full. pct: its own side's; against: the weighty conditions that speak strongly for the other side. */
export function gradeOf({ layers, pct, known, risk, veto = null, against = [] }) {
  const full = (name) => layers.some((l) => l.name === name && l.state === P), n = layers.filter((l) => l.state === P).length, { plain, strong, full: all } = SMC.signal;
  if (!full('LIQ') || !full('SHIFT') || !full('POI') || n < plain || !(pct >= SMC.score.ahead) || known < SMC.score.known || !(risk >= SMC.stop.least) || veto || against.length > 1) return 0;
  return against.length || !full('STRUCT') || n < strong ? 1 : n < all ? 2 : 3;
}
/**
 * Everything about the close T for a setup (or for none: then for the side ahead). base: the same setup's judgement at the M5 close, when only M1 has gone on to Tm.
 * brief: only whether it gives a signal is asked (a close long gone); where that is refused already before the conditions are read, they are not: { grade: 0, brief }.
 */
export function judge(W, T, S = null, { Tm = T, base = null, brief = false } = {}) {
  const c = contextOf(W, T, S, Tm);
  if (brief && S?.shift && S.touchI >= 0) { c.goal = goalOf(c); if (!(S.sweep || S.idm?.state === 'TAKEN') || S.poi.state !== 'TAPPED' || !(c.goal?.risk >= SMC.stop.least) || vetoOf(c)) return { T, Tm, side: S.side, S, grade: 0, brief }; }
  const raw = CONDITIONS.map((k) => (base && !MINUTE.has(k.id) ? base.raw[k.id] : { ...k, x: k.read(c) })), score = scoreOf(raw);
  c.by = new Map(raw.map((k) => [k.id, k.x])); const side = S?.side ?? (score.lead || 1);
  c.goal = goalOf(c); if (!S) { const b = W.breaks.M5.I[W.H.M5.slots.I.last[c.q5]]; c.broke = Boolean(b && b.side === side && b.failAt > T && c.q5 - b.i <= SMC.chain.shift); }
  const layers = LAYERS.map((l) => ({ id: l.id, name: l.name, ...(base && !l.minute ? { state: base.layers[l.id - 1].state, why: base.layers[l.id - 1].why } : l.read(c, side)) })), passed = layers.filter((l) => l.state === P).length;
  const out = { T, Tm, side, S, raw: Object.fromEntries(raw.map((k) => [k.id, k])), layers, passed, ...score, goal: c.goal, place: c.place, clock: c.clock, three: c.three, r15: c.r15, r5: c.r5, atr: c.atr, pools: c.pools, price: c.price, veto: null, against: [], grade: 0 };
  if (!S?.shift || !(S.touchI >= 0)) return out;
  out.veto = base ? base.veto : vetoOf(c); out.against = WEIGHTY[S.model].filter((id) => { const x = c.by.get(id); return x.d === -side && x.r >= SMC.score.strong; });
  out.grade = gradeOf({ layers, pct: side > 0 ? score.exact : 100 - score.exact, known: score.known, risk: c.goal?.risk, veto: out.veto, against: out.against });
  return out;
}

/* ---------- the order of events ---------- */

const known = (list, key, a, b) => list.slice(lastBy(list, key, a) + 1, lastBy(list, key, b) + 1); // those with a < key <= b
/** Whether a sweep was at an end of the M15 range as it was just before it. */
export function atEdge(W, w) { const r = rangeAt(W.R15, indexAt(W.X.M15, W.X.M5.t[w.i0])); if (!r) return false; const p = placeIn(r, w.price); return w.side > 0 ? p <= SMC.range.edge : p >= 1 - SMC.range.edge; }
const trendIs = (W, T, s) => { const a = rangeAt(W.R15, indexAt(W.X.M15, T)), b = rangeAt(W.R5, indexAt(W.X.M5, T)); return a?.dir === s && b?.dir === s; };
/** The sweep that a move of side s at M5 candle i may stand on: the newest of the last 12 candles no close has gone beyond since. */
function stepTwo(W, s, i, T, fits) { const X = W.X.M5; for (let q = lastBy(W.sweeps, 't', T); q >= 0 && i - W.sweeps[q].i <= SMC.chain.shift; q--) { const w = W.sweeps[q]; if (w.side !== s || !fits(w)) continue; let ok = true; for (let k = w.i + 1; k <= i && ok; k++) ok = s * (X.c[k] - w.price) >= 0; if (ok) return w; } return null; }

/** A setup of a shift, or null: neither model's order fits. */
function setupOf(W, b, T) {
  const s = b.side, i = indexAt(W.X.M5, T), edge = b.choch ? stepTwo(W, s, b.i, T, (w) => w.external && atEdge(W, w)) : null, base = { side: s, shift: b, from: i, poi: null, touchI: -1, touch: NaN, idm: null, target: NaN, targetI: i };
  if (edge) { const r = rangeAt(W.R15, indexAt(W.X.M15, T)); return { ...base, id: `REVERSAL:${s}:${b.shiftAt}`, model: 'REVERSAL', path: 'A', sweep: edge, target: r ? (s > 0 ? r.hi : r.lo) : NaN }; }
  if (!trendIs(W, T, s)) return null;
  const w = stepTwo(W, s, b.i, T, () => true); return { ...base, id: `CONTINUATION:${s}:${b.shiftAt}`, model: 'CONTINUATION', path: w ? 'A' : 'B', sweep: w };
}

/** The same zone, also when one of the two was read an M5 close earlier. */
const sameZone = (a, b) => a === b || ['tf', 'kind', 'side', 'born', 'lo', 'hi'].every((k) => a[k] === b[k]);
/** One M5 close in a setup's life; why it ended, or null: it goes on. */
function advance(W, S, T, q) {
  const X = W.X.M5, X1 = W.X.M1, s = S.side, ext = S.sweep ? S.sweep.price : S.shift.ext;
  if (s * (X.c[q] - (ext - s * SMC.stop.beyond * X.atr[q])) < 0) return 'LEVEL BROKEN';
  if (S.model === 'CONTINUATION' && !trendIs(W, T, s)) return 'TREND TURNED';
  const list = poisAt(W, S, T), good = list.filter((p) => p.state !== 'MITIGATED'), same = (a, b) => a && b && a.members.length === b.members.length && a.members.every((z, k) => sameZone(z, b.members[k]));
  const now = S.touchI >= 0 ? list.find((p) => same(p, S.poi)) : null, next = now && (now.state !== 'MITIGATED' || !good.length) ? now : good[0] ?? now ?? list[0] ?? null;
  if (!next) return 'NO ZONE LEFT';
  if (!same(next, S.poi)) { S.touchI = -1; S.touch = NaN; } S.poi = next;
  if (!S.sweep && S.idm?.state !== 'TAKEN') S.idm = inducementAt(X, s, S.shift.i, s > 0 ? next.hi : next.lo, T); else if (S.sweep) S.idm = inducementAt(X, s, S.shift.i, s > 0 ? next.hi : next.lo, T);
  if (S.touchI < 0 && S.model === 'CONTINUATION') { const r = rangeAt(W.R15, indexAt(W.X.M15, T)); S.target = r ? r.end : NaN; S.targetI = q; } // (its target is fixed at the touch: until then the range's weak end as it is)
  if (S.touchI < 0 && next.tapI >= 0) {
    if (next.tapI - S.shift.i > SMC.chain.back) return 'CAME BACK TOO LATE';
    const t = X.t[next.tapI]; S.touch = t + MS.M5; for (let k = indexAt(X1, t + MS.M1), e = indexAt(X1, t + MS.M5); k >= 0 && k <= e; k++) if (X1.t[k] >= t && X1.l[k] <= next.hi && X1.h[k] >= next.lo) { S.touch = X1.t[k] + MS.M1; break; }
    S.touchI = next.tapI;
    if (!S.sweep && !(S.idm.state === 'TAKEN' && S.idm.at <= X.t[next.tapI] + MS.M5)) return 'NO INDUCEMENT BEFORE THE ZONE';
    if (S.model === 'CONTINUATION') { const r = rangeAt(W.R15, indexAt(W.X.M15, T)); S.target = r ? r.end : NaN; for (let k = S.shift.i; k <= S.touchI; k++) { const p = s > 0 ? X.h[k] : X.l[k]; if (s * (p - S.target) > 0) S.target = p; } S.targetI = q; }
  }
  if (S.touchI < 0) return q - S.shift.i >= SMC.chain.back ? 'NEVER CAME BACK' : null;
  return T - S.touch > SMC.chain.trigger + MS.M5 ? 'NO TRIGGER IN TIME' : null;
}

const WORDS = { 1: ['', 'BUY', 'STRONG BUY', 'STRONG BUY'], [-1]: ['', 'SELL', 'STRONG SELL', 'STRONG SELL'] };
export const signalWord = (side, grade) => WORDS[side][grade] || 'NO TRADE';

/** The lines of a signal: T1, the first untouched pool on the way, and T2, the sweep's own move twice and two and a half times on (only shown). */
function linesOf(J) { const { S, goal, pools } = J, s = S.side, way = (s > 0 ? pools?.up : pools?.down) ?? [], t1 = way.find((p) => s * (p - J.price) > 0 && s * (goal.target - p) > 0) ?? null, size = Math.abs(S.shift.L - (S.sweep?.price ?? S.shift.ext)); return { t1, t2: [S.shift.L + s * 2 * size, S.shift.L + s * 2.5 * size] }; }

/*
 * RUN: the order of events gone through close by close. { q: the last M5 close gone through (index), t: its time, m: how many M1 closes after it,
 *   live: the setups still alive, signals: every signal given, ended: the setups that ended and why, active: the signal that is NEW or RUNNING, last: the one before it }
 * A signal: { setup, model, path, side, grade, t, price, invalid, target, t1, t2, stage, late, end, why, passed, layers, poi, steps }.
 */
/** A run that has not begun: its first close is the one of index a. */
export const runFrom = (W, a) => ({ q: a - 1, t: W.X.M5.t[a], m: 4, live: [], signals: [], ended: [], active: null, last: null });

function finish(R, g, stage, t, why = '') { Object.assign(g, { stage, end: t, why }); if (R.active === g) { R.last = g; R.active = null; } }
/** The setup S is judged to give a signal at t, or its signal a higher grade. */
function give(R, S, J, t, price) {
  const { active } = R, s = S.side;
  if (S.signal) { const g = S.signal; if (g.stage === 'NEW' && J.grade > g.grade) { g.steps.push({ t, grade: J.grade }); Object.assign(g, { grade: J.grade, passed: J.passed, layers: J.layers }); } return; }
  if (active && active.side === s && active.stage === 'NEW') return;
  if (!(s * (price - J.goal.stop) >= SMC.stop.least * J.atr) || !(s * (J.goal.target - price) > 0)) return; // (an M1 close may already stand elsewhere)
  if (active) finish(R, active, active.side === s ? 'EXPIRED' : 'INVALID', t, active.side === s ? 'A NEW SETUP' : 'OPPOSITE SIGNAL');
  const g = { setup: S.id, model: S.model, path: S.path, side: s, grade: J.grade, t, price, invalid: J.goal.stop, target: J.goal.target, ...linesOf(J), stage: 'NEW', late: false, end: null, why: '', passed: J.passed, layers: J.layers, poi: S.poi, S, best: price, steps: [{ t, grade: J.grade }] };
  S.signal = g; R.signals.push(g); R.active = g;
}
/** The active signal at the M5 close T (index q): reached, broken, turned against, too old, or only older. */
function follow(W, R, q, T) {
  const X = W.X.M5, g = R.active, s = g.side, hit = s > 0 ? X.h[q] : X.l[q]; if (s * (hit - g.best) > 0) g.best = hit;
  if (s * (hit - g.target) >= 0) return finish(R, g, 'REACHED', T);
  if (s * (X.c[q] - g.invalid) < 0) return finish(R, g, 'INVALID', T, 'LEVEL BROKEN');
  const foe = known(W.shifts, 'shiftAt', T - MS.M5, T).some((k) => k.side === -s && k.choch) ? 'OPPOSITE MSS' : known(W.outside, 't', T - MS.M5, T).some((k) => k.side === -s) ? 'OPPOSITE SWEEP' : null;
  if (foe) return finish(R, g, g.t1 !== null && s * (g.best - g.t1) >= 0 ? 'REACHED' : 'INVALID', T, foe);
  const age = Math.floor((T - g.t) / MS.M5); if (age >= SMC.chain.run) return finish(R, g, 'EXPIRED', T);
  if (g.stage === 'NEW') { if (s * (g.best - g.price) >= Math.abs(g.price - g.invalid)) { g.stage = 'RUNNING'; g.late = true; } else if (age >= SMC.chain.fresh) g.stage = 'RUNNING'; }
}
/** One M5 close more. */
function closeOf(W, R, brief) {
  const X = W.X.M5, q = ++R.q, T = X.t[q] + MS.M5; R.t = T; R.m = 0;
  if (R.active) follow(W, R, q, T);
  for (const k of known(W.shifts, 'shiftAt', T - MS.M5, T)) { const S = setupOf(W, k, T); if (S) R.live.push(S); }
  for (let i = R.live.length - 1; i >= 0; i--) {
    const S = R.live[i], why = advance(W, S, T, q); S.J = null; if (why || (S.signal && S.signal.stage !== 'NEW')) { R.live.splice(i, 1); R.ended.push({ S, t: T, why: S.signal ? 'SIGNAL' : why }); continue; }
    if (S.touchI >= 0) { S.J = judge(W, T, S, { brief }); if (S.J.grade) give(R, S, S.J, T, X.c[q]); }
  }
}
/** Whether an M1 close at Tm can say something new of a setup: price is in its zone and M1 still has time to turn. */
const awake = (S, Tm) => S.J && S.poi.state === 'TAPPED' && Tm <= S.touch + SMC.chain.trigger;
/** One M1 close more, between two M5 closes: only M1's own part can change. false: its candle is not there. */
function minuteOf(W, R, Tm) {
  const X1 = W.X.M1, i1 = indexAt(X1, Tm); if (i1 < 0 || X1.t[i1] + MS.M1 !== Tm) return false; R.m++;
  for (const S of R.live) {
    if (S.J?.brief || !awake(S, Tm)) continue;
    const J = judge(W, R.t, S, { Tm, base: S.J }), was = S.J.layers.find((l) => l.name === 'M1'), now = J.layers.find((l) => l.name === 'M1');
    if (now.state !== was.state || now.why !== was.why) { S.J = J; if (J.grade) give(R, S, J, Tm, X1.c[i1]); }
  }
  return true;
}
/** Goes on with a run up to the M5 close of index b, and with the M1 closes after it up to `until`. brief: of the closes before b only what comes of them is asked (judge). */
export function runTo(W, R, b, { until = Infinity, minutes = true, brief = true } = {}) {
  for (;;) {
    while (minutes && R.m < 4 && R.t + (R.m + 1) * MS.M1 <= until && minuteOf(W, R, R.t + (R.m + 1) * MS.M1));
    if (R.q >= b) return R;
    closeOf(W, R, brief && R.q + 1 < b);
  }
}
/** The same run in a world whose lists begin later: every index in it moved. null: its last close is not in there any more, or a setup's first candle is not. */
function moved(R, X) {
  const q = indexAt(X, R.t), d = R.q - q; if (q < 0 || X.t[q] + X.ms !== R.t) return null;
  if (!d) return R;
  const all = new Set([...R.live, R.active?.S, R.last?.S].filter(Boolean)); if ([...all].some((S) => S.shift.extAt < d)) return null;
  for (const S of all) {
    S.shift = { ...S.shift, i: S.shift.i - d, extAt: S.shift.extAt - d }; S.from -= d; S.targetI -= d; if (S.touchI >= 0) S.touchI -= d;
    if (S.sweep) S.sweep = { ...S.sweep, i: S.sweep.i - d, i0: S.sweep.i0 - d, at: S.sweep.at - d }; if (S.idm?.i >= 0) S.idm = { ...S.idm, i: S.idm.i - d };
  }
  return Object.assign(R, { q });
}

/** What a setup that has given no signal waits for. */
export function waitsOf(S, J) {
  if (!S.shift) return 'WAITS SHIFT'; if (!S.sweep && S.idm?.state !== 'TAKEN') return 'WAITS IDM'; if (!(S.touchI >= 0)) return 'WAITS RETURN'; if (!J) return null;
  if (J.veto) return J.veto; if (J.layers[7].state !== P) return 'WAITS M1 SHIFT'; const no = J.layers.filter((l) => l.state !== P).map((l) => l.name); return no.length ? `NO ${no.slice(0, 2).join(', ')}` : null;
}
/** A sweep that a setup may still come of (no shift yet), or null. */
function watching(W, T, q) {
  const X = W.X.M5; for (let k = lastBy(W.sweeps, 't', T); k >= 0 && q - W.sweeps[k].i <= SMC.chain.shift; k--) {
    const w = W.sweeps[k], s = w.side, rev = w.external && atEdge(W, w); if (!rev && !trendIs(W, T, s)) continue; let ok = true; for (let i = w.i + 1; i <= q && ok; i++) ok = s * (X.c[i] - w.price) >= 0;
    if (ok && !known(W.shifts, 'shiftAt', w.t - 1, T).some((b) => b.side === s)) return { id: `${rev ? 'REVERSAL' : 'CONTINUATION'}:${s}:${w.t}`, model: rev ? 'REVERSAL' : 'CONTINUATION', side: s, sweep: w, shift: null, poi: null, touchI: -1, idm: null };
  } return null;
}

/**
 * The run up to T, the close of a finished M1 candle: the last SMC.replay M5 closes gone through, or only the new ones when `kept` is what this very function gave for an earlier close (it is used up by that).
 * null: the candles do not all end there.
 */
export function smcRun(W, T, kept = null) {
  const X = W.X.M5, T5 = Math.floor(T / MS.M5) * MS.M5, q = indexAt(X, T5); if (q < 0 || X.t[q] + MS.M5 !== T5 || indexAt(W.X.M15, T5) < 0) return null;
  const a = Math.max(1, q - SMC.replay + 1), on = kept && kept.t <= T5 && moved(kept, X), R = runTo(W, on && on.q >= a - 1 ? on : runFrom(W, a), q, { until: T }), from = X.t[a];
  R.signals = R.signals.filter((g) => g.t > from); R.ended = R.ended.filter((e) => e.t > from); return R;
}
/** Whether the M1 closes until the next M5 one can still change what a run says after T. */
export const minuteMatters = (R, T) => R.live.some((S) => awake(S, T + MS.M1));

/** The answer at T, the close of a finished M1 candle: only of candles closed by then, and the same whenever it is asked. R: smcRun's for the same T. t in it is the close it is of: M1's while price is in a setup's zone, else the last M5 one. */
export function smcAt(W, T, R = smcRun(W, T)) {
  if (!R) return null;
  const X = W.X.M5, T5 = R.t, { q, live, active, last } = R, Tm = live.some((S) => awake(S, T)) ? T : T5, ripe = live.filter((S) => !S.signal).sort((a, b) => (b.touchI >= 0) - (a.touchI >= 0) || (b.J?.passed ?? 0) - (a.J?.passed ?? 0) || b.shift.shiftAt - a.shift.shiftAt);
  const over = last && !active && T5 - last.end < SMC.shown * MS.M5 ? last : null, S = active ? active.S : ripe[0] ?? watching(W, T5, q), J = S?.J && !active ? S.J : judge(W, T5, S ?? null), g = active ?? (ripe.length ? null : over);
  const stage = g ? g.stage : !S ? 'NONE' : !S.shift || (!S.sweep && S.idm?.state !== 'TAKEN') ? 'WATCH' : 'ARMED', layers = g ? g.layers : J.layers, H4 = biasAt(W.hours.H4, T5).side, H1 = biasAt(W.hours.H1, T5).side, zone = g ? g.poi : S?.poi, on = g && (g.stage === 'NEW' || g.stage === 'RUNNING');
  return {
    t: Tm, signal: on ? signalWord(g.side, g.grade) : 'NO TRADE', full: Boolean(on && g.grade === 3), stage, model: (g ?? S)?.model ?? null, side: (g ?? S)?.side ?? J.lead, setup: (g ?? S)?.setup ?? S?.id ?? null, late: Boolean(g?.late), end: g && !on ? g.why : null, born: g?.t ?? null, steps: g?.steps ?? null,
    bull: J.bull, bear: J.bear, evidence: J.evidence, matched: J.matched, total: J.total, bullish: J.bullish, bearish: J.bearish, neutral: J.neutral, events: J.events, known: J.known, passed: layers.filter((l) => l.state === P).length, layers,
    waits: g ? null : S ? waitsOf(S, S.J) : null, veto: g ? null : J.veto, price: g?.price ?? null, invalid: g?.invalid ?? null, t1: g?.t1 ?? null, t2: g?.t2 ?? null, target: g?.target ?? null, tf: { M1: W.H.M1.slots.I.trend[indexAt(W.X.M1, Tm)] ?? 0, M5: J.r5?.dir ?? 0, M15: J.r15?.dir ?? 0, H1, H4 },
    poi: zone ? { kind: zone.kinds.join('+'), tf: zone.frames.join('+'), side: zone.side, lo: zone.lo, hi: zone.hi, far: zone.far, state: zone.state, tags: zone.tags, born: Math.min(...zone.members.map((z) => z.born)) } : null, place: J.place, clock: J.clock.zone, sweep: S?.sweep ? { price: S.sweep.price, t: X.t[S.sweep.at], names: S.sweep.names, side: S.sweep.side } : null,
    idm: S?.idm?.state ?? null, conditions: J.conditions.map(({ id, group, layer, name, w, d, r, u, state, why, root }) => ({ id, group, layer, name, w, d, r, u, state, why, root })), signals: R.signals.map(({ setup, model, side, grade, t, price, invalid, target, stage, end, why, steps }) => ({ setup, model, side, grade, t, price, invalid, target, stage, end, why, steps })),
  };
}
/** Where the numbers come from: every condition's part in B and S. */
export const explain = (a) => a.conditions.map((x) => ({ ...x, part: x.d * x.w * x.u * x.r })).sort((p, q) => Math.abs(q.part) - Math.abs(p.part));

/* ---------- every feature by itself, for the touch list only ---------- */

const money = (p) => (Number.isFinite(p) ? Math.round(p).toLocaleString('en-US') : '–'), AGE = SMC.age.most, some = (d, why) => ({ d, r: 1, why }), words = (st) => st.replaceAll('_', ' ');
/** Of a condition of the answer (it may be of the setup's own zone and move). */
const as = (id, empty = 'NOTHING NOW') => (c) => { const x = c.a.conditions.find((k) => k.id === id); return x.state === 'MISSING' ? missing(x.why) : x.d && x.r >= SMC.score.least ? some(x.d, x.why) : none(x.why || empty); };
/** The standing zone of some kinds and one side that is nearest to price; fits: only of those. */
const nearest = (c, kinds, side, fits = () => true) => [...c.open.M5, ...c.open.M15].filter((z) => z.side === side && kinds.includes(z.kind) && fits(c, z)).map((z) => [Math.max(0, z.lo - c.price, c.price - z.hi), z]).sort((a, b) => a[0] - b[0] || (a[1].tf < b[1].tf ? -1 : 1))[0]?.[1] ?? null;
const zoneText = (c, z) => `${z.tf} ${money(z.lo)}–${money(z.hi)} ${stateAt(z, c.T)}`;
/** Both sides' nearest one of some kinds; more: something else to tell of each. */
const nearestOf = (kinds, { more = () => '', fits } = {}) => (c) => { const two = [1, -1].map((s) => [s, nearest(c, kinds, s, fits)]).filter(([, z]) => z); return two.length ? some(two.length === 1 ? two[0][0] : 0, two.map(([s, z]) => `${arrow(s)} ${zoneText(c, z)}${more(c, z)}`).join(' · ')) : none('NONE STANDING'); };
/** Whether M5 candles have traded beyond a pool since it is known. */
const gone = (c, p) => { const X = c.W.X.M5; for (let i = Math.max(0, indexAt(X, p.born) + 1); i <= c.q5; i++) if (p.side * ((p.side > 0 ? X.h[i] : X.l[i]) - p.price) > 0) return true; return false; };
/** The newest pool of a kind that is known and not too old. */
const poolOf = (c, kind) => c.W.pools.findLast((p) => p.kind === kind && p.born <= c.T && c.T < p.born + p.life) ?? null;
const poolsText = (c, kinds) => kinds.map((k) => poolOf(c, k)).filter(Boolean).map((p) => `${p.kind} ${money(p.price)}${gone(c, p) ? ' TAKEN' : ''}`).join(' · ');
const sweepText = (c, w, name = w.names[0]) => `${name} ${w.kind} ${ago(c.q5 - w.i)}`;
/** The newest sweep of a list that fits and is not older than two hours. */
const newest = (c, list, fits = () => true) => { for (let q = lastBy(list, 't', c.T); q >= 0 && c.q5 - list[q].i <= AGE; q--) if (fits(list[q])) return list[q]; return null; };
/** What became of a break until candle q of its timeframe. */
const lifeAt = (e, q) => { let st = e.life[0].state; for (const x of e.life) if (x.n <= q - e.i) st = x.state; return st; };
const lineNow = (n) => n != null && n <= 2;

/**
 * Every feature of Smart Money Concepts the engine reads, in the instructions' own five groups, each with what it says now. read(c): as a condition's; into: the conditions it goes into (none: only told, never counted).
 */
export const FEATURES = Object.freeze([
  { group: 'MARKET STRUCTURE', name: 'HTF Bias · H4, H1', into: [21, 22], read: (c) => { const x = ['H4', 'H1'].map((tf) => [tf, biasAt(c.W.hours[tf], c.T)]); return x.some(([, b]) => b.n < SMC.htf.least) ? missing('TOO FEW HOURS') : some(x[0][1].side === x[1][1].side ? x[0][1].side : 0, x.map(([tf, b]) => `${tf} ${arrow(b.side)}`).join(' · ')); } },
  { group: 'MARKET STRUCTURE', name: 'HH · HL · LH · LL', into: [28], read: (c) => { const Z = c.W.H.M5.slots.E, b = c.W.breaks.M5.E[Z.last[c.q5]]; return !b ? missing('NO SWINGS') : b.order ? some(b.side * b.order, b.side * b.order > 0 ? 'HH HL' : 'LH LL') : none('MIXED'); } },
  { group: 'MARKET STRUCTURE', name: 'Failure Swing (SMS)', into: [28], read: (c) => { const f = [['M5', c.q5], ['M15', c.q15]].filter(([tf, q]) => c.W.H[tf].slots.E.weak[q]); return f.length ? some(-c.W.H[f[0][0]].slots.E.trend[f[0][1]], f.map(([tf]) => tf).join(' · ')) : none('NONE'); } },
  { group: 'MARKET STRUCTURE', name: 'Internal Structure', into: [2, 4, 5], read: (c) => { const d = { M1: c.W.H.M1.slots.I.trend[indexAt(c.W.X.M1, c.T)] ?? 0, M5: c.W.H.M5.slots.I.trend[c.q5], M15: c.W.H.M15.slots.I.trend[c.q15] }; return some(d.M5, Object.entries(d).map(([tf, s]) => `${tf} ${arrow(s)}`).join(' · ')); } },
  { group: 'MARKET STRUCTURE', name: 'External Structure', into: [1, 3], read: (c) => (c.r5 || c.r15 ? some(c.r15?.dir ?? 0, [['M5', c.r5], ['M15', c.r15]].map(([tf, r]) => `${tf} ${arrow(r?.dir)}`).join(' · ')) : missing('NO BREAK YET')) },
  { group: 'MARKET STRUCTURE', name: 'BOS · CHoCH', into: [1, 2, 3, 4, 5], read: (c) => { const x = [['M5', c.q5], ['M15', c.q15]].map(([tf, q]) => [tf, q, ['I', 'E'].map((k) => c.W.breaks[tf][k][c.W.H[tf].slots[k].last[q]]).filter(Boolean).sort((a, b) => b.i - a.i || (a.scope < b.scope ? -1 : 1))[0]]).filter(([, , b]) => b); return x.length ? some(x[0][2].side, x.map(([tf, q, b]) => `${tf} ${b.scope} ${b.type === 'bos' ? 'BOS' : 'CHoCH'}${arrow(b.side)} ${ago(q - b.i)}`).join(' · ')) : missing('NO BREAK YET'); } },
  { group: 'MARKET STRUCTURE', name: 'Swing High · Low', into: [1, 2, 3, 4, 5], read: (c) => { const Z = c.W.H.M5.slots.I; return some(0, `M5 HIGH ${money(Z.high[c.q5])} · LOW ${money(Z.low[c.q5])}`); } },
  { group: 'MARKET STRUCTURE', name: "A break's life", into: [1, 2, 3, 4], read: (c) => { const x = ['I', 'E'].map((k) => [k, c.W.H.M5.slots[k].events[c.W.H.M5.slots[k].last[c.q5]]]).filter(([, e]) => e); return x.length ? some(x[0][1].side, x.map(([k, e]) => `M5 ${k} ${words(lifeAt(e, c.q5))}`).join(' · ')) : missing('NO BREAK YET'); } },
  { group: 'MARKET STRUCTURE', name: 'MSS', into: [4, 5], read: (c) => { let q = lastBy(c.W.shifts, 'shiftAt', c.T); while (q >= 0 && !c.W.shifts[q].choch) q--; const b = c.W.shifts[q]; return b ? some(b.side, `${ago(c.q5 - b.i)}${b.failAt <= c.T ? ', FAILED' : ''}`) : none('NONE YET'); } },
  { group: 'MARKET STRUCTURE', name: 'Protected High · Low', into: [1, 3], read: (c) => (c.r5 || c.r15 ? some(c.r15?.dir ?? 0, [['M5', c.r5], ['M15', c.r15]].filter(([, r]) => r).map(([tf, r]) => `${tf} ${r.dir > 0 ? 'LOW' : 'HIGH'} ${money(r.held)}`).join(' · ')) : missing('NO BREAK YET')) },
  { group: 'MARKET STRUCTURE', name: 'Strong · Weak High, Low', into: [1, 3, 9], read: (c) => (c.r15 ? some(c.r15.dir, `M15 STRONG ${c.r15.dir > 0 ? 'LOW' : 'HIGH'} ${money(c.r15.held)} · WEAK ${c.r15.dir > 0 ? 'HIGH' : 'LOW'} ${money(c.r15.end)}`) : missing('NO BREAK YET')) },

  { group: 'LIQUIDITY', name: 'BSL · SSL', into: [6, 9], read: (c) => { const up = c.pools?.up.find((p) => p > c.price), dn = c.pools?.down.find((p) => p < c.price); return !c.pools ? missing('NOT KNOWN') : up || dn ? some(0, `BSL ${money(up)} · SSL ${money(dn)}`) : none('NONE LEFT'); } },
  { group: 'LIQUIDITY', name: 'EQH · EQL', into: [6], read: (c) => { const x = [['EQH', 1], ['EQL', -1]].map(([k, s]) => [k, c.W.pools.filter((p) => (p.kind === k || p.kind === `i${k}`) && p.born <= c.T && c.T < p.born + p.life && s * (p.price - c.price) > 0 && !gone(c, p)).sort((a, b) => s * (a.price - b.price))[0]]).filter(([, p]) => p); return x.length ? some(0, x.map(([k, p]) => `${k} ${money(p.price)}`).join(' · ')) : none('NONE STANDING'); } },
  { group: 'LIQUIDITY', name: 'PDH · PDL', into: [6], read: (c) => { const t = poolsText(c, ['PDH', 'PDL']); return t ? some(0, t) : missing('NOT KNOWN'); } },
  { group: 'LIQUIDITY', name: 'PDH / PDL Sweep', into: [6], read: (c) => { const w = newest(c, c.W.outside, (x) => x.names.some((n) => /^PD[HL]$/.test(n))); return w ? some(w.side, sweepText(c, w, w.names.find((n) => /^PD[HL]$/.test(n)))) : none('NOT IN 2 HOURS'); } },
  { group: 'LIQUIDITY', name: 'Session High · Low', into: [8], read: (c) => { const s = c.W.sessions.findLast((x) => x.end <= c.T); return s ? some(0, `${{ asia: 'ASIA', london: 'LONDON', ny: 'NEW YORK' }[s.id]} ${money(s.hi)} · ${money(s.lo)}`) : missing('NOT KNOWN'); } },
  { group: 'LIQUIDITY', name: 'Asian · London · New York Liquidity', into: [8], read: (c) => { const w = newest(c, c.W.ofSession); return w ? some(w.side, sweepText(c, w, w.names.find((n) => /^(AS|LO|NY)/.test(n)))) : none('NOT IN 2 HOURS'); } },
  { group: 'LIQUIDITY', name: 'Sweep · Grab', into: [6, 7], read: (c) => { const w = newest(c, c.W.sweeps); return w ? some(w.side, sweepText(c, w)) : none('NOT IN 2 HOURS'); } },
  { group: 'LIQUIDITY', name: 'Inducement (IDM)', into: [7], read: (c) => (c.a.idm === null ? none('NO SETUP') : c.a.idm === 'NONE' ? none('NONE') : some(c.a.idm === 'TAKEN' ? c.a.side : 0, c.a.idm)) },
  { group: 'LIQUIDITY', name: 'Internal · External Liquidity', into: [6, 7, 9], read: (c) => { const x = [['INTERNAL', newest(c, c.W.inside)], ['EXTERNAL', newest(c, c.W.outside)]].filter(([, w]) => w); return x.length ? some(x.length === 1 || x[0][1].side === x[1][1].side ? x[0][1].side : 0, x.map(([k, w]) => `${k} ${arrow(w.side)} ${ago(c.q5 - w.i)}`).join(' · ')) : none('NOT IN 2 HOURS'); } },
  { group: 'LIQUIDITY', name: 'CRT · H4, H1', into: [24], read: (c) => { const x = ['H4', 'H1'].map((tf) => [tf, crtAt(c.W.hours[tf], c.T)]).filter(([, k]) => k); return x.length ? some(x[0][1].side, x.map(([tf, k]) => `${tf} ${arrow(k.side)} TO ${money(k.target)}`).join(' · ')) : none('NONE'); } },
  { group: 'LIQUIDITY', name: 'Power of Three · Judas Swing', into: [23], read: (c) => (c.three.state === 'NONE' ? none(c.clock.weekend ? 'WEEKEND' : 'NONE TODAY') : some(c.three.side, c.three.state === 'MANIPULATION' ? `MANIPULATION, ${arrow(c.three.sweep.side)} WOULD FOLLOW` : 'DISTRIBUTION')) },
  { group: 'LIQUIDITY', name: 'Killzone · Silver Bullet', into: [], read: (c) => (c.clock.zone ? some(0, c.clock.zone) : none(c.clock.weekend ? 'WEEKEND' : c.clock.open ? 'SESSION OPEN' : 'NO SESSION')) },
  { group: 'LIQUIDITY', name: 'PWH · PWL · PMH · PML', into: [6, 9], read: (c) => { const t = poolsText(c, ['PWH', 'PWL', 'PMH', 'PML']); return t ? some(0, t) : missing('NO DAILY CANDLES'); } },
  { group: 'LIQUIDITY', name: 'Trendline Liquidity', into: [20], read: (c) => { const R = c.W.lines?.(c.T); if (R === undefined) return missing('LINES NOT KNOWN'); const l = R?.lines.find((x) => x.st !== 'broken' && x.fails.some(lineNow)); return l ? some(l.d, 'ITS STOPS TAKEN') : none('NOT TAKEN'); } },
  { group: 'LIQUIDITY', name: 'SMT Divergence', into: [25], read: as(25, 'NONE') },
  { group: 'LIQUIDITY', name: 'Draw on Liquidity (DOL)', into: [9], read: as(9) },

  { group: 'INSTITUTIONAL ORDER FLOW', name: 'Bullish Order Block', into: [10, 11], read: (c) => { const z = nearest(c, ['OB'], 1); return z ? some(1, zoneText(c, z)) : none('NONE STANDING'); } },
  { group: 'INSTITUTIONAL ORDER FLOW', name: 'Bearish Order Block', into: [10, 11], read: (c) => { const z = nearest(c, ['OB'], -1); return z ? some(-1, zoneText(c, z)) : none('NONE STANDING'); } },
  { group: 'INSTITUTIONAL ORDER FLOW', name: 'Breaker Block', into: [10, 11], read: nearestOf(['BRK']) },
  { group: 'INSTITUTIONAL ORDER FLOW', name: 'Mitigation Block', into: [10, 11], read: nearestOf(['MIT']) },
  { group: 'INSTITUTIONAL ORDER FLOW', name: 'Rejection Block', into: [12], read: nearestOf(['REJ']) },
  { group: 'INSTITUTIONAL ORDER FLOW', name: 'Reclaimed · Propulsion · Extreme · Decisional', into: [10, 11], read: (c) => { const L = [...c.open.M5, ...c.open.M15].filter((z) => BLOCKS.includes(z.kind)), x = ['RECLAIMED', 'PROPULSION', 'EXTREME', 'DECISIONAL'].map((k) => [k, [1, -1].filter((s) => L.some((z) => z.side === s && z.tags.includes(k)))]).filter(([, s]) => s.length); return x.length ? some(0, x.map(([k, s]) => `${k} ${s.map(arrow).join('')}`).join(' · ')) : none('NONE STANDING'); } },
  { group: 'INSTITUTIONAL ORDER FLOW', name: 'Delta', into: [26], read: as(26, 'ONLY ONCE PRICE IS IN A ZONE') },
  { group: 'INSTITUTIONAL ORDER FLOW', name: 'CISD', into: [27], read: as(27, 'ONLY ONCE PRICE IS IN A ZONE') },

  { group: 'FAIR VALUE, IMBALANCE', name: 'FVG', into: [13, 14], read: nearestOf(['FVG']) },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Inverse FVG (IFVG)', into: [13, 14], read: nearestOf(['IFVG']) },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Consequent Encroachment (CE)', into: [13, 14], read: (c) => { const x = [1, -1].map((s) => [s, nearest(c, ['FVG'], s)]).filter(([, z]) => z); return x.length ? some(0, x.map(([s, z]) => `${arrow(s)} ${money((z.lo + z.hi) / 2)}${stateAt(z, c.T) === 'MITIGATED' ? ' CLOSED BEYOND' : ''}`).join(' · ')) : none('NO FVG'); } },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Imbalance', into: [13, 14], read: (c) => { const n = (s) => [...c.open.M5, ...c.open.M15].filter((z) => z.side === s && GAPS.includes(z.kind)).length; return n(1) + n(-1) ? some(0, `STANDING ▲${n(1)} · ▼${n(-1)}`) : none('NONE STANDING'); } },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Volume Imbalance', into: [], read: (c) => { const g = volumeGapsOf(c.W.X.M5).findLast((x) => x.i <= c.q5 && c.q5 - x.i <= AGE); return g ? some(g.side, ago(c.q5 - g.i)) : none('NOT IN 2 HOURS'); } },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Implied FVG', into: [14], read: nearestOf(['IMPL']) },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Balanced Price Range (BPR)', into: [13, 14], read: nearestOf(GAPS, { fits: (c, z) => balanced(z, c.open[z.tf], c.T) }) },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Liquidity Void', into: [15], read: (c) => { const X = c.W.X.M5, v = voidsOf(X).findLast((x) => x.i1 <= c.q5 && c.q5 - x.i1 <= AGE); return v ? some(v.side, `${money(Math.min(v.from, v.to))}–${money(Math.max(v.from, v.to))} ${Math.round(100 * filledOf(v, X, c.q5))}% FILLED`) : none('NOT IN 2 HOURS'); } },
  { group: 'FAIR VALUE, IMBALANCE', name: 'Displacement', into: [15], read: as(15, 'NOT IN 2 HOURS') },

  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Premium · Discount, Equilibrium', into: [16], read: (c) => { const p = placeIn(c.r15, c.price), d = p < SMC.range.low ? 1 : p > SMC.range.high ? -1 : 0; return Number.isFinite(p) ? some(d, `${d > 0 ? 'DISCOUNT' : d < 0 ? 'PREMIUM' : 'MIDDLE'} ${Math.round(100 * p)}%, EQ ${money((c.r15.lo + c.r15.hi) / 2)}`) : missing('NO RANGE'); } },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'OTE · Fibonacci', into: [17], read: (c) => { const x = as(17)(c); return x.d ? x : c.ote && Number.isFinite(c.ote.back) ? none(`${arrow(c.ote.side)} MOVE ${Math.round(100 * c.ote.back)}% BACK`) : none('NO MOVE'); } },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Supply · Demand, Strength', into: [18], read: nearestOf(['DEM', 'SUP'], { more: (c, z) => ` ${strengthAt(z, c.W.X.M5, c.T)}/3` }) },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Zone Mitigation · Invalidation', into: [10, 11, 12, 13, 14, 18], read: (c) => { const from = c.T - AGE * MS.M5, L = ['M5', 'M15'].flatMap((tf) => knownAt(c.W.zones[tf], c.T, SMC.life[tf])), n = (k) => L.filter((z) => z[k] > from && z[k] <= c.T).length; return n('midAt') + n('badAt') ? some(0, `${n('midAt')} MITIGATED · ${n('badAt')} INVALID IN 2 HOURS`) : none('NONE IN 2 HOURS'); } },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Major S/R · Swing S/R', into: [19], read: (c) => { const L = c.W.level?.(c.T); return L === undefined ? missing('LEVELS NOT KNOWN') : L ? some(L.role === 'SUP' || L.role === 'SSL' ? 1 : -1, `${L.role} ${money(L.price)} ${L.st}`) : none('NO KEY LEVEL'); } },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Role Reversal', into: [19], read: (c) => { const L = c.W.level?.(c.T); return L === undefined ? missing('LEVELS NOT KNOWN') : L && (L.st === 'BROKEN' || L.st === 'RETEST') ? some(L.role === 'SUP' || L.role === 'SSL' ? 1 : -1, `${money(L.price)} ${L.st}`) : none('NONE'); } },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Dynamic Support · Resistance', into: [20], read: (c) => { const R = c.W.lines?.(c.T); if (R === undefined) return missing('LINES NOT KNOWN'); const x = (R?.lines ?? []).filter((l) => l.st !== 'broken'), now = as(20)(c); return now.d ? now : x.length ? some(0, x.map((l) => `${arrow(l.d)} ${l.st.toUpperCase()}`).join(' · ')) : none('NO LINES'); } },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Midnight Open', into: [23], read: (c) => { const b = midnightAt(c.T, c.W.m15At); return b ? some(0, `${money(b.o)}, PRICE ${c.price > b.o ? 'OVER' : 'UNDER'} IT`) : missing('NOT KNOWN'); } },
  { group: 'LOCATION, SUPPLY–DEMAND, S/R', name: 'Standard Deviation Projection', into: [], read: (c) => (Number.isFinite(c.a.t2) ? some(c.a.side, `T2 ${money(c.a.t2)}`) : none('ONLY WITH A SIGNAL')) },
].map(Object.freeze));

/** Every feature's state at the M5 close T, of the same world and answer (smcAt's): [{ group, name, into, d, why, state: SAYS | NONE | MISSING }]. The app does not ask for it: it is what tests/smcFeatures.test.js holds the engine to. */
export function featuresOf(W, T, a) {
  const c = contextOf(W, T, null); c.a = a;
  return FEATURES.map(({ group, name, into, read }) => { const x = read(c); return { group, name, into, d: x.d, why: x.why, state: x.missing ? 'MISSING' : x.r ? 'SAYS' : 'NONE' }; });
}
