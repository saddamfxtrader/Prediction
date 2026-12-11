import { SIGNAL } from '../config.js';

/**
 * The M5 signal, rule 2: during the running M5 candle it tells how the NEXT M5 candle will
 * close (README "M5 সিগনাল"; every number in SIGNAL, src/config.js; the research behind it:
 * docs/reports/m5-signal-v2.md). Pure: no clock, no storage, no sound. The runtime
 * (src/signal/signalFeed.js) calls evaluateSignal() every SIGNAL.gridSec seconds of the running
 * candle and keeps the first firing for each next candle; tools/measure-m5.mjs runs the same
 * functions on the 1-second replay.
 *
 * The decision candle is the running one (`off`: its seconds covered); the target is the
 * candle that opens when it closes. A strong signal may sound from window.fromSec on; a
 * weaker one (to keep 3–5 an hour) only at the last look, window.toSec, when the most is known.
 */

export const M5_SEC = 300;
export const M5_MS = 300_000;
export const HOUR_MS = 3_600_000;
/** Target candles in one clock hour. */
export const SLOTS = HOUR_MS / M5_MS;
/** The M5 meter's section rows the rule reads (Liquidity left out: no order book in history). */
export const SIGNAL_SECTIONS = Object.freeze(['vwap', 'structure', 'flow', 'volume', 'price', 'levels', 'pressure', 'wick', 'momentum']);
/** Every input of the model, in the order of SIGNAL.model weights (featuresOf). */
export const FEATURES = Object.freeze([
  // the running candle
  'pr', 'uw', 'lw', 'imb', 'vr',
  // the finished M5 candles before it
  'r1', 'r2', 'r3', 'r12', 'imb1', 'range1', 'pos12', 'm15pos', 'h1pos',
  // the project's meters, sections, structure and levels
  'm5_net', 'm5_fast', 'm5_vel', 'm5_up', ...SIGNAL_SECTIONS.map((id) => `s_${id}`),
  'm15_net', 'm15_fast', 'm15_up', 'm1_net', 'm1_fast', 'm1_up',
  'iTrend', 'eTrend', 'iBos', 'iChoch', 'eBos', 'eChoch', 'lvl', 'prev',
]);

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const clip = (x, c) => Math.max(-c, Math.min(c, x));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const num = (x) => (finite(x) ? x : 0);

/** σ: RMS of the 1-minute log returns (close to close) of the bars, or null (fewer than 20 returns). */
export function sigmaOf(bars) {
  const r = [];
  for (let i = 1; i < (bars?.length ?? 0); i++) {
    const a = bars[i - 1].c, b = bars[i].c;
    if (finite(a) && finite(b) && a > 0 && b > 0) r.push(Math.log(b / a));
  }
  if (r.length < 20) return null;
  return Math.sqrt(r.reduce((s, x) => s + x * x, 0) / r.length);
}

/** ln(a / b) ÷ s, or null. */
const lr = (a, b, s) => (finite(a) && finite(b) && a > 0 && b > 0 && finite(s) && s > 0 ? Math.log(a / b) / s : null);
const trendCode = (t) => (t === 'up' || t === 'Uptrend' || t === 1 ? 1 : t === 'down' || t === 'Downtrend' || t === -1 ? -1 : 0);

/**
 * The model's inputs at one moment of the running (decision) candle, every one 0 without
 * data (as in the research). x:
 *   off                    seconds of the running candle covered
 *   price, open, high, low the running candle so far (snapshot)
 *   volume, buyVolume      its volume so far and the taker-buy part
 *   sigma                  σ of the 1-minute returns before its open (sigmaOf)
 *   candles                finished M5 candles before it, oldest first ({ t, o, h, l, c, v, bv }; ≥ 12 used)
 *   m15Open, h1Open        the running M15 candle's and the UTC hour's open
 *   atr, prevHigh, prevLow the M5 context
 *   levels                 the M5 candle's levels ([{ price }])
 *   structure              { internal, external } ({ trend, bos, choch }: +1 / −1 / 0)
 *   m5, m15, m1            meter models (masterBias) of the three timeframes, or null
 * Every price move is in σ of one 5-minute candle (σ × √5), so quiet and busy hours read alike.
 */
