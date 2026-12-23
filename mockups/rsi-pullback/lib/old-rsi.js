/* The RSI engine as it was before this work (src/analyzers/rsi.js of commit f6a1c89), kept as it is for the comparison: tools/old.mjs, tools/pictures-data.mjs. */
import { atrSeries } from '../../../src/analyzers/range.js';

/*
 * RSI momentum of one timeframe (src/analyzers/rsi.js) and the M5 bounce reading built from M1, M5
 * and M15: who is pushing, whether the push is slowing, whether it looks exhausted, and whether a
 * pullback inside a trend is turning back. A description of momentum, not a forecast: nothing here
 * is a probability (see README, "RSI Intelligence": tested on 18 months of BTCUSDT, six of them a
 * hold-out, no rule of it covered the trading costs or did better than a plain RSI 14 30 / 70).
 *
 * Three RSI per timeframe, Wilder's (seeded with the simple mean of the first n changes, then
 * Wilder's average; the ATR and ADX of the project are Wilder's too): RSI 3 (the fastest turns),
 * RSI 7 (the swing) and RSI 14 (the timeframe's side). They move together (their changes correlate
 * 0.89–0.98 on M5), so they are never counted as three witnesses: a divergence is one event, and
 * how many of the three show it is its coverage.
 *
 * Two parts, as the project's other engines:
 *  - rsiHistory(candles, ms): once per finished candle, from finished candles only. Keeps the last
 *    state of every average (so the running candle is one small step, not a recount), each RSI's
 *    adaptive zones, the stochastic's last values, the ATR, the latest swing points, and the
 *    divergences of the finished candles. Deterministic: the same candles give the same history, so
 *    a reload shows the same confirmed signals.
 *  - rsiReading(history, live): every half second, the history stepped by the candles after it
 *    (the running one, and a finished one the feed has not delivered yet). What these give can
 *    change until their candle closes: it is shown as developing, never as confirmed.
 *  - rsiModel({ M1, M5, M15 }, { bias }): the picture's discrete values (whole numbers and words).
 *
 * Zones are adaptive, not 30 / 70: each RSI's 10th and 90th percentile over its last RSI_HISTORY
 * values on this timeframe (RSI 3 is outside 30 / 70 about half the time, RSI 14 only 8 %).
 *
 * Divergence: swing points are fractals of RSI_PIVOT candles on each side (a low with higher lows
 * before and not lower ones after), so a swing is known RSI_PIVOT candles after its candle closes.
 * Two swing lows of the same side, RSI_DIV.minSep to maxSep candles apart, with a counter-move of at
 * least RSI_DIV.swing × ATR between them:
 *   regular bullish  the newer low is lower (by RSI_DIV.eps × ATR) and the RSI's low is higher
 *   hidden bullish   the newer low is higher and the RSI's low is lower
 * (bearish the same with highs), the RSI by at least RSI_DIV.delta points of that period. The
 * prices of the swings are only compared with each other: no level is drawn or used.
 * Its life: developing (the running candle makes the newer swing), pending (a finished candle made
 * it, the swing is not confirmed yet), confirmed (the swing is: RSI_PIVOT finished candles after
 * it), weakening (confirmed, and RSI 7 has gone back against it by delta since), invalidated (a
 * finished candle closed beyond the newer swing: the divergence did not hold), expired (RSI_FRESH
 * candles after it was confirmed or voided). A regular divergence is an exhaustion bounce setup
 * (against the move), a hidden one a pullback bounce setup (with the trend).
 */

