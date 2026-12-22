/* FROZEN COPY of src/analyzers/trend.js as it was before the trend engine v2 (git 7a5dabc): for the measurements and pictures of steps 1 – 3 only, never used by the app. */
import { atrSeries } from '../../../src/analyzers/range.js';

/*
 * Trend strength (src/analyzers/trend.js): how strong the bullish and the bearish side are,
 * in %, at three depths of one timeframe's finished candles, from ADX (Wilder's directional
 * movement) and ATR. Only finished candles: the numbers change when a candle closes, never
 * while it runs.
 *
 * Depths (TREND_BANDS), every one ending at the newest finished candle (nested):
 *   Micro  2–4 candles (the push now)  Middle  5–9 (the swing)  Main  10–14 (the timeframe's way)
 * Every length n of a depth is measured, and the depth is their average weighted by how clean
 * the move of that length is (|Z| × ER): the length the trend really has counts the most, and
 * nothing jumps from one length to another between candles.
 *
 * One length n (the window: its last n finished candles):
 *  - ADX over the window, not over 14 + 14 smoothed candles (that would lag 20–28 candles):
 *    +DI = Σ+DM / ΣTR and −DI = Σ−DM / ΣTR of exactly those n candles (Wilder's +DM / −DM: an
 *    inside candle has neither, an outside one only its bigger side), DX = |+DI − −DI| / (+DI + −DI),
 *    and ADXn = Wilder's average of DXn over its last ⌈n/2⌉ candles: how long the way has been
 *    clean, not only now. A short window's DX is naturally higher (two green candles give 1),
 *    so ADXn counts as its percentile among the last TREND_HISTORY values of the same n on this
 *    timeframe: the engine calibrates itself, on M1 and M15, quiet and wild markets alike.
 *  - ATR: the yardstick is ATR(14) just before the window (ATR_ref; the window's own big candles
 *    do not shrink their move), as in src/analyzers/range.js.
 *      Z  = net close move / (ATR_ref × √n): a random walk of n candles moves about √n ATR, so
 *           |Z| ≈ 1 is ordinary noise and 2 or more a real trend, at any volatility.
 *      V  = 0.8 + 0.2 × (the window's mean TR / ATR_ref), 0.7–1.1: expansion adds, contraction takes.
 *      a dead market (ATR_ref under half its median over the history) caps the strength:
 *           a tiny move is not a 90 % trend.
 *  - ER (Kaufman's efficiency ratio) = |net close move| / Σ|close-to-close moves|: straight or zigzag.
 *  - S, the spike penalty: when one candle makes more than TREND_SPIKE of the path (n ≥ 3) it is an
 *    impulse, not a trend (as rule 4 of a range): down to × 0.5.
 *
 *   K  = clamp(0.45 × P(ADXn) + 0.35 × (1 − e^(−|Z|/1.2)) + 0.20 × ER) × V × S   the trend's presence
 *   p⁺ = 0.6 × +DI / (+DI + −DI) + 0.4 × (1 + tanh Z) / 2,  p⁻ = 1 − p⁺          its split
 *   bullish = 99 × K × p⁺,  bearish = 99 × K × p⁻
 * Bullish + bearish ≤ 99: the rest is no trend (chop), so a sideways market shows two small
 * numbers, not 52 / 48. Never more than 99, so every number has two digits and the line never
 * changes width. Shown: 0.6 × this candle's value + 0.4 × the previous one's (no flicker, and the
 * same after a reload: nothing is kept between candles).
 *
 * The three depths of a timeframe make one reading (trendReading, below): weighted by √(length) and
 * by how clean each depth is, with the depths' own sides kept (a pullback, a reversal starting).
 * Tried on BTC and left out: the taker buy / sell flow of the candles (Binance's kline volume) as a
 * third witness of the side. It confirmed the trend on M5 but pointed the other way on M1.
 */

