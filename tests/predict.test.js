import test from 'node:test';
import assert from 'node:assert/strict';
import { PREDICT, TIMEFRAMES } from '../src/config.js';
import { normCdf, logit, sigmoid, solve, rmsLogReturn } from '../src/predict/math.js';
import { computeFeatures, trainingView, buildDataset, zScore, historyNeeded, outcome } from '../src/predict/features.js';
import { RollingTape } from '../src/predict/tape.js';
import { fitLogistic, baseParams, predict, validParams } from '../src/predict/model.js';
import { walkForward, evaluate, scores, reliability, simulate, simulateMarket, breakEven, maxLosingStreak } from '../src/predict/evaluate.js';
import { decide, SignalTracker } from '../src/predict/decision.js';
import { SignalAlert } from '../src/predict/alert.js';
import { M5Predictor } from '../src/predict/predictor.js';
import { MemoryBackend } from '../src/store/db.js';
import { liveZ } from '../src/engine/probability.js';

/*
 * The 5-minute prediction: maths, the one feature definition shared by training and live,
 * the walk-forward fit, the decision rules and the sound rules. Market data here are
 * SYNTHETIC (seeded random walks): they test that the machinery is right (no look-ahead,
 * calibrated base, a planted signal is found, no signal is invented), NOT that it makes money.
 */
const T0 = Date.UTC(2026, 10, 1); // a 5-minute boundary

function rng(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  return { r, g };
}

/** 1m bars: random walk, sigma 8 bps/min; `planted` = how much this minute's taker imbalance moves the next minute (in sigmas). */
function minuteBars(n, { seed = 1, planted = 0, start = T0 - 200 * 60_000 } = {}) {
  const { g } = rng(seed);
  const out = [];
  let p = 90_000, prev = 0;
  for (let i = 0; i < n; i++) {
    const r = 0.0008 * (g() + planted * prev);
    const o = p, c = p * Math.exp(r);
    const v = 10 * Math.exp(0.5 * g());
    const imb = Math.max(-1, Math.min(1, 0.4 * g()));
    out.push({ t: start + i * 60_000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv: (v * (1 + imb)) / 2, n: 10 });
    prev = imb; p = c;
  }
  return out;
}

/** 1s bars whose 1m aggregates are exactly `minutes` (piecewise-linear path inside each minute). */
function secondsOf(minutes) {
  const out = [];
  for (const m of minutes) {
    for (let k = 0; k < 60; k++) {
      const o = m.o + ((m.c - m.o) * k) / 60, c = m.o + ((m.c - m.o) * (k + 1)) / 60;
      out.push({ t: m.t + k * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: m.v / 60, bv: m.bv / 60 });
    }
  }
  return out;
}

