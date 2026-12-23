/* The volume engine FLOW as it was before this work (src/analyzers/volume.js of commit fc36a30), kept for the tools that measured it: tools/old-flow.mjs, tools/baseline.mjs. */
import { atrSeries } from '../../../src/analyzers/range.js';
import { RSI_PIVOT, RSI_DIV, RSI_FRESH } from '../../../src/analyzers/rsi.js';

/*
 * The volume engine ("FLOW"): who is aggressive on M5 (taker buyers or sellers) and how much,
 * how busy the market is against what is normal for this hour, and whether the push behind a move
 * is running out (climax, absorption, fading volume, divergence) or a pullback is light or heavy.
 * A description of the order flow, not a forecast: nothing here is a probability (see README,
 * "Volume Intelligence": tested on 18 months of BTCUSDT, six of them a hold-out).
 *
 * Only Binance BTCUSDT Spot: futures and other exchanges are not seen (the picture says SPOT).
 * Taker buy volume (bv) is the volume of trades whose buyer took the offer; the rest (v − bv) was
 * taken by sellers. Normalized delta = (2·bv − v) / v, from −1 (all sellers) to +1 (all buyers).
 *
 * Participation is relative to the hour of the day (UTC), because on weekdays BTC trades about 3.4
 * times as much at the busiest hour (median) as at the quietest: the expected volume of a candle is the median M15
 * volume of its hour over the last FLOW_PROFILE M15 candles (7 days), times the level of the last
 * 24 hours (the median of each M15's volume over its hour's median), scaled to the candle's length.
 * RVOL = volume ÷ that. Of four baselines tried this one missed the least (README), and it needs
 * no other data than the M15 candles the page already has. A candle's baseline uses only M15
 * candles finished before it, so a finished candle's RVOL never changes (no repainting).
 *
 * M5 is the decision timeframe, built from the finished official M1 candles (five M1 candles add
 * up to the official M5 candle exactly: open, high, low, close, volumes and trade count), so a
 * confirmed reading only ever comes from official candles.
 *
 * The M5 states (flowState), the newest first wins:
 *   CLIMAX     a candle of extreme volume (RVOL ≥ climax) making a new extreme at the end of a long
 *              move (≥ move × ATR within moveBars candles): BUYING CLIMAX at a top, SELLING CLIMAX
 *              at a bottom. Developing on its close, pending one candle later, confirmed two
 *              candles later if no close went beyond its extreme meanwhile (the move did not go on),
 *              fading from four candles after, gone after FLOW_FRESH; invalidated by a close beyond.
 *   ABSORBED   heavy one-sided taker volume (RVOL ≥ absorb, |delta| ≥ absorbDelta) that hardly moved
 *              the price (range ≤ absorbRange × ATR, close not on the aggressors' side), at the end
 *              of a move their way: BUYERS ABSORBED / SELLERS ABSORBED. Same life as a climax.
 *   RESUMES    after a pullback, a candle closing the trend's way with volume (RVOL ≥ 1) and the
 *              trend's side aggressive: developing, confirmed when the next candle goes on.
 *   PULLBACK   a counter-move of 25–75 % of an impulse (≥ impulse × ATR) within the last 24 candles:
 *              LIGHT when its volume is ≤ light × the impulse's and the counter side is not
 *              aggressive, HEAVY when its volume is ≥ the impulse's and the counter side is.
 *   HEAVY      the last three candles moved ≥ 1 ATR one way on high volume with that side aggressive.
 *   FADES      a move (≥ fadeMove × ATR over six candles) whose volume of the last three candles fell
 *              to ≤ fade × that of the three before.
 *   THIN       three candles in a row under thin RVOL.
 *   MIXED      none of these.
 * Divergence (flowDivergence), on the same swings as the RSI engine (fractals of RSI_PIVOT candles,
 * RSI_DIV.minSep–maxSep candles apart, a counter-move of RSI_DIV.swing × ATR between them): two lows,
 * the newer lower (regular) while more was bought than sold between them, or higher (hidden) while
 * more was sold; highs the other way. Confirmed with the swing, shown for RSI_FRESH candles.
 * The prices of the swings are only compared with each other: no level is drawn or used.
 */

