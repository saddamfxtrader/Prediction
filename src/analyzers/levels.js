import { atrSeries, BREAK_MARGIN, BREAK_CLOSES } from './range.js';
import { sessionInstances } from '../session/tradingSessions.js';

/*
 * The key-level engine: which price matters most to the M5 chart right now, how important it is and
 * what price is doing there. It only DESCRIBES. The research on real BTCUSDT data (README, "Key
 * Level engine") found that no kind of level draws a reaction that a shifted or random price does
 * not draw as well, so nothing here says a bounce is likely: the number is an IMPORTANCE (how big
 * and how many independent things meet at that price), never a probability, and there is no Buy,
 * Sell or percentage.
 *
 * Everything is read from FINISHED candles (M1 and M15 of the E / I structure feed): M5 is made of
 * whole groups of five M1 candles, H1 / H4 / D1 of whole groups of M15 candles, each equal to the
 * exchange's own candle. A level is made, changed or confirmed only when a candle closes; only the
 * distance to the price now, and TESTING / APPROACH, follow the price. A level the data cannot make
 * (too little history) is not made, never guessed.
 *
 * LEVELS (candidates; each has a root: the one price event it comes from, so the same swing high
 * that is also a session high, a previous-day high and an equal high is ONE event):
 *   S5 S15 S60 S240   swing highs / lows (5-candle fractals) of M5 / M15 / H1 / H4
 *   EQH EQL           two M15 swing highs (lows) within EQ_ATR of the M15 ATR: stops rest beyond them
 *   PDH PDL           previous UTC day's high / low;   DO WO  today's / this week's open (UTC)
 *   ASH ASL LOH LOL NYH NYL   the last finished Asian / London / New York session's high / low
 *   dPOC dVAH dVAL    the previous day's volume profile (POC, value area high / low); nPOC an older
 *                     day's POC that price has not traded at since
 *   VWP               today's VWAP;   PVT  classic pivot P, R1, S1 of the previous day
 *   OB FVG BRK        order block, fair value gap and breaker of M15, each as its near edge (no box)
 *   R1K R500          round numbers of 1000 and 500 dollars
 *   rHI rLO rPC       the M5 range engine's running range high / low / POC (a range alone is never shown)
 * Not made (data, or no evidence): previous-week and monthly levels (the history holds them only
 * part of the time), Fibonacci, Camarilla, M1 swings.
 *
 * Candidates within CLUSTER_ATR of each other form one level at the price of the highest-ranked
 * one (a real price, never an average; among equals the highest high or the lowest low). Importance = the rank of its biggest source (observed
 * structure by timeframe: M5 / M15 = 1, H1 / H4 / sessions / round thousands = 2, previous day /
 * week = 3; computed levels (VWAP, pivots, ranges, zones) = 1) + 1 when two or more independent
 * kinds meet (STRUCT swing / equal / session / previous day; TIME opens and pivots; VOL profile and
 * VWAP; PSY round numbers; ZONE; RANGE; counted once each, never by name) − 1 when it has already
 * been swept or broken. 1 to 3, no more.
 *
 * Liquidity (a guess from price only, on Spot data): an untouched swing / equal / session / day
 * extreme above the price is BSL (buy stops), below it SSL; once touched it is RES / SUP.
 *
 * STATE of a level (from the closed candles after it was made, then the price now):
 *   FRESH never touched · TESTED touched before · APPROACH within APPROACH_ATR and closing in ·
 *   TESTING within TEST_ATR · REJECT a close REACT_ATR away after a touch (confirmed by the close;
 *   the same move with the running candle only is `dev`) · SWEPT a wick beyond by SWEEP_ATR or
 *   closes beyond that came back, closed inside again · BROKEN a close BREAK_MARGIN beyond, or
 *   BREAK_CLOSES closes in a row (the range engine's own limits), price still away ·
 *   RETEST price back within RETEST_ATR of a broken level (the role has flipped).
 *   A level that was broken and then closed back through, or was broken long ago, is gone.
 *
 * SELECTION: the one level shown is the most important one within SELECT_ATR of the last close
 * (nearest among equals); none eligible = no line. It changes only when an M5 candle closes, and
 * only when the new one is more important and stays the best for two closes in a row, or the held
 * one is broken, gone or farther than KEEP_ATR. The choice is replayed over the last REPLAY_CLOSES
 * closes every time, so a page that is loaded again shows the same level.
 */