/** The RSI periods, fastest first. */
export const RSI_PERIODS = Object.freeze([3, 7, 14]);
/** RSI values of each period its zones are taken among. */
export const RSI_HISTORY = 500;
/** Fewer finished candles: unknown. RSI 14 from 200 candles is within 0.0001 of the value from 1000. */
export const RSI_MIN_CANDLES = 200;
/** The zones: these percentiles of each RSI's history. */
export const RSI_ZONE = Object.freeze([0.1, 0.9]);
/** Stochastic %K length, its smoothing and %D length; its own extreme zones. */
export const RSI_STOCH = Object.freeze({ k: 9, smooth: 3, d: 3, low: 20, high: 80 });
/** ATR length (Wilder), the yardstick of the swings. */
export const RSI_ATR = 14;
/** Candles on each side of a swing point. */
export const RSI_PIVOT = 2;
/** Divergence rules (above). */
export const RSI_DIV = Object.freeze({ minSep: 4, maxSep: 40, swing: 0.8, eps: 0.1, delta: Object.freeze({ 3: 5, 7: 3, 14: 2 }) });
/** Candles a confirmed or voided divergence is shown for. */
export const RSI_FRESH = 6;
/** A change of this many RSI points in one candle is a strong slope (1 or more a weak one). */
export const RSI_SLOPE = 3;
/** Finished candles kept for the running candle's swing checks (the longest divergence and its swing). */
const TAIL = RSI_DIV.maxSep + RSI_PIVOT + 2;

const finite = (b) => b && Number.isFinite(b.t) && [b.o, b.h, b.l, b.c].every(Number.isFinite) && b.h >= b.l;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
/** RSI from Wilder's averages of the gains and the losses; 50 when nothing moved. */
const rsiOf = (g, l) => (g + l > 0 ? (100 * g) / (g + l) : 50);
/** One step of Wilder's averages by the change d. */
const step = (s, n, d) => ({ g: (s.g * (n - 1) + Math.max(0, d)) / n, l: (s.l * (n - 1) + Math.max(0, -d)) / n });

/** Wilder's RSI at each close (NaN for the first n), and the averages after the last one. */
export function rsiSeries(closes, n) {
  const out = new Array(closes.length).fill(NaN);
  let s = { g: 0, l: 0 };
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (i <= n) {
      s = { g: s.g + Math.max(0, d), l: s.l + Math.max(0, -d) };
      if (i === n) { s = { g: s.g / n, l: s.l / n }; out[i] = rsiOf(s.g, s.l); }
    } else {
      s = step(s, n, d);
      out[i] = rsiOf(s.g, s.l);
    }
  }
  return { values: out, state: closes.length > n ? s : null };
}