export const FLOW_MS = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000 });
const M1 = FLOW_MS.M1, M5 = FLOW_MS.M5, M15 = FLOW_MS.M15, HOUR = 3_600_000;
/** M15 candles of the hour-of-day profile (7 days: every weekday once). */
export const FLOW_PROFILE = 672;
/** M15 candles of the level (24 hours). */
export const FLOW_LEVEL = 96;
/** The fewest candles of an hour in the profile; fewer: unknown. */
export const FLOW_HOUR_MIN = 20;
/** The fewest finished M5 candles for a reading (ATR, the longest move, a divergence). */
export const FLOW_MIN_CANDLES = 60;
/** ATR length (Wilder), the yardstick of moves and ranges. */
export const FLOW_ATR = 14;
/** Candles after a climax or an absorption it is shown for (confirmed, then fading). */
export const FLOW_FRESH = 6;
/** The running candle's pace is shown once this share of it has passed (its first seconds are noise). */
export const FLOW_PACE_FROM = 0.12;
/** The rules' numbers (above), set on the development data only (README). */
export const FLOW_RULES = Object.freeze({
  climax: 5, move: 3, moveBars: 12,
  absorb: 2.2, absorbDelta: 0.15, absorbRange: 0.7, absorbMove: 1.0,
  impulse: 2, pullMin: 0.25, pullMax: 0.75, pullBars: 24, light: 0.6,
  heavyMove: 1, heavyRvol: 1.4, heavyDelta: 0.08,
  fadeMove: 1.5, fade: 0.65, thin: 0.5,
  divDelta: 0.15,
});
const R = FLOW_RULES;

const finite = (b) => b && Number.isFinite(b.t) && [b.o, b.h, b.l, b.c, b.v, b.bv].every(Number.isFinite) && b.h >= b.l && b.v >= 0;
const hourOf = (t) => Math.floor(t / HOUR) % 24;
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function median(xs) {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Normalized delta of a candle ({ v, bv }): (2·bv − v) / v, −1 … +1; null without volume. */
export const deltaOf = (b) => (b && b.v > 0 && Number.isFinite(b.bv) ? Math.max(-1, Math.min(1, (2 * b.bv - b.v) / b.v)) : null);

/** One candle opening at t from shorter ones ({ o, h, l, c, v, bv, n }) in order, volumes added; null without any. */
export function joinFlow(bars, t) {
  if (!bars?.length) return null;
  let h = -Infinity, l = Infinity, v = 0, bv = 0, n = 0;
  for (const b of bars) {
    if (b.h > h) h = b.h;
    if (b.l < l) l = b.l;
    v += b.v || 0; bv += b.bv || 0; n += b.n || 0;
  }
  return { t, o: bars[0].o, h, l, c: bars.at(-1).c, v, bv, n };
}

/** The M5 candles made of whole groups of five consecutive M1 candles (an incomplete group is left out). */
export function m5FromM1(m1) {
  const out = [], list = (Array.isArray(m1) ? m1 : []).filter(finite);
  for (let i = 0; i < list.length;) {
    const t = Math.floor(list[i].t / M5) * M5, group = [];
    while (i < list.length && list[i].t < t + M5) group.push(list[i++]);
    if (group.length === M5 / M1 && group.every((b, k) => b.t === t + k * M1)) out.push(joinFlow(group, t));
  }
  return out;
}

/**
 * The expected volume of the M15 candles before quarter q, from m15 (finished M15 candles, oldest
 * first): { q, profile: [24 medians], level } or null (too few candles, an hour with too few, or
 * the newest more than two candles before q).
 */
export function flowBaseline(m15, q) {
  let lo = 0, hi = m15.length; // first index with t >= q
  while (lo < hi) { const mid = (lo + hi) >> 1; if (m15[mid].t < q) lo = mid + 1; else hi = mid; }
  if (lo < FLOW_PROFILE || q - m15[lo - 1].t > 2 * M15) return null;
  const hist = m15.slice(lo - FLOW_PROFILE, lo), byHour = Array.from({ length: 24 }, () => []);
  for (const b of hist) byHour[hourOf(b.t)].push(b.v);
  if (byHour.some((x) => x.length < FLOW_HOUR_MIN)) return null;
  const profile = byHour.map(median);
  if (!profile.every((p) => p > 0)) return null;
  const level = median(hist.slice(-FLOW_LEVEL).map((b) => b.v / profile[hourOf(b.t)]));
  return level > 0 ? { q, profile, level } : null;
}

/**
 * Baselines by quarter, each computed once (a finished M15 candle never changes, so neither does
 * a quarter's baseline): at(t, ms) is the expected volume of the candle of length ms opening at t,
 * or NaN. update(m15) gives the newest candles; quarters older than `keep` are forgotten.
 */
export class FlowBaselines {
  constructor(keep = 400) { this.m15 = []; this.memo = new Map(); this.keep = keep; }
  update(m15) {
    this.m15 = (Array.isArray(m15) ? m15 : []).filter(finite);
    const newest = this.m15.at(-1)?.t ?? 0;
    for (const q of this.memo.keys()) if (q < newest - this.keep * M15) this.memo.delete(q);
    return this;
  }
  quarter(q) {
    if (!this.memo.has(q)) {
      const B = flowBaseline(this.m15, q);
      if (!B) return null; // not kept: more candles may come
      this.memo.set(q, B);
    }
    return this.memo.get(q);
  }
  at(t, ms) {
    const B = this.quarter(Math.floor(t / M15) * M15);
    return B ? (B.profile[hourOf(t)] * B.level * ms) / M15 : NaN;
  }
}

/**
 * The series of finished candles of length ms (oldest first) the rules read: rv (RVOL), d (normalized
 * delta), atr (Wilder), and the candles themselves. expected(t, ms): a candle's expected volume.
 */
export function flowSeries(candles, ms, expected) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const rv = bars.map((b) => { const e = expected(b.t, ms); return e > 0 ? b.v / e : NaN; });
  const d = bars.map((b) => deltaOf(b) ?? NaN);
  return { bars, ms, rv, d, atr: atrSeries(bars, FLOW_ATR) };
}