test('maths: normal CDF, logit/sigmoid, linear solve', () => {
  assert.ok(Math.abs(normCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normCdf(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(normCdf(-1) - 0.158655) < 1e-5);
  assert.equal(normCdf(Infinity), 1);
  assert.ok(Math.abs(sigmoid(logit(0.73)) - 0.73) < 1e-12);
  assert.deepEqual(solve([[2, 1], [1, 3]], [3, 5]).map((x) => +x.toFixed(9)), [0.8, 1.4]);
  assert.equal(solve([[1, 2], [2, 4]], [1, 2]), null);
  assert.equal(rmsLogReturn([]), null);
});

test('config: break-even from payout; product rules and decision numbers are in PREDICT', () => {
  assert.equal(breakEven(1), 0.5);
  assert.ok(Math.abs(breakEven(0.8) - 0.5556) < 1e-4); // the example in the brief
  assert.equal(PREDICT.timeframe, 'M5');
  assert.equal(PREDICT.candleSec, TIMEFRAMES.M5.sec);
  assert.ok(PREDICT.entry.fromSec < PREDICT.entry.toSec && PREDICT.entry.toSec <= PREDICT.candleSec);
  assert.ok(PREDICT.soundEdge >= PREDICT.minEdge);
  assert.ok(PREDICT.fitPointsSec.every((s) => s % 60 === 0 && s < PREDICT.candleSec));
  assert.equal(PREDICT.features[0], 'base');
});

test('product rule (Binance Rules): greater = Up, lower = Down, exactly equal = 50-50', () => {
  assert.equal(PREDICT.tie, 'half');
  assert.equal(outcome(44_140, 43_981.51), 1);
  assert.equal(outcome(43_916.18, 44_307.13), 0);
  assert.equal(outcome(44_000, 44_000), 0.5);
  assert.equal(outcome(44_000, 44_000, { ...PREDICT, tie: 'up' }), 1);
  // a training candle that closes exactly at its open is a half outcome
  const bars = minuteBars(400, { seed: 4 });
  const i = bars.findIndex((b, k) => k >= historyNeeded() && b.t % 300_000 === 0);
  bars[i + 4] = { ...bars[i + 4], c: bars[i].o };
  assert.ok(buildDataset(bars).filter((r) => r.t === bars[i].t).every((r) => r.y === 0.5));
});

test('z: distance from the strike in sigmas of the time left; shrinks with more time, floored at the end', () => {
  const a = zScore({ price: 90_090, strike: 90_000, sigma: 0.0008, elapsedSec: 60 });
  const b = zScore({ price: 90_090, strike: 90_000, sigma: 0.0008, elapsedSec: 240 });
  assert.ok(b > a && a > 0);
  const end = zScore({ price: 90_090, strike: 90_000, sigma: 0.0008, elapsedSec: 300 });
  assert.ok(Number.isFinite(end)); // floored by minRemainingSec and the basis noise
  assert.equal(zScore({ price: 90_000, strike: 90_000, sigma: 0.0008, elapsedSec: 0 }), 0);
  assert.equal(zScore({ price: 90_000, strike: 90_000, sigma: 0, elapsedSec: 0 }), null);
});

test('no look-ahead: a training row never reads a bar after its decision time', () => {
  const bars = minuteBars(400, { seed: 3 });
  const i = bars.findIndex((b, k) => k >= historyNeeded() && b.t % 300_000 === 0);
  for (let m = 0; m <= 4; m++) {
    const before = computeFeatures(trainingView(bars, i, m));
    const changed = bars.map((b, k) => (k >= i + m ? { ...b, c: b.c * 1.05, o: b.o * (k === i ? 1 : 1.05), v: 999, bv: 999 } : b));
    const after = computeFeatures(trainingView(changed, i, m));
    assert.deepEqual(after.x, before.x, `minute ${m}`);
  }
});

test('one definition: the live tape gives the same features as the training rows at a minute boundary', () => {
  const minutes = minuteBars(400, { seed: 5 });
  const i = minutes.findIndex((b, k) => k >= 200 && b.t % 300_000 === 0);
  const openTime = minutes[i].t;
  for (let m = 0; m <= 4; m++) {
    const tape = new RollingTape();
    tape.seedMinutes(minutes.slice(0, i), openTime);
    tape.addSeconds(secondsOf(minutes.slice(i - 61, i + m))); // the last hour by the second, as live
    const live = tape.features(openTime + m * 60_000, openTime, minutes[i].o);
    const train = computeFeatures(trainingView(minutes, i, m));
    assert.ok(live && train);
    live.x.forEach((x, k) => assert.ok(Math.abs(x - train.x[k]) < 1e-6, `m=${m} ${PREDICT.features[k]}: live ${x} vs train ${train.x[k]}`));
  }
});

test('tape: price at a time, flow over a window, pro-rated from minutes where seconds are missing', () => {
  const tape = new RollingTape();
  const minutes = minuteBars(5, { seed: 7, start: T0 });
  tape.seedMinutes(minutes.slice(0, 3), Infinity);
  tape.addSeconds(secondsOf([minutes[3]]));
  assert.equal(tape.priceAt(T0 + 3 * 60_000 + 1000), secondsOf([minutes[3]])[0].c);
  assert.equal(tape.priceAt(T0 + 2 * 60_000), minutes[1].c); // before the seconds: 1m close
  const f = tape.flow(T0 + 2 * 60_000 + 30_000, T0 + 4 * 60_000);
  assert.ok(Math.abs(f.v - (minutes[2].v / 2 + minutes[3].v)) < 1e-9);
  // duplicates and older seconds are handled
  assert.equal(tape.addSecond(secondsOf([minutes[3]])[59]), false);
  // live seconds roll into 1m bars
  tape.addSeconds(secondsOf([minutes[4]]));
  tape.addSecond({ t: T0 + 5 * 60_000, o: 1, h: 1, l: 1, c: 1, v: 0, bv: 0 });
  assert.ok(tape.minutes.some((m) => m.t === T0 + 4 * 60_000));
});

test('base model is calibrated on a random walk, and the fit does not invent an edge', () => {
  const bars = minuteBars(8 * 1440, { seed: 11 });
  const rep = evaluate(buildDataset(bars));
  assert.ok(rep.ok);
  assert.equal(rep.use, false, `gain ${rep.gain}`);
  assert.equal(rep.params.kind, 'base');
  // reliability of the base: every well-filled bin within 6 points of what happened
  for (const b of rep.reliability.base) if (b.n > 300) assert.ok(Math.abs(b.predicted - b.observed) < 0.06, JSON.stringify(b));
  // the penalised fit stays at the base on noise: no constant lean to one side
  assert.ok(Math.abs(rep.intercept) < 1e-9);
  // at the open (shares near 50¢) a random walk gives the base no trade at all
  assert.equal(rep.trading.base.byPoint[0].trades, 0);
});

test('a planted signal is found out of sample and used', () => {
  const bars = minuteBars(8 * 1440, { seed: 12, planted: 0.6 });
  const rep = evaluate(buildDataset(bars));
  assert.ok(rep.ok);
  assert.equal(rep.use, true);
  assert.ok(rep.gain > PREDICT.minLogLossGain, `gain ${rep.gain}`);
  assert.ok(rep.market.evPerTrade > 0, 'the planted information beats a fairly priced market');
  assert.ok(rep.coefficients.flow1 > 0.1, `flow1 ${rep.coefficients.flow1}`);
  assert.ok(rep.model.brier < rep.base.brier);
  assert.ok(rep.trading.model.byPoint[0].trades > 0 && rep.trading.model.byPoint[0].winRate > 0.5);
});

test('walk-forward: every test block is predicted by a model fitted only on earlier candles', () => {
  const rows = buildDataset(minuteBars(5 * 1440, { seed: 13 }));
  const wf = walkForward(rows);
  assert.equal(wf.fits.length, PREDICT.folds);
  // the first block is never tested; each fit ends where its test block starts
  assert.ok(wf.oos.every((r) => r.t >= wf.testFrom));
  for (const f of wf.fits) assert.ok(f.to > f.from);
  const firstTest = Math.min(...wf.oos.map((r) => r.t));
  assert.equal(firstTest, wf.fits[0].to);
  assert.equal(walkForward(rows.slice(0, 100)), null); // too few candles: no verdict
});

test('fit: no constant lean even when one side won more often in the training month', () => {
  // 60% Up with nothing that explains it: the constant must stay 0
  const rows = Array.from({ length: 1000 }, (_, i) => ({ t: i, x: [0, 0, 0, 0, 0, 0, 0, 0], y: i % 10 < 6 ? 1 : 0 }));
  assert.equal(fitLogistic(rows).b, 0);
  assert.ok(fitLogistic(rows, { P: { ...PREDICT, fitIntercept: true } }).b > 0.1);
});

test('fit: ridge pulls towards the base; params are validated', () => {
  const rows = [{ t: 1, x: [0, 0, 0, 0, 0, 0, 0, 0], y: 1 }, { t: 2, x: [0, 0, 0, 0, 0, 0, 0, 0], y: 0 }];
  const p = fitLogistic(rows);
  assert.ok(Math.abs(p.w[0] - 1) < 1e-6 && p.w.slice(1).every((w) => Math.abs(w) < 1e-6));
  assert.ok(validParams(baseParams()));
  assert.equal(validParams({ ...baseParams(), w: [1] }), false);
  assert.equal(validParams({ ...baseParams(), features: ['x'] }), false);
  assert.ok(Math.abs(predict([logit(0.7), 0, 0, 0, 0, 0, 0, 0], baseParams()).p - 0.7) < 1e-9);
});

test('metrics: scores, reliability, losing streak, fixed-payout and market simulations', () => {
  const oos = [
    { t: 1, m: 0, y: 1, p: 0.9, pBase: 0.5 }, { t: 2, m: 0, y: 0, p: 0.8, pBase: 0.5 },
    { t: 3, m: 0, y: 0, p: 0.2, pBase: 0.5 }, { t: 4, m: 0, y: 1, p: 0.52, pBase: 0.5 },
  ];
  const s = scores(oos);
  assert.ok(Math.abs(s.brier - (0.01 + 0.64 + 0.04 + 0.2304) / 4) < 1e-12);
  assert.equal(reliability(oos).filter((b) => b.n).length, 4);
  assert.equal(maxLosingStreak([{ win: true }, { win: false }, { win: false }, { win: true }, { win: false }]), 2);
  const sim = simulate(oos, 'p', { payout: 1, minEdge: 0.05 });
  assert.equal(sim.trades, 3); // 0.52 is below break-even + 5
  assert.equal(sim.winRate, 2 / 3);
  assert.ok(Math.abs(sim.evPerTrade - 1 / 3) < 1e-12);
  const mk = simulateMarket(oos, { minEdge: 0.05, payout: 1 });
  assert.equal(mk.trades, 3); // 0.52 vs a 51¢ price is no edge
  assert.ok(Math.abs(mk.avgPrice - 0.51) < 1e-12);
  assert.equal(simulateMarket(oos.map((r) => ({ ...r, pBase: r.p })), { minEdge: 0.05 }).trades, 0); // the base never trades
});

test('decision: STALE first, then warm-up, entry window, filters, edge; UP/DOWN with the most to pay', () => {
  const pred = (p, f = {}) => ({ p, features: { sigma: 0.0008, shock: 0.5, regime: 1, ...f } });
  const ctx = { live: true, elapsedSec: 100, payout: 1, entry: { fromSec: 5, toSec: 240 } };
  assert.equal(decide(pred(0.7), { ...ctx, live: false }).state, 'STALE');
  assert.equal(decide(null, ctx).reason, 'warmup');
  assert.equal(decide(pred(0.7), { ...ctx, elapsedSec: 2 }).reason, 'early');
  assert.equal(decide(pred(0.7), { ...ctx, elapsedSec: 241 }).reason, 'closed');
  assert.equal(decide(pred(0.7, { sigma: 0.0001 }), ctx).reason, 'quiet');
  assert.equal(decide(pred(0.7, { shock: 9 }), ctx).reason, 'spike');
  assert.equal(decide(pred(0.7, { regime: 3 }), ctx).reason, 'volatile');
  assert.equal(decide(pred(0.53), ctx).reason, 'edge');
  const up = decide(pred(0.62), ctx);
  assert.equal(up.state, 'UP');
  assert.ok(Math.abs(up.edge - 0.12) < 1e-12 && Math.abs(up.maxPrice - 0.57) < 1e-12);
  const down = decide(pred(0.3), ctx);
  assert.equal(down.state, 'DOWN');
  assert.ok(Math.abs(down.pSide - 0.7) < 1e-12);
  // a lower payout needs more: 62% is not enough at 50% payout (break-even 66.7%)
  assert.equal(decide(pred(0.62), { ...ctx, payout: 0.5 }).reason, 'edge');
});

test('decision, market pricing: the position alone is never an edge; extra information is', () => {
  const ctx = { live: true, elapsedSec: 100, payout: 1, entry: PREDICT.entry, pricing: 'market' };
  const pred = (p, pBase) => ({ p, pBase, features: { sigma: 0.0008, shock: 0.5, regime: 1 } });
  // the base model (p = Φ(z)): need = fair price + half spread > p → never a trade
  const base = decide(pred(0.7, 0.7), ctx);
  assert.equal(base.reason, 'edge');
  assert.ok(Math.abs(base.breakEven - (0.7 + PREDICT.marketSpread / 2)) < 1e-12);
  // the model sees 8 points more than the position: UP, need 71%
  const up = decide(pred(0.78, 0.7), ctx);
  assert.equal(up.state, 'UP');
  assert.ok(Math.abs(up.edge - (0.78 - 0.71)) < 1e-12);
  // the model is less bullish than the price: the side is DOWN even though p > 50%
  const down = decide(pred(0.55, 0.65), ctx);
  assert.equal(down.side, 'DOWN');
  assert.ok(Math.abs(down.pSide - 0.45) < 1e-12);
  assert.equal(down.breakEven, 0.5); // the payout's break-even is higher than the 36¢ fair price
  assert.equal(down.reason, 'edge');
  // fixed pricing: the position alone counts
  assert.equal(decide(pred(0.7, 0.7), { ...ctx, pricing: 'fixed' }).state, 'UP');
});

test('tracker: a signal must hold confirmSec, then stays through small dips, resets each candle', () => {
  const tr = new SignalTracker();
  const ctx = { live: true, elapsedSec: 100, payout: 1, entry: PREDICT.entry };
  const at = (p) => decide({ p, features: {} }, ctx);
  assert.equal(tr.update(at(0.6), 0, T0).reason, 'confirm');
  assert.equal(tr.update(at(0.6), 2000, T0).state, 'NO_TRADE');
  assert.equal(tr.update(at(0.6), PREDICT.confirmSec * 1000, T0).state, 'UP');
  assert.equal(tr.update(at(0.54), PREDICT.confirmSec * 1000 + 500, T0).state, 'UP'); // edge 4 ≥ 5 − 2: kept
  assert.equal(tr.update(at(0.52), PREDICT.confirmSec * 1000 + 900, T0).state, 'NO_TRADE'); // edge 2: dropped
  assert.equal(tr.update(at(0.6), 9000, T0).reason, 'confirm'); // must confirm again
  assert.equal(tr.update(decide({ p: 0.6, features: {} }, { ...ctx, live: false }), 9500, T0).state, 'STALE');
  assert.equal(tr.update(at(0.6), 10_000, T0 + 300_000).reason, 'confirm'); // new candle starts over
});

test('alert: once per candle, strong signals only, not too late, never for NO TRADE / stale', () => {
  const a = new SignalAlert();
  const d = (state, edge) => ({ state, edge });
  const ctx = { openTime: T0, elapsedSec: 60, live: true };
  assert.equal(a.update(d('UP', 0.06), ctx), null); // below soundEdge
  assert.equal(a.update(d('NO_TRADE', 0.2), ctx), null);
  assert.equal(a.update(d('UP', 0.1), { ...ctx, live: false }), null);
  assert.equal(a.update(d('UP', 0.1), { ...ctx, elapsedSec: PREDICT.entry.toSec - PREDICT.soundLeadSec + 1 }), null);
  assert.equal(a.update(d('UP', 0.1), ctx), 'UP');
  assert.equal(a.update(d('UP', 0.1), ctx), null);
  assert.equal(a.update(d('DOWN', 0.1), ctx), null); // one per candle
  assert.equal(a.update(d('DOWN', 0.1), { ...ctx, openTime: T0 + 300_000 }), 'DOWN');
});

test('audit fix: the H1 Close Estimate z never uses less than one block of time left', () => {
  const h1 = TIMEFRAMES.H1;
  const last = liveZ(100_100, 100_000, 0.001, 3590, h1);
  const oneBlock = liveZ(100_100, 100_000, 0.001, 3300, h1);
  assert.ok(Math.abs(last - oneBlock) < 1e-12, 'same scale as the samples it is compared with');
});

// ---------- the predictor with a fake engine, REST and storage ----------
function setup({ history = minuteBars(5 * 1440, { seed: 21, start: T0 - 5 * 86_400_000 }) } = {}) {
  const openTime = T0;
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  const requests = [];
  const rest = {
    klines: async (interval, { startTime, endTime, limit }) => {
      requests.push(interval);
      const src = interval === '1m' ? history : secondsOf(history.filter((b) => b.t >= openTime - 180_000 && b.t < openTime));
      return src.filter((b) => (startTime == null || b.t >= startTime) && (endTime == null || b.t <= endTime)).slice(-limit);
    },
    klineRange: async (interval, step, from, to) => { requests.push(`range:${interval}`); return history.filter((b) => b.t >= from && b.t < to); },
  };
  const session = { openTime, open: history.find((b) => b.t === openTime)?.o ?? history[history.length - 1].c, current: null };
  const engine = { session, synced: true, syncing: false, price: session.open, feed: { status: { connection: 'live', lastTradeAt: Date.now() } } };
  let now = openTime + 90_000;
  const P = { ...PREDICT, fitDays: 4 };
  const pr = new M5Predictor({ engine, rest, db: Promise.resolve(new MemoryBackend()), storage, now: () => now, P });
  return { pr, engine, session, storage, store, requests, history, setNow: (t) => { now = t; }, openTime };
}

test('predictor: seeds the tape at sync, reads a probability, base model until fitted', async () => {
  const { pr, history, openTime } = setup({ history: minuteBars(400, { seed: 22, start: T0 - 250 * 60_000 }) });
  assert.equal(pr.read(openTime + 90_000).pred, null); // nothing in the tape yet
  await pr.onSync({ openTime, seconds: secondsOf(history.filter((b) => b.t >= openTime && b.t < openTime + 90_000)) });
  const r = pr.read(openTime + 90_000);
  assert.equal(r.model, 'base');
  assert.ok(r.pred && r.pred.p > 0 && r.pred.p < 1);
  assert.equal(r.elapsedSec, 90);
  assert.equal(r.remainingSec, 210);
  assert.ok(['UP', 'DOWN', 'NO_TRADE'].includes(r.display.state));
  // the stale feed hides everything
  pr.engine.feed.status.lastTradeAt = Date.now() - 60_000;
  assert.equal(pr.read(openTime + 91_000).display.state, 'STALE');
});

test('predictor: payout and entry window are saved and validated', () => {
  const { pr, store } = setup({ history: minuteBars(10) });
  assert.equal(pr.setPayout(0.85), true);
  assert.equal(pr.setPayout(-1), false);
  assert.equal(pr.setEntry(10, 200), true);
  assert.equal(pr.setEntry(200, 100), false);
  assert.equal(JSON.parse(store.get(PREDICT.payoutKey)), 0.85);
  assert.deepEqual(JSON.parse(store.get(PREDICT.entryKey)), { fromSec: 10, toSec: 200 });
  assert.equal(pr.settings.pricing, 'market');
  assert.equal(pr.setPricing('fixed'), true);
  assert.equal(pr.setPricing('other'), false);
  assert.equal(JSON.parse(store.get(PREDICT.pricingKey)), 'fixed');
});

test('predictor: downloads 1m bars once, fits on this thread without a worker, caches model and bars', async () => {
  const { pr, requests } = setup();
  await pr.loadModel();
  assert.ok(pr.report?.ok, pr.model.error);
  assert.ok(['base', 'fitted'].includes(pr.model.state));
  assert.equal(requests.filter((x) => x === 'range:1m').length, 1);
  const db = await pr.db;
  assert.ok((await db.getKV(PREDICT.barsKey)).rows.length > 1000);
  assert.ok(validParams((await db.getKV(PREDICT.modelKey)).params));
  // fresh cache: no second download
  await pr.loadModel();
  assert.equal(requests.filter((x) => x === 'range:1m').length, 1);
});

test('predictor: the forward-test journal records the first signal of a candle and settles it at the close', () => {
  const { pr, openTime, session } = setup({ history: minuteBars(10) });
  // drive the private tracker through read(): fake a model that is very sure of UP
  pr.setPricing('fixed'); // the fake features make p equal to the fair price
  pr.tape.addSeconds([{ t: openTime + 299_000, o: 1, h: 1, l: 1, c: session.open + 50, v: 1, bv: 1 }]);
  pr.tape.features = () => ({ x: [logit(0.9), 0, 0, 0, 0, 0, 0, 0], z: 1, values: {}, sigma: 0.0008, shock: 0, regime: 1 });
  pr.read(openTime + 60_000);
  pr.read(openTime + 60_000 + PREDICT.confirmSec * 1000);
  assert.equal(pr.pending?.side, 'UP');
  // next candle: the close (last second of the candle) is above the strike = a win
  pr.engine.session = { ...session, openTime: openTime + 300_000, open: session.open + 50 };
  pr.tape.addSeconds([{ t: openTime + 300_000, o: 1, h: 1, l: 1, c: session.open + 50, v: 1, bv: 1 }]);
  pr.read(openTime + 301_000);
  const j = pr.journalStats();
  assert.equal(j.n, 1);
  assert.equal(j.wins, 1);
  assert.equal(j.evPerTrade, 1);
  pr.clearJournal();
  assert.equal(pr.journalStats().n, 0);
});