export const M1_MS = 60_000, M5_MS = 300_000, M15_MS = 900_000, H1_MS = 3_600_000, H4_MS = 14_400_000, D1_MS = 86_400_000;
const DAY = D1_MS;
/** Candidates this close (in M5 ATR) are one level. */
export const CLUSTER_ATR = 0.2;
/** Two M15 swing highs (lows) this close, in M15 ATR, are equal. */
export const EQ_ATR = 0.25;
/** Levels farther than this from the last close are not followed at all. */
export const REACH_ATR = 3;
/** The level shown is within this; a held one stays while within KEEP_ATR. */
export const SELECT_ATR = 2;
export const KEEP_ATR = 2.5;
/** Price this close (ATR) is testing the level; this close and closing in is approaching it; after a break, this close is a retest. */
export const TEST_ATR = 0.25;
export const APPROACH_ATR = 1;
export const RETEST_ATR = 0.5;
/** A wick this far beyond a level that closes back inside is a sweep; a close this far away after a touch is a reaction. */
export const SWEEP_ATR = 0.1;
export const REACT_ATR = 0.5;
/** Candles after a touch in which the reaction counts; how long a reaction, a sweep and a break are read. */
export const REACT_CANDLES = 3;
export const REACT_LIFE_MS = 6 * M5_MS;
export const SWEPT_LIFE_MS = 12 * M5_MS;
export const BROKEN_LIFE_MS = 144 * M5_MS;
/** Least finished candles for any level. */
export const MIN_M5 = 60;
export const MIN_M15 = 100;
/** Closes the choice is replayed over, and closes in a row a more important level must stay best. */
export const REPLAY_CLOSES = 12;
export const PERSIST_CLOSES = 2;
/** How long a kind of level lasts after it is made (ms). */
const LIFE = Object.freeze({ S5: 12 * 3_600_000, S15: 3 * DAY, S60: 7 * DAY, S240: 14 * DAY, EQ: 3 * DAY, DAY, WEEK: 7 * DAY, ZONE: 3 * DAY });
export const ROLES = Object.freeze(['RES', 'SUP', 'BSL', 'SSL']);
export const STATES = Object.freeze(['FRESH', 'TESTED', 'APPROACH', 'TESTING', 'REJECT', 'SWEPT', 'BROKEN', 'RETEST']);

const fin = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
const finPrice = (x) => Number.isFinite(x) && x > 0;

/**
 * Whole groups of `src` candles (length srcMs, { t, o, h, l, c, v }, oldest first) as candles of
 * length ms: a group counts only with all its candles, one after the other. A partial group at the
 * start, a gap or a bad candle leaves that group out. { t, o, h, l, c, v }.
 */
export function groupCandles(src, srcMs, ms) {
  const n = Math.round(ms / srcMs), out = [];
  if (!Array.isArray(src)) return out;
  let i = 0;
  while (i < src.length) {
    const t0 = Math.floor(src[i].t / ms) * ms;
    let ok = i + n <= src.length && src[i].t === t0;
    if (ok) for (let k = 0; k < n; k++) if (!fin(src[i + k]) || src[i + k].t !== t0 + k * srcMs) { ok = false; break; }
    if (ok) {
      let h = -Infinity, l = Infinity, v = 0;
      for (let k = 0; k < n; k++) {
        const b = src[i + k];
        if (b.h > h) h = b.h;
        if (b.l < l) l = b.l;
        if (Number.isFinite(b.v) && b.v > 0) v += b.v;
      }
      out.push({ t: t0, o: src[i].o, h, l, c: src[i + n - 1].c, v });
      i += n;
    } else {
      while (i < src.length && src[i].t < t0 + ms) i++;
    }
  }
  return out;
}