/** Is candle i a swing low (low) or high among bars[0..end]: RSI_PIVOT before strictly beyond, those after not beyond (as the RSI engine). */
function isSwing(bars, i, low, end) {
  if (i < RSI_PIVOT || i + RSI_PIVOT > end) return false;
  for (let j = i - RSI_PIVOT; j <= i + RSI_PIVOT; j++) {
    if (j === i) continue;
    const a = low ? bars[j].l : bars[j].h, b = low ? bars[i].l : bars[i].h;
    if (j < i ? (low ? a <= b : a >= b) : (low ? a < b : a > b)) return false;
  }
  return true;
}
/** Candle i could become a swing (its candles before are beyond it, those after it so far are not). */
function maySwing(bars, i, low, end) {
  if (i < RSI_PIVOT || i > end) return false;
  for (let j = i - RSI_PIVOT; j <= end && j <= i + RSI_PIVOT; j++) {
    if (j === i) continue;
    const a = low ? bars[j].l : bars[j].h, b = low ? bars[i].l : bars[i].h;
    if (j < i ? (low ? a <= b : a >= b) : (low ? a < b : a > b)) return false;
  }
  return true;
}

/** The delta divergence between swings a and b (indices) of one side, or null: { kind 'R' | 'H', dir }. */
function divBetween(S, a, b, low) {
  const { bars, atr } = S, sep = b - a, A = atr[b];
  if (!(A > 0) || sep < RSI_DIV.minSep || sep > RSI_DIV.maxSep) return null;
  const pa = low ? bars[a].l : bars[a].h, pb = low ? bars[b].l : bars[b].h;
  let ext = low ? -Infinity : Infinity, v = 0, net = 0;
  for (let j = a; j <= b; j++) ext = low ? Math.max(ext, bars[j].h) : Math.min(ext, bars[j].l);
  for (let j = a + 1; j <= b; j++) { v += bars[j].v; net += 2 * bars[j].bv - bars[j].v; }
  const swing = low ? ext - Math.max(pa, pb) : Math.min(pa, pb) - ext;
  if (!(swing >= RSI_DIV.swing * A) || !(v > 0)) return null;
  const e = RSI_DIV.eps * A, flow = net / v;
  const beyond = low ? pb < pa - e : pb > pa + e, inside = low ? pb > pa + e : pb < pa - e;
  // lows: bought more than sold between them (the newer low on less selling) is bullish; highs the other way
  const way = low ? 1 : -1, agrees = flow * way >= R.divDelta, against = flow * way <= -R.divDelta;
  if (beyond && agrees) return { kind: 'R', dir: way };
  if (inside && against) return { kind: 'H', dir: way };
  return null;
}

/**
 * The delta divergence shown at candle i (the newest finished one): { kind, dir, stage: 'dev' (the
 * newer swing is not confirmed yet) | 'conf' (confirmed, for RSI_FRESH candles) } or null. A close
 * beyond the newer swing invalidates it (not shown).
 */
