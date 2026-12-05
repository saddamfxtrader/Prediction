/**
 * Which came first inside one second, the high or the low?
 * Live bars know it (SecondBarBuilder records it). Exchange 1s klines do not, so
 * HighLowTracker would have to guess. Asking for the trades of every second is far
 * too many requests, so only the seconds where the order can change a touch,
 * retest or rejection count are checked, with aggTrades.
 */

/**
 * Seconds whose high/low order matters: price went both above and below the
 * bar's open, by at least touchTol in total, near the candle's running extreme.
 */
export function ambiguousSeconds(bars, open, tol) {
  let hi = open, lo = open;
  const out = [];
  for (const b of bars) {
    if (b.hFirst == null && b.h > b.o && b.l < b.o && b.h - b.l >= tol.touchTol
      && (b.h >= hi - tol.rejectDist || b.l <= lo + tol.rejectDist)) out.push(b);
    hi = Math.max(hi, b.h);
    lo = Math.min(lo, b.l);
  }
  return out;
}

/**
 * true = high first, false = low first, null = cannot tell.
 * trades: aggTrades of that second, oldest first ({ p }). If only one extreme is in
 * the (possibly truncated) list, it came first.
 */
export function highFirst(bar, trades) {
  const hi = trades.findIndex((x) => +x.p >= bar.h);
  const lo = trades.findIndex((x) => +x.p <= bar.l);
  if (hi < 0 && lo < 0) return null;
  if (hi < 0) return false;
  if (lo < 0) return true;
  return hi === lo ? null : hi < lo;
}

/**
 * Sets bar.hFirst on the ambiguous seconds, at most `limit` new requests.
 * cache: Map(t -> boolean|null) shared between calls. Stops quietly on any error.
 */
export async function resolveOrder(bars, open, tol, { fetchTrades, cache, limit = 30, parallel = 4 }) {
  const todo = [];
  for (const b of ambiguousSeconds(bars, open, tol)) {
    if (cache.has(b.t)) { if (cache.get(b.t) != null) b.hFirst = cache.get(b.t); }
    else if (todo.length < limit) todo.push(b);
  }
  let stop = false;
  const worker = async () => {
    while (!stop && todo.length) {
      const b = todo.shift();
      try {
        const v = highFirst(b, await fetchTrades(b.t, b.t + 999));
        cache.set(b.t, v);
        if (v != null) b.hFirst = v;
      } catch { stop = true; }
    }
  };
  await Promise.all(Array.from({ length: parallel }, worker));
}