/** The fractal swings of finished candles: { j, high, price, t, born }, a swing known once k candles closed after it (src/analyzers/structure.js's rule). */
export function swingsOf(candles, k, ms) {
  const out = [];
  for (let j = k; j < candles.length - k; j++) {
    const b = candles[j];
    let high = true, low = true;
    for (let d = 1; d <= k; d++) {
      if (!(b.h > candles[j - d].h && b.h >= candles[j + d].h)) high = false;
      if (!(b.l < candles[j - d].l && b.l <= candles[j + d].l)) low = false;
    }
    if (high) out.push({ j, high: true, price: b.h, t: b.t, born: b.t + (k + 1) * ms });
    if (low) out.push({ j, high: false, price: b.l, t: b.t, born: b.t + (k + 1) * ms });
  }
  return out;
}

/** A bin width from an ATR: 0.15 ATR on a 1 / 2 / 5 ladder, so it does not change with every candle. */
export function niceStep(x) {
  if (!(x > 0)) return 1;
  const e = 10 ** Math.floor(Math.log10(x));
  let best = e, err = Infinity;
  for (const m of [1, 2, 5, 10]) { const d = Math.abs(Math.log(x / (m * e))); if (d < err) { err = d; best = m * e; } }
  return best;
}

/**
 * A volume profile of candles ({ o, h, l, c, v }): each candle's volume spread over price bins of
 * `step` dollars, half evenly over its high–low, half over its body (the range engine's way; an
 * estimate: a candle's volume is not known by price). { poc, vah, val } (the value area: 70 %
 * around the fullest bin), or null without volume.
 */
export function volumeProfile(candles, step) {
  if (!(step > 0) || !candles?.length) return null;
  let lo = Infinity, hi = -Infinity;
  for (const b of candles) { if (b.l < lo) lo = b.l; if (b.h > hi) hi = b.h; }
  if (!(hi >= lo)) return null;
  const base = Math.floor(lo / step) * step, nb = Math.max(1, Math.ceil((hi - base) / step) + 1);
  const bins = new Float64Array(nb);
  const spread = (x0, x1, w) => {
    if (!(w > 0)) return;
    if (!(x1 - x0 > 1e-9)) { bins[Math.min(nb - 1, Math.max(0, Math.floor((x0 - base) / step)))] += w; return; }
    const i0 = Math.max(0, Math.floor((x0 - base) / step)), i1 = Math.min(nb - 1, Math.floor((x1 - base) / step));
    for (let i = i0; i <= i1; i++) {
      const a = Math.max(x0, base + i * step), b = Math.min(x1, base + (i + 1) * step);
      if (b > a) bins[i] += (w * (b - a)) / (x1 - x0);
    }
  };
  let total = 0;
  for (const b of candles) {
    const v = Number.isFinite(b.v) && b.v > 0 ? b.v : 0;
    if (!v) continue;
    total += v;
    spread(b.l, b.h, v / 2);
    spread(Math.min(b.o, b.c), Math.max(b.o, b.c), v / 2);
  }
  if (!(total > 0)) return null;
  const mid = (lo + hi) / 2;
  let pk = 0;
  for (let i = 1; i < nb; i++) {
    if (bins[i] > bins[pk] || (bins[i] === bins[pk] && Math.abs(base + (i + 0.5) * step - mid) < Math.abs(base + (pk + 0.5) * step - mid))) pk = i;
  }
  let a = pk, b = pk, acc = bins[pk];
  while (acc < 0.7 * total && (a > 0 || b < nb - 1)) {
    const up = b + 1 < nb ? bins[b + 1] : -1, dn = a - 1 >= 0 ? bins[a - 1] : -1;
    if (up >= dn) { b++; acc += bins[b]; } else { a--; acc += bins[a]; }
  }
  return { poc: base + (pk + 0.5) * step, vah: base + (b + 1) * step, val: base + a * step };
}

/** The UTC week's start (Monday 00:00) of an instant. */
const weekStart = (t) => { const d = Math.floor(t / DAY); return (d - ((d + 3) % 7)) * DAY; };

/*
 * The candidates: { price, tag, cls, rank, root, side, liq, born, life }.
 *   side: +1 acts as resistance (a high), −1 as support (a low), 0 neither (decided by where price was)
 *   liq:  its side is stops resting beyond an extreme (BSL / SSL)
 */