export function featuresOf(x, cfg = SIGNAL) {
  const f = Object.fromEntries(FEATURES.map((k) => [k, 0]));
  const c = cfg.clip;
  const s5 = finite(x.sigma) && x.sigma > 0 ? x.sigma * Math.sqrt(5) : null;
  const { price, open, high, low } = x;
  const set = (k, v, lim) => { if (finite(v)) f[k] = lim == null ? v : clip(v, lim); };
  // the running candle: its move, its wicks, its taker flow and its pace of volume
  set('pr', lr(price, open, s5), c.move);
  if (finite(s5) && finite(open) && open > 0 && finite(price)) {
    if (finite(high)) set('uw', (high - Math.max(open, price)) / (open * s5), c.move);
    if (finite(low)) set('lw', (Math.min(open, price) - low) / (open * s5), c.move);
  }
  if (finite(x.volume) && x.volume > 0 && finite(x.buyVolume)) set('imb', (2 * x.buyVolume - x.volume) / x.volume, 1);
  // the finished candles before it
  const k = (x.candles ?? []).filter((b) => finite(b?.o) && finite(b?.c) && b.o > 0 && b.c > 0);
  const last = k.slice(-12);
  const back = (i) => k[k.length - i];
  set('r1', lr(back(1)?.c, back(1)?.o, s5), c.move);
  set('r2', lr(back(2)?.c, back(2)?.o, s5), c.move);
  set('r3', lr(back(3)?.c, back(3)?.o, s5), c.move);
  if (last.length === 12) {
    set('r12', lr(last[11].c, last[0].o, finite(s5) ? s5 * Math.sqrt(12) : null), c.move);
    const v12 = last.reduce((a, b) => a + (b.v ?? 0), 0) / 12;
    if (finite(x.volume) && x.volume >= 0 && v12 > 0 && finite(x.off) && x.off > 0) set('vr', Math.log(Math.max(1e-9, x.volume / (x.off / M5_SEC)) / v12), c.volume);
    const hi = Math.max(...last.map((b) => b.h), num(high) || -Infinity), lo = Math.min(...last.map((b) => b.l), finite(low) ? low : Infinity);
    if (finite(price) && hi > lo) f.pos12 = (price - lo) / (hi - lo) - 0.5;
  }
  const p1 = back(1);
  if (p1 && finite(p1.v) && p1.v > 0 && finite(p1.bv)) set('imb1', (2 * p1.bv - p1.v) / p1.v, 1);
  if (p1 && finite(s5) && finite(p1.h) && finite(p1.l)) set('range1', (p1.h - p1.l) / (p1.o * s5), c.range);
  set('m15pos', lr(price, x.m15Open, s5), c.move);
  set('h1pos', lr(price, x.h1Open, s5), c.move);
  // the project's meters (M5, M15, M1) and the M5 meter's sections
  const m5 = x.m5;
  if (m5?.ready && finite(m5.net)) f.m5_net = m5.net / 100;
  if (finite(m5?.pointer?.net)) f.m5_fast = m5.pointer.net / 100;
  if (finite(m5?.velocity?.delta)) f.m5_vel = clip(m5.velocity.delta / 100, 1);
  if (finite(m5?.bull?.close)) f.m5_up = m5.bull.close - 0.5;
  const rows = new Map((m5?.rows ?? []).map((r) => [r.id, r]));
  for (const id of SIGNAL_SECTIONS) {
    const b = rows.get(id)?.bull;
    if (finite(b)) f[`s_${id}`] = (b - 50) / 50;
  }
  for (const [key, m] of [['m15', x.m15], ['m1', x.m1]]) {
    if (m?.ready && finite(m.net)) f[`${key}_net`] = m.net / 100;
    if (finite(m?.pointer?.net)) f[`${key}_fast`] = m.pointer.net / 100;
    if (finite(m?.bull?.close)) f[`${key}_up`] = m.bull.close - 0.5;
  }
  // SMC structure of the M5 candles (internal / external), the levels around the price, the previous candle
  const st = x.structure ?? {};
  f.iTrend = trendCode(st.internal?.trend); f.iBos = Math.sign(num(st.internal?.bos)); f.iChoch = Math.sign(num(st.internal?.choch));
  f.eTrend = trendCode(st.external?.trend); f.eBos = Math.sign(num(st.external?.bos)); f.eChoch = Math.sign(num(st.external?.choch));
  const atr = x.atr;
  if (finite(atr) && atr > 0 && finite(price)) {
    let up = Infinity, dn = Infinity;
    for (const l of x.levels ?? []) {
      if (!finite(l?.price)) continue;
      if (l.price > price) up = Math.min(up, l.price - price);
      else if (l.price < price) dn = Math.min(dn, price - l.price);
    }
    // no level on a side counts as levelAtr ATRs away
    const far = c.levelAtr * atr;
    f.lvl = clip(((dn === Infinity ? far : dn) - (up === Infinity ? far : up)) / atr, c.levelAtr);
    if (finite(x.prevHigh) && finite(x.prevLow)) f.prev = clip((2 * price - x.prevHigh - x.prevLow) / atr, c.prev);
  }
  return f;
}

