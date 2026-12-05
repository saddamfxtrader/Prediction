import { PREDICT } from '../config.js';
import { fitLogistic, baseParams, predict } from './model.js';
import { sideAndBreakEven, breakEven } from './decision.js';

/**
 * Walk-forward validation and the numbers the README / PR report. Pure functions.
 *
 * The candles are split by time into folds + 1 equal blocks. Block f is predicted by a model
 * fitted ONLY on blocks 0 … f−1 (never on itself or on the future), so every prediction
 * below is out of sample. The base model (Φ(z)) needs no fitting and is scored on the same rows.
 */
export { breakEven };

export function walkForward(rows, P = PREDICT) {
  const times = [...new Set(rows.map((r) => r.t))].sort((a, b) => a - b);
  const k = P.folds + 1;
  if (times.length < k * 50) return null; // too few candles to say anything
  const edges = Array.from({ length: k + 1 }, (_, i) => times[Math.min(times.length - 1, Math.floor((i * times.length) / k))]);
  edges[k] = Infinity;
  const block = (r) => { let b = 0; while (r.t >= edges[b + 1]) b++; return b; };
  const byBlock = Array.from({ length: k }, () => []);
  for (const r of rows) byBlock[block(r)].push(r);
  const base = baseParams(P);
  const oos = [];
  const fits = [];
  for (let f = 1; f < k; f++) {
    const train = byBlock.slice(0, f).flat();
    const params = fitLogistic(train, { P });
    fits.push({ from: edges[0], to: edges[f], params });
    for (const r of byBlock[f]) {
      oos.push({ t: r.t, m: r.m, y: r.y, p: predict(r.x, params).p, pBase: predict(r.x, base).p, regime: r.regime, shock: r.shock, sigma: r.sigma });
    }
  }
  return { oos, fits, testFrom: edges[1], testTo: times[times.length - 1] };
}

/** Brier score and log loss (natural log) of probabilities `key` against y. */
export function scores(oos, key = 'p') {
  let brier = 0, ll = 0;
  for (const r of oos) {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, r[key]));
    brier += (p - r.y) ** 2;
    ll -= r.y ? Math.log(p) : Math.log(1 - p);
  }
  const n = oos.length;
  return { n, brier: n ? brier / n : null, logLoss: n ? ll / n : null };
}

/** Reliability table: predicted vs observed frequency of Up, in `bins` equal-width bins. */
export function reliability(oos, key = 'p', bins = 10) {
  const out = Array.from({ length: bins }, (_, i) => ({ from: i / bins, to: (i + 1) / bins, n: 0, predicted: 0, observed: 0 }));
  for (const r of oos) {
    const b = out[Math.min(bins - 1, Math.floor(r[key] * bins))];
    b.n++; b.predicted += r[key]; b.observed += r.y;
  }
  return out.map((b) => ({ ...b, predicted: b.n ? b.predicted / b.n : null, observed: b.n ? b.observed / b.n : null }));
}

/** Longest run of losses in a list of trades (chronological). */
export function maxLosingStreak(trades) {
  let run = 0, best = 0;
  for (const t of trades) { run = t.win ? 0 : run + 1; best = Math.max(best, run); }
  return best;
}

/** Trade or not at one row, by the live rules (filters of decision.js that exist in history). */
export function wouldTrade(r, key, { payout, minEdge, pricing = 'fixed', P = PREDICT }) {
  if (r.sigma != null && r.sigma * 1e4 < P.minSigmaBps) return null;
  if (r.shock != null && r.shock > P.shockSigma) return null;
  if (r.regime != null && r.regime > P.volRegimeMax) return null;
  const d = sideAndBreakEven(r[key], r.pBase, { payout, pricing, P });
  if (d.pSide - d.breakEven < minEdge) return null;
  const up = d.side === 'UP';
  return { side: d.side, pSide: d.pSide, price: d.breakEven, win: up ? r.y === 1 : r.y === 0 };
}

/**
 * Trading simulation at a FIXED payout. policy 'first': in each candle, the first decision
 * point (in time order, up to entry.toSec) that qualifies; one trade per candle.
 * policy = a minute (0 … 4): only that decision point.
 *
 * WARNING (in the report too): on Binance Prediction the share price moves with the odds.
 * The fixed payout is realistic only near the open (point 0, shares near 50¢). Later points
 * assume a payout the market will usually not offer, so their EV is an upper bound.
 */