function candidates(X) {
  const { m5, m15, h1, h4, d1, atr, atr15, closeT, ranges, close } = X;
  const out = [];
  const add = (c) => { if (finPrice(c.price) && c.born <= closeT && closeT - c.born <= c.life) out.push(c); };
  const extreme = (tag, price, high, rank, born, life) => add({ price, tag, cls: 'STRUCT', rank, root: `${high ? 'H' : 'L'}:${price}`, side: high ? 1 : -1, liq: true, born, life });
  const A = (tf, arr, ms, rank, life) => {
    for (const s of swingsOf(arr, 2, ms)) extreme(tf, s.price, s.high, rank, s.born, life);
  };
  A('S5', m5, M5_MS, 1, LIFE.S5);
  A('S15', m15, M15_MS, 1, LIFE.S15);
  A('S60', h1, H1_MS, 2, LIFE.S60);
  A('S240', h4, H4_MS, 2, LIFE.S240);
  // equal highs / lows of M15
  const sw = swingsOf(m15, 2, M15_MS);
  for (const high of [true, false]) {
    const arr = sw.filter((s) => s.high === high);
    for (let a = 0; a < arr.length; a++) {
      for (let b = a + 1; b < arr.length; b++) {
        const gap = arr[b].j - arr[a].j;
        if (gap > 60) break;
        if (gap < 4) continue;
        const tol = EQ_ATR * (atr15[arr[b].j] || NaN);
        if (Number.isFinite(tol) && Math.abs(arr[a].price - arr[b].price) <= tol) {
          extreme(high ? 'EQH' : 'EQL', high ? Math.max(arr[a].price, arr[b].price) : Math.min(arr[a].price, arr[b].price), high, 1, arr[b].born, LIFE.EQ);
          break;
        }
      }
    }
  }
  // previous day, today's open, this week's open, pivots
  const today = Math.floor(closeT / DAY) * DAY, prev = d1.find((b) => b.t === today - DAY);
  if (prev) {
    extreme('PDH', prev.h, true, 3, today, LIFE.DAY);
    extreme('PDL', prev.l, false, 3, today, LIFE.DAY);
    const P = (prev.h + prev.l + prev.c) / 3;
    for (const [name, price] of [['P', P], ['R1', 2 * P - prev.l], ['S1', 2 * P - prev.h]]) {
      add({ price, tag: 'PVT', cls: 'TIME', rank: 1, root: `PVT:${today}:${name}`, side: 0, liq: false, born: today, life: LIFE.DAY });
    }
  }
  const first = (t) => m15.find((b) => b.t === t);
  const dOpen = first(today);
  if (dOpen) add({ price: dOpen.o, tag: 'DO', cls: 'TIME', rank: 3, root: `DO:${today}`, side: 0, liq: false, born: today + M15_MS, life: LIFE.DAY });
  const wk = weekStart(closeT), wOpen = first(wk);
  if (wOpen) add({ price: wOpen.o, tag: 'WO', cls: 'TIME', rank: 3, root: `WO:${wk}`, side: 0, liq: false, born: wk + M15_MS, life: LIFE.WEEK });
  // sessions (their own city's clock, summer time included)
  if (m15.length) {
    const TAGS = { asia: ['ASH', 'ASL'], london: ['LOH', 'LOL'], ny: ['NYH', 'NYL'] };
    for (const s of sessionInstances(m15[0].t, closeT)) {
      if (s.end > closeT) continue;
      const bars = m15.filter((b) => b.t >= s.start && b.t + M15_MS <= s.end);
      if (bars.length !== Math.round((s.end - s.start) / M15_MS)) continue;
      extreme(TAGS[s.id][0], Math.max(...bars.map((b) => b.h)), true, 2, s.end, LIFE.DAY);
      extreme(TAGS[s.id][1], Math.min(...bars.map((b) => b.l)), false, 2, s.end, LIFE.DAY);
    }
  }
  // volume: yesterday's profile, older POCs nobody has traded at since, today's VWAP
  const byDay = new Map();
  for (const b of m15) { const k = Math.floor(b.t / DAY) * DAY; (byDay.get(k) ?? byDay.set(k, []).get(k)).push(b); }
  const step = niceStep(0.15 * atr), perDay = DAY / M15_MS;
  for (let k = 1; k <= 9; k++) {
    const day = today - k * DAY, bars = byDay.get(day);
    if (!bars || bars.length !== perDay) continue;
    const vp = volumeProfile(bars, step);
    if (!vp) continue;
    const root = `VP:${day}`;
    if (k === 1) {
      for (const [tag, price] of [['dPOC', vp.poc], ['dVAH', vp.vah], ['dVAL', vp.val]]) add({ price, tag, cls: 'VOL', rank: 3, root: `${root}:${tag}`, side: 0, liq: false, born: today, life: LIFE.DAY });
    } else if (!m15.some((b) => b.t >= day + DAY && b.l <= vp.poc && vp.poc <= b.h)) {
      add({ price: vp.poc, tag: 'nPOC', cls: 'VOL', rank: 3, root: `${root}:POC`, side: 0, liq: false, born: day + DAY, life: Infinity });
    }
  }
  const mine = byDay.get(today) ?? [];
  if (mine.length >= 8) {
    let pv = 0, vv = 0;
    for (const b of mine) { const v = Number.isFinite(b.v) && b.v > 0 ? b.v : 0; pv += ((b.h + b.l + b.c) / 3) * v; vv += v; }
    if (vv > 0) add({ price: pv / vv, tag: 'VWP', cls: 'VOL', rank: 1, root: `VWAP:${today}`, side: 0, liq: false, born: today + 8 * M15_MS, life: LIFE.DAY });
  }
  // zones of M15, each as the edge price meets first
  for (const z of zonesOf(m15, atr15)) add({ price: z.price, tag: z.tag, cls: 'ZONE', rank: 1, root: z.root, side: z.side, liq: false, born: z.born, life: LIFE.ZONE });
  // round numbers near the price
  const span = REACH_ATR * atr + step;
  for (const [tag, size, rank] of [['R1K', 1000, 2], ['R500', 500, 1]]) {
    for (let p = Math.ceil((close - span) / size) * size; p <= close + span; p += size) {
      if (tag === 'R500' && p % 1000 === 0) continue;
      add({ price: p, tag, cls: 'PSY', rank, root: `P:${p}`, side: 0, liq: false, born: X.start, life: Infinity });
    }
  }
  // the M5 range engine's running ranges
  for (const r of Array.isArray(ranges) ? ranges : []) {
    if (!r || r.out || ![r.start, r.end, r.hi, r.lo, r.poc].every(Number.isFinite)) continue;
    const born = r.end + M5_MS;
    for (const [tag, price, side] of [['rHI', r.hi, 1], ['rLO', r.lo, -1], ['rPC', r.poc, 0]]) {
      add({ price, tag, cls: 'RANGE', rank: 1, root: `R:${r.start}:${tag}`, side, liq: false, born, life: Infinity });
    }
  }
  return out;
}

