import { SECTION_ORDER } from '../engine/sectionBias.js';
import { CATEGORIES } from './schema.js';

/**
 * The numbers of the dashboard's summary and of the Export (README "সারাংশ"): pure
 * functions of the records. A tie (close = open) counts as Down, the project's rule:
 * a Down signal wins it, an Up signal loses it.
 */

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const pct = (x, d = 1) => (finite(x) ? Math.round(x * 100 * 10 ** d) / 10 ** d : null);
export const TIE_RULE = 'Close = Open হলে ফল "সমান" লেখা হয়; প্রজেক্টের নিয়মে তা Down: Down সিগনাল জেতে, Up সিগনাল হারে।';

/** Wilson 95% range of k wins in n, as [low, high] shares (null without signals). */
export function wilson(k, n, z = 1.96) {
  if (!n) return [null, null];
  const p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

const STATE_ORDER = ['live', 'syncing', 'stale', 'offline', 'paused'];

/**
 * The uptime log of every tab merged into one time line: at any moment the best state of
 * any tab (live before syncing, stale, offline, paused), "closed" where no page was open.
 * segs: [{ start, end, state }] (ms). Returns { liveMs, list: [{ start, end, state }] }.
 */
export function mergeUptime(segs) {
  const s = (segs ?? []).filter((x) => finite(x.start) && finite(x.end) && x.end > x.start);
  if (!s.length) return { liveMs: 0, list: [] };
  const cuts = [...new Set(s.flatMap((x) => [x.start, x.end]))].sort((a, b) => a - b);
  const list = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1];
    let best = null;
    for (const x of s) {
      if (x.start <= a && x.end >= b) {
        const k = STATE_ORDER.indexOf(x.state);
        if (k >= 0 && (best == null || k < best)) best = k;
      }
    }
    const state = best == null ? 'closed' : STATE_ORDER[best];
    const last = list[list.length - 1];
    if (last && last.state === state && last.end === a) last.end = b;
    else list.push({ start: a, end: b, state });
  }
  return { liveMs: list.filter((x) => x.state === 'live').reduce((t, x) => t + x.end - x.start, 0), list };
}

const sideDir = (x) => (x === 'Bullish' ? 1 : x === 'Bearish' ? -1 : null);
/** Each strategy's direction at one moment (atSignal / atClose of a record): +1, −1 or null. */
export function strategyDirs(m) {
  if (!m) return {};
  const sgn = (x, mid = 0) => (finite(x) ? (x > mid ? 1 : x < mid ? -1 : null) : null);
  const out = {};
  for (const id of SECTION_ORDER) out[`section ${id}`] = sgn(m.sections?.[id], 50);
  out['meter score'] = sgn(m.score);
  out['white triangle'] = sgn(m.triangles?.white);
  out['Close Estimate'] = sgn(m.closeEstimate?.up, 0.5);
  out['M1 side'] = sideDir(m.m1?.side);
  out['M15 side'] = sideDir(m.m15?.side);
  out['SMC internal trend'] = m.smc?.internal?.trend === 'up' ? 1 : m.smc?.internal?.trend === 'down' ? -1 : null;
  out['SMC external trend'] = m.smc?.external?.trend === 'up' ? 1 : m.smc?.external?.trend === 'down' ? -1 : null;
  return out;
}

/** The strategy that most often agreed at the signal and pointed the other way at the close, in failed signals. */
export function mostFlipped(signals) {
  const failed = signals.filter((s) => s.result?.won === false && s.atClose?.score !== undefined);
  const counts = {};
  for (const s of failed) {
    const d = s.direction === 'Up' ? 1 : -1;
    const a = strategyDirs(s.atSignal), b = strategyDirs(s.atClose);
    for (const k of Object.keys(a)) if (a[k] === d && b[k] === -d) counts[k] = (counts[k] ?? 0) + 1;
  }
  const best = Object.entries(counts).sort((x, y) => y[1] - x[1])[0];
  return best ? { strategy: best[0], times: best[1], failures: failed.length } : { strategy: null, times: 0, failures: failed.length };
}