export function flowDivergence(S, i) {
  const { bars } = S;
  if (!(i >= 0 && i < bars.length)) return null;
  let best = null;
  for (const low of [true, false]) {
    const swings = [];
    for (let k = Math.max(RSI_PIVOT, i - 3 * RSI_DIV.maxSep); k + RSI_PIVOT <= i; k++) if (isSwing(bars, k, low, i)) swings.push(k);
    // a confirmed one: the newest pair, if fresh and not voided
    if (swings.length >= 2) {
      const b = swings.at(-1), a = swings.at(-2), div = divBetween(S, a, b, low), c = b + RSI_PIVOT;
      if (div && i - c <= RSI_FRESH) {
        const price = low ? bars[b].l : bars[b].h;
        let voided = false;
        for (let j = c + 1; j <= i; j++) if (low ? bars[j].c < price : bars[j].c > price) { voided = true; break; }
        if (!voided && (!best || c > best.at)) best = { ...div, stage: 'conf', at: c };
      }
    }
    // a developing one: candle i or i − 1 may become the newer swing
    const prev = swings.at(-1);
    for (const k of [i, i - 1]) {
      if (prev == null || k <= prev || !maySwing(bars, k, low, i)) continue;
      const div = divBetween(S, prev, k, low);
      if (div && (!best || k > best.at)) best = { ...div, stage: 'dev', at: k }; // a confirmed one at the same candle wins
      break;
    }
  }
  return best ? { kind: best.kind, dir: best.dir, stage: best.stage } : null;
}

/** A climax (kind 'climax') or absorption ('absorbed') at candle j, or null: { kind, side (the side that pushed), ext (its extreme) }. */
function eventAt(S, j) {
  const { bars, rv, d, atr } = S, b = bars[j], A = atr[j];
  if (!(A > 0) || !Number.isFinite(rv[j]) || j < R.moveBars) return null;
  let hi = -Infinity, lo = Infinity, hiPrev = -Infinity, loPrev = Infinity;
  for (let k = j - R.moveBars; k <= j; k++) {
    hi = Math.max(hi, bars[k].h); lo = Math.min(lo, bars[k].l);
    if (k < j) { hiPrev = Math.max(hiPrev, bars[k].h); loPrev = Math.min(loPrev, bars[k].l); }
  }
  if (rv[j] >= R.climax) {
    if (b.l < loPrev && hi - b.l >= R.move * A) return { kind: 'climax', side: -1, ext: b.l };
    if (b.h > hiPrev && b.h - lo >= R.move * A) return { kind: 'climax', side: 1, ext: b.h };
  }
  const dd = d[j], range = b.h - b.l, pos = range > 0 ? (b.c - b.l) / range : 0.5;
  if (rv[j] >= R.absorb && Number.isFinite(dd) && Math.abs(dd) >= R.absorbDelta && range <= R.absorbRange * A) {
    const s = Math.sign(dd);
    const moved = s > 0 ? b.h - lo >= R.absorbMove * A : hi - b.l >= R.absorbMove * A;
    const held = s > 0 ? pos <= 0.6 : pos >= 0.4; // the close is not on the aggressors' side
    if (moved && held) return { kind: 'absorbed', side: s, ext: s > 0 ? b.h : b.l };
  }
  return null;
}

/** The impulse and the pullback after it ending at candle i, or null: { side (the impulse's), from, top, rvPull, rvImp, dPull }. */
function pullbackAt(S, i) {
  const { bars, rv, d, atr } = S, A = atr[i];
  if (!(A > 0) || i < R.pullBars) return null;
  let hi = -Infinity, lo = Infinity, ih = -1, il = -1;
  for (let k = i - R.pullBars; k <= i; k++) {
    if (bars[k].h > hi) { hi = bars[k].h; ih = k; }
    if (bars[k].l < lo) { lo = bars[k].l; il = k; }
  }
  const size = hi - lo;
  if (!(size >= R.impulse * A)) return null;
  const up = ih > il, top = up ? ih : il, from = up ? il : ih;
  if (i - top < 2 || top - from < 1) return null;
  const back = up ? (hi - bars[i].c) / size : (bars[i].c - lo) / size;
  if (back < R.pullMin || back > R.pullMax) return null;
  const side = up ? 1 : -1;
  const rvPull = mean(rv.slice(top + 1, i + 1).filter(Number.isFinite)), rvImp = mean(rv.slice(from + 1, top + 1).filter(Number.isFinite));
  const dPull = mean(d.slice(top + 1, i + 1).filter(Number.isFinite));
  if (!Number.isFinite(rvPull) || !(rvImp > 0)) return null;
  return { side, from, top, rvPull, rvImp, dPull: Number.isFinite(dPull) ? dPull : 0 };
}