/** The depths: [first, last] window length in candles. */
export const TREND_BANDS = Object.freeze({ micro: [2, 4], middle: [5, 9], main: [10, 14] });
export const TREND_DEPTHS = Object.freeze(['micro', 'middle', 'main']);
/** ATR length of the yardstick. */
export const TREND_ATR = 14;
/** ADXn values of the same length its percentile is taken among. */
export const TREND_HISTORY = 500;
/** Fewer than this many past values: the raw ADXn is used instead of its percentile. */
export const TREND_MIN_HISTORY = 50;
/** One candle making more than this share of the path: an impulse, not a trend. */
export const TREND_SPIKE = 0.6;
/** Weight of the newest candle's value in the shown one (the rest: the candle before). */
export const TREND_SMOOTH = 0.6;
/** Highest value shown: two digits. */
export const TREND_MAX = 99;
/** Fewest finished candles the engine needs: the longest window, its ADX average, the ATR before it, the smoothing. */
export const TREND_MIN_CANDLES = 14 + Math.ceil(14 / 2) + TREND_ATR + 2;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const ok = (b) => b && [b.o, b.h, b.l, b.c].every(Number.isFinite);

/** Per candle: TR, +DM, −DM (Wilder); index 0 has no candle before it (0). */
function moves(candles) {
  const tr = [0], pdm = [0], mdm = [0];
  for (let i = 1; i < candles.length; i++) {
    const b = candles[i], p = candles[i - 1];
    const up = b.h - p.h, down = p.l - b.l;
    tr.push(Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)));
    pdm.push(up > down && up > 0 ? up : 0);
    mdm.push(down > up && down > 0 ? down : 0);
  }
  return { tr, pdm, mdm };
}

/** Running sums (s[i] = sum of x[0 .. i−1]). */
const prefix = (x) => x.reduce((s, v) => { s.push(s.at(-1) + v); return s; }, [0]);

