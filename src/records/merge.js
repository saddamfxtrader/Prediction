import { M5_MS } from './recordOf.js';

/**
 * Records coming back from a file (README "ব্যাকআপ ফাইল"): an Export or the backup file is
 * read (fromExport) and added to the records here (mergeRecords). Nothing here is ever
 * deleted by it; only Reset deletes records. The rules:
 *   - the newer of the two Reset times counts: a record made before it stays out (it was
 *     reset), so a file from before a Reset does not bring the reset records back;
 *   - a record kept here and in the file (the same M5 candle): the one with its result wins,
 *     else the one here;
 *   - the uptime from the file (merged parts, without "closed") comes in only where nothing
 *     here covers that time;
 *   - the event log: both lists, each note once, in time order.
 */

const ms = (iso) => { const t = typeof iso === 'string' ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : null; };
const list = (x) => (Array.isArray(x) ? x : []);
const isRecord = (r) => r != null && typeof r === 'object' && Number.isFinite(r.id);
const hasResult = (r) => Boolean(r?.result?.source);

/** When a record was made (ms): a signal at its moment, a candle's record at the candle's close. */
export const madeAt = {
  signal: (r) => ms(r.signalAtUtc) ?? r.id,
  candle: (r) => r.id + M5_MS,
};

/** An Export or backup file of this app (parseExport's object)? */
export const isRecordsFile = (d) => Boolean(d?.file && typeof d.file === 'object' && 'schemaVersion' in d.file && Array.isArray(d.signals));

/**
 * The records of a parsed file (parseExport) in the store's own shape: { signals, candles,
 * uptime (segments { key: file:<start>, tab: 'file', start, end, state }), lastReset (ms or
 * null), trimmed, events }. Files of every schema version read the same.
 */
export function fromExport(d) {
  if (!isRecordsFile(d)) throw Object.assign(new Error('not a records file of this app'), { name: 'NotRecordsError' });
  const uptime = [];
  for (const u of list(d.uptime)) {
    const start = ms(u?.start), end = ms(u?.end);
    if (start == null || end == null || end <= start || !u.state || u.state === 'closed') continue;
    uptime.push({ key: `file:${start}`, tab: 'file', start, end, state: u.state });
  }
  return {
    signals: list(d.signals).filter(isRecord),
    candles: list(d.candles).filter(isRecord),
    uptime,
    lastReset: ms(d.file.lastReset) ?? ms(d.summary?.lastReset),
    trimmed: Number.isFinite(d.summary?.trimmedCandles) ? d.summary.trimmedCandles : 0,
    events: list(d.file.events).filter((e) => e && typeof e.type === 'string' && ms(e.at) != null),
  };
}

/** Two event logs as one: each note once (by time and type), none before `reset`, in time order. */
export function mergeEvents(a, b, reset = null) {
  const seen = new Set();
  return [...list(a), ...list(b)]
    .filter((e) => {
      const k = `${e?.at}|${e?.type}`;
      const t = ms(e?.at);
      if (seen.has(k) || t == null || (reset != null && t < reset)) return false;
      seen.add(k);
      return true;
    })
    .sort((x, y) => ms(x.at) - ms(y.at));
}

/**
 * What `incoming` adds to `local` (both { signals, candles, uptime, lastReset, trimmed,
 * events }): { lastReset, signals, candles, uptime } (only the records to write: new ones,
 * or ones that now have their result), trimmed and events (the whole lists to keep).
 */
export function mergeRecords(local, incoming) {
  const lr = local.lastReset ?? null, ir = incoming.lastReset ?? null;
  const reset = lr == null ? ir : ir == null ? lr : Math.max(lr, ir);
  const after = (t) => reset == null || (t != null && t >= reset);
  const pick = (mine, theirs, made) => {
    const have = new Map(list(mine).map((r) => [r.id, r]));
    const out = new Map();
    for (const r of list(theirs)) {
      if (!isRecord(r) || !after(made(r))) continue;
      const h = out.get(r.id) ?? have.get(r.id);
      if (!h || (!hasResult(h) && hasResult(r))) out.set(r.id, r);
    }
    return [...out.values()].sort((a, b) => a.id - b.id);
  };
  const here = list(local.uptime);
  const uptime = list(incoming.uptime).filter((u) => after(u.start) && !here.some((l) => l.start < u.end && u.start < l.end));
  const events = mergeEvents(local.events, incoming.events, reset);
  return {
    lastReset: reset,
    signals: pick(local.signals, incoming.signals, madeAt.signal),
    candles: pick(local.candles, incoming.candles, madeAt.candle),
    uptime,
    trimmed: ir === reset ? Math.max(local.trimmed ?? 0, incoming.trimmed ?? 0) : (local.trimmed ?? 0),
    events,
  };
}

/** `data` with the records of a merge put in (by id; a record with its result replaces one without). */
export function withMerged(data, m) {
  const by = (a, b) => {
    const map = new Map(list(a).map((r) => [r.id, r]));
    for (const r of b) map.set(r.id, r);
    return [...map.values()].sort((x, y) => x.id - y.id);
  };
  return {
    ...data,
    lastReset: m.lastReset,
    signals: by(data.signals, m.signals),
    candles: by(data.candles, m.candles),
    uptime: [...list(data.uptime), ...m.uptime],
    trimmed: m.trimmed,
    events: m.events,
  };
}