export function simulate(oos, key = 'p', { payout = PREDICT.payout, minEdge = PREDICT.minEdge, policy = 'first', P = PREDICT } = {}) {
  const candles = new Map();
  for (const r of oos) {
    if (r.m * 60 > P.entry.toSec) continue;
    if (policy !== 'first' && r.m !== policy) continue;
    (candles.get(r.t) ?? candles.set(r.t, []).get(r.t)).push(r);
  }
  const trades = [];
  for (const [t, list] of [...candles.entries()].sort((a, b) => a[0] - b[0])) {
    list.sort((a, b) => a.m - b.m);
    for (const r of list) {
      const d = wouldTrade(r, key, { payout, minEdge, P });
      if (d) { trades.push({ t, m: r.m, ...d }); break; }
    }
  }
  const wins = trades.filter((x) => x.win).length;
  const n = trades.length;
  return {
    candles: candles.size, trades: n,
    coverage: candles.size ? n / candles.size : null,
    winRate: n ? wins / n : null,
    breakEven: breakEven(payout),
    evPerTrade: n ? (wins * payout - (n - wins)) / n : null,
    avgPredicted: n ? trades.reduce((s, x) => s + x.pSide, 0) / n : null,
    maxLosingStreak: maxLosingStreak(trades),
  };
}

/**
 * Trading simulation against a MARKET PRICE, with the live 'market' rule (decision.js): a
 * share of a side costs the higher of 1/(1+payout) and its fair price from the position
 * alone, Φ(z) + spread/2. A trade is taken (first qualifying point, one per candle) only
 * when the model's probability beats that price by minEdge. Profit per 1 staked: win
 * (1 − q) / q, loss −1. The base model can never trade here (its edge over its own price
 * is negative), so every trade is the extra information of the fitted features.
 * The probabilities are the walk-forward FOLD models (what using each fit would have given).
 */
export function simulateMarket(oos, { minEdge = PREDICT.minEdge, payout = PREDICT.payout, P = PREDICT } = {}) {
  const candles = new Map();
  for (const r of oos) {
    if (r.m * 60 > P.entry.toSec) continue;
    (candles.get(r.t) ?? candles.set(r.t, []).get(r.t)).push(r);
  }
  const trades = [];
  for (const [t, list] of [...candles.entries()].sort((a, b) => a[0] - b[0])) {
    list.sort((a, b) => a.m - b.m);
    for (const r of list) {
      const d = wouldTrade(r, 'p', { payout, minEdge, pricing: 'market', P });
      if (!d) continue;
      trades.push({ t, m: r.m, win: d.win, q: d.price, pnl: d.win ? (1 - d.price) / d.price : -1 });
      break;
    }
  }
  const n = trades.length, wins = trades.filter((x) => x.win).length;
  return {
    candles: candles.size, trades: n,
    coverage: candles.size ? n / candles.size : null,
    winRate: n ? wins / n : null,
    avgPrice: n ? trades.reduce((s, x) => s + x.q, 0) / n : null,
    evPerTrade: n ? trades.reduce((s, x) => s + x.pnl, 0) / n : null,
    maxLosingStreak: maxLosingStreak(trades),
  };
}

/**
 * Everything at once: walk-forward, scores of fitted vs base, reliability, trading at each
 * decision point and with the 'first' policy, and the final model (fitted on all rows) with
 * the verdict whether it is better than the base out of sample.
 */
export function evaluate(rows, P = PREDICT, { payout = P.payout, minEdge = P.minEdge } = {}) {
  const wf = walkForward(rows, P);
  if (!wf) return { ok: false, reason: 'not enough candles', rows: rows.length };
  const model = scores(wf.oos, 'p'), base = scores(wf.oos, 'pBase');
  const gain = base.logLoss - model.logLoss;
  const use = gain >= P.minLogLossGain;
  const params = use ? fitLogistic(rows, { P }) : baseParams(P);
  const points = [...new Set(wf.oos.map((r) => r.m))].sort((a, b) => a - b);
  const sim = (key) => ({
    first: simulate(wf.oos, key, { payout, minEdge, P }),
    byPoint: Object.fromEntries(points.map((m) => [m * 60, simulate(wf.oos, key, { payout, minEdge, policy: m, P })])),
  });
  const pointScores = (key) => Object.fromEntries(points.map((m) => [m * 60, scores(wf.oos.filter((r) => r.m === m), key)]));
  return {
    ok: true,
    rows: rows.length,
    candles: new Set(rows.map((r) => r.t)).size,
    testFrom: wf.testFrom, testTo: wf.testTo,
    oosRows: wf.oos.length,
    upRate: wf.oos.reduce((s, r) => s + r.y, 0) / wf.oos.length,
    model, base, gain, use,
    payout, minEdge,
    reliability: { model: reliability(wf.oos, 'p'), base: reliability(wf.oos, 'pBase') },
    pointScores: { model: pointScores('p'), base: pointScores('pBase') },
    trading: { model: sim('p'), base: sim('pBase') },
    market: simulateMarket(wf.oos, { minEdge, payout, P }),
    params,
    coefficients: Object.fromEntries(params.features.map((name, k) => [name, params.w[k]])),
    intercept: params.b,
  };
}