/** Longest run of lost signals in time order. */
export function longestLosingStreak(signals) {
  let run = 0, best = 0;
  for (const s of [...signals].sort((a, b) => a.id - b.id)) {
    if (s.result?.won == null) continue;
    run = s.result.won ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best;
}

/** The minute of the running candle a signal sounded in (rule 2: of the candle before its target). */
const PARTS = [[0, 59, '0–59 s'], [60, 119, '60–119 s'], [120, 179, '120–179 s'], [180, 239, '180–239 s'], [240, 300, '240–299 s']];
const partOf = (sec) => PARTS.find(([a, b]) => sec >= a && sec <= b)?.[2] ?? null;

function groupBy(signals, key) {
  const out = {};
  for (const s of signals) {
    const k = key(s);
    if (k == null) continue;
    out[k] ??= { signals: 0, won: 0, winRatePct: null };
    out[k].signals++;
    if (s.result.won) out[k].won++;
  }
  for (const g of Object.values(out)) g.winRatePct = pct(g.won / g.signals);
  return out;
}

/**
 * The summary: { summary: { … } } with every key of SUMMARY_FIELDS. records: { signals,
 * candles, uptime (segments), lastReset (ms or null), trimmed (count) }.
 */
export function summarize({ signals = [], candles = [], uptime = [], lastReset = null, trimmed = 0 } = {}) {
  const done = signals.filter((s) => s.result?.won != null);
  const won = done.filter((s) => s.result.won).length;
  const n = done.length;
  const [lo, hi] = wilson(won, n);
  const { liveMs } = mergeUptime(uptime);
  const hours = liveMs / 3_600_000;
  const times = [...signals.map((s) => s.id), ...candles.map((c) => c.id), ...uptime.map((u) => u.start)].filter(finite);
  const ends = [...signals.map((s) => s.id + 300_000), ...candles.map((c) => c.id + 300_000), ...uptime.map((u) => u.end)].filter(finite);
  // the simple rule at the same moment: rule 2 (next candle) the opposite of the running
  // candle's colour so far; rule 1's old records (the running candle) its colour so far
  const simpleGuess = (s) => {
    const run = s.running?.moveUsd;
    if (finite(run)) return run > 0 ? 'Down' : run < 0 ? 'Up' : null;
    return finite(s.distanceUsd) && s.distanceUsd !== 0 ? (s.distanceUsd > 0 ? 'Up' : 'Down') : null;
  };
  const simple = done.filter((s) => simpleGuess(s) && finite(s.result.usd));
  const simpleWon = simple.filter((s) => simpleGuess(s) === (s.result.usd > 0 ? 'Up' : 'Down')).length; // a tie is Down
  const fair = done.filter((s) => finite(s.fairSide));
  const fairMean = fair.length ? fair.reduce((t, s) => t + s.fairSide, 0) / fair.length : null;
  const winRate = n ? won / n : null;
  const categories = Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, done.filter((s) => s.result.category === k).length]));
  return {
    summary: {
      periodFrom: times.length ? new Date(Math.min(...times)).toISOString() : null,
      periodTo: ends.length ? new Date(Math.max(...ends)).toISOString() : null,
      lastReset: finite(lastReset) ? new Date(lastReset).toISOString() : null,
      uptimeHours: Math.round(hours * 100) / 100,
      signals: n,
      pending: signals.length - n,
      for: done.filter((s) => s.result.outcome === 'for').length,
      against: done.filter((s) => s.result.outcome === 'against').length,
      tie: done.filter((s) => s.result.outcome === 'tie').length,
      won,
      winRatePct: pct(winRate),
      winRateLowPct: pct(lo),
      winRateHighPct: pct(hi),
      fairPct: pct(fairMean),
      edgePct: winRate != null && fairMean != null ? pct(winRate - fairMean) : null,
      simpleRulePct: simple.length ? pct(simpleWon / simple.length) : null,
      signalsPerHour: hours > 0 ? Math.round((signals.length / hours) * 100) / 100 : null,
      categories,
      byDirection: groupBy(done, (s) => s.direction),
      byTier: groupBy(done, (s) => s.tier ?? null),
      bySession: groupBy(done, (s) => s.session),
      byHourUtc: groupBy(done, (s) => s.hourUtc),
      byWeekdayUtc: groupBy(done, (s) => s.weekdayUtc),
      byCandlePart: groupBy(done, (s) => partOf(s.second)),
      byAppVersion: groupBy(done, (s) => `app ${s.tech.appVersion} · rule ${s.tech.ruleVersion}`),
      bySource: groupBy(done, (s) => s.result.source),
      mostFlipped: mostFlipped(done),
      longestLosingStreak: longestLosingStreak(done),
      nonSignalCandles: candles.length,
      trimmedCandles: trimmed ?? 0,
      tieRule: TIE_RULE,
    },
  };
}
