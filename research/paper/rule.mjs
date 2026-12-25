/*
 * One way of betting with the trend, written down before the four weeks it is tried on (README.md). Pure: candles in, bets out. No money, no order.
 *
 * At each M5 close, from finished candles only:
 *   start   the trend card says one side (src/analyzers/trendBias.js) and M5's Micro, Middle and Main all go that way
 *   go on   a bet on that side for every next M5 candle, while M5's Micro still goes that way
 *   stop    Micro no longer does: no bet until the start comes again
 * Stake: 1; after a loss 2; after that one 1 again, won or lost; a new start begins at 1. A win pays the stake again (1 → 2 back), no fee.
 */
import { trendHistory } from '../../src/analyzers/trend.js';
import { trendBias } from '../../src/analyzers/trendBias.js';

export const MS = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000 });

/** The side to bet on for each candle opening at T: Map T → { side, first }, from M5 and M15 candles (oldest first, with enough before the time asked for). */
export function sides(M5, M15) {
  const m15 = new Map((trendHistory(M15, 'M15')?.rows ?? []).map((r) => [r.t, r])), out = new Map();
  let d = 0;
  for (const r of trendHistory(M5, 'M5')?.rows ?? []) {
    const T = r.t + MS.M5, card = trendBias({ M5: r, M15: m15.get(Math.floor(T / MS.M15) * MS.M15 - MS.M15) }).side;
    let first = false;
    if (d && r.micro.side !== d) d = 0;
    if (!d && card && r.micro.side === card && r.middle.side === card && r.main.side === card) { d = card; first = true; }
    if (d) out.set(T, { side: d, first });
  }
  return out;
}

/** +1 the price rose from the bet's first moment to its last, −1 it fell, 0 neither; late: whole minutes after the M5 close (null: a minute is missing). */
export function moved(m1, T, late = 0) {
  const a = m1.get(T + late * MS.M1), b = m1.get(T + late * MS.M1 + MS.M5 - MS.M1);
  return a && b ? Math.sign(b.c - a.o) : null;
}

/**
 * The bets on candles opening in [from, to): { bets: [{ T, side, first, move, late }], missing }. move and late: how the price went, at once
 * and a minute late. A bet without a move either way is given back (move 0).
 */
export function bets({ M1, M5, M15 }, { from, to }) {
  const m1 = new Map(M1.map((b) => [b.t, b])), out = [];
  let missing = 0;
  for (const [T, { side, first }] of sides(M5, M15)) {
    if (T < from || T >= to) continue;
    const move = moved(m1, T), late = moved(m1, T, 1);
    if (move === null || late === null) { missing++; continue; }
    out.push({ T, side, first, move, late });
  }
  return { bets: out, missing };
}

/**
 * How often a side won: way +1 the rule's side, −1 the other; key 'move' or 'late'. low, high: its 95 % limits, the bets of one day (UTC)
 * taken as one lump, as they are not independent of each other.
 */
export function won(list, way, key) {
  const days = new Map();
  let n = 0, w = 0;
  for (const b of list) {
    if (!b[key]) continue;
    const win = b[key] === b.side * way ? 1 : 0, d = Math.floor(b.T / 864e5), z = days.get(d) ?? [0, 0];
    n++;
    w += win;
    z[0]++;
    z[1] += win;
    days.set(d, z);
  }
  const p = w / n, k = days.size, t = 1.96 + 2.5 / Math.max(1, k - 1); // Student's t, close enough from 10 days on
  const se = Math.sqrt([...days.values()].reduce((s, [m, x]) => s + (x - p * m) ** 2, 0) * (k / (k - 1))) / n;
  return { n, won: w, p, low: p - t * se, high: p + t * se, days: k };
}

/** The money of one side with the rule's stakes: { cash, staked, worstDay, row (most losses one after the other) }. */
export function money(list, way, key) {
  const days = new Map();
  let cash = 0, staked = 0, stake = 1, row = 0, lost = 0;
  for (const b of list) {
    if (b.first) stake = 1;
    if (!b[key]) continue;
    const g = b[key] === b.side * way ? stake : -stake, d = Math.floor(b.T / 864e5);
    cash += g;
    staked += stake;
    days.set(d, (days.get(d) ?? 0) + g);
    if (g > 0) { stake = 1; lost = 0; } else { stake = stake === 1 ? 2 : 1; row = Math.max(row, ++lost); }
  }
  return { cash, staked, worstDay: Math.min(0, ...days.values()), row };
}

/** What the four weeks say, by the conditions written before them. rule: won(list, +1, 'move'); other: won(list, −1, 'late'). */
export function verdict(rule, other) {
  return {
    rule: rule.high < 0.5 ? 'LOSES' : rule.p >= 0.5 ? 'NOT REPEATED' : 'NOT CLEAR',
    other: other.low > 0.5 ? 'WINS' : other.p <= 0.5 ? 'NOT REPEATED' : 'NOT CLEAR',
  };
}