/** The model row for second `off` of the decision candle. */
export const modelRow = (off, rows = SIGNAL.model) => rows.find((r) => off <= r.toSec) ?? rows[rows.length - 1];

/** P(next candle Up) from the features (a logistic model, SIGNAL.model). */
export function probUp(features, off, cfg = SIGNAL) {
  const row = modelRow(off, cfg.model);
  let s = row.intercept;
  for (const k of FEATURES) s += (row.weights[k] ?? 0) * (features[k] ?? 0);
  return sigmoid(s);
}

/** The target candle (open, ms) of a decision candle opening at `openTime`. */
export const targetOf = (openTime) => openTime + M5_MS;
/** The clock hour (UTC, ms) a target candle belongs to, and its place in it (0 … 11). */
export const hourOf = (target) => Math.floor(target / HOUR_MS) * HOUR_MS;
export const slotOf = (target) => Math.round((target - hourOf(target)) / M5_MS);

/** The threshold that, on the training days, made this share of decision candles fire at the last look. */
export function thresholdForShare(share, table = SIGNAL.quota.table) {
  if (!(share > 0)) return table[0][1];
  if (share >= 1) return 0.5;
  if (share <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [s1, p1] = table[i];
    if (share <= s1) {
      const [s0, p0] = table[i - 1];
      return p0 + ((share - s0) / (s1 - s0)) * (p1 - p0);
    }
  }
  return 0.5;
}

/**
 * The hour's quota for a target candle: how many signals this clock hour still needs and the
 * threshold that applies at the last look (strong signals need cfg.strong at every look).
 *   count  signals already given for earlier target candles of this hour
 *   slot   the target's place in its hour (0 … 11)
 *   first  the first slot of this hour the app decided live (the app may open mid-hour)
 * The hour's minimum is cfg.quota.minPerHour scaled to the slots from `first` on; no signal
 * once cfg.quota.maxPerHour were given. Returns { need, left, capped, forced, threshold }.
 */
export function quotaOf({ count = 0, slot = 0, first = slot } = {}, cfg = SIGNAL) {
  const q = cfg.quota;
  const left = SLOTS - slot; // this one included
  const min = Math.floor((q.minPerHour * (SLOTS - Math.min(first, slot))) / SLOTS);
  const need = Math.max(0, min - count);
  const capped = count >= q.maxPerHour;
  const forced = !capped && need >= left;
  const threshold = need > 0 ? Math.min(cfg.strong, thresholdForShare(need / left, q.table)) : cfg.strong;
  return { count, slot, first, min, need, left, capped, forced, threshold };
}

/**
 * The rule at one moment of the decision candle. x: featuresOf inputs plus { off, live,
 * quota: quotaOf input, leadSec (optional: the whole seconds really left before the next
 * candle opens; the page passes it, a replay looks exactly on time and leaves it out) }. Returns everything a record needs: P(next Up), its side and
 * probability, the threshold that applies at this look, the tier (strong / quota), how far it
 * is from firing (progress, 0 … 1), each condition with its value, threshold and margin
 * (value − threshold, ≥ 0 = passed), and `fire`.
 */
