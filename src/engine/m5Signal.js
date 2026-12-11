import { SIGNAL } from '../config.js';

/**
 * The M5 signal: the whole rule (README "M5 সিগনাল"; every number in SIGNAL, src/config.js).
 * Pure: no clock, no storage, no sound. The runtime (src/signal/signalFeed.js) calls
 * evaluateSignal() every SIGNAL.gridSec seconds of the M5 candle and keeps the first signal
 * of each candle; tools/measure-m5.mjs runs the same function on the 1-second replay.
 */

export const M5_SEC = 300;
/** The section rows the rule reads, in SECTION_ORDER (Liquidity left out: no book in history). */
export const SIGNAL_SECTIONS = Object.freeze(['vwap', 'structure', 'flow', 'volume', 'price', 'levels', 'pressure', 'wick', 'momentum']);
export const FEATURES = Object.freeze([...SIGNAL_SECTIONS, 'prevPos', 'm15Pos', 'm5Up', 'm15Up', 'm1Up']);

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const clip = (x, c) => Math.max(-c, Math.min(c, x));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const logit = (p) => { const q = Math.min(1 - 1e-6, Math.max(1e-6, p)); return Math.log(q / (1 - q)); };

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

/** z: the price against the open in sigmas of the time left (off: seconds of the candle covered). */
export function zOf(price, open, sigma, off, len = M5_SEC) {
  if (!finite(price) || !finite(open) || !finite(sigma) || sigma <= 0 || open <= 0 || price <= 0) return null;
  const left = Math.max(1, len - off) / 60;
  return Math.log(price / open) / (sigma * Math.sqrt(left));
}

/** Fair P(Up) from z alone at second `off` (SIGNAL.fair rows, linear in between). */
export function fairUp(z, off, table = SIGNAL.fair) {
  if (!finite(z) || !finite(off)) return null;
  let a = table[0][1], b = table[0][2];
  if (off >= table[table.length - 1][0]) { a = table[table.length - 1][1]; b = table[table.length - 1][2]; }
  else {
    for (let i = 1; i < table.length; i++) {
      if (off <= table[i][0]) {
        const [x0, a0, b0] = table[i - 1], [x1, a1, b1] = table[i];
        const f = off <= x0 ? 0 : (off - x0) / (x1 - x0);
        a = a0 + f * (a1 - a0); b = b0 + f * (b1 - b0);
        break;
      }
    }
  }
  return sigmoid(a + b * z);
}

/** The model row for second `off`. */
export const modelRow = (off, rows = SIGNAL.model) => rows.find((r) => off <= r.toSec) ?? rows[rows.length - 1];

/**
 * The features at one moment (0 for anything without data). x:
 *   price, sigma                the last price and σ (sigmaOf the minutes before the M5 open)
 *   m5, m15, m1                 meter models (masterBias) of the three timeframes, or null
 *   prevHigh, prevLow, atr      the M5 candle's context
 *   m15Open, m15Off             the running M15 candle's open and seconds covered
 */
export function featuresOf(x, cfg = SIGNAL) {
  const f = {};
  const rows = new Map((x.m5?.rows ?? []).map((r) => [r.id, r]));
  for (const id of SIGNAL_SECTIONS) {
    const b = rows.get(id)?.bull;
    f[id] = finite(b) ? (b - 50) / 50 : 0;
  }
  const { price, atr, prevHigh, prevLow } = x;
  f.prevPos = finite(price) && finite(prevHigh) && finite(prevLow) && finite(atr) && atr > 0
    ? clip((2 * price - prevHigh - prevLow) / atr, cfg.clip.prevPos) : 0;
  const z15 = zOf(price, x.m15Open, x.sigma, x.m15Off, 900);
  f.m15Pos = finite(z15) ? clip(z15, cfg.clip.m15Pos) : 0;
  const up = (m) => (finite(m?.bull?.close) ? m.bull.close - 0.5 : 0);
  f.m5Up = up(x.m5); f.m15Up = up(x.m15); f.m1Up = up(x.m1);
  return f;
}

/**
 * The rule at one moment. x: { off, price, open, sigma, live, ...featuresOf inputs }.
 * Returns everything a record needs: z, fair, P, the side, each condition with its value,
 * threshold and margin (value − threshold, ≥ 0 = passed), and `fire`.
 */
export function evaluateSignal(x, cfg = SIGNAL) {
  const off = x.off;
  const z = zOf(x.price, x.open, x.sigma, off);
  const fair = fairUp(z, off, cfg.fair);
  const features = featuresOf(x, cfg);
  const row = modelRow(off, cfg.model);
  let p = null;
  if (finite(fair)) {
    let s = logit(fair) + row.intercept;
    for (const k of FEATURES) s += (row.weights[k] ?? 0) * features[k];
    p = sigmoid(s);
  }
  const side = finite(p) ? (p > 0.5 ? 'Up' : 'Down') : null;
  const prob = side === 'Up' ? p : side === 'Down' ? 1 - p : null;
  const fairSide = side === 'Up' ? fair : side === 'Down' ? 1 - fair : null;
  const edge = finite(prob) && finite(fairSide) ? prob - fairSide : null;
  const onGrid = finite(off) && off % cfg.gridSec === 0;
  const cond = (name, value, threshold, ok) => ({ name, value, threshold, margin: finite(value) && finite(threshold) ? value - threshold : null, ok: !!ok });
  const conditions = [
    cond('live', x.live === false ? 0 : 1, 1, x.live !== false),
    cond('fromSec', off, cfg.window.fromSec, finite(off) && off >= cfg.window.fromSec),
    cond('toSec', finite(off) ? -off : null, -cfg.window.toSec, finite(off) && off <= cfg.window.toSec),
    cond('grid', finite(off) ? off % cfg.gridSec : null, 0, onGrid),
    cond('sigma', x.sigma, 0, finite(x.sigma) && x.sigma > 0),
    cond('minProb', prob, cfg.minProb, finite(prob) && prob >= cfg.minProb),
    cond('minEdge', edge, cfg.minEdge, finite(edge) && edge >= cfg.minEdge),
  ];
  return {
    ruleVersion: cfg.ruleVersion, off, z, fair, p, side, prob, fairSide, edge, features,
    bucket: row.toSec, conditions, fire: conditions.every((c) => c.ok),
  };
}

/**
 * At most one signal per M5 candle: step() with each moment's evaluateSignal() result; it
 * returns the result only the first time a candle fires, else null.
 */
export class SignalState {
  constructor() { this.openTime = null; this.fired = null; }

  /** openTime: the M5 candle's open (ms). */
  step(openTime, result) {
    if (openTime !== this.openTime) { this.openTime = openTime; this.fired = null; }
    if (this.fired || !result?.fire) return null;
    this.fired = result;
    return result;
  }

  /** Another tab (or a reload) already signalled this candle. */
  markFired(openTime, result = true) {
    if (openTime !== this.openTime) { this.openTime = openTime; }
    this.fired = result;
  }
}
