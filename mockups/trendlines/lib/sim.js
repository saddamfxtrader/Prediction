/*
 * The floating window's whole picture model at a real moment, built from REAL candles with the app's
 * own engines, the way src/main.js pipModel() builds it live (only the data source differs: the
 * candles come from mockups/trendlines/data/candles.json instead of the exchange):
 *  - M5: the newest 999 finished candles (the context download), the running candle made of the M1
 *    candles of its minutes so far (real prices, minute by minute), the ranges and the E structure
 *    (src/session/context.js buildContext), the volatility, the RSI history.
 *  - M1 and M15: their newest 999 finished candles (src/data/structureFeed.js): the E / I line, the
 *    RSI, the volume engine and the key level (src/analyzers/levels.js, held once per M5 close as
 *    src/data/levelFeed.js does).
 *  - The trend of M1, M5 and M15 from the same finished candles (src/data/trendFeed.js); adxAt: M5's lines on the chart.
 * The running M1 candle of the RSI engine needs the kept seconds, which a mockup does not have: it is
 * left out, as the app does while its seconds have a hole (src/data/rsiFeed.js). Everything else is
 * the app's own value at that moment.
 *
 * frame(T, m): T the running M5 candle's open time, m the minutes gone in it (1 … 5).
 * Returns { model (drawPip's), running, finished (the 999 finished M5 candles) }.
 */
import { buildContext } from '../../../src/session/context.js';
import { shownStructure, structureOf } from '../../../src/analyzers/structure.js';
import { volatilityHistory, volatilityNow, elapsedShare } from '../../../src/analyzers/volatility.js';
import { rsiHistory, rsiReading, rsiModel } from '../../../src/analyzers/rsi.js';
import { FlowBaselines, flowHistory, flowModel, flowPace } from '../../../src/analyzers/volume.js';
import { trendHistory, trendAhead } from '../../../src/analyzers/trend.js';
import { trendConfirm } from '../../../src/analyzers/trendSure.js';
import { boardsOf, holdLevel, readLevel } from '../../../src/analyzers/levels.js';
import { structureBias, joinBars } from '../../../src/data/rsiFeed.js';
import { chartOf, smcOf, trendOf, statusOf, volOf } from '../../../src/ui/pipDraw.js';

const M1 = 60_000, M5 = 300_000, M15 = 900_000, KEPT = 999;
const bar = ([t, o, h, l, c, v, n, bv]) => ({ t, o, h, l, c, v, n, bv });

/** The index of the first candle whose open time is ≥ t (candles oldest first). */
function firstAt(list, t) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t < t) lo = m + 1; else hi = m; }
  return lo;
}

export function makeSim(data) {
  const C = { M1: data.M1.map(bar), M5: data.M5.map(bar), M15: data.M15.map(bar) };
  /** The newest `keep` candles of tf that finished by `now`. */
  const finished = (tf, now, keep = KEPT) => {
    const ms = { M1, M5, M15 }[tf], list = C[tf], e = firstAt(list, now - ms + 1);
    return list.slice(Math.max(0, e - keep), e);
  };
  const perCandle = new Map();
  /** What is computed once per M5 candle (its open time T). */
  function candle(T) {
    if (perCandle.has(T)) return perCandle.get(T);
    const done = finished('M5', T);
    const context = buildContext({ openTime: T, candles: done });
    const last = context.last ? { ...context.last, ms: M5 } : null;
    const smc = { internal: shownStructure(context.internal, last), external: shownStructure(context.external, last) };
    const ranges = context.range?.ranges ?? [];
    const m1 = finished('M1', T), m15 = finished('M15', T);
    const held = holdLevel(boardsOf({ m1, m15, ranges }));
    const x = { done, recent: done.slice(-60).map(({ t, o, h, l, c }) => ({ t, o, h, l, c })), smc, ranges, vol: volatilityHistory(done),
      rsi: rsiHistory(done, M5), trend5: trendConfirm(trendHistory(done, 'M5'), trendConfirm(trendHistory(m15, 'M15'))), held };
    if (perCandle.size > 400) perCandle.clear();
    perCandle.set(T, x);
    return x;
  }

  function frame(T, m = 3, { live = true } = {}) {
    const x = candle(T), now = T + m * M1;
    const mins = C.M1.slice(firstAt(C.M1, T), firstAt(C.M1, now));
    const r = joinBars(mins, T);
    const running = r ? { t: T, o: r.o, h: r.h, l: r.l, c: r.c } : null;
    const price = running?.c ?? null;
    const left = Math.round((T + M5 - now) / 1000);
    const m1 = finished('M1', now), m15 = finished('M15', now);
    // RSI (src/data/rsiFeed.js): M5 with its running candle, M1 from its finished candles, M15 with its running candle made of M5 ones
    const rM5 = running ? rsiReading(x.rsi, [running]) : rsiReading(x.rsi);
    const rM1 = rsiReading(rsiHistory(m1, M1));
    const h15 = rsiHistory(m15, M15), open15 = Math.floor(now / M15) * M15;
    const doneQ = x.recent.filter((b) => b.t >= open15 && b.t < T);
    const live15 = running && doneQ.length === (T - open15) / M5 ? [joinBars([...doneQ, running], open15)] : [];
    const rsi = rsiModel({ M1: rM1, M5: rM5, M15: rsiReading(h15, live15) }, { bias: structureBias(x.smc.external) });
    // volume (src/data/volumeFeed.js): the history from M1 and M15, the running candle's pace from its minutes
    const H = flowHistory({ m1, m15, baselines: new FlowBaselines() });
    const vNow = mins.reduce((a, b) => a + (b.v > 0 ? b.v : 0), 0);
    const pace = H ? flowPace(vNow, H.expected(T, M5), (now - T) / M5) : null;
    const flow = flowModel(H, { pace, fresh: { M1: true, M15: true } });
    const newest = (h) => h?.rows.at(-1) ?? null;
    const trend = trendOf({ M1: newest(trendConfirm(trendHistory(m1, 'M1'), x.trend5)), M5: newest(x.trend5), M15: newest(trendConfirm(trendHistory(m15, 'M15'))) });
    const status = statusOf({ connection: 'live', session: true, synced: true, stale: !live });
    const model = {
      live, status,
      chart: chartOf(x.recent, running, 'M5', x.ranges, left, x.smc.external),
      smc: smcOf({ M1: structureOf(m1, M1), M5: x.smc, M15: structureOf(m15, M15) }),
      trend,
      vol: live && running ? volOf(volatilityNow(x.vol, running, elapsedShare(left * 1000, M5))) : null,
      rsi, flow,
      level: x.held ? readLevel(x.held.level, x.held.board, price, running) : null,
    };
    return { model, running, finished: x.done };
  }

  /** M5's trend candle by candle for the lines on the chart (the model's `adx`), as src/data/trendFeed.js gives it. */
  const adxAt = (T, running) => { const h = candle(T).trend5, a = trendAhead(h, running); return h && { t: h.t, rows: h.rows, ahead: a ? [a] : [] }; };

  return { C, frame, finished, candle, adxAt };
}