/** The q-quantile of the finite values (linear between neighbours). */
function quantile(xs, q) {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const p = (v.length - 1) * q, i = Math.floor(p);
  return v[i] + (v[Math.min(i + 1, v.length - 1)] - v[i]) * (p - i);
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** Stochastic raw %K of the last RSI_STOCH.k candles of hl ({ h, l }) at close c; 50 when flat. */
function rawK(hl, c) {
  let hh = -Infinity, ll = Infinity;
  for (const b of hl.slice(-RSI_STOCH.k)) { if (b.h > hh) hh = b.h; if (b.l < ll) ll = b.l; }
  return hh > ll ? (100 * (c - ll)) / (hh - ll) : 50;
}

/**
 * Is candle i of bars a swing low (low) or high: RSI_PIVOT candles on each side, those before it
 * strictly beyond it, those after it not beyond it. Needs RSI_PIVOT candles after i.
 */
function isSwing(bars, i, low) {
  if (i < RSI_PIVOT || i + RSI_PIVOT >= bars.length) return false;
  for (let j = i - RSI_PIVOT; j <= i + RSI_PIVOT; j++) {
    if (j === i) continue;
    const a = low ? bars[j].l : bars[j].h, b = low ? bars[i].l : bars[i].h;
    if (j < i ? (low ? a <= b : a >= b) : (low ? a < b : a > b)) return false;
  }
  return true;
}

/** The RSI of a swing: the lowest (low) or highest value of each period at its candle and its neighbours. */
function swingRsi(R, i, low) {
  const out = {};
  for (const n of RSI_PERIODS) {
    const v = [R[n][i - 1], R[n][i], R[n][i + 1]].filter(Number.isFinite);
    out[n] = v.length ? (low ? Math.min(...v) : Math.max(...v)) : NaN;
  }
  return out;
}

/**
 * The divergence between two swings of one side (a older, b newer; each { i, price, r: { 3, 7, 14 } }),
 * ext the farthest counter-price between them (the highest high between two lows), atr the yardstick:
 * { kind: 'R' regular | 'H' hidden, dir (+1 bullish from lows, −1 bearish from highs), layers: the
 * periods that show it } or null.
 */
export function divergenceOf(a, b, ext, atr, low) {
  const sep = b.i - a.i;
  if (!(atr > 0) || sep < RSI_DIV.minSep || sep > RSI_DIV.maxSep) return null;
  const swing = low ? ext - Math.max(a.price, b.price) : Math.min(a.price, b.price) - ext;
  if (!(swing >= RSI_DIV.swing * atr)) return null;
  const e = RSI_DIV.eps * atr;
  const beyond = low ? b.price < a.price - e : b.price > a.price + e;
  const inside = low ? b.price > a.price + e : b.price < a.price - e;
  if (!beyond && !inside) return null;
  const layers = RSI_PERIODS.filter((n) => {
    const r1 = a.r[n], r2 = b.r[n], d = RSI_DIV.delta[n];
    if (!Number.isFinite(r1) || !Number.isFinite(r2)) return false;
    const stronger = low ? r2 > r1 + d : r2 < r1 - d, weaker = low ? r2 < r1 - d : r2 > r1 + d;
    return beyond ? stronger : weaker;
  });
  return layers.length ? { kind: beyond ? 'R' : 'H', dir: low ? 1 : -1, layers } : null;
}

/**
 * One timeframe's history, once per finished candle. candles: finished candles ({ t, o, h, l, c }),
 * oldest first, one every `ms`; at least RSI_MIN_CANDLES, else null.
 * { t (the newest's open time), ms, close, rsi: { n: { g, l, v, prev } }, zones: { n: [lo, hi] },
 *   atr, stoch: { hl, raw, k, d }, tail: [{ t, h, l, c, r }], swings: { low, high } (the newest
 *   confirmed swing of each side: { t, price, r }), events: [divergence events of the finished
 *   candles, newest last: { t (the candle that confirmed it), pivotT, price (the newer swing's),
 *   kind, dir, layers, r7 (RSI 7 at the confirming candle), voidT (the candle that closed beyond
 *   the swing, or null) }] }.
 */
export function rsiHistory(candles, ms) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  if (bars.length < RSI_MIN_CANDLES || !(ms > 0)) return null;
  for (let i = 1; i < bars.length; i++) if (!(bars[i].t > bars[i - 1].t)) return null;
  const closes = bars.map((b) => b.c), e = bars.length - 1;
  const R = {}, rsi = {}, zones = {};
  for (const n of RSI_PERIODS) {
    const { values, state } = rsiSeries(closes, n);
    R[n] = values;
    rsi[n] = { ...state, v: values[e], prev: values[e - 1] };
    const hist = values.slice(Math.max(0, values.length - RSI_HISTORY));
    zones[n] = [quantile(hist, RSI_ZONE[0]), quantile(hist, RSI_ZONE[1])];
  }
  if (!RSI_PERIODS.every((n) => Number.isFinite(rsi[n].v) && Number.isFinite(rsi[n].prev))) return null;
  const A = atrSeries(bars, RSI_ATR);
  // the stochastic: raw %K, %K (its average) and %D (the average of %K), the last few
  const raw = bars.map((b, i) => (i >= RSI_STOCH.k - 1 ? rawK(bars.slice(i - RSI_STOCH.k + 1, i + 1), b.c) : NaN));
  const K = raw.map((_, i) => (i >= RSI_STOCH.k + RSI_STOCH.smooth - 2 ? mean(raw.slice(i - RSI_STOCH.smooth + 1, i + 1)) : NaN));
  const D = K.map((_, i) => (i >= RSI_STOCH.k + RSI_STOCH.smooth + RSI_STOCH.d - 3 ? mean(K.slice(i - RSI_STOCH.d + 1, i + 1)) : NaN));
  const stoch = { hl: bars.slice(-RSI_STOCH.k).map(({ h, l }) => ({ h, l })), raw: raw.slice(-RSI_STOCH.smooth), k: K.slice(-RSI_STOCH.d), d: D[e] };
  // swings and divergences of the finished candles (only the recent ones matter: a divergence is
  // at most RSI_DIV.maxSep candles long and shown for RSI_FRESH candles)
  const from = Math.max(RSI_PIVOT, e - 4 * TAIL);
  const last = { low: null, high: null }, events = [];
  for (let i = from; i + RSI_PIVOT <= e; i++) {
    for (const low of [true, false]) {
      if (!isSwing(bars, i, low)) continue;
      const cur = { i, t: bars[i].t, price: low ? bars[i].l : bars[i].h, r: swingRsi(R, i, low) };
      const prev = last[low ? 'low' : 'high'];
      last[low ? 'low' : 'high'] = cur;
      if (!prev) continue;
      let ext = low ? -Infinity : Infinity;
      for (let j = prev.i; j <= i; j++) ext = low ? Math.max(ext, bars[j].h) : Math.min(ext, bars[j].l);
      const div = divergenceOf(prev, cur, ext, A[i], low);
      if (!div) continue;
      const c = i + RSI_PIVOT; // the candle that confirms the swing
      let voidT = null;
      for (let j = c + 1; j <= e; j++) if (low ? bars[j].c < cur.price : bars[j].c > cur.price) { voidT = bars[j].t; break; }
      events.push({ t: bars[c].t, pivotT: cur.t, price: cur.price, ...div, r7: R[7][c], voidT });
    }
  }
  const swing = (s) => (s ? { t: s.t, price: s.price, r: s.r } : null);
  const tail = bars.slice(-TAIL).map((b, j) => {
    const i = e - Math.min(TAIL, bars.length) + 1 + j;
    return { t: b.t, h: b.h, l: b.l, c: b.c, r: Object.fromEntries(RSI_PERIODS.map((n) => [n, R[n][i]])) };
  });
  return {
    t: bars[e].t, ms, close: bars[e].c, rsi, zones, atr: A[e], stoch, tail,
    swings: { low: swing(last.low), high: swing(last.high) }, events: events.slice(-4),
  };
}