export function evaluateSignal(x, cfg = SIGNAL) {
  const off = x.off;
  const features = featuresOf(x, cfg);
  const ok = finite(x.sigma) && x.sigma > 0;
  const p = ok ? probUp(features, off, cfg) : null;
  const side = finite(p) ? (p >= 0.5 ? 'Up' : 'Down') : null;
  const prob = side === 'Up' ? p : side === 'Down' ? 1 - p : null;
  const quota = quotaOf(x.quota ?? {}, cfg);
  const lastLook = finite(off) && off >= cfg.window.toSec;
  // before the last look only a strong signal; at the last look the hour's quota sets the bar
  const threshold = lastLook ? quota.threshold : cfg.strong;
  const tier = finite(prob) ? (prob >= cfg.strong ? 'strong' : 'quota') : null;
  const onGrid = finite(off) && off % cfg.gridSec === 0;
  const cond = (name, value, thr, pass) => ({ name, value, threshold: thr, margin: finite(value) && finite(thr) ? value - thr : null, ok: !!pass });
  const conditions = [
    cond('live', x.live === false ? 0 : 1, 1, x.live !== false),
    cond('fromSec', off, cfg.window.fromSec, finite(off) && off >= cfg.window.fromSec),
    cond('toSec', finite(off) ? -off : null, -cfg.window.toSec, finite(off) && off <= cfg.window.toSec),
    cond('grid', finite(off) ? off % cfg.gridSec : null, 0, onGrid),
    // a look that came late (the page stood still) leaves too little time to trade: no signal
    cond('lead', finite(x.leadSec) ? x.leadSec : null, cfg.minLeadSec ?? null, !finite(x.leadSec) || !finite(cfg.minLeadSec) || x.leadSec >= cfg.minLeadSec),
    cond('sigma', x.sigma, 0, ok),
    cond('cap', -quota.count, -(cfg.quota.maxPerHour - 1), !quota.capped),
    cond('minProb', prob, threshold, finite(prob) && prob >= threshold),
  ];
  // the progress toward a signal for the next candle: 0 at a coin flip, 1 at the bar of the last look
  const bar = quota.capped ? null : quota.threshold;
  const progress = finite(prob) && finite(bar) ? Math.max(0, Math.min(1, bar > 0.5 ? (prob - 0.5) / (bar - 0.5) : 1)) : null;
  return {
    ruleVersion: cfg.ruleVersion, off, p, side, prob, fairSide: finite(prob) ? 0.5 : null, edge: finite(prob) ? prob - 0.5 : null,
    features, bucket: modelRow(off, cfg.model).toSec, threshold, tier, quota, progress, lastLook,
    conditions, fire: conditions.every((c) => c.ok),
  };
}

/**
 * At most one signal for each target candle: step() with each moment's evaluateSignal()
 * result; it returns the result only the first time the target fires, else null.
 */
export class SignalState {
  constructor() { this.target = null; this.fired = null; }

  /** target: the target candle's open (ms). */
  step(target, result) {
    if (target !== this.target) { this.target = target; this.fired = null; }
    if (this.fired || !result?.fire) return null;
    this.fired = result;
    return result;
  }

  /** Another tab (or a reload) already signalled this target. */
  markFired(target, result = true) {
    if (target !== this.target) this.target = target;
    this.fired = result;
  }
}

/**
 * The hour's signals as the runtime and the replay count them: add(target) for each signal,
 * decided(target) for each target the app decided live (inside the window with Live data).
 * quota(target) is the quotaOf input for that target.
 */
export class HourCount {
  constructor() { this.signals = new Set(); this.firstSlot = new Map(); }

  add(target) { this.signals.add(target); this.#trim(target); }

  decided(target) {
    const h = hourOf(target), s = slotOf(target);
    if (!this.firstSlot.has(h) || s < this.firstSlot.get(h)) this.firstSlot.set(h, s);
    this.#trim(target);
  }

  quota(target) {
    const h = hourOf(target), slot = slotOf(target);
    let count = 0;
    for (const t of this.signals) if (t >= h && t < target) count++;
    return { count, slot, first: Math.min(this.firstSlot.get(h) ?? slot, slot) };
  }

  #trim(target) {
    const keep = hourOf(target) - HOUR_MS;
    for (const t of this.signals) if (t < keep) this.signals.delete(t);
    for (const h of this.firstSlot.keys()) if (h < keep) this.firstSlot.delete(h);
  }
}
