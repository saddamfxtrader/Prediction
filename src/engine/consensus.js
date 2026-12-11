import { timeframe } from '../config.js';
import { sectionBias, sectionConfidence, SECTION_ORDER, FAST_FACTORS } from './sectionBias.js';

/**
 * Weighted consensus of the ten card sections: the Market Master Meter needle.
 * Pure function, no DOM. It DESCRIBES the candle so far; it is not a probability.
 *
 * - Each section gives a bull share 0..100 (sectionBias with meter: true, so a factor
 *   that two sections share is counted once). Units never mix: $, %, σ and counts
 *   were already turned into shares inside each factor.
 * - score = Σ w × c × (2·share − 1) × 100 ÷ Σ w, where Σ w is the weight of ALL ten
 *   sections and c (0..1) is how much of its weight a section gets right now.
 *   −100 = every section fully bearish with full weight, +100 = fully bullish.
 * - All ten sections always stay in the sum. A section without data counts as even
 *   (no evidence = no push either way) instead of handing its weight to the others, so
 *   the needle does not jump when a section starts or stops having data.
 * - c = 1 for every section except Liquidity, whose weight ramps with the book coverage
 *   (sectionConfidence), instead of switching on at once when the gate opens.
 * - `coverage` says how much of the total weight has data (Liquidity counted by c);
 *   below the timeframe's meter.minCoverage there is no score.
 * - The Close Estimate (z) and candleStrength() are NOT mixed in: they would count
 *   the same price, flow and book evidence a second time.
 * - Weights, thresholds and hysteresis belong to the snapshot's timeframe
 *   (s.timeframe → TIMEFRAMES[id].meter); a snapshot without one uses M15's (timeframe()).
 */
const finite = (x) => x != null && Number.isFinite(x);

/** Meter settings of a snapshot's timeframe (or of a timeframe id). */
export const meterOf = (x) => timeframe(typeof x === 'string' ? x : x?.timeframe).meter;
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
 * regime 'RANGE' (src/engine/regime.js): a side starts only at |score| ≥ rangeEnter (20; M15 22),
 * so a chop does not flip the label; keeping a side still needs only sideExit.
 */