/** Slope class of an RSI change in one candle: ±2 strong, ±1 weak, 0 flat. */
export const slopeClass = (d) => (!Number.isFinite(d) ? 0 : Math.abs(d) >= RSI_SLOPE ? 2 * Math.sign(d) : Math.abs(d) >= 1 ? Math.sign(d) : 0);

/**
 * One timeframe now: the history (rsiHistory) stepped by the candles after it, `live` ({ t, o, h, l,
 * c }, oldest first, one every history.ms: a finished candle not in the history yet, then the running
 * one); none: the reading of the newest finished candle. null without a history.
 * { t (the candle now), live (true when stepped), v: { n: RSI }, prev: { n: RSI one candle before },
 *   zones, atr, sto: { k, d } or null, div (the divergence shown, or null): { kind, dir, layers,
 *   stage: 'dev' | 'pend' | 'conf' | 'weak' | 'void', age (candles since confirmed or voided) } }
 */
export function rsiReading(H, live = []) {
  if (!H) return null;
  const add = (Array.isArray(live) ? live : []).filter(finite);
  for (let j = 0; j < add.length; j++) if (add[j].t !== H.t + (j + 1) * H.ms) return rsiReading(H, add.slice(0, j));
  const v = {}, prev = {};
  for (const n of RSI_PERIODS) {
    let s = H.rsi[n], c = H.close, p = H.rsi[n].prev, x = H.rsi[n].v;
    for (const b of add) { p = x; s = step(s, n, b.c - c); c = b.c; x = rsiOf(s.g, s.l); }
    v[n] = x;
    prev[n] = p;
  }
  // the stochastic and the ATR, one step per candle
  let atr = H.atr, pc = H.close;
  const hl = [...H.stoch.hl], raw = [...H.stoch.raw], k = [...H.stoch.k];
  let d = H.stoch.d;
  for (const b of add) {
    atr = (atr * (RSI_ATR - 1) + Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc))) / RSI_ATR;
    pc = b.c;
    hl.push({ h: b.h, l: b.l });
    raw.push(rawK(hl, b.c));
    k.push(mean(raw.slice(-RSI_STOCH.smooth)));
    d = mean(k.slice(-RSI_STOCH.d));
  }
  const kNow = k.at(-1);
  const sto = Number.isFinite(kNow) && Number.isFinite(d) ? { k: kNow, d } : null;
  const now = add.length ? add.at(-1).t : H.t;
  return { t: now, live: add.length > 0, v, prev, zones: H.zones, atr, sto, div: divergenceNow(H, add, v, atr, now) };
}