function median(xs) {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Share of `xs` at or under x (ties count half): its percentile, 0–1. */
function percentile(xs, x) {
  let below = 0, same = 0;
  for (const v of xs) { if (v < x) below++; else if (v === x) same++; }
  return (below + same / 2) / xs.length;
}

/**
 * The tools for one list of finished candles (oldest first): every length's DX and ADX at every
 * candle, the ATR, the closes' path. Built once, used by every depth (and windowStrength). add(b): one more candle
 * at the end (its own list grows, never the caller's); cut(n): back to the first n candles (trendAhead).
 */
export function trendTools(list) {
  const candles = [...list];
  const { tr, pdm, mdm } = moves(candles);
  const sTR = prefix(tr), sP = prefix(pdm), sM = prefix(mdm);
  const path = prefix(candles.map((b, i) => (i ? Math.abs(b.c - candles[i - 1].c) : 0)));
  const atr = atrSeries(candles, TREND_ATR);
  const sum = (s, a, b) => s[b + 1] - s[a]; // x[a] + … + x[b]
  /** +DI, −DI and DX of the window of n candles ending at e (e − n + 1 .. e); null before the data. */
  const di = (e, n) => {
    if (e - n + 1 < 1) return null;
    const t = sum(sTR, e - n + 1, e);
    if (!(t > 0)) return { pdi: 0, mdi: 0, dx: 0 };
    const pdi = sum(sP, e - n + 1, e) / t, mdi = sum(sM, e - n + 1, e) / t;
    return { pdi, mdi, dx: pdi + mdi > 0 ? Math.abs(pdi - mdi) / (pdi + mdi) : 0 };
  };
  /** ADXn at e: Wilder's average of DXn over its last ⌈n/2⌉ candles. */
  const adx = (e, n) => {
    const m = Math.ceil(n / 2);
    let a = null;
    for (let k = e - m + 1; k <= e; k++) {
      const d = di(k, n);
      if (!d) return null;
      a = a == null ? d.dx : a + (d.dx - a) / m;
    }
    return a;
  };
  // every length's ADXn at every candle, for its percentile
  const adxAll = {};
  for (let n = TREND_BANDS.micro[0]; n <= TREND_BANDS.main[1]; n++) {
    adxAll[n] = candles.map((_, e) => adx(e, n));
  }
  const add = (b) => {
    const p = candles.at(-1), e = candles.push(b) - 1, m = moves([p, b]);
    tr.push(m.tr[1]); sTR.push(sTR.at(-1) + m.tr[1]); sP.push(sP.at(-1) + m.pdm[1]); sM.push(sM.at(-1) + m.mdm[1]);
    path.push(path.at(-1) + Math.abs(b.c - p.c));
    atr.push((atr.at(-1) * (TREND_ATR - 1) + m.tr[1]) / TREND_ATR);
    for (const n of Object.keys(adxAll)) adxAll[n].push(adx(e, +n));
  };
  const cut = (n) => {
    for (const x of [candles, tr, atr, ...Object.values(adxAll)]) x.length = Math.min(x.length, n);
    for (const x of [sTR, sP, sM, path]) x.length = Math.min(x.length, n + 1);
  };
  return { candles, tr, sTR, path, atr, atrMedian: median(atr.slice(-TREND_HISTORY)), di, adxAll, sum, add, cut };
}

/**
 * One window: n candles ending at e. { bull, bear } (0–1, bull + bear ≤ 1), K, Z, ER and the
 * weight it has in its depth (|Z| × ER); null when the data does not reach that far back.
 */
export function windowStrength(T, e, n) {
  const { candles, sTR, path, atr, atrMedian, di, adxAll, sum } = T;
  const s = e - n; // the close before the window: the move starts there
  if (s < TREND_ATR) return null;
  const ref = atr[s], d = di(e, n), a = adxAll[n][e];
  if (!(ref > 0) || !d || a == null) return null;
  const net = candles[e].c - candles[s].c;
  const z = net / (ref * Math.sqrt(n));
  const travel = sum(path, s + 1, e);
  const er = travel > 0 ? Math.abs(net) / travel : 0;
  // the ADX's percentile among the same length's earlier values on this timeframe
  const past = adxAll[n].slice(Math.max(0, e - TREND_HISTORY), e).filter((x) => x != null);
  const p = past.length >= TREND_MIN_HISTORY ? percentile(past, a) : a;
  const v = clamp(0.8 + 0.2 * (sum(sTR, s + 1, e) / n / ref), 0.7, 1.1);
  let spike = 1;
  if (n >= 3 && travel > 0) {
    let big = 0;
    for (let k = s + 1; k <= e; k++) big = Math.max(big, Math.abs(candles[k].c - candles[k - 1].c));
    const share = big / travel;
    if (share > TREND_SPIKE) spike = 1 - 0.5 * clamp((share - TREND_SPIKE) / (1 - TREND_SPIKE), 0, 1);
  }
  const cap = atrMedian > 0 ? clamp((2 * ref) / atrMedian, 0.4, 1) : 1;
  const k = Math.min(cap, clamp(0.45 * p + 0.35 * (1 - Math.exp(-Math.abs(z) / 1.2)) + 0.2 * er, 0, 1) * v * spike);
  const share = d.pdi + d.mdi > 0 ? d.pdi / (d.pdi + d.mdi) : 0.5;
  const up = clamp(0.6 * share + 0.4 * (1 + Math.tanh(z)) / 2, 0, 1);
  return { bull: k * up, bear: k * (1 - up), k, z, er, adx: a, weight: Math.abs(z) * er + 0.05 };
}

/**
 * One depth at candle e: its lengths' values, averaged by weight; null when none can be measured.
 * agree (0–1): how far its lengths lean the same way, |Σ w·(bull − bear)| / Σ w·|bull − bear|
 * (1: every length the same way; 0: they cancel out, or none leans at all).
 */
function depthAt(T, e, [from, to]) {
  let w = 0, bull = 0, bear = 0, len = 0, lean = 0, abs = 0;
  for (let n = from; n <= to; n++) {
    const r = windowStrength(T, e, n);
    if (!r) return null; // a depth is all its lengths or nothing: no half-measured depth
    w += r.weight; bull += r.weight * r.bull; bear += r.weight * r.bear; len += r.weight * n;
    lean += r.weight * (r.bull - r.bear); abs += r.weight * Math.abs(r.bull - r.bear);
  }
  return w > 0 ? { bull: bull / w, bear: bear / w, len: len / w, agree: abs > 0 ? Math.abs(lean) / abs : 0 } : null;
}

/**
 * Trend strength of one timeframe from its finished candles (oldest first, { t, o, h, l, c }):
 * { micro, middle, main }, each { bull, bear } in whole % (0–99, bull + bear ≤ 99), len (the
 * weighted length, in candles) and agree (0–1, two decimals: how far its lengths lean the same
 * way, depthAt), or null when the candles are too few (TREND_MIN_CANDLES).
 * The shown value: TREND_SMOOTH × the newest candle's + the rest × the candle before's.
 */
export function trendStrength(candles) {
  const list = (Array.isArray(candles) ? candles : []).filter(ok);
  const none = { micro: null, middle: null, main: null };
  if (list.length < TREND_MIN_CANDLES) return none;
  const T = trendTools(list), e = list.length - 1;
  return Object.fromEntries(TREND_DEPTHS.map((d) => [d, shownOf(depthAt(T, e, TREND_BANDS[d]), depthAt(T, e - 1, TREND_BANDS[d]))]));
}

/** What a depth shows at a candle: from its value there (now) and at the candle before (depthAt's); null when it cannot be measured there. */
function shownOf(now, before) {
  if (!now) return null;
  const mix = (x) => (before ? TREND_SMOOTH * now[x] + (1 - TREND_SMOOTH) * before[x] : now[x]);
  let bull = Math.round(TREND_MAX * mix('bull')), bear = Math.round(TREND_MAX * mix('bear'));
  if (bull + bear > TREND_MAX) bear = TREND_MAX - bull; // rounding: never more than the whole
  return { bull, bear, len: Math.round(now.len * 10) / 10, agree: Math.round(100 * mix('agree')) / 100 };
}

/** A depth's strength as one number, bullish − bearish (−99 … 99; from ±TREND_LEAN on it leans that way), or null. */
export const trendNet = (x) => (x ? x.bull - x.bear : null);

/** Candles before a candle that its value is measured with: as many as the feed gives the newest one (src/data/trendFeed.js). */
export const TREND_BEHIND = TREND_HISTORY + TREND_MIN_CANDLES + 19;

/**
 * The same engine at every finished candle of the list that has TREND_BEHIND candles before it, not only at the
 * newest: [{ t, micro, middle, main }], oldest first, each depth's trendNet as it was when that candle closed (it
 * never changes later). T: trendTools of the list; from, to: only the candles opened at or after, and before, them (ms).
 */
export function trendNets(T, { from = -Infinity, to = Infinity } = {}) {
  const { candles, atr } = T, out = [];
  let window = null, before = null;
  for (let e = TREND_BEHIND; e < candles.length; e++) {
    if (candles[e].t < from) continue;
    if (candles[e].t >= to) break;
    // the ATR's median over the TREND_HISTORY candles up to this one, kept sorted from candle to candle
    if (!window) window = atr.slice(e - TREND_HISTORY + 1, e + 1).sort((a, b) => a - b);
    else { window.splice(rank(window, atr[e - TREND_HISTORY]), 1); window.splice(rank(window, atr[e]), 0, atr[e]); }
    const m = window.length >> 1, at = { ...T, atrMedian: window.length % 2 ? window[m] : (window[m - 1] + window[m]) / 2 };
    before ??= Object.fromEntries(TREND_DEPTHS.map((d) => [d, depthAt(at, e - 1, TREND_BANDS[d])]));
    const now = Object.fromEntries(TREND_DEPTHS.map((d) => [d, depthAt(at, e, TREND_BANDS[d])]));
    out.push({ t: candles[e].t, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, trendNet(shownOf(now[d], before[d]))])) });
    before = now;
  }
  return out;
}
/** Where x stands in a sorted list: the first index whose value is not under it. */
function rank(xs, x) {
  let a = 0, b = xs.length;
  while (a < b) { const m = (a + b) >> 1; if (xs[m] < x) a = m + 1; else b = m; }
  return a;
}

