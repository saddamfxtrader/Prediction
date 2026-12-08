/**
 * Live diagnostics: a small ring buffer of what went wrong or was worth noting (failed
 * downloads, clock re-syncs, rebuilds, the longest wait between two screen updates), so a
 * problem seen on the phone can be read back later. Nothing here changes a result.
 *  - log(kind, msg): kind = 'error' | 'warn' | 'info'; the last MAX entries are kept.
 *  - caught(where): an error handler for promises and catch blocks that used to stay silent.
 *  - frame(name, t): one screen update of `name` (dashboard, pip): the gap since the last one
 *    is measured, the largest of the last hour is kept.
 *  - gauge(name, value): the newest value of a number (clock offset, latency, ...).
 * The dashboard shows it with ?debug in the address, and can save it as JSON.
 */
export const DIAG_MAX = 300;
const HOUR = 3_600_000;

class Diagnostics {
  constructor() { this.reset(); }

  reset() {
    this.entries = [];
    this.counts = {};
    this.gauges = {};
    this.frames = {};
    this.listeners = new Set();
  }

  log(kind, msg, data) {
    const e = { t: Date.now(), kind, msg: String(msg?.message ?? msg) };
    if (data !== undefined) e.data = data;
    this.entries.push(e);
    if (this.entries.length > DIAG_MAX) this.entries.splice(0, this.entries.length - DIAG_MAX);
    this.counts[kind] = (this.counts[kind] ?? 0) + 1;
    for (const f of this.listeners) { try { f(e); } catch { /* a listener never breaks logging */ } }
    return e;
  }

  /** A catch handler: logs where it happened and the error, then returns `fallback`. */
  caught(where, fallback = undefined, kind = 'warn') {
    return (err) => { this.log(kind, `${where}: ${err?.message ?? err}`); return fallback; };
  }

  gauge(name, value) { this.gauges[name] = { value, t: Date.now() }; }

  /** One screen update; returns the gap since the previous one (ms) or null. */
  frame(name, t = Date.now()) {
    const f = (this.frames[name] ??= { last: null, count: 0, maxGap: 0, maxAt: null, gaps: [] });
    const gap = f.last == null ? null : t - f.last;
    f.last = t;
    f.count++;
    if (gap != null) {
      f.gaps.push([t, gap]);
      while (f.gaps.length && f.gaps[0][0] < t - HOUR) f.gaps.shift();
      let max = 0, at = null;
      for (const [when, g] of f.gaps) if (g > max) { max = g; at = when; }
      f.maxGap = max;
      f.maxAt = at;
    }
    return gap;
  }

  /** Everything, ready for JSON. */
  report() {
    const frames = Object.fromEntries(Object.entries(this.frames)
      .map(([k, f]) => [k, { count: f.count, maxGapLastHour: f.maxGap, maxAt: f.maxAt, last: f.last }]));
    return {
      at: new Date().toISOString(),
      userAgent: globalThis.navigator?.userAgent ?? null,
      counts: { ...this.counts }, gauges: { ...this.gauges }, frames,
      entries: [...this.entries],
    };
  }

  onEntry(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
}

export const diag = new Diagnostics();