/** The pullback's quality: 'light', 'heavy' or null (neither clearly). */
function pullbackKind(p) {
  const counter = -p.side * p.dPull; // how aggressive the counter side was in the pullback
  if (p.rvPull <= R.light * p.rvImp && counter < 0.1) return 'light';
  if (p.rvPull >= p.rvImp && counter >= 0.05) return 'heavy';
  return null;
}

/** A candle closing the trend's way with volume and that side aggressive. */
const resumes = (S, i, side) => {
  const b = S.bars[i];
  return Math.sign(b.c - b.o) === side && S.rv[i] >= 1 && side * S.d[i] >= 0.05;
};

/** HEAVY at candle i: { side } or null. */
function heavyAt(S, i) {
  const { bars, rv, d, atr } = S;
  if (i < 3 || !(atr[i] > 0)) return null;
  const moved = bars[i].c - bars[i - 3].c, side = Math.sign(moved);
  if (!side || Math.abs(moved) < R.heavyMove * atr[i]) return null;
  const r = mean(rv.slice(i - 2, i + 1)), dd = mean(d.slice(i - 2, i + 1));
  return r >= R.heavyRvol && side * dd >= R.heavyDelta ? { side } : null;
}

/** FADES at candle i: { side (the move's) } or null. */
function fadesAt(S, i) {
  const { bars, rv, atr } = S;
  if (i < 6 || !(atr[i] > 0)) return null;
  const moved = bars[i].c - bars[i - 6].c, side = Math.sign(moved);
  if (!side || Math.abs(moved) < R.fadeMove * atr[i]) return null;
  const now = mean(rv.slice(i - 2, i + 1)), before = mean(rv.slice(i - 5, i - 2));
  return before > 0 && now <= R.fade * before ? { side } : null;
}

/**
 * The M5 state at candle i of series S (flowSeries of finished M5 candles): { state, side, stage,
 * bounce: { dir, stage } or null (the bounce the volume backs: against a climax or an absorption,
 * with a light pullback or a resumption) } or null when the series is too short or has no baseline.
 * Stages: 'dev' DEVELOPING · 'pend' PENDING · 'conf' CONFIRMED · 'fade' FADING · 'void'
 * INVALIDATED · 'none' (no side). Only finished candles: the same candles give the same state.
 */
export function flowState(S, i) {
  if (!S || i < FLOW_MIN_CANDLES - 1 || i >= S.bars.length) return null;
  if (![S.rv[i], S.atr[i]].every(Number.isFinite)) return null;
  const { bars } = S;
  // a climax or an absorption of the last FLOW_FRESH candles: the newest one
  for (let j = i; j >= Math.max(0, i - FLOW_FRESH); j--) {
    const ev = eventAt(S, j);
    if (!ev) continue;
    const age = i - j;
    let voided = false;
    for (let k = j + 1; k <= i; k++) if (ev.side < 0 ? bars[k].c < ev.ext : bars[k].c > ev.ext) { voided = true; break; }
    const stage = voided ? 'void' : age === 0 ? 'dev' : age === 1 ? 'pend' : age <= 3 ? 'conf' : 'fade';
    if (voided && age > 2) break; // an invalidated one is shown briefly, then nothing older counts
    return { state: ev.kind, side: ev.side, stage, bounce: voided ? null : { dir: -ev.side, stage } };
  }
  // a resumption after a pullback: on its candle developing, confirmed when the next one goes on
  for (const lag of [1, 0]) {
    const p = i - lag - 1 >= 0 ? pullbackAt(S, i - lag - 1) : null;
    if (!p || !resumes(S, i - lag, p.side)) continue;
    if (lag === 1 && !(p.side * (bars[i].c - bars[i - 1].c) > 0)) continue;
    const stage = lag ? 'conf' : 'dev';
    return { state: 'resumes', side: p.side, stage, bounce: { dir: p.side, stage } };
  }
  const p = pullbackAt(S, i), kind = p && pullbackKind(p);
  if (kind === 'light') return { state: 'light', side: p.side, stage: 'dev', bounce: { dir: p.side, stage: 'dev' } };
  if (kind === 'heavy') return { state: 'heavyPull', side: p.side, stage: 'dev', bounce: null };
  const h = heavyAt(S, i);
  if (h) return { state: 'heavy', side: h.side, stage: heavyAt(S, i - 1)?.side === h.side ? 'conf' : 'dev', bounce: null };
  const f = fadesAt(S, i);
  if (f) {
    const stage = fadesAt(S, i - 1)?.side === f.side ? 'conf' : 'dev';
    return { state: 'fades', side: f.side, stage, bounce: { dir: -f.side, stage: 'dev' } };
  }
  if ([0, 1, 2].every((k) => S.rv[i - k] < R.thin)) return { state: 'thin', side: 0, stage: 'none', bounce: null };
  return { state: 'mixed', side: 0, stage: 'none', bounce: null };
}

