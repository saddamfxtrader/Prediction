/*
 * The five-minute calls of a stretch of days, exactly as the page would have shown them: the page's own feeds (src/data/fiveFeed.js, src/data/dipFeed.js)
 * on the 999 finished candles of each timeframe it keeps, minute by minute. Pure: candles in, calls out. No money, no order.
 */
import { FiveFeed } from '../../src/data/fiveFeed.js';
import { DipFeed } from '../../src/data/dipFeed.js';
import { fiveScores, FIVE } from '../../src/analyzers/five.js';
import { MS } from '../paper/rule.mjs';

export const KEPT = 999;
/** Where in an ordered list the candles finished by T end. */
function endOf(list, ms, T) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t + ms <= T) lo = m + 1; else hi = m; }
  return lo;
}

/** The calls shown for the minutes opening in [from, to): [{ T, side, grade, fresh, dip }]. M1, M5, M15: finished candles, oldest first, with KEPT of each before `from`. */
export function calls({ M1, M5, M15 }, { from, to }) {
  const lists = { M1, M5, M15 }, kept = {}, out = [], state = { M1: {}, M15: {} };
  const page = (tf, T) => { const end = endOf(lists[tf], MS[tf], T); if (kept[tf]?.end !== end) kept[tf] = { end, list: lists[tf].slice(Math.max(0, end - KEPT), end) }; return kept[tf].list; };
  const feed = new FiveFeed({ structures: { state } }), dips = new DipFeed({ structures: { state } });
  for (let day = from; day < to; day = Math.min(to, (Math.floor(day / 864e5) + 1) * 864e5)) {
    const last = Math.min(to, (Math.floor(day / 864e5) + 1) * 864e5), n = Math.round((last - day) / MS.M1), end = endOf(M1, MS.M1, last - MS.M1), stop = endOf(M15, MS.M15, last - MS.M1);
    // the day's numbers in one go, only to pass over the minutes that can say nothing; where that is not possible (a gap) every minute is asked
    const whole = fiveScores(M1.slice(Math.max(0, end - KEPT - n), end), M15.slice(Math.max(0, stop - KEPT - 100), stop), last - MS.M1, n), quiet = new Set((whole ?? []).filter((x) => Math.abs(x.score) < FIVE.bar - 0.01).map((x) => x.T));
    for (let T = day; T < last; T += MS.M1) {
      if (quiet.has(T)) continue;
      state.M1.candles = page('M1', T); state.M15.candles = page('M15', T);
      const now = T + 3000, m5 = { history: page('M5', T) }, x = feed.value({ now, m5, dip: dips.value({ now, m5 }) });
      if (x && !x.late) out.push({ T, side: x.side, grade: x.grade, fresh: x.fresh, dip: x.dip });
    }
  }
  return out;
}

/** One trade at a time: a call is taken only when the one before it is over (five minutes, and the minute of the late one). */
export function single(list) {
  let free = -Infinity;
  return list.filter(({ T }) => T >= free && ((free = T + 6 * MS.M1), true));
}

/** What the days say of the calls with the trend, by the conditions written before them. now, late: won() of them at once and a minute late. */
export function verdict(now, late) {
  if (now.low > 0.5 && late.low > 0.5) return 'HOLDS';
  return late.p <= 0.5 ? 'BROKEN' : 'NOT CLEAR';
}
