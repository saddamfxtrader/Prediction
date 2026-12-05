import { CONFIG, TIMEFRAMES } from '../config.js';
import { sectionBias, SECTION_ORDER } from './sectionBias.js';

/**
 * Weighted consensus of the ten card sections: the Market Master Meter needle.
 * Pure function, no DOM. It DESCRIBES the candle so far; it is not a probability.
 *
 * - Each section gives a bull share 0..100 (sectionBias with meter: true, so a factor
 *   that two sections share is counted once). Units never mix: $, %, σ and counts
 *   were already turned into shares inside each factor.
 * - score = Σ w × (2·share − 1) × 100 ÷ Σ w, over the sections that have data.
 *   −100 = every weighted section fully bearish, +100 = fully bullish.
 * - A section without data (N/A, or Liquidity below its book-coverage gate) drops out
 *   and its weight is shared by the rest in proportion. `coverage` says how much of
 *   the total weight had data; below CONFIG.meter.minCoverage there is no score.
 * - The Close Estimate (z) and candleStrength() are NOT mixed in: they would count
 *   the same price, flow and book evidence a second time.
 * - Weights, thresholds and hysteresis belong to the snapshot's timeframe
 *   (s.timeframe → TIMEFRAMES[id].meter); a snapshot without one uses H1 (CONFIG.meter).
 */
const finite = (x) => x != null && Number.isFinite(x);
const M = CONFIG.meter;

/** Meter settings of a snapshot's timeframe (or of a timeframe id). */
export const meterOf = (x) => TIMEFRAMES[typeof x === 'string' ? x : x?.timeframe]?.meter ?? M;
const totalWeight = (m) => SECTION_ORDER.reduce((a, id) => a + m.weights[id], 0);

/**
 * A section leans to a side only when its bull share is at least this far from 50.
 * This dead-zone is a display choice, not a statistical result.
 */
export const LEAN_BAND = 5;

/** 'bull' | 'bear' | 'even' for one sectionBias() result; null without data. */
export function sectionLean(bias) {
  if (!bias) return null;
  if (bias.bull >= 50 + LEAN_BAND) return 'bull';
  if (bias.bull <= 50 - LEAN_BAND) return 'bear';
  return 'even';
}

/**
 * Side with hysteresis: a side starts at |score| ≥ sideEnter and is kept until
 * |score| < sideExit, so the label does not flicker around the threshold.
 * prev = the side shown last time (or null). Display choice, not a statistic.
 */
export function sideOf(net, prev = null, m = M) {
  if (!finite(net)) return null;
  if (net >= m.sideEnter) return 'Bullish';
  if (net <= -m.sideEnter) return 'Bearish';
  if (prev === 'Bullish' && net >= m.sideExit) return 'Bullish';
  if (prev === 'Bearish' && net <= -m.sideExit) return 'Bearish';
  return 'Balanced';
}

/** Whole percentages that add up to exactly 100 (largest remainder), or null when total is 0. */
export function wholeShares(parts) {
  const total = parts.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  const raw = parts.map((x) => (x / total) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++;
  return out;
}

/** Weighted score of the given rows (only those with data): { net, weight }; net null without data. */
export function weightedScore(rows) {
  const live = rows.filter((r) => finite(r.bull));
  const w = live.reduce((a, r) => a + r.weight, 0);
  if (!w) return { net: null, weight: 0 };
  const net = live.reduce((a, r) => a + r.weight * (r.bull / 50 - 1), 0) * (100 / w);
  return { net, weight: w };
}

/**
 * s: a CandleSession snapshot (or null).
 * Returns { ready, net, side, coverage, rows, lean, fast } — see the fields below.
 * prevSide: the side shown last time, for hysteresis (optional).
 * tf: timeframe id, only needed when s is null (an empty meter of that timeframe).
 */
export function consensus(s, prevSide = null, tf = null) {
  const m = meterOf(s ?? tf);
  const fastIds = new Set(m.fast);
  const rows = SECTION_ORDER.map((id) => {
    const bias = s ? sectionBias(id, s, { meter: true }) : null;
    return {
      id, weight: m.weights[id], fast: fastIds.has(id),
      bull: bias ? bias.bull : null, lean: sectionLean(bias), points: null,
    };
  });

  const all = weightedScore(rows);
  const coverage = Math.round((all.weight / totalWeight(m)) * 100);
  const ready = Boolean(s) && finite(all.net) && s.elapsedSec >= m.minElapsedSec && coverage >= m.minCoverage;
  const net = ready ? all.net : null;

  // each row's points add up to the score
  if (ready) for (const r of rows) if (finite(r.bull)) r.points = (r.weight * (r.bull / 50 - 1) * 100) / all.weight;

  // how the weight that has data leans: bull / even / bear, whole % adding to 100
  let lean = null;
  if (ready) {
    const by = (k) => rows.filter((r) => r.lean === k).reduce((a, r) => a + r.weight, 0);
    const shares = wholeShares([by('bull'), by('even'), by('bear')]);
    if (shares) lean = { bull: shares[0], even: shares[1], bear: shares[2] };
  }

  // the quick sections alone: where the needle may be heading
  let fast = null;
  if (ready) {
    const f = weightedScore(rows.filter((r) => r.fast));
    if (finite(f.net)) fast = { net: f.net, side: sideOf(f.net, null, m) };
  }

  return {
    ready, net, side: ready ? sideOf(net, prevSide, m) : null,
    coverage, rows, lean, fast,
    sections: {
      bull: rows.filter((r) => r.lean === 'bull').length,
      bear: rows.filter((r) => r.lean === 'bear').length,
      even: rows.filter((r) => r.lean === 'even').length,
      total: rows.filter((r) => r.lean).length,
    },
  };
}
