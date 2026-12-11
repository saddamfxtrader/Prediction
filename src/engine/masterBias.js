import { timeframe } from '../config.js';
import { consensus, sideOf, sectionLean, wholeShares, meterOf, enterOf, LEAN_BAND } from './consensus.js';

export { sectionLean, LEAN_BAND };

/**
 * CONFLICT: the meter shows a side while the Close Estimate gives at least this chance to the
 * other side (Up/Down, Binance rule). Not in the first part of the candle (EARLY), where the
 * estimate is close to 50/50 and the meter has little behind it. Display choice, not a statistic.
 */
export const CONFLICT_P = 0.55;
/** VOL↑ counts an expansion as two-sided while the efficiency of the long window is below this (%). */
export const TWO_SIDED = 30;

/**
 * Data model of the Market Master Meter (full and compact). Pure function, no DOM.
 *
 * It DESCRIBES the candle so far. It is not a probability.
 * - Score, side and needle = consensus(): the weighted bull shares of the ten card
 *   sections (weights in CONFIG.meter). A factor two sections share is counted once.
 * - candleStrength() is no longer mixed in (its evidence is inside the sections);
 *   the scoreboard still measures it, so both can be compared.
 * - The Close Estimate (historical close rates) feeds neither the score nor the triangle:
 *   it is its own answer (the DN / UP bar: Binance Up/Down, close above the open = Up), with
 *   how many past candles it rests on (closeN). When the two disagree clearly, the caution
 *   is CONFLICT: a reason not to trade, not a vote for either.
 * - The small triangle on the arc (pointerOf) = the fast sections alone: where the needle
 *   may be heading.
 * - $, %, sigma and counts are never added or averaged together.
 * - No data = null (the UI shows N/A), never an invented 50/50.
 */
const finite = (x) => x != null && Number.isFinite(x);
const orNull = (x) => (finite(x) ? x : null);

/** Descriptive label for how far the score is from zero (not a forecast). m: meter settings (default M15). */
export function gradeOf(net, m = meterOf(null)) {
  if (!finite(net)) return null;
  const n = Math.abs(net);
  if (n < m.sideEnter) return null; // Balanced has no grade
  return n >= 60 ? 'Strong' : n >= 35 ? 'Moderate' : 'Mild';
}

const emptySide = () => ({ weight: null, sections: null, close: null });

/**
 * The small triangle on the arc: where the needle may be heading. One position, -100 (red
 * end) … +100 (green end): the score of the fast sections alone (Pressure, Momentum, Order
 * Book), on the needle's own scale. They react within seconds, the needle (all ten) follows.
 *   triangle ahead of the needle (same side, further out)  the pressure is building
 *   triangle behind it, or on the other side                the move is fading or turning;
 *                                                           in the opposite zone = TURN?
 * It used to be the mean of the fast sections, the lean of the ten sections and the Close
 * Estimate. The last two are shown on their own (agreement, ten squares, R / G bar), and
 * mixed in they could hide a turn: fast −10, lean +90, close +70 put the triangle at +50,
 * ahead of a +40 needle, while the fast sections had already turned.
 * null without fast data. side: Bullish / Bearish / Balanced with the meter's own threshold.
 * A summary to look at, not a probability.
 */
export function pointerOf({ fast = null } = {}, m = meterOf(null)) {
  if (!fast || !finite(fast.net)) return null;
  const net = Math.max(-100, Math.min(100, fast.net));
  return { net, side: sideOf(net, null, m) };
}

function emptyModel(rows = [], label = 'M15') {
  return {
    ready: false, early: false, side: null, net: null, grade: null, share: null,
    coverage: 0, lean: null, rows,
    bear: emptySide(), bull: emptySide(),
    sections: { bull: 0, bear: 0, even: 0, total: 0 },
    sectionsTotal: 0, agree: null, neutral: null, closeN: null,
    fast: null, pointer: null, turning: false, turnRaw: false, conflict: false, volUp: false,
    regime: null, groups: null, velocity: null,
    lead: null, detail: '', caution: 'Waiting for enough data.',
    verdict: { lead: `${label} `, word: null, tail: '' },
  };
}

/**
 * s: CandleSession snapshot or null.
 * prev: what was shown last time. A side ('Bullish' / 'Bearish' / 'Balanced' / null) for the
 *   hysteresis alone, or the memory of a MeterState ({ side, turnSince }): then TURN? needs the
 *   fast sections against the side for one short window (15 s on M15) before it shows.
 * tf: timeframe id, used when s is null (otherwise s.timeframe; M15 when neither is set).
 * @param {?import('../types.js').Snapshot} s
 * @returns {import('../types.js').MeterModel}
 */