/** Fair value gaps, order blocks and breakers of M15 candles, as { tag, price (the near edge), side, born, root }. */
export function zonesOf(m15, atr15) {
  const out = [];
  const n = m15.length;
  for (let i = 1; i < n - 1; i++) {
    const a = m15[i - 1], b = m15[i], c = m15[i + 1], A = atr15[i];
    if (!(A > 0)) continue;
    const body = Math.abs(b.c - b.o);
    if (body >= A) { // a gap the displacement candle left, still open: no close beyond its far edge since
      if (a.h < c.l && c.l - a.h >= 0.25 * A && !m15.slice(i + 2).some((x) => x.c < a.h)) out.push({ tag: 'FVG', price: c.l, side: -1, born: c.t + M15_MS, root: `FVG:${b.t}` });
      if (a.l > c.h && a.l - c.h >= 0.25 * A && !m15.slice(i + 2).some((x) => x.c > a.l)) out.push({ tag: 'FVG', price: c.h, side: 1, born: c.t + M15_MS, root: `FVG:${b.t}` });
    }
    if (i >= 5 && body >= 1.5 * A) { // the last opposite candle before a strong move that broke the highs (lows) just before it
      const up = b.c > b.o;
      if (up ? b.c > Math.max(...m15.slice(i - 5, i).map((x) => x.h)) : b.c < Math.min(...m15.slice(i - 5, i).map((x) => x.l))) {
        let ob = null;
        for (let j = i - 1; j >= Math.max(0, i - 3) && !ob; j--) if (up ? m15[j].c < m15[j].o : m15[j].c > m15[j].o) ob = m15[j];
        if (!ob) continue;
        const near = up ? ob.h : ob.l, far = up ? ob.l : ob.h, root = `OB:${ob.t}`;
        const k = m15.findIndex((x, q) => q > i && (up ? x.c < far : x.c > far));
        if (k < 0) out.push({ tag: 'OB', price: near, side: up ? -1 : 1, born: b.t + M15_MS, root });
        else if (!m15.slice(k + 1).some((x) => (up ? x.c > near : x.c < near))) out.push({ tag: 'BRK', price: far, side: up ? 1 : -1, born: m15[k].t + M15_MS, root });
      }
    }
  }
  return out;
}

