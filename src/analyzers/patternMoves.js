import { grade, ramp } from './patternShapes.js';

/*
 * The Pattern Engine, part 2 of 3: what price does at a place many look at, in the same common form as the classic patterns (./patternShapes.js). Written for one side, s = +1; the other is its mirror.
 *
 *  SQZ   Compression. The last MOVES.squeeze.n candles together are at most `box` ATR high (the ATR before them) and each on average at most `calm` of it: orders pile up on both sides of a small box. No side until price
 *        leaves it; then it is a breakout (BRK) of that box.
 *  BRK   Breakout. A ceiling: the highest high of the last MOVES.level.n candles, touched by `touches` swing highs or more, none of them passed by a close. A close `far` ATR beyond it, or the second close beyond it in a row
 *        (the app's own way to call a break): those who sold there must buy back.
 *  FAKE  Failed breakout. A close beyond such a level and then, within MOVES.fake.within candles, a close back at least `back` ATR inside: those who bought the break are caught, so it points the other way.
 *  SWP   Liquidity sweep. One candle whose wick takes the lowest low of the last MOVES.sweep.n candles (at least `old` candles old: the stops under it) and that closes back over it, in the upper half of its height: ready at its
 *        close, confirmed when a later candle closes over its high.
 *
 * Every measure is in the timeframe's own ATR. Read one finished candle after the other: what a close has made is never changed by a later one but in its own life (./patternScore.js).
 */
export const MOVES = Object.freeze({
  squeeze: Object.freeze({ n: 8, box: 1.7, calm: 0.65, wait: 16 }), level: Object.freeze({ n: 24, touches: 2, near: 0.35, apart: 3, far: 0.25 }),
  fake: Object.freeze({ within: 4, back: 0.1 }), sweep: Object.freeze({ n: 20, old: 4, least: 0.1, most: 1.5 }), base: 8,
});
const hi = (b, s) => (s > 0 ? b.h : -b.l), lo = (b, s) => (s > 0 ? b.l : -b.h);

/** The swing highs (s +1) or lows (−1), of two candles on each side: a list of indices. */
export function pivots(bars, s) {
  const out = [];
  for (let j = 2; j < bars.length - 2; j++) { const v = hi(bars[j], s); if (v > hi(bars[j - 1], s) && v > hi(bars[j - 2], s) && v >= hi(bars[j + 1], s) && v >= hi(bars[j + 2], s)) out.push(j); }
  return out;
}