/**
 * The divergence to show now: the newest one of the finished candles while fresh (confirmed,
 * weakening or invalidated), else one the newest candles are making (pending: a finished candle,
 * developing: a live one), compared with the newest confirmed swing of its side.
 */
function divergenceNow(H, add, v, atr, now) {
  const ms = H.ms, age = (t) => Math.round((now - t) / ms);
  let shown = null;
  const ev = H.events.at(-1);
  if (ev) {
    if (ev.voidT != null) {
      if (age(ev.voidT) <= RSI_FRESH) shown = { kind: ev.kind, dir: ev.dir, layers: ev.layers, stage: 'void', age: age(ev.voidT) };
    } else if (age(ev.t) <= RSI_FRESH) {
      const back = Number.isFinite(ev.r7) && ev.dir * (v[7] - ev.r7) < -RSI_DIV.delta[7];
      shown = { kind: ev.kind, dir: ev.dir, layers: ev.layers, stage: back ? 'weak' : 'conf', age: age(ev.t) };
    }
  }
  if (shown && shown.stage !== 'void') return shown;
  // a newer swing being made: the farthest price since the newest confirmed swing of each side
  const candles = [...H.tail.map((b) => ({ ...b, done: true })), ...add.map((b, j) => ({ t: b.t, h: b.h, l: b.l, c: b.c, done: false,
    r: j === add.length - 1 ? v : null }))];
  let best = null;
  for (const low of [true, false]) {
    const a = H.swings[low ? 'low' : 'high'];
    if (!a) continue;
    const after = candles.filter((b) => b.t > a.t);
    if (!after.length) continue;
    let ci = 0;
    after.forEach((b, j) => { if (low ? b.l <= after[ci].l : b.h >= after[ci].h) ci = j; });
    const cand = after[ci];
    // still unconfirmed: one of the last RSI_PIVOT finished candles, or a live one
    const doneAfter = after.slice(ci + 1).filter((b) => b.done).length;
    if (cand.done && doneAfter >= RSI_PIVOT) continue;
    const r = cand.r;
    if (!r) continue; // a finished candle the feed has not delivered: its RSI alone is not kept
    const prevB = after[ci - 1] ?? candles[candles.indexOf(cand) - 1];
    const nextB = after[ci + 1];
    const rs = {};
    for (const n of RSI_PERIODS) {
      const xs = [prevB?.r?.[n], r[n], nextB?.r?.[n]].filter(Number.isFinite);
      rs[n] = low ? Math.min(...xs) : Math.max(...xs);
    }
    let ext = low ? -Infinity : Infinity;
    for (const b of candles) if (b.t >= a.t && b.t <= cand.t) ext = low ? Math.max(ext, b.h) : Math.min(ext, b.l);
    const sep = Math.round((cand.t - a.t) / ms);
    const div = divergenceOf({ i: 0, price: a.price, r: a.r }, { i: sep, price: low ? cand.l : cand.h, r: rs }, ext, atr, low);
    if (!div) continue;
    const found = { ...div, stage: cand.done ? 'pend' : 'dev', age: 0 };
    if (!best || (found.stage === 'pend' && best.stage === 'dev')) best = found;
  }
  return best ?? shown;
}