/**
 * What the closed candles after a level was made did with it: `seq` the candles ({ t, ms, o, h, l, c }, M15 then M5),
 * L its price, side0 +1 when it acts as resistance (price below it), −1 as support.
 */
function track(L, side0, seq, born, atr) {
  const H = { side: side0, tapped: false, touches: 0, sweeps: 0, sweepT: null, brokenT: null, flips: 0, invalid: false, touchT: null, reactT: null, run: 0 };
  for (const k of seq) {
    if (k.t < born) continue;
    const end = k.t + k.ms, s = H.side;
    const pen = (s * ((s > 0 ? k.h : k.l) - L)) / atr; // > 0: the wick went beyond the level
    const cb = (s * (k.c - L)) / atr; // > 0: it closed beyond
    if (H.brokenT != null) {
      if (cb >= BREAK_MARGIN) H.invalid = true; // closed back through: the flip failed
      continue;
    }
    if (pen >= 0) H.tapped = true;
    if (cb >= BREAK_MARGIN || (cb > 0 && H.run + 1 >= BREAK_CLOSES)) {
      H.brokenT = end; H.flips++; H.side = -s; H.run = 0;
      continue;
    }
    if (cb > 0) { H.run++; continue; } // a close beyond, not yet a break
    if (H.run > 0 || pen >= SWEEP_ATR) { H.sweeps++; H.sweepT = end; }
    H.run = 0;
    if (pen >= -TEST_ATR) { H.touches++; H.touchT = end; }
    // the first candle that closed REACT_ATR away after a touch (not each later one: one reaction per touch)
    if (H.touchT != null && (H.reactT == null || H.reactT < H.touchT) && end - H.touchT <= (REACT_CANDLES - 1) * k.ms && cb <= -REACT_ATR) H.reactT = end;
  }
  return H;
}

