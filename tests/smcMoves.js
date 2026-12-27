/*
 * Candles for the tests of SMC Confluence (tests/smc*.test.js): a made-up market (market), and three perfect sequences drawn by hand, minute by minute: a REVERSAL and a CONTINUATION by each of its two ways. Prices in cents, so that turned upside down they are exact.
 * days: the ten days before, a way of straight lines with small waves on it; tail: the last hours, straight lines only, [minutes from the first candle, price, the takers' share].
 */
import { MS } from '../src/analyzers/smcContext.js';
import { world, runFrom, runTo } from '../src/analyzers/smcConfluence.js';
import { enginesOf } from '../src/data/smcFeed.js';
import { groupCandles } from '../src/analyzers/levels.js';

/** Whole groups of candles with their volumes (levels.js groupCandles has none of the takers' share). */
export function group(src, ms, to) {
  const n = to / ms, out = []; for (let i = 0; i + n <= src.length;) {
    const t = src[i].t; if (t % to) { i++; continue; } const b = { ...src[i] }; for (let k = 1; k < n; k++) { const x = src[i + k]; if (x.h > b.h) b.h = x.h; if (x.l < b.l) b.l = x.l; b.v += x.v; b.bv += x.bv; } b.c = src[i + n - 1].c; out.push(b); i += n; }
  return out;
}
/** The engine's world of these lists, with the app's own engines beside it. more: histories, or engines left out. */
export const worldOf = (lists, more = {}) => world({ ...lists, ...enginesOf(lists), ...more });
/** The order of events over the M5 closes a … b, every judgement worked out in full. */
export const simulate = (W, a, b) => runTo(W, runFrom(W, a), b, { brief: false });

export const START = Date.UTC(2026, 2, 2), MIRROR = 20_000_000;
const line = (pts, m) => { let k = 0; while (k < pts.length - 2 && pts[k + 1][0] <= m) k++; const [a, p] = pts[k], [b, q] = pts[k + 1]; return p + ((q - p) * (m - a)) / (b - a); };
/** Whole price ticks, whole volumes. */
export function build({ days, tail, waves = [[97, 90], [23, 45], [7, 14]], wick = 14 }) {
  const t0 = tail[0][0], end = tail.at(-1)[0], m1 = []; let last = Math.round(days[0][1] * 100);
  for (let m = 0; m < end; m++) {
    const calm = Math.min(1, Math.max(0, (t0 - m - 1) / 60)); // (the waves die out in the hour before the tail)
    const p = m + 1 <= t0 ? line(days, m + 1) + calm * waves.reduce((s, [n, a]) => s + a * Math.sin((2 * Math.PI * (m + 1)) / n), 0) : line(tail, m + 1) + (m % 2 ? 6 : -6), k = tail.findIndex((x) => x[0] > m), share = m >= t0 ? tail[k][2] ?? 0.5 : 0.5;
    const o = last, c = Math.round(p * 100), w = m >= t0 && tail[k][3] !== undefined ? tail[k][3] : wick, h = Math.max(o, c) + w * 100, l = Math.min(o, c) - w * 100; m1.push({ t: START + m * MS.M1, o, h, l, c, v: 1000, bv: Math.round(1000 * share) }); last = c;
  }
  const m5 = group(m1, MS.M1, MS.M5), m15 = group(m5, MS.M5, MS.M15); return { m1, m5, m15, days: null, eth: null, news: null };
}
export const daily = (S) => ({ ...S, days: groupCandles(S.m15, MS.M15, MS.D1) });
/** The same market upside down: what buyers took, sellers take. */
export const mirrored = (S) => { const f = (l) => l && l.map((b) => ({ t: b.t, o: MIRROR - b.o, h: MIRROR - b.l, l: MIRROR - b.h, c: MIRROR - b.c, ...(b.v === undefined ? {} : { v: b.v, bv: b.v - b.bv }) })); return { ...S, m1: f(S.m1), m5: f(S.m5), m15: f(S.m15), days: f(S.days), eth: f(S.eth) }; };