/** The side of an RSI 14 value: +1 above 50, −1 below, 0 at 50. */
const sideOf = (x) => (x > 50 ? 1 : x < 50 ? -1 : 0);
/** How far RSI 14 is towards its zone on side s: 0 at 50, 1 at the zone's edge or beyond. */
function strength(r, s) {
  const [lo, hi] = r.zones[14], x = r.v[14];
  if (s > 0) return hi > 50 ? clamp((x - 50) / (hi - 50)) : 0;
  if (s < 0) return lo < 50 ? clamp((50 - x) / (50 - lo)) : 0;
  return 0;
}
/** Each period's zone now: +1 at or above its high zone, −1 at or below its low one, 0 between. */
const zoneOf = (r, n) => (r.v[n] >= r.zones[n][1] ? 1 : r.v[n] <= r.zones[n][0] ? -1 : 0);
/** A timeframe leans this far towards a side before it has one (below: no side). */
const MIN_SIDE = 0.15;
/** Strong momentum: RSI 14 this far towards its zone; a pullback or a weakening from this far. */
const STRONG = 0.5, HELD = 0.25;
/** Fuel's parts: strength, acceleration, room, and what a divergence against it takes off by stage. */
const FUEL = Object.freeze({ strength: 0.45, accel: 0.3, room: 0.25, against: Object.freeze({ dev: 0.15, str: 0.15, pend: 0.25, conf: 0.35, weak: 0.35 }) });

/**
 * Remaining momentum of side s (0–99): how strong RSI 14 is on that side, whether RSI 7 still
 * accelerates that way, how much room RSI 3 has before its extreme, less a regular divergence
 * against that side (by its stage). A description, not a probability.
 */
function fuelOf(r, s) {
  if (!r || !s) return null;
  const [lo3, hi3] = r.zones[3];
  const accel = clamp(0.5 + (s * (r.v[7] - r.prev[7])) / 10);
  const room = hi3 > lo3 ? clamp(s > 0 ? (hi3 - r.v[3]) / (hi3 - lo3) : (r.v[3] - lo3) / (hi3 - lo3)) : 0;
  const d = r.div;
  const pen = d && d.kind === 'R' && d.dir === -s ? FUEL.against[d.stage] ?? 0 : 0;
  return Math.round(99 * clamp(FUEL.strength * strength(r, s) + FUEL.accel * accel + FUEL.room * room - pen));
}

/** The picture's values of one timeframe (whole numbers and words). */
function tfModel(r) {
  if (!r) return null;
  const s = sideOf(r.v[14]);
  const div = r.div ? { kind: r.div.kind, dir: r.div.dir, layers: [...r.div.layers], stage: r.div.stage } : null;
  return {
    r: RSI_PERIODS.map((n) => Math.min(99, Math.max(0, Math.round(r.v[n])))),
    slope: RSI_PERIODS.map((n) => slopeClass(r.v[n] - r.prev[n])),
    zone: RSI_PERIODS.map((n) => zoneOf(r, n)),
    side: strength(r, s) >= MIN_SIDE ? s : 0,
    div,
    sto: r.sto ? stoOf(r.sto) : null,
  };
}

/** The stochastic's turn: dir +1 %K over %D, −1 under, 0 equal; extreme: it turns from its own extreme zone. */
function stoOf({ k, d }) {
  const dir = k > d ? 1 : k < d ? -1 : 0;
  const extreme = dir > 0 ? Math.min(k, d) <= RSI_STOCH.low : dir < 0 ? Math.max(k, d) >= RSI_STOCH.high : false;
  return { dir, extreme };
}

/**
 * The M5 state (side: the side it is about; stage; bounce: the setup it shows, or null):
 *   exhausted / early   a regular divergence against `side` (confirmed or weakening / being made)
 *   recovering / pullback  a hidden divergence with `side` (confirmed / being made)
 *   resumed             a regular divergence against `side` was invalidated: that side pushes on
 *   pullback (watch)    RSI 14 held on `side`, RSI 3 at its opposite zone, the structure not against
 *   weakening (watch)   RSI 14 held on `side`, RSI 3 and RSI 7 both turning against it
 *   strong              RSI 14 at least STRONG towards its zone, RSI 7 the same side, RSI 14 not turning back
 *   lead                RSI 14 and RSI 7 on `side`
 *   mixed               no side
 * Weakening is not a reversal, exhaustion is not a confirmed reversal, a divergence is not an entry.
 */