/** The levels of the finished candles at one M5 close: { closeT, atr, close, closes, levels } or null without enough history. */
export function buildBoard({ m1, m15, ranges = [] }) {
  const m5 = groupCandles(m1, M1_MS, M5_MS), q = Array.isArray(m15) ? m15.filter(fin) : [];
  if (m5.length < MIN_M5 || q.length < MIN_M15) return null;
  const atr = atrSeries(m5).at(-1);
  if (!(atr > 0)) return null;
  const closeT = m5.at(-1).t + M5_MS, close = m5.at(-1).c;
  const atr15 = atrSeries(q);
  const X = { m5, m15: q, h1: groupCandles(q, M15_MS, H1_MS), h4: groupCandles(q, M15_MS, H4_MS), d1: groupCandles(q, M15_MS, D1_MS),
    atr, atr15, closeT, close, ranges, start: m5[0].t };
  // one event, one count: candidates of the same root are merged (their names and kinds kept)
  const roots = new Map();
  for (const c of candidates(X)) {
    const e = roots.get(c.root);
    if (!e) roots.set(c.root, { ...c, names: [[c.tag, c.rank]], clss: new Set([c.cls]) });
    else {
      if (!e.names.some(([t]) => t === c.tag)) e.names.push([c.tag, c.rank]);
      e.clss.add(c.cls);
      if (c.rank > e.rank) e.rank = c.rank;
      if (c.liq) e.liq = true;
      if (!e.side) e.side = c.side;
    }
  }
  const events = [...roots.values()];
  // the highest rank first; among equals the highest high / the lowest low (the stops rest beyond the extreme), then the lower price
  const order = (e) => (e.side > 0 ? -e.price : e.price);
  events.sort((a, b) => b.rank - a.rank || order(a) - order(b) || a.price - b.price);
  const tol = CLUSTER_ATR * atr, used = new Set(), levels = [];
  const seq = [...q.filter((b) => b.t + M15_MS <= m5[0].t).map((b) => ({ ...b, ms: M15_MS })), ...m5.map((b) => ({ ...b, ms: M5_MS }))];
  for (const a of events) {
    if (used.has(a)) continue;
    const members = events.filter((e) => !used.has(e) && Math.abs(e.price - a.price) <= tol);
    for (const m of members) used.add(m);
    if (Math.abs(a.price - close) > REACH_ATR * atr) continue;
    const classes = new Set(members.flatMap((m) => [...m.clss]));
    const tags = [];
    for (const [t] of members.flatMap((m) => m.names).sort((x, y) => y[1] - x[1])) if (!tags.includes(t)) tags.push(t);
    const sided = members.find((m) => m.side);
    const L = a.price, side0 = sided ? sided.side : (seq.find((k) => k.t >= a.born)?.c ?? close) < L ? 1 : -1;
    const liqSide = members.some((m) => m.liq && m.side > 0) ? 1 : members.some((m) => m.liq && m.side < 0) ? -1 : 0;
    const H = track(L, side0, seq, a.born, atr);
    const used1 = H.sweeps > 0 || H.flips > 0;
    const str = Math.min(3, Math.max(0, a.rank + (classes.size >= 2 ? 1 : 0) - (used1 ? 1 : 0)));
    levels.push({ price: L, tags, classes: [...classes].sort(), rank: a.rank, str, born: a.born, liqSide, only: classes.size === 1 && classes.has('RANGE'), H });
  }
  return { closeT, atr, close, closes: m5.slice(-4).map((b) => b.c), levels };
}

/** The role of a level against the price at the last close: RES / SUP, or BSL / SSL for stops not yet touched. */
function roleOf(level, board) {
  const above = level.price > board.close || (level.price === board.close && level.H.side > 0);
  if (!level.H.tapped && level.H.flips === 0 && level.H.sweeps === 0 && level.liqSide) {
    if (above && level.liqSide > 0) return 'BSL';
    if (!above && level.liqSide < 0) return 'SSL';
  }
  return above ? 'RES' : 'SUP';
}

/**
 * A level's reading now, or null when it is gone: { price, role, tags, str, st, dev, d, a }.
 *   st / dev: the state; dev = it follows the price now (the running candle), not only closed candles
 *   d: how far above (+) or below (−) the price the level is, in ATR to 0.1
 * price: the price now (null: the last close); running: the running M5 candle { h, l } or null.
 */
export function readLevel(level, board, price = null, running = null) {
  if (!level || level.H.invalid) return null;
  const { H } = level, { atr, close, closeT } = board;
  if (H.brokenT != null && closeT - H.brokenT > BROKEN_LIFE_MS) return null;
  const p = Number.isFinite(price) ? price : close, L = level.price;
  const near = Math.abs(L - p) / atr;
  let st, dev = false;
  if (H.brokenT != null) {
    st = near <= RETEST_ATR ? 'RETEST' : 'BROKEN';
    dev = st === 'RETEST';
  } else {
    const back = near <= TEST_ATR, s = H.side;
    const touchedNow = running && Number.isFinite(running.h) && (s * ((s > 0 ? running.h : running.l) - L)) / atr >= -TEST_ATR;
    const sweptNow = running && Number.isFinite(running.h) && (s * ((s > 0 ? running.h : running.l) - L)) / atr >= SWEEP_ATR;
    const recentTouch = H.touchT != null && closeT - H.touchT <= (REACT_CANDLES - 1) * M5_MS;
    if (!back && H.sweepT != null && closeT - H.sweepT <= SWEPT_LIFE_MS) st = 'SWEPT';
    else if (!back && H.reactT != null && closeT - H.reactT <= REACT_LIFE_MS) st = 'REJECT';
    else if (!back && (recentTouch || touchedNow) && !sweptNow && (s * (L - p)) / atr >= REACT_ATR) { st = 'REJECT'; dev = true; }
    else if (back) { st = 'TESTING'; dev = true; }
    else if (near <= APPROACH_ATR && Math.abs(L - board.closes.at(-1)) < Math.abs(L - board.closes[0])) { st = 'APPROACH'; dev = true; }
    else st = H.touches > 0 ? 'TESTED' : 'FRESH';
  }
  const d = Math.round(((L - p) / atr) * 10) / 10;
  return { price: Math.round(L * 100) / 100, role: roleOf(level, board), tags: level.tags.slice(0, 3), str: level.str, st, dev, d: d === 0 ? 0 : d, a: Math.round(atr * 10) / 10 };
}

