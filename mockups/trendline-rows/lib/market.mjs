/*
 * The app's own state at any real second of the archive (Node only): the finished candles of mockups/trendlines/data/candles.json and the 1-second
 * candles of the same days, given to the app's own engines and feeds the way src/main.js and src/data/timeframeEngine.js do. → the very model
 * the app would draw at that second. Without the futures' volume (the archive has none): FLOW reads the spot alone, as the app does then.
 * The 1-second days are not in git (16 files of 5.5 MB): tools/fetch.sh gets them from data.binance.vision into $ROWS_DATA.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContext } from '../../../src/session/context.js';
import { CandleSession, replay } from '../../../src/session/candleSession.js';
import { volatilityHistory, volatilityNow, elapsedShare } from '../../../src/analyzers/volatility.js';
import { rsiHistory } from '../../../src/analyzers/rsi.js';
import { trendlineHistory } from '../../../src/analyzers/trendlines.js';
import { doubleHistory } from '../../../src/analyzers/doubles.js';
import { hsHistory } from '../../../src/analyzers/headShoulders.js';
import { flagHistory } from '../../../src/analyzers/flags.js';
import { engulfHistory, engulfReading } from '../../../src/analyzers/engulfing.js';
import { structureOf } from '../../../src/analyzers/structure.js';
import { TrendFeed } from '../../../src/data/trendFeed.js';
import { RsiFeed } from '../../../src/data/rsiFeed.js';
import { VolumeFeed } from '../../../src/data/volumeFeed.js';
import { LevelFeed } from '../../../src/data/levelFeed.js';
import { TrendlineFeed } from '../../../src/data/trendlineFeed.js';
import { DoubleFeed } from '../../../src/data/doubleFeed.js';
import { PatternFeed } from '../../../src/data/patternFeed.js';
import { chartOf, smcOf, trendOf, statusOf, volOf } from '../../../src/ui/pipDraw.js';
import { TIMEFRAMES, CHART_CANDLES } from '../../../src/config.js';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), REPO = path.join(ROOT, '../..');
export const DATA = process.env.ROWS_DATA ?? path.join(ROOT, '.data');
export const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, KEPT = 999, DAY = 86_400_000;
if (!fs.existsSync(path.join(DATA, '2026-12-05.f64'))) throw new Error(`no 1-second days in ${DATA}: tools/fetch.sh, then ROWS_DATA=<folder>`); // (never a picture without its running candle)
const D = JSON.parse(fs.readFileSync(path.join(REPO, 'mockups/trendlines/data/candles.json')));
export const C = Object.fromEntries(Object.keys(MS).map((id) => [id, D[id].map(([t, o, h, l, c, v, n, bv]) => ({ t, o, h, l, c, v, n, bv }))]));
/** The newest KEPT candles of a timeframe finished by `by`. */
export function finished(id, by) { const n = Math.max(0, Math.min(C[id].length, Math.floor((by - C[id][0].t) / MS[id]))); return C[id].slice(Math.max(0, n - KEPT), n); }

const days = new Map();
/** One day of 1-second candles: a Float64Array of t o h l c n v bv, or null. */
export function day(t) {
  const d = Math.floor(t / DAY) * DAY;
  if (!days.has(d)) {
    if (days.size > 2) days.delete(days.keys().next().value);
    const f = path.join(DATA, `${new Date(d).toISOString().slice(0, 10)}.f64`), raw = fs.existsSync(f) ? fs.readFileSync(f) : null;
    days.set(d, raw && new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8));
  }
  return days.get(d);
}
export function second(t) {
  const x = day(t), i = ((t % DAY) / 1000) * 8;
  return x && x[i] === t ? { t, o: x[i + 1], h: x[i + 2], l: x[i + 3], c: x[i + 4], n: x[i + 5], v: x[i + 6], bv: x[i + 7] } : undefined;
}
/** The kept seconds (src/store/secondStore.js `bars`) as they are at `now`: the last 10 minutes, whole seconds only. */
export const secondsAt = (now) => ({ bars: { get: (t) => (t + 1000 <= now && t >= now - 600_000 ? second(t) : undefined) } });