function m5State(r, bias) {
  const s = sideOf(r.v[14]), str = strength(r, s), d = r.div;
  if (d && d.stage !== 'void') {
    let stage = d.stage;
    if (stage === 'dev' && (d.layers.length >= 2 || (r.sto && stoOf(r.sto).dir === d.dir && stoOf(r.sto).extreme))) stage = 'str';
    if (d.kind === 'R') return { state: d.stage === 'conf' || d.stage === 'weak' ? 'exhausted' : 'early', side: -d.dir, stage, bounce: { type: 'exh', dir: d.dir, stage } };
    return { state: d.stage === 'conf' || d.stage === 'weak' ? 'recovering' : 'pullback', side: d.dir, stage, bounce: { type: 'pb', dir: d.dir, stage } };
  }
  if (d?.stage === 'void' && d.kind === 'R') return { state: 'resumed', side: -d.dir, stage: 'void', bounce: null };
  const voided = d?.stage === 'void';
  const plain = (state, side, stage) => ({ state, side, stage: voided ? 'void' : stage, bounce: null });
  if (!s || str < MIN_SIDE) return plain('mixed', 0, 'none');
  const turn = (n) => slopeClass(r.v[n] - r.prev[n]);
  if (str >= HELD && zoneOf(r, 3) === -s && bias !== -s) return plain('pullback', s, 'watch');
  if (str >= HELD && s * turn(3) < 0 && s * turn(7) < 0) return plain('weakening', s, 'watch');
  if (str >= STRONG && sideOf(r.v[7]) === s && s * turn(14) >= 0) return plain('strong', s, 'trend');
  if (sideOf(r.v[7]) === s) return plain('lead', s, 'trend');
  return plain('mixed', 0, 'none');
}

/**
 * M1's entry timing for a move of side dir: late (its RSI 3 already at that side's zone: chasing),
 * ready (its RSI 3 turning that way and its stochastic crossing that way), else wait. null: unknown.
 */
function timingOf(r, dir) {
  if (!r || !dir) return null;
  if (zoneOf(r, 3) === dir) return 'late';
  const sto = r.sto ? stoOf(r.sto) : null;
  if (dir * slopeClass(r.v[3] - r.prev[3]) > 0 && sto?.dir === dir) return 'ready';
  return 'wait';
}

/**
 * M15's context for a move of side dir: with (RSI 14 on that side, or a divergence of M15 that
 * way), against (RSI 14 on the other side), neutral (no side). A risk context: it never changes the
 * M5 reading. null: unknown.
 */
function contextOf(r, dir) {
  if (!r || !dir) return null;
  if (r.div && r.div.dir === dir && r.div.stage !== 'void') return 'with';
  const s = sideOf(r.v[14]);
  if (strength(r, s) < MIN_SIDE) return 'neutral';
  return s === dir ? 'with' : 'against';
}

/**
 * The picture's RSI values from the readings of M1, M5 and M15 (rsiReading, or null when unknown).
 * bias: the M5 E structure's direction (+1 / −1, 0 / null unknown), read only: a pullback is not
 * called against it. Returns { M1, M5, M15 } (each tfModel, or null) and m5: { state, side, stage,
 * bounce: { type: 'exh' | 'pb', dir, stage } or null, fuel (0–99 of `side`, null without a side),
 * timing (M1: 'ready' | 'wait' | 'late' | null), context (M15: 'with' | 'neutral' | 'against' |
 * null) }, or m5 null when M5 is unknown. The direction timing and context are read for: the
 * bounce's, else the M5 side.
 */
export function rsiModel(readings = {}, { bias = null } = {}) {
  const { M1 = null, M5 = null, M15 = null } = readings ?? {};
  const out = { M1: tfModel(M1), M5: tfModel(M5), M15: tfModel(M15), m5: null };
  if (!M5) return out;
  const st = m5State(M5, bias === 1 || bias === -1 ? bias : null);
  const dir = st.bounce?.dir ?? st.side;
  out.m5 = { ...st, fuel: st.side ? fuelOf(M5, st.side) : null, timing: timingOf(M1, dir), context: contextOf(M15, dir) };
  return out;
}