/** The most important level within SELECT_ATR of the last close (nearest among equals), or null. */
export function pickLevel(board) {
  let best = null, bd = Infinity;
  for (const lv of board.levels) {
    if (lv.str < 1 || lv.only) continue;
    const r = readLevel(lv, board);
    if (!r || r.st === 'BROKEN') continue;
    const dist = Math.abs(lv.price - board.close) / board.atr;
    if (dist > SELECT_ATR) continue;
    if (!best || lv.str > best.str || (lv.str === best.str && (dist < bd || (dist === bd && lv.price < best.price)))) { best = lv; bd = dist; }
  }
  return best;
}

/**
 * The level held after a series of boards (oldest first, one per M5 close): the best level of the
 * first; after that it stays until it is broken, gone or farther than KEEP_ATR, or a more
 * important level has been the best for PERSIST_CLOSES closes in a row. Returns { level, board } of
 * the last board, or null: no line.
 */
export function holdLevel(boards) {
  let held = null, pend = null;
  for (const b of boards) {
    const best = pickLevel(b);
    if (!held) { held = best ? best.price : null; continue; }
    const cur = b.levels.find((lv) => Math.abs(lv.price - held) <= 0.1 * b.atr);
    const r = cur ? readLevel(cur, b) : null;
    if (!cur || !r || r.st === 'BROKEN' || cur.str < 1 || cur.only || Math.abs(cur.price - b.close) / b.atr > KEEP_ATR) { held = best ? best.price : null; pend = null; continue; }
    held = cur.price;
    if (best && best !== cur && best.str > cur.str) {
      pend = pend && Math.abs(pend.price - best.price) <= 0.1 * b.atr ? { price: best.price, n: pend.n + 1 } : { price: best.price, n: 1 };
      if (pend.n >= PERSIST_CLOSES) { held = best.price; pend = null; }
    } else pend = null;
  }
  const last = boards.at(-1);
  if (held == null || !last) return null;
  const level = last.levels.find((lv) => Math.abs(lv.price - held) <= 0.1 * last.atr);
  return level ? { level, board: last } : null;
}

/** The boards of the last `closes` M5 closes (oldest first) from the finished candles, each as the page would have seen it then. */
export function boardsOf({ m1, m15, ranges = [], closes = REPLAY_CLOSES }) {
  const first = buildBoard({ m1, m15, ranges });
  if (!first) return [];
  const out = [first];
  for (let k = 1; k < closes; k++) {
    const T = first.closeT - k * M5_MS;
    const board = buildBoard({
      m1: m1.filter((b) => b.t < T), m15: m15.filter((b) => b.t + M15_MS <= T),
      ranges: ranges.filter((r) => r && !(r.end + M5_MS > T)).map((r) => (r.out && r.out.t + M5_MS > T ? { ...r, out: null } : r)),
    });
    if (!board) break;
    out.unshift(board);
  }
  return out;
}

/** The picture's level value (or null: no line) of the finished candles; price / running: the price now and the running M5 candle. */
export function levelValue({ m1, m15, ranges = [], price = null, running = null }) {
  const held = holdLevel(boardsOf({ m1, m15, ranges }));
  return held ? readLevel(held.level, held.board, price, running) : null;
}
