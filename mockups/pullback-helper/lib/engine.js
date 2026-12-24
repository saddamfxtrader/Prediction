/*
 * The plan's RSI rules written a second time, on their own, from README's words: every close worked out anew from the first candle of its best price, slowly and
 * plainly, so that src/analyzers/rsi.js (which goes on step by step) can be checked against it, row by row (tests/rsi.test.js). The two directions and the
 * limits are those of the research's engine (mockups/rsi-pullback/lib/engine.js), written on its own too.
 *   yardstick  'larger' (the plan's: the ATR now or the one at the best price, whichever is larger) or 'now' (as it was before the plan)
 */
import { directions, LIMITS, POINTS } from '../../rsi-pullback/lib/engine.js';
import { atrSeries } from '../../../src/analyzers/range.js';
import { rsiSeries } from '../../../src/analyzers/rsi.js';

export const PLAN = Object.freeze({ half: 4, stays: 3 });
const reached = (v, list) => list.filter((x) => v >= x).length;

/** → one row per M5 candle: { t, state, dir, reason, score, depth, candle, side, E, held, x (the best price's candle) }, the states named as in src/analyzers/rsi.js. */
export function planRows(m5, m15, { yardstick = 'larger', D = directions(m5, m15) } = {}) {
  const atr = atrSeries(m5, 14), closes = m5.map((b) => b.c), r7 = rsiSeries(closes, 7).values, r14 = rsiSeries(closes, 14).values, rows = [];
  const best = (d, j) => (d > 0 ? m5[j].h : -m5[j].l), worst = (d, j) => (d > 0 ? m5[j].l : -m5[j].h), up = (d, v) => (d > 0 ? v : 100 - v);
  const common = (i) => (D.side[i] && D.side[i] === D.E[i] ? D.side[i] : 0);
  let at = null; // the best price now: { d, x: its candle, entered: the depth of the direction's last entry (0: none), own: that entry was from this very price, open }
  for (let i = 0; i < m5.length; i++) {
    const row = { t: m5[i].t, state: null, dir: 0, reason: null, score: null, depth: 0, candle: false, side: D.side[i], E: D.E[i], held: 0, x: null }; rows.push(row);
    if (i < 160 || !(atr[i] > 0)) { at = null; continue; }
    const say = (state, dir, reason = null) => Object.assign(row, { state, dir, reason }), plain = () => say(common(i) ? 'waiting' : 'none', common(i)), anew = () => { at = common(i) ? { d: common(i), x: i, entered: 0, own: false, open: false } : null; };
    if (!at) { plain(); anew(); continue; }
    const { d, x } = at, since = Array.from({ length: i - x }, (_, k) => x + 1 + k), low = Math.min(...since.map((j) => worst(d, j)));
    if (D.E[i] !== d || D.side[i] === -d) { if (at.open) say('cancelled', d, D.E[i] !== d ? 'structure' : 'trend'); else plain(); anew(); continue; }
    row.x = x; row.depth = (best(d, x) - low) / (yardstick === 'now' ? atr[i] : Math.max(atr[i], atr[x]));
    if (row.depth > LIMITS.deep || i - x > LIMITS.long) { if (at.open) say('cancelled', d, row.depth > LIMITS.deep ? 'deep' : 'long'); else plain(); at = null; continue; }
    // the points
    const day = Array.from({ length: Math.min(LIMITS.usual, i) }, (_, k) => atr[i - 1 - k]).map((v) => (Number.isFinite(v) ? v : 0)), usual = day.reduce((a, b) => a + b, 0) / day.length;
    let foot = Infinity; for (let j = Math.max(0, x - LIMITS.legCandles); j <= x; j++) foot = Math.min(foot, worst(d, j));
    let older = false; for (let j = Math.max(0, x - LIMITS.extreme + 1); j < x; j++) older ||= best(d, j) > best(d, x);
    const cooled = Math.min(...since.map((j) => up(d, r7[j])));
    row.score = POINTS.impulse * reached(atr[i] / usual, LIMITS.impulse) + POINTS.m15 * reached(up(d, D.h14[i]), LIMITS.m15) + POINTS.kept * reached(up(d, r14[i]), LIMITS.kept)
      + POINTS.reset * LIMITS.reset.filter((v) => cooled <= v).length + (best(d, x) - low > LIMITS.back * Math.max(1e-9, best(d, x) - foot) ? POINTS.back : 0) + (older ? POINTS.room : 0);
    // the gates
    const o = d * m5[i].o, c = d * m5[i].c, dip = row.depth >= LIMITS.depth, gates = dip && c > o && c <= best(d, x) && (c - o) / atr[i] >= LIMITS.body; row.candle = gates;
    if (dip) at.open = !at.own;
    if (!at.own && gates && common(i) === d && row.score >= LIMITS.score) { at = { ...at, own: true, open: false, entered: row.depth }; say('entry', d); }
    else if (!at.own && gates && common(i) === d && row.score >= PLAN.half) say('setup', d);
    else if (at.own || (at.entered && !dip)) { say(up(d, r7[i]) < 50 ? 'weak' : 'running', d); row.depth = at.entered; }
    else say(dip ? 'pullback' : 'waiting', d);
    // a setup up to three closes ago from this very best price (the row of its own candle is still about the one before it), the side agreed at every close since, and no candle since went under the dip's end of that close
    if (row.state === 'pullback') for (let k = 1; k <= PLAN.stays && !row.held; k++) {
      const s = i - k; if (rows[s].x !== x) break; if (rows[s].state !== 'setup') continue;
      const then = Math.min(...since.filter((j) => j <= s).map((j) => worst(d, j))), after = since.filter((j) => j > s);
      if (after.every((j) => common(j) === d && worst(d, j) >= then)) row.held = k; else break;
    }
    if (best(d, i) > best(d, x)) at = { d, x: i, entered: at.entered, own: false, open: false };
  }
  return rows;
}