/**
 * What the engine would show were the candles `next` (those after the list's newest: the running one, as it stands)
 * closed now: one { t, micro, middle, main } each, as trendNets. Provisional: it changes with the price until the
 * candle closes. T is afterwards as it was.
 */
export function trendAhead(T, next) {
  const n = T.candles.length, out = [];
  try {
    for (const b of next) {
      T.add(b);
      const e = T.candles.length - 1;
      out.push({ t: b.t, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, trendNet(shownOf(depthAt(T, e, TREND_BANDS[d]), depthAt(T, e - 1, TREND_BANDS[d])))])) });
    }
  } finally { T.cut(n); }
  return out;
}

/*
 * One reading per timeframe (trendReading): its three depths together.
 *
 * Base weight of a depth ∝ √(its mean length) (TREND_WEIGHTS): Micro √3, Middle √7, Main √12,
 * 22 % · 34 % · 44 %. A drift over n candles stands out of the noise as √n, so the longer depth is
 * trusted more; ∝ n would leave the reading slow and Micro all but gone. The depths are nested
 * (Micro's candles are in Middle and Main too), so the newest candles already count the most.
 * Then each weight × (TREND_FLOOR + (1 − TREND_FLOOR) × √(purity × agree)), and normalised:
 *   purity = |bull − bear| / (bull + bear): one-sided (07/70: 0.82) or both sides alike (14/11: 0.12)
 *   agree  = do the depth's own lengths lean the same way (trendStrength); unknown: 1
 * A muddled depth loses at most half its say and never more: one clean Micro push cannot make the
 * whole timeframe strong.
 *   bull = Σ w·bull, bear = Σ w·bear (whole numbers, bull + bear ≤ 99), net = bull − bear (−99 … 99)
 *   dir: +1 / −1 when |net| ≥ TREND_LEAN, else 0 (sideways)
 * state, from each depth's own lean (±1 when its bull − bear is TREND_LEAN or more, else 0):
 *   reversal  Micro and Middle both against a leaning Main (Main turned within 6 candles about
 *             half the time on BTC M1 / M5 / M15, against 3–4 % when all three agree)
 *   pullback  Micro alone against a leaning Main (Main turned about 1 time in 5)
 *   trend     otherwise, when dir ≠ 0;  chop  otherwise
 * Fewer than two depths known: null (no reading).
 */