export function masterBias(s, prev = null, tf = null) {
  const mem = prev && typeof prev === 'object' ? prev : { side: prev };
  const id = s?.timeframe ?? tf;
  const T = timeframe(id);
  const label = T.label;
  const M = meterOf(id);
  if (!s) return emptyModel(consensus(null, null, id).rows, label);
  const c = s.consensus ?? consensus(s);
  const { ready, coverage, lean, sections } = c;
  const net = ready ? c.net : null;
  const regime = s.regime?.tag ?? null;
  const side = ready ? sideOf(net, mem.side ?? null, M, regime) : null;

  // Gauge ends: each side's share of the directional points in the score.
  let share = null;
  if (ready) {
    const bullPts = c.rows.reduce((a, r) => a + Math.max(0, r.points ?? 0), 0);
    const bearPts = c.rows.reduce((a, r) => a + Math.max(0, -(r.points ?? 0)), 0);
    const w = wholeShares([bullPts, bearPts]);
    if (w) share = { bull: w[0], bear: w[1] };
  }

  const p = s.probability?.ok ? s.probability : null;
  // Up / Down (Binance rule); an estimate without them (older callers) falls back to bull / bear
  const up = p ? orNull(p.up ?? p.bull) : null, down = p ? orNull(p.down ?? p.bear) : null;
  const sideOfKey = (key) => ({
    weight: lean ? lean[key] : null,
    sections: sections.total ? sections[key] : null,
    close: key === 'bull' ? up : down,
  });

  // Weight and sections that agree with the master side (not shown when Balanced).
  const agreeKey = side === 'Bullish' ? 'bull' : side === 'Bearish' ? 'bear' : null;
  const agree = agreeKey && lean
    ? { n: sections[agreeKey], total: sections.total, weight: lean[agreeKey] } : null;

  // The quick sections pointing clearly the other way: a turn may be starting.
  const fast = ready ? c.fast : null;
  const turnRaw = Boolean(fast && agreeKey
    && (agreeKey === 'bull' ? fast.net <= -M.sideEnter : fast.net >= M.sideEnter));
  // with a MeterState's memory: only once it has lasted one short window
  const turning = 'turnSince' in mem
    ? turnRaw && mem.turnSince != null && s.elapsedSec - mem.turnSince >= T.windows.short
    : turnRaw;

  // The small triangle on the arc: the fast sections alone (only with a score).
  const pointer = ready ? pointerOf({ fast }, M) : null;

  // Speed of the score: its change over the last short window (null without one).
  const v = ready ? c.velocity : null;
  const velocity = v && finite(v.delta) ? { delta: v.delta, windowSec: v.windowSec } : null;

  // Section with the largest absolute contribution to the score.
  let lead = null;
  if (ready) {
    for (const r of c.rows) {
      if (!finite(r.points)) continue;
      if (!lead || Math.abs(r.points) > Math.abs(lead.points)) lead = { id: r.id, points: r.points };
    }
    if (lead && Math.abs(lead.points) < 0.5) lead = null;
  }

  const early = ready && s.elapsedSec < M.earlySec;

  // The meter's side against the Close Estimate's Up/Down: no trade, whichever is right
  const against = agreeKey === 'bull' ? down : agreeKey === 'bear' ? up : null;
  const conflict = Boolean(ready && !early && finite(against) && against >= CONFLICT_P);

  // VOL↑ only when the expansion is not simply the side's own move: two-sided (an inefficient
  // path) or against the side (the mid-window move points the other way); no side = any expansion
  let volUp = false;
  if (ready && s.volatility?.regime === 'Expanding') {
    const cons = s.volatility.consistency;
    const move = s.momentum?.m60;
    const twoSided = finite(cons) && cons < TWO_SIDED;
    const opposite = finite(move) && (agreeKey === 'bull' ? move < 0 : agreeKey === 'bear' ? move > 0 : false);
    volUp = !agreeKey || twoSided || opposite;
  }

  let caution = '';
  if (!ready) {
    caution = s.elapsedSec >= M.minElapsedSec && coverage > 0 && coverage < M.minCoverage
      ? `Only ${coverage}% of the meter weight has data.` : 'Waiting for enough data.';
  } else if (turning) caution = 'Fast sections point the other way: a turn may be starting.';
  else if (conflict) caution = `Meter and Close Estimate disagree (${agreeKey === 'bull' ? 'DN' : 'UP'} ${Math.round(against * 100)}%): no clear trade.`;
  else if (volUp) caution = 'Volatility is expanding against the side or both ways: scores can flip quickly.';
  else if (early) caution = 'Early in the candle: low reliability.';

  const grade = gradeOf(net, { ...M, sideEnter: enterOf(M, regime) });
  const detail = [grade ? `${grade} signal` : null, agree ? `${agree.weight}% of weight agrees` : null]
    .filter(Boolean).join(' · ');

  let verdict = { lead: `${label} `, word: null, tail: '' };
  if (ready) {
    verdict = side === 'Balanced'
      ? { lead: `${label} `, word: 'Balanced', tail: ': no side in control' }
      : { lead: `${label} in `, word: side, tail: ' Control' };
  }

  return {
    ready, early, side, net, grade, share, coverage, lean, rows: c.rows,
    bear: sideOfKey('bear'), bull: sideOfKey('bull'),
    sections, sectionsTotal: sections.total, agree,
    neutral: p ? orNull(p.neutral) : null,
    // how many similar past candles the Close Estimate rests on (effective count): few = rough
    closeN: p ? orNull(p.n) : null,
    // a normal (1σ) move from now to the close, in dollars (risk text "±$310 to close")
    closeRange: orNull(s.closeRange),
    fast, pointer, turning, turnRaw, conflict, volUp, regime,
    groups: ready ? c.groups ?? null : null,
    velocity, lead, detail, caution, verdict,
  };
}