const D = 1440, Z = 10 * D + 9 * 60; // the tail begins on Thursday 12 March 2026, 09:00 UTC; New York is on summer time already
/** The big way up is whole (H4), M15 has fallen from its high; the last low is swept, M5 turns hard, price comes back to the block it left, M1 turns there. */
export const REVERSAL = () => build({
  days: [[0, 96000], [1.0 * D, 97400], [1.4 * D, 96700], [2.4 * D, 98100], [2.8 * D, 97300], [3.8 * D, 98700], [4.3 * D, 97900], [5.3 * D, 99300], [5.8 * D, 98500], [7.2 * D, 100100], [7.8 * D, 98700], [8.35 * D, 99700], [8.47 * D, 99480], [9.2 * D, 101200], [9.55 * D, 100200], [9.7 * D, 100500], [Z - 240, 99230], [Z - 120, 99680], [Z, 99310]],
  tail: [[Z, 99310], [Z + 40, 99230], [Z + 70, 99390], [Z + 95, 99330], [Z + 100, 99130, .5, 5], [Z + 102, 99050, .5, 5], [Z + 105, 99270, .55, 5], [Z + 110, 99330, .55], [Z + 120, 99620, .6, 4], [Z + 125, 99650, .55], [Z + 140, 99480, .5], [Z + 146, 99400, .5], [Z + 149, 99430, .5], [Z + 154, 99315, .5], [Z + 157, 99345, .6], [Z + 161, 99290, .6], [Z + 166, 99400, .64], [Z + 180, 99470, .62]],
});
/** Way A: M15 and M5 both up; a small low is swept in the pullback, M5 breaks up again hard, price comes back, M1 turns. */
export const WAY_A = () => build({
  days: [[0, 96000], [1.0 * D, 97400], [1.4 * D, 96700], [2.4 * D, 98100], [2.8 * D, 97300], [3.8 * D, 98700], [4.3 * D, 97900], [5.3 * D, 99300], [5.8 * D, 98500], [7.2 * D, 100100], [7.8 * D, 99200], [9.0 * D, 101200], [9.4 * D, 100300], [Z - 420, 102300], [Z - 240, 101050], [Z - 170, 101330], [Z - 90, 100900], [Z, 101600]],
  tail: [[Z, 101600], [Z + 30, 101330], [Z + 50, 101440], [Z + 75, 101340], [Z + 95, 101400], [Z + 100, 101330, .5, 5], [Z + 102, 101210, .5, 5], [Z + 105, 101370, .55, 5], [Z + 110, 101400, .55], [Z + 120, 101800, .6, 4], [Z + 125, 101840, .55], [Z + 140, 101600, .5], [Z + 146, 101480, .5], [Z + 149, 101510, .5], [Z + 154, 101385, .5], [Z + 157, 101415, .6], [Z + 161, 101360, .6], [Z + 166, 101470, .64], [Z + 180, 101540, .62]],
});
/** Way B: nothing is swept before the break; the first small pullback after it (the inducement) is taken on the way back to the block, M1 turns there. */
export const WAY_B = () => build({
  days: [[0, 96000], [1.0 * D, 97400], [1.4 * D, 96700], [2.4 * D, 98100], [2.8 * D, 97300], [3.8 * D, 98700], [4.3 * D, 97900], [5.3 * D, 99300], [5.8 * D, 98500], [7.2 * D, 100100], [7.8 * D, 99200], [9.0 * D, 101200], [9.4 * D, 100300], [Z - 420, 102300], [Z - 240, 101050], [Z - 170, 101330], [Z - 90, 100900], [Z, 101600]],
  tail: [[Z, 101600], [Z + 30, 101540], [Z + 60, 101640], [Z + 85, 101580], [Z + 105, 101650], [Z + 110, 101630], [Z + 120, 102000, .6, 4], [Z + 125, 102040, .55], [Z + 137, 101900, .5], [Z + 153, 101990, .5], [Z + 163, 101870, .5], [Z + 166, 101900, .5], [Z + 177, 101755, .5], [Z + 180, 101785, .5], [Z + 190, 101650, .5], [Z + 193, 101680, .6], [Z + 197, 101625, .6], [Z + 202, 101735, .64], [Z + 215, 101790, .62]],
});

/**
 * A made-up market of whole cents: M1 candles from START on, calm and wild hours in turn, now and then a hard move and a way back. The same for the same seed. days: how long.
 * ETH goes nearly the same way.
 */
export function market(seed, days = 16) {
  let a = seed * 7919 + 1; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }, m1 = [], e1 = []; let p = 10_000_000, e = 300_000, wild = 1, drift = 0, push = 0;
  for (let m = 0; m < days * 1440; m++) {
    if (m % 60 === 0) wild = 0.5 + 1.5 * rnd(); if (m % 240 === 0) drift = (rnd() - 0.5) * 900; if (rnd() < 0.004) push = (rnd() < 0.5 ? -1 : 1) * (4 + 5 * rnd()); else push = Math.abs(push) < 0.6 ? 0 : push * (rnd() < 0.12 ? -0.45 : 0.72);
    const go = Math.round((rnd() + rnd() - 1) * 5200 * wild + drift + push * 2600), o = p, c = (p += go), h = Math.max(o, c) + Math.round(rnd() * 2600 * wild), l = Math.min(o, c) - Math.round(rnd() * 2600 * wild), v = 50 + Math.round(400 * rnd() * wild), share = Math.min(0.9, Math.max(0.1, 0.5 + go / 30_000 + (rnd() - 0.5) * 0.3));
    m1.push({ t: START + m * MS.M1, o, h, l, c, v: v * 100, bv: Math.round(v * share) * 100 });
    const g = Math.round(go * 0.03 + (rnd() - 0.5) * 130), x = e; e += g; e1.push({ t: START + m * MS.M1, o: x, h: Math.max(x, e) + Math.round(rnd() * 70), l: Math.min(x, e) - Math.round(rnd() * 70), c: e, v: 100, bv: 50 });
  }
  const m5 = group(m1, MS.M1, MS.M5), m15 = group(m5, MS.M5, MS.M15); return { m1, m5, m15, days: groupCandles(m15, MS.M15, MS.D1), eth: group(e1, MS.M1, MS.M5) };
}
/** The finished candles of these lists at T, the newest `keep` of each. */
export function windowOf(lists, T, keep = 999) { const cut = (l, ms) => { const b = Math.floor((T - l[0].t) / ms); return l.slice(Math.max(0, b - keep), b); }; return { m1: cut(lists.m1, MS.M1), m5: cut(lists.m5, MS.M5), m15: cut(lists.m15, MS.M15), eth: cut(lists.eth, MS.M5), days: cut(lists.days, MS.D1) }; }