/** Points of bullish − bearish from which a depth or a reading leans that way. */
export const TREND_LEAN = 15;
/** Base weight of each depth: ∝ √(its mean length), summing to 1. */
export const TREND_WEIGHTS = Object.freeze((() => {
  const root = TREND_DEPTHS.map((d) => Math.sqrt((TREND_BANDS[d][0] + TREND_BANDS[d][1]) / 2));
  const sum = root.reduce((a, b) => a + b, 0);
  return Object.fromEntries(TREND_DEPTHS.map((d, i) => [d, root[i] / sum]));
})());
/** The least share of its base weight a muddled depth keeps. */
export const TREND_FLOOR = 0.5;

/** +1, −1 or 0: the side a { bull, bear } leans to by TREND_LEAN points or more. */
export const trendLean = (x) => (x.bull - x.bear >= TREND_LEAN ? 1 : x.bear - x.bull >= TREND_LEAN ? -1 : 0);

/**
 * The reading of one timeframe from its depths ({ micro, middle, main }, each { bull, bear } in
 * whole % and optionally agree, or null): { bull, bear, net, dir, state, lean: { micro, middle,
 * main } (+1 / −1 / 0, null unknown), weight: { micro, middle, main } (the share each had) }, or
 * null when fewer than two depths are known.
 */
export function trendReading(depths) {
  const known = TREND_DEPTHS.filter((d) => depths?.[d] && Number.isFinite(depths[d].bull) && Number.isFinite(depths[d].bear));
  if (known.length < 2) return null;
  const raw = {};
  for (const d of known) {
    const { bull, bear, agree } = depths[d];
    const purity = bull + bear > 0 ? Math.abs(bull - bear) / (bull + bear) : 0;
    const a = Number.isFinite(agree) ? clamp(agree, 0, 1) : 1;
    raw[d] = TREND_WEIGHTS[d] * (TREND_FLOOR + (1 - TREND_FLOOR) * Math.sqrt(purity * a));
  }
  const total = known.reduce((s, d) => s + raw[d], 0);
  const weight = Object.fromEntries(TREND_DEPTHS.map((d) => [d, known.includes(d) ? raw[d] / total : 0]));
  let bull = Math.round(known.reduce((s, d) => s + weight[d] * depths[d].bull, 0));
  let bear = Math.round(known.reduce((s, d) => s + weight[d] * depths[d].bear, 0));
  if (bull + bear > TREND_MAX) bear = TREND_MAX - bull; // rounding: never more than the whole
  const net = bull - bear, dir = Math.abs(net) >= TREND_LEAN ? Math.sign(net) : 0;
  const lean = Object.fromEntries(TREND_DEPTHS.map((d) => [d, known.includes(d) ? trendLean(depths[d]) : null]));
  const M = lean.main;
  const state = M && lean.micro === -M && lean.middle === -M ? 'reversal'
    : M && lean.micro === -M ? 'pullback'
      : dir ? 'trend' : 'chop';
  return { bull, bear, net, dir, state, lean, weight };
}