export const enterOf = (m = meterOf(null), regime = null) => (regime === 'RANGE' && finite(m.rangeEnter) ? m.rangeEnter : m.sideEnter);
export function sideOf(net, prev = null, m = meterOf(null), regime = null) {
  if (!finite(net)) return null;
  const enter = enterOf(m, regime);
  if (net >= enter) return 'Bullish';
  if (net <= -enter) return 'Bearish';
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

/**
 * Weight of a row that has data, × its confidence (1 when not given); 0 without data.
 * Only for coverage: the confidence is already inside the row's bull share.
 */
const dataWeight = (r) => (finite(r.bull) ? r.weight * (finite(r.confidence) ? r.confidence : 1) : 0);
/** Points of one row: its weight × (2·share − 1) × 100 ÷ the total weight; 0 without data. */
const pointsOf = (r, total) => (finite(r.bull) ? (r.weight * (r.bull / 50 - 1) * 100) / total : 0);

/**
 * Weighted score of the given rows: { net, weight }. The divisor is the weight of ALL the
 * rows, so a row without data counts as even (it is not shared out to the others).
 * weight = the weight that has data (× confidence); net is null when none has.
 */
export function weightedScore(rows) {
  const total = rows.reduce((a, r) => a + r.weight, 0);
  const w = rows.reduce((a, r) => a + dataWeight(r), 0);
  if (!w || !total) return { net: null, weight: 0 };
  return { net: rows.reduce((a, r) => a + pointsOf(r, total), 0), weight: w };
}

/**
 * Change of the score over the last `windowSec` seconds (the speed arrow), from a trail of
 * [{ t: elapsed second, net }] kept by the session. It uses the newest point at least
 * windowSec old; a point older than 2 × windowSec is too old (page was asleep): null.
 */
export function scoreVelocity(trail, nowSec, net, windowSec) {
  if (!finite(net) || !trail?.length) return null;
  const target = nowSec - windowSec;
  let ref = null;
  for (let i = trail.length - 1; i >= 0; i--) {
    if (trail[i].t <= target) { ref = trail[i]; break; }
  }
  if (!ref || !finite(ref.net) || nowSec - ref.t > 2 * windowSec) return null;
  return net - ref.net;
}

/**
 * The two groups of the ten sections (shown apart on the meter and in the floating window):
 *  position       where price is and has been (VWAP, Structure, Price): mostly the same
 *                 evidence as the distance from the open, i.e. what the Close Estimate reads
 *  participation  who is trading and how (the other seven)
 * Each group's score is weightedScore() of its own rows (its own −100 … +100 scale). A split
 * (position up, participation flat or down) means price moved without the flow behind it.
 * The needle is unchanged: the groups only show what it is made of. Not a proven signal.
 */
export const POSITION_SECTIONS = Object.freeze(['vwap', 'structure', 'price']);
export const GROUPS = Object.freeze({
  position: POSITION_SECTIONS,
  participation: Object.freeze(SECTION_ORDER.filter((id) => !POSITION_SECTIONS.includes(id))),
});

/**
 * The quick part of the fast sections: the small triangle and TURN?. Only FAST_FACTORS count
 * (taker share 1m/5m, the momentum blend, buying vs ask and the top-of-book lean), not the
 * slow ones of the same sections (breakouts over the whole candle). A fast section's share is
 * the mean of its quick factors that have data (Liquidity pulled toward 50 by its book coverage);
 * the score is divided by the weight of the fast sections that HAVE data, so opening the page
 * mid-candle (no book yet) does not make a turn harder to show.
 */
export function fastScore(s, m = meterOf(null)) {
  if (!s) return null;
  let sum = 0, weight = 0;
  for (const id of m.fast) {
    const shares = (FAST_FACTORS[id] ?? []).map((f) => f.fn(s)).filter(finite);
    const c = sectionConfidence(id, s);
    if (!shares.length || !(c > 0)) continue;
    const share = 50 + ((shares.reduce((a, b) => a + b, 0) / shares.length) * 100 - 50) * c;
    sum += m.weights[id] * (share / 50 - 1) * 100;
    weight += m.weights[id];
  }
  return weight ? sum / weight : null;
}

/**
 * s: a CandleSession snapshot (or null).
 * Returns { ready, net, side, coverage, rows, lean, fast, groups } — see the fields below.
 * prevSide: the side shown last time, for hysteresis (optional).
 * tf: timeframe id, only needed when s is null (an empty meter of that timeframe).
 */
export function consensus(s, prevSide = null, tf = null) {
  const m = meterOf(s ?? tf);
  const fastIds = new Set(m.fast);
  const total = totalWeight(m);
  const rows = SECTION_ORDER.map((id) => {
    const bias = s ? sectionBias(id, s, { meter: true, gated: false }) : null;
    const confidence = s ? sectionConfidence(id, s) : 0;
    // a section with confidence 0 (Liquidity without a book) has no data for the meter
    const has = Boolean(bias) && confidence > 0;
    // the share the meter uses: pulled toward 50 by the missing confidence (not rounded)
    const share = has ? 50 + (bias.bull - 50) * confidence : null;
    return {
      id, weight: m.weights[id], fast: fastIds.has(id), confidence: has ? confidence : 0,
      bull: has ? share : null,
      lean: has ? sectionLean({ bull: share }) : null, points: null,
    };
  });

  const all = weightedScore(rows);
  const coverage = Math.round((all.weight / total) * 100);
  const ready = Boolean(s) && finite(all.net) && s.elapsedSec >= m.minElapsedSec && coverage >= m.minCoverage;
  const regime = s?.regime?.tag ?? null;
  const net = ready ? all.net : null;

  // each row's points add up to the score; a row without data gives 0 and shows N/A
  if (ready) for (const r of rows) if (finite(r.bull)) r.points = pointsOf(r, total);

  // how the weight that has data leans: bull / even / bear, whole % adding to 100
  let lean = null;
  if (ready) {
    const by = (k) => rows.filter((r) => r.lean === k).reduce((a, r) => a + dataWeight(r), 0);
    const shares = wholeShares([by('bull'), by('even'), by('bear')]);
    if (shares) lean = { bull: shares[0], even: shares[1], bear: shares[2] };
  }

  // the quick factors of the fast sections alone: where the needle may be heading
  let fast = null;
  if (ready) {
    const f = fastScore(s, m);
    if (finite(f)) fast = { net: f, side: sideOf(f, null, m) };
  }

  // position vs participation, each on its own scale
  let groups = null;
  if (ready) {
    const of = (ids) => {
      const g = weightedScore(rows.filter((r) => ids.includes(r.id)));
      return finite(g.net) ? { net: g.net, side: sideOf(g.net, null, m) } : null;
    };
    groups = { position: of(GROUPS.position), participation: of(GROUPS.participation) };
  }

  return {
    ready, net, side: ready ? sideOf(net, prevSide, m, regime) : null,
    coverage, rows, lean, fast, groups, regime,
    sections: {
      bull: rows.filter((r) => r.lean === 'bull').length,
      bear: rows.filter((r) => r.lean === 'bear').length,
      even: rows.filter((r) => r.lean === 'even').length,
      total: rows.filter((r) => r.lean).length,
    },
  };
}