/** The change of the push at candle i: +1 its side's delta grew (by 0.05 or more) against the median of the three before, −1 it shrank, 0 neither. */
export function pushTrend(S, i) {
  const d = S.d[i];
  if (!Number.isFinite(d) || Math.abs(d) < 0.02 || i < 3) return 0;
  const s = Math.sign(d), before = median(S.d.slice(i - 3, i).map((x) => x * s));
  if (!Number.isFinite(before)) return 0;
  const diff = Math.abs(d) - before;
  return diff >= 0.05 ? 1 : diff <= -0.05 ? -1 : 0;
}

/**
 * The engine's history, once per finished candle: from the finished official M1 and M15 candles
 * (oldest first, with v and bv) and a FlowBaselines. null when M1 or the baseline is missing.
 * { t (the newest M5's open), M5: { rv, d, trend, div, state }, M1: { t, rv, d }, M15: { t, rv, d } or null }.
 */
export function flowHistory({ m1, m15, baselines }) {
  const B = baselines ?? new FlowBaselines();
  B.update(m15);
  const expected = (t, ms) => B.at(t, ms);
  const S = flowSeries(m5FromM1(m1), M5, expected), i = S.bars.length - 1;
  const state = flowState(S, i);
  if (!state) return null;
  const last = (list, ms) => {
    const b = (Array.isArray(list) ? list : []).filter(finite).at(-1);
    if (!b) return null;
    const e = expected(b.t, ms);
    return { t: b.t, rv: e > 0 ? b.v / e : null, d: deltaOf(b) };
  };
  return {
    t: S.bars[i].t,
    M5: { rv: S.rv[i], d: Number.isFinite(S.d[i]) ? S.d[i] : null, trend: pushTrend(S, i), div: flowDivergence(S, i), state },
    M1: last(m1, M1), M15: last(m15, M15), expected,
  };
}

/** The running candle's pace: volume so far ÷ (its expected volume × the share of it passed); null in its first FLOW_PACE_FROM. */
export function flowPace(v, expected, share) {
  return Number.isFinite(v) && expected > 0 && share >= FLOW_PACE_FROM && share <= 1 ? v / (expected * share) : null;
}

/** RVOL as a whole number of tenths (≤ 999), or null. */
const tenths = (x) => (Number.isFinite(x) && x >= 0 ? Math.min(999, Math.round(x * 10)) : null);
/** Normalized delta in steps of 0.05 (−20 … 20), or null. */
const steps = (x) => (Number.isFinite(x) ? Math.max(-20, Math.min(20, Math.round(x * 20))) : null);

/**
 * The picture's values (discrete, so an unseen change does not paint again). H: flowHistory or null;
 * pace: the running M5 candle's pace (flowPace) or null; fresh: { M1, M15 } whether their newest
 * finished candle is recent enough to show. null: unknown (FLOW UNKNOWN).
 * { m5: { state, side, stage, bounce }, M5: { r (RVOL tenths), live (r is the running candle's pace),
 *   d (delta steps), trend, div: { dir, stage } or null }, M1: { d } or null, M15: { d } or null }
 */
export function flowModel(H, { pace = null, fresh = { M1: true, M15: true } } = {}) {
  if (!H?.M5?.state) return null;
  const s = H.M5.state, live = Number.isFinite(pace);
  const tf = (x, ok) => (x && ok && x.d != null ? { d: steps(x.d) } : null);
  return {
    m5: { state: s.state, side: s.side, stage: s.stage, bounce: s.bounce ? { dir: s.bounce.dir, stage: s.bounce.stage } : null },
    M5: { r: tenths(live ? pace : H.M5.rv), live, d: steps(H.M5.d), trend: H.M5.trend, div: H.M5.div ? { dir: H.M5.div.dir, stage: H.M5.div.stage } : null },
    M1: tf(H.M1, fresh.M1), M15: tf(H.M15, fresh.M15),
  };
}