/** Every one of these four born from candle `from` on, in the common form, oldest first. atr: the ATR at each candle. */
export function moveShapes(bars, atr, from = 0) {
  const { squeeze: Q, level: L, fake: F, sweep: W } = MOVES, out = [], peaks = { 1: pivots(bars, 1), [-1]: pivots(bars, -1) }, start = Math.max(L.n, W.n, 14) + 1, give = (P) => { if (P.born >= from) out.push(P); return P; };
  const watch = { 1: null, [-1]: null }; let box = null;
  for (let i = start; i < bars.length; i++) {
    const a = atr[i - 1]; if (!(a > 0)) continue; const b = bars[i];
    // a small box, and the way price leaves it
    if (box) {
      const s = b.c > box.top ? 1 : b.c < box.foot ? -1 : 0; box.run = s && Math.sign(box.run) === s ? box.run + s : s;
      if (s && (Math.abs(b.c - (s > 0 ? box.top : box.foot)) > L.far * box.a || Math.abs(box.run) > 1)) {
        const { top, foot, P } = box; P.cut = { i, fail: false }; const [trig, end] = s > 0 ? [top, foot] : [foot, top];
        give({ code: 'BRK', name: 'SQUEEZE BREAK', kind: 'brk', dir: s, i0: P.i0, i1: i, born: i, ci: i, cut: null, trig: () => trig, out: () => end, goal: null, q: grade([0.5, ramp(Math.abs(b.c - trig) / box.a, 0.1, 0.8)], [0.5, ramp(-(top - foot) / box.a, -Q.box, -0.9)]) }); box = null;
      } else if (i - box.P.born >= Q.wait) { box.P.cut = { i, fail: false }; box = null; }
    }
    if (!box) {
      const w = bars.slice(i - Q.n + 1, i + 1), a0 = atr[i - Q.n], top = Math.max(...w.map((x) => x.h)), foot = Math.min(...w.map((x) => x.l)), mean = w.reduce((q, x) => q + x.h - x.l, 0) / Q.n;
      if (a0 > 0 && top - foot <= Q.box * a0 && mean <= Q.calm * a0) box = { top, foot, a: a0, run: 0, P: give({ code: 'SQZ', name: 'SQUEEZE', kind: 'brk', dir: 0, i0: i - Q.n + 1, i1: i, born: i, ci: null, cut: null, edges: () => [top, foot], goal: null, q: grade([1, ramp(-(top - foot) / a0, -Q.box, -0.9)]) }) };
    }
    for (const s of [1, -1]) {
      // a level that gives way, or does not
      let w = watch[s]; const c = s * b.c;
      if (!w) {
        let v = -Infinity; for (let j = i - L.n; j < i; j++) v = Math.max(v, hi(bars[j], s));
        if (c > v) {
          const marks = peaks[s].filter((j) => j >= i - L.n && j <= i - 3 && hi(bars[j], s) >= v - L.near * a), touches = marks.filter((j, k) => !k || j - marks[k - 1] >= L.apart);
          if (touches.length >= L.touches) { let base = Infinity, floor = Infinity; for (let j = i - L.n; j <= i; j++) { floor = Math.min(floor, lo(bars[j], s)); if (j > i - MOVES.base) base = Math.min(base, lo(bars[j], s)); } w = watch[s] = { v, a, i, n: 0, i0: touches[0], touches: touches.length, base: Math.max(base, v - 3 * a), tall: v - floor, far: -Infinity, P: null }; }
        }
      }
      if (w) {
        w.far = Math.max(w.far, hi(b, s)); w.n = c > w.v ? w.n + 1 : 0; const { v, far, base, tall } = w;
        if (!w.P && c > v && (c > v + L.far * w.a || w.n > 1)) w.P = give({ code: 'BRK', name: s > 0 ? 'BREAKOUT UP' : 'BREAKOUT DOWN', kind: 'brk', dir: s, i0: w.i0, i1: i, born: i, ci: i, cut: null, trig: () => s * v, out: () => s * base, goal: s * (v + tall), q: grade([0.5, ramp(w.touches, 1, 4)], [0.5, ramp((c - v) / w.a, 0.1, 1)]) });
        if (c < v - F.back * w.a) {
          if (w.P) w.P.gone = i;
          give({ code: 'FAKE', name: s > 0 ? 'FAILED BREAKOUT' : 'FAILED BREAKDOWN', kind: 'rev', dir: -s, i0: w.i, i1: i, born: i, ci: i, cut: null, trig: () => s * v, out: () => s * far, goal: null, q: grade([0.5, ramp((v - c) / w.a, F.back, 0.8)], [0.5, ramp(w.touches, 1, 4)]) }); watch[s] = null;
        } else if (i - w.i >= F.within - 1) watch[s] = null;
      }
      // a wick that takes the lows' stops and comes back (side s: up)
      let low = Infinity, at = -1; for (let j = i - W.n; j < i; j++) if (lo(bars[j], s) < low) { low = lo(bars[j], s); at = j; }
      const under = low - lo(b, s), height = b.h - b.l;
      if (at <= i - W.old && under >= W.least * a && under <= W.most * a && c > low && c - lo(b, s) >= 0.5 * height) { const top = hi(b, s), end = lo(b, s); give({ code: 'SWP', name: s > 0 ? 'SWEEP OF LOWS' : 'SWEEP OF HIGHS', kind: 'rev', dir: s, i0: i, i1: i, born: i, ci: undefined, cut: null, trig: () => s * top, out: () => s * end, goal: null, q: grade([0.5, ramp(under / a, W.least, 0.6)], [0.5, ramp((c - end) / height, 0.5, 0.9)]) }); }
    }
  }
  return out;
}
