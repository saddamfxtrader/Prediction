/*
 * A first sketch of the engine for the mockups (the app's own comes in step 2). Pure.
 * bars: [{ t, h, l, c, v, bv }] from the H4 candle's open on, the oldest first: finished M1 candles, and the 1-second bars of what is still open. now: ms.
 *  - Each of the eight running candles: who took more of its volume, and how unusual that is for this timeframe at this age (data/usual.json, first half of 2025): `z`.
 *  - A layer: what a candle holds that the next smaller one does not. The layers have no trade in common, so eight of them agreeing are eight witnesses, not one heard eight times. `S`: their surprises together.
 *  - The eight prices of a candle: as src/analyzers/footprint.js.
 */
import { ROWS, FOOT, spreadOver } from '../../../src/analyzers/footprint.js';
export const TFS = [['M1', 60], ['M3', 180], ['M5', 300], ['M15', 900], ['M30', 1800], ['H1', 3600], ['H2', 7200], ['H4', 14400]].map(([id, s]) => ({ id, ms: 1000 * s }));
const clip = (x) => Math.max(-2.5, Math.min(2.5, x)), sum = (a) => a.reduce((p, q) => p + q, 0);
function ladder(bars, lo, hi) { const buy = Array(ROWS).fill(0), sell = Array(ROWS).fill(0); for (const b of bars) spreadOver(b, lo, (hi - lo) / ROWS, buy, sell); return { lo, hi, buy, sell }; }
export function mtf(bars, now, usual) {
  const c = bars.at(-1).c, cells = []; let v0 = 0, b0 = 0, from = Infinity;
  TFS.forEach(({ id, ms }, k) => {
    const T = Math.floor(now / ms) * ms, own = bars.filter((b) => b.t >= T), v = sum(own.map((b) => b.v)), bv = sum(own.map((b) => b.bv)), hi = Math.max(...own.map((b) => b.h)), lo = Math.min(...own.map((b) => b.l)), age = (now - T) / ms, j = usual.age.filter((a) => age >= a).length;
    const lead = v > 0 ? (2 * bv - v) / v : 0, lv = v - v0, layer = T < from && lv > 1e-9 ? (2 * (bv - b0) - lv) / lv : null, at = hi > lo ? (c - lo) / (hi - lo) : 0.5, L = hi > lo ? ladder(own, lo, hi) : null;
    const end = (i, d) => (L ? (d * (L.buy[i] - L.sell[i])) / v : 0), top = [5, 6, 7].reduce((s, i) => s + end(i, 1), 0), low = [0, 1, 2].reduce((s, i) => s + end(i, -1), 0), above = top >= FOOT.stuck && at <= FOOT.back, below = low >= FOOT.stuck && at >= 1 - FOOT.back;
    cells.push({ id, T, age, v, bv, share: Math.round(50 + 50 * Math.abs(lead)), dir: Math.sign(lead), z: lead / usual.candle[k][j], same: T === from, layer, lz: layer === null ? null : layer / usual.layer[k][j], at, stuck: above === below ? 0 : above ? 1 : -1, buy: L?.buy, sell: L?.sell, lo, hi });
    v0 = v; b0 = bv; from = T;
  });
  const own = cells.filter((x) => x.lz !== null), S = sum(own.map((x) => clip(x.lz))) / Math.sqrt(own.length), part = (a) => { const p = a.filter((x) => x.lz !== null); return p.length ? sum(p.map((x) => x.lz)) / Math.sqrt(p.length) : 0; }, small = part(cells.slice(0, 3)), big = part(cells.slice(4));
  const split = small * big < 0 && Math.abs(small) >= 1 && Math.abs(big) >= 1, level = Math.abs(S) >= 2 ? 3 : Math.abs(S) >= 1.5 ? 2 : Math.abs(S) >= 1 ? 1 : 0, fresh = own.length <= 2; // (with one or two layers only 57 to 62 of 100, with three and more 64 to 66: data/research.json)
  // the eight prices of the last hour's range, every trade as heavy as the number of running candles that hold it
  const H = cells[5], near = cells[4].age < 0.5 && H.age > 0.5 ? cells[5] : cells[4], span = near.hi > near.lo ? near : H, whole = Array(ROWS).fill(0), bought = Array(ROWS).fill(0);
  for (const x of cells) if (x.v > 0) { const L = ladder(bars.filter((b) => b.t >= x.T), span.lo, span.hi); for (let i = 0; i < ROWS; i++) { whole[i] += (L.buy[i] + L.sell[i]) / x.v; bought[i] += L.buy[i] / x.v; } }
  const mean = sum(own.map((x) => 0.5 + x.layer / 2)) / own.length;
  return { now, c, cells, S, level: split || fresh ? 0 : level, dir: Math.sign(S), split, fresh, facts: own.length, small, big, pct: Math.round(100 * mean), with: own.filter((x) => Math.sign(x.lz) === Math.sign(S)).length, price: { lo: span.lo, hi: span.hi, c, buy: bought, all: whole } };
}
