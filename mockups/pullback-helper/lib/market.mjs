/*
 * The app's own state at a moment (Node only): the finished candles and the running candle's seconds of data/candles.json given to the engines and feeds of one
 * copy of src/ the way src/main.js pipModel() does → the very model that copy would draw. Without the futures' volume (not served here): FLOW reads the spot alone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DATA } from './moments.mjs';
const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, KEPT = 999, D = JSON.parse(fs.readFileSync(DATA));
export const C = Object.fromEntries(Object.keys(MS).map((id) => [id, D[id].map(([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv }))]));
const finished = (id, by) => { const n = Math.max(0, Math.min(C[id].length, Math.floor((by - C[id][0].t) / MS[id]))); return C[id].slice(Math.max(0, n - KEPT), n); };
/** root: a copy of src/. → { modelAt(moment, { board }), closes(from) } */
export async function market(root) {
  const load = async (f) => import(pathToFileURL(path.join(root, f)).href);
  const [{ buildContext }, { CandleSession, replay }, V, { rsiHistory, shownAt }, { trendlineHistory }, { doubleHistory }, { hsHistory }, { flagHistory }, E, { structureOf }] = await Promise.all(['session/context.js', 'session/candleSession.js',
    'analyzers/volatility.js', 'analyzers/rsi.js', 'analyzers/trendlines.js', 'analyzers/doubles.js', 'analyzers/headShoulders.js', 'analyzers/flags.js', 'analyzers/engulfing.js', 'analyzers/structure.js'].map(load));
  const [{ TrendFeed }, { RsiFeed }, { VolumeFeed }, { LevelFeed }, { TrendlineFeed }, { TrendlineRowFeed }, { DoubleFeed }, { PatternFeed }, P, { TIMEFRAMES, CHART_CANDLES }] = await Promise.all(['data/trendFeed.js', 'data/rsiFeed.js',
    'data/volumeFeed.js', 'data/levelFeed.js', 'data/trendlineFeed.js', 'data/trendlineRowFeed.js', 'data/doubleFeed.js', 'data/patternFeed.js', 'ui/pipDraw.js', 'config.js'].map(load));
  const structures = (now) => {
    const state = Object.fromEntries(['M1', 'M15'].map((id) => { const candles = finished(id, now); return [id, { candles, last: candles.at(-1).t, structure: structureOf(candles, MS[id]) }]; }));
    return { state, value: () => ({ M1: state.M1.structure, M15: state.M15.structure }) };
  };
  function modelAt(m, { board = false } = {}) {
    const now = Date.parse(m.at), T = Math.floor(now / MS.M5) * MS.M5, done = finished('M5', T), history = done.map(({ t, o, h, l, c }) => ({ t, o, h, l, c })), recent = history.slice(-CHART_CANDLES);
    const secs = (D.S[m.id] ?? []).filter(([t]) => t + 1000 <= now).map(([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv, n: v > 0 ? 1 : 0 })), byT = new Map(secs.map((b) => [b.t, b])), seconds = { bars: { get: (t) => byT.get(t) } };
    const S = structures(now), ses = new CandleSession(T, secs[0].o, buildContext({ openTime: T, candles: done }), TIMEFRAMES.M5); replay(ses, secs.filter((b) => b.n));
    const c = ses.current, running = { t: T, o: ses.open, h: Math.max(ses.high, c), l: Math.min(ses.low, c), c }, left = (T + MS.M5 - now) / 1000;
    const rsiFeed = new RsiFeed({ structures: S }), rsi = rsiFeed.value({ now, m5: { history: rsiHistory(done, MS.M5), running } });
    const trends = new TrendFeed({ structures: S }), { rows, adx } = trends.value({ now, m5: { history, running } }), doubles = new DoubleFeed().value({ history: doubleHistory(done), running });
    return { live: true, status: P.statusOf({ connection: 'live', session: true, synced: true, stale: false }),
      chart: P.chartOf(board ? history : recent, running, 'M5', ses.ranges, left, ses.smc), smc: P.smcOf({ ...S.value(), M5: ses.smc }),
      trend: P.trendOf(rows, trends.card({ now, m5: { history } }).hint), adx: board ? adx : adx && { ...adx, rows: adx.rows.slice(-recent.length) },
      vol: P.volOf(V.volatilityNow(V.volatilityHistory(done), running, V.elapsedShare(left * 1000, MS.M5))), rsi,
      flow: new VolumeFeed({ structures: S, seconds, futures: null }).value({ now, judged: rsi && rsiFeed.last?.judged, rsi }),
      level: new LevelFeed({ structures: S }).value({ now, price: c, running, ranges: ses.ranges }),
      trendlines: new TrendlineFeed().value({ history: trendlineHistory(done), running }), trendlineRows: new TrendlineRowFeed({ structures: S, seconds }).value({ now }), doubles,
      patterns: new PatternFeed().value({ hs: hsHistory(done), flag: flagHistory(done), running, doubles }), engulfing: E.engulfReading(E.engulfHistory(done)) };
  }
  /** What the RSI line's state and the four cards say after every close from `from` on: judged as live, once per close. → [{ t (the close), bar, rsi (rsiModel), main }] */
  function closes(from) {
    const out = [];
    for (const b of C.M5) {
      const now = b.t + MS.M5 + 1000; if (b.t + MS.M5 < from) continue;
      const S = { state: { M1: { candles: finished('M1', now) }, M15: { candles: finished('M15', now) } } }, done = finished('M5', now), feed = new RsiFeed({ structures: S });
      const rsi = feed.value({ now, m5: { history: rsiHistory(done, MS.M5), running: null } }), { adx } = new TrendFeed({ structures: S }).value({ now, m5: { history: done, running: null } });
      out.push({ t: b.t + MS.M5, bar: b, rsi, row: feed.last?.judged?.rows.at(-1), trend: adx.rows.at(-1) });
    }
    return out;
  }
  return { modelAt, closes, shownAt };
}