/** The M5 engine's context of a candle opening at T (src/data/timeframeEngine.js #context), once per candle. */
const contexts = new Map();
export function contextAt(T) {
  if (!contexts.has(T)) {
    if (contexts.size > 30) contexts.delete(contexts.keys().next().value);
    const done = finished('M5', T), history = done.map(({ t, o, h, l, c }) => ({ t, o, h, l, c }));
    contexts.set(T, { openTime: T, context: buildContext({ openTime: T, candles: done }), recent: history.slice(-CHART_CANDLES), history, vol: volatilityHistory(done), rsi: rsiHistory(done, MS.M5),
      tl: trendlineHistory(done), dbl: doubleHistory(done), hs: hsHistory(done), flag: flagHistory(done), eng: engulfHistory(done) });
  }
  return contexts.get(T);
}
/** The E / I structure feed's state at `now` (its candles come `late` ms after a close). */
const lists = new Map();
export function structuresAt(now, late = 0, missing = null) { // missing: a timeframe whose candles have not come yet
  const state = Object.fromEntries(['M1', 'M15'].map((id) => {
    const key = `${id}${Math.floor((now - late) / MS[id])}`;
    if (!lists.has(key)) { if (lists.size > 80) lists.delete(lists.keys().next().value); const candles = finished(id, now - late); lists.set(key, { candles, last: candles.at(-1)?.t ?? null, get structure() { return (this.kept ??= structureOf(candles, MS[id])); } }); }
    return [id, id === missing ? { candles: [], last: null, structure: null } : lists.get(key)];
  }));
  return { state, value: () => ({ M1: state.M1.structure, M15: state.M15.structure }) };
}

/** The picture's model at `now`: src/main.js pipModel(), line for line, on the archive. board: the dashboard's (every finished candle). */
export function modelAt(now, { board = false, missing = null } = {}) {
  const T = Math.floor(now / MS.M5) * MS.M5, ctx = contextAt(T), structures = structuresAt(now, 0, missing), seconds = secondsAt(now), secs = [];
  for (let t = T; t + 1000 <= now; t += 1000) { const b = second(t); if (b?.n) secs.push(b); }
  const ses = new CandleSession(T, C.M5[(T - C.M5[0].t) / MS.M5].o, ctx.context, TIMEFRAMES.M5); replay(ses, secs);
  const c = ses.current, running = { t: T, o: ses.open, h: Math.max(ses.high, c), l: Math.min(ses.low, c), c }, left = (T + MS.M5 - now) / 1000;
  const rsiFeed = new RsiFeed({ structures }), rsi = rsiFeed.value({ now, m5: { history: ctx.rsi, running } });
  const trends = new TrendFeed({ structures }), m5 = { history: ctx.history, running }, { rows, adx } = trends.value({ now, m5 }), dbl = new DoubleFeed();
  const doubles = dbl.value({ history: ctx.dbl, running });
  return { live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }),
    chart: chartOf(board ? ctx.history : ctx.recent, running, 'M5', ses.ranges, left, ses.smc), smc: smcOf({ ...structures.value(), M5: ses.smc }),
    trend: trendOf(rows, trends.card({ now, m5: { history: ctx.history } }).hint), adx: board ? adx : adx && { ...adx, rows: adx.rows.slice(-ctx.recent.length) },
    vol: volOf(volatilityNow(ctx.vol, running, elapsedShare(left * 1000, MS.M5))), rsi,
    flow: new VolumeFeed({ structures, seconds, futures: null }).value({ now, judged: rsi && rsiFeed.last?.judged, rsi }),
    level: new LevelFeed({ structures }).value({ now, price: c, running, ranges: ses.ranges }),
    trendlines: new TrendlineFeed().value({ history: ctx.tl, running }), doubles,
    patterns: new PatternFeed().value({ hs: ctx.hs, flag: ctx.flag, running, doubles }), engulfing: engulfReading(ctx.eng) };
}
