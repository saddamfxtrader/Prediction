/*
 * Fair value gaps, order blocks and sweeps a second time (§16, test 7): written anew from the words of mockups/smc-confluence/PLAN.md, slowly and plainly, without a line of src/analyzers/smc*.js.
 * Candles { t, o, h, l, c, v, bv }. Only what is the app's own is given: its breaks (structure.js, by scoreHistory) and the pools a sweep may take.
 */
/** Wilder's average true range of 14 after each candle (NaN before the 14th). */
export function wilder(C) {
  const out = []; let last = NaN;
  C.forEach((b, i) => { const range = i ? Math.max(b.h, C[i - 1].c) - Math.min(b.l, C[i - 1].c) : b.h - b.l; out.range ??= []; out.range.push(range); if (i === 13) last = out.range.reduce((a, x) => a + x, 0) / 14; else if (i > 13) last += (range - last) / 14; out.push(last); });
  return out;
}
const up = (b) => b.c > b.o, down = (b) => b.c < b.o, hi = (l) => Math.max(...l.map((b) => b.h)), lo = (l) => Math.min(...l.map((b) => b.l));
/** The shortest hard move that ends with candle i: { from, to, side }. */
function hard(C, atr, i) {
  const same = up(C[i]) ? up : down(C[i]) ? down : null; if (!same) return null;
  for (const n of [1, 2, 3]) {
    const part = C.slice(i - n + 1, i + 1), before = atr[i - n]; if (i - n < 0 || !part.every(same)) return null; if (!(before > 0)) continue;
    const went = Math.abs(C[i].c - part[0].o), high = hi(part), low = lo(part), left = up(C[i]) ? high - C[i].c : C[i].c - low;
    if (left / (high - low) > 0.3) continue; if (n === 1 ? went / before >= 1.5 && went / (high - low) >= 0.6 : went / before >= 2) return { from: i - n + 1, to: i, side: up(C[i]) ? 1 : -1 };
  }
  return null;
}
/** The gaps between the wicks of a candle's two neighbours: { side, i, lo, hi, known: the candle it is known at }. */
export function gapsAgain(C) {
  const atr = wilder(C), out = [];
  C.forEach((b, i) => { const a = C[i - 1], z = C[i + 1]; if (!a || !z || !(atr[i] > 0) || Math.abs(b.c - b.o) < atr[i]) return; if (z.l - a.h >= atr[i] / 4) out.push({ side: 1, i, lo: a.h, hi: z.l, known: i + 1 }); if (a.l - z.h >= atr[i] / 4) out.push({ side: -1, i, lo: z.h, hi: a.l, known: i + 1 }); });
  return out;
}
/**
 * Valid order blocks: the last candle the other way, at most three before a hard move that left a gap and broke structure before any close went beyond the block; known at the last of the three.
 * breaks: { side, i, extAt } (the move of a break begins at extAt); life: how many ms a block lives.
 */
export function blocksAgain(C, ms, breaks, life) {
  const atr = wilder(C), gaps = gapsAgain(C), out = [], used = new Set();
  for (let i = 0; i < C.length; i++) {
    const m = hard(C, atr, i); if (!m) continue; const other = m.side > 0 ? down : up, j = [1, 2, 3].map((k) => m.from - k).find((k) => k >= 0 && other(C[k])); if (j === undefined || used.has(`${j} ${m.side}`)) continue;
    const gap = gaps.find((g) => g.side === m.side && g.i >= Math.max(1, m.from) && g.i <= m.to + 1); if (!gap) continue; used.add(`${j} ${m.side}`);
    const beyond = (b) => (m.side > 0 ? b.c < C[j].l : b.c > C[j].h), end = C.findIndex((b, k) => k > j && b.t < C[j].t + life && beyond(b)), alive = (k) => (end < 0 || k < end) && C[k].t + ms <= C[j].t + life;
    const broke = breaks.filter((b) => b.side === m.side && b.i >= m.from && b.extAt <= m.from && alive(b.i)).sort((a, b) => a.i - b.i)[0]; if (!broke) continue;
    const known = Math.max(broke.i, gap.known, m.to); if (known < C.length && (end < 0 || end > known)) out.push({ side: m.side, lo: C[j].l, hi: C[j].h, known });
  }
  return out;
}
/** What becomes of one pool: taken by a wick (GRAB), by one or two closes beyond and one back (SWEEP), or broken. → { kind, i } or null. */
export function fateOf(C, atr, pool) {
  let outside = 0;
  for (let i = 1; i < C.length; i++) {
    if (C[i].t < pool.born || !(atr[i - 1] > 0)) continue; if (C[i].t >= pool.born + pool.life && !outside) return null;
    const s = pool.side, reach = s * ((s > 0 ? C[i].h : C[i].l) - pool.price) / atr[i - 1], close = s * (C[i].c - pool.price) / atr[i - 1];
    if (close >= 0.5) return { kind: 'BREAK', i }; if (close > 0) { if (++outside === 3) return { kind: 'BREAK', i }; continue; }
    if (outside) return { kind: 'SWEEP', i }; if (reach >= 0.1) return { kind: 'GRAB', i };
  }
  return null;
}
/** The engine's own zones and sweeps of a world against these: what one of the two has and the other has not. */
export function differences(W) {
  const out = [], set = (l) => [...new Set(l)].sort(), differ = (what, mine, theirs) => { const a = set(mine), b = set(theirs), x = [...a.filter((k) => !b.includes(k)).map((k) => `only again ${k}`), ...b.filter((k) => !a.includes(k)).map((k) => `only engine ${k}`)]; out.push({ what, n: a.length, x }); };
  for (const [tf, C, ms, life] of [['M5', W.m5, 300_000, 86_400_000], ['M15', W.m15, 900_000, 5 * 86_400_000]]) {
    const Z = W.zones[tf], breaks = [...W.breaks[tf].I, ...W.breaks[tf].E].map(({ side, i, extAt }) => ({ side, i, extAt })), key = (z, born) => `${z.side} ${z.lo} ${z.hi} ${born}`;
    differ(`${tf} FVG`, gapsAgain(C).map((g) => key(g, C[g.known].t + ms)), Z.filter((z) => z.kind === 'FVG').map((z) => key(z, z.born)));
    differ(`${tf} OB`, blocksAgain(C, ms, breaks, life).map((b) => key(b, C[b.known].t + ms)), Z.filter((z) => z.kind === 'OB' && !z.tags.includes('RECLAIMED')).map((z) => key(z, z.born)));
  }
  const atr = wilder(W.m5), fates = W.pools.map((p) => [p, fateOf(W.m5, atr, p)]).filter(([, f]) => f), failed = new Set([...W.breaks.M5.I, ...W.breaks.M5.E].filter((b) => b.failAt < Infinity).map((b) => `${-b.side} ${b.failAt}`)); // (a break that failed is a sweep of its swing too)
  const own = W.sweeps.filter((w) => !failed.has(`${w.side} ${w.t}`)), taken = (k) => fates.filter(([, f]) => (k === 'BREAK') === (f.kind === 'BREAK')), at = (i) => W.m5[i].t + 300_000;
  differ('sweeps', taken('').filter(([p, f]) => !failed.has(`${-p.side} ${at(f.i)}`)).map(([p, f]) => `${-p.side} ${at(f.i)}`), own.map((w) => `${w.side} ${w.t}`));
  differ('breaks of a pool', taken('BREAK').map(([p, f]) => `${p.side} ${p.price} ${f.i}`), W.broken.map((b) => `${b.side} ${b.price} ${b.i}`));
  return out;
}
