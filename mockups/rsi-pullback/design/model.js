/* What a design may draw: whole numbers and fixed words only, from the engine's rows (lib/engine.js). */
import { shownAt, LIMITS } from '../lib/engine.js';

const t10 = (x) => (Number.isFinite(x) ? Math.round(10 * x) : null), whole = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(99, Math.round(x))) : null);
/**
 * rows: pullbackHistory of the finished candles; live: the same with the running candle at the end, or null. →
 * { state, dir, dev: it holds only if the running candle closes so, ago: closes since the entry, reason, depth (tenths of an ATR), bars, push (tenths), strong: the six-part score reaches its limit (null: not counted yet; the number itself is never shown),
 *   side, E (what the two Direction Engines say), r: RSI 3 · 7 · 14, path: RSI 7 of the last 30 closes, dip: how many of them are the pullback, at: the entry's place in them or −1 }
 */
export function pullOf(rows, live = null) {
  const done = shownAt(rows), now = live ? shownAt(live) : done, last = live ? live.at(-1) : rows.at(-1);
  // the running candle may only announce what needs its close: an entry, a cancel, a weak momentum; everything else is the finished candles' word
  const dev = Boolean(live) && now.state !== done.state && ['ENTRY', 'CANCELLED', 'WEAK'].includes(now.state) && now.ago === 0, s = dev ? now : done;
  const list = rows.slice(-30), at = list.findLastIndex((x) => x.entry && x.dir === s.dir);
  return { state: s.state, dir: s.dir, dev, ago: s.ago, reason: s.reason ?? null, depth: t10(s.depth), bars: s.bars, push: t10(s.push), strong: s.score == null ? null : s.score >= LIMITS.score, side: s.side, E: s.E,
    r: [last.r3, last.r7, last.r14].map(whole), path: list.map((x) => whole(x.r7)), dip: ['PULLBACK', 'ENTRY', 'WEAK', 'RUNNING'].includes(s.state) ? Math.min(29, s.bars) : 0, at };
}
