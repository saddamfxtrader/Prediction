import test from 'node:test';
import assert from 'node:assert/strict';
import { m5Report, m5Markdown, signalSummary, wilson, M5_MS } from '../tools/m5.js';
import * as m5Tool from '../tools/m5.js';
import { measureM5, signalInput } from '../tools/measure-m5.mjs';
import { sigmaOf, evaluateSignal, SignalState, featuresOf, targetOf } from '../src/engine/m5Signal.js';
import { SIGNAL } from '../src/config.js';

test('M5 report and page: the signal\'s numbers for the whole period and the forward test; no money, no undefined / NaN / null', () => {
  const list = [];
  for (let c = 0; c < 600; c += 7) {
    const t = c * M5_MS + 240_000;
    list.push({ t, m5: c * M5_MS, target: (c + 1) * M5_MS, off: 240, side: c % 2 ? 1 : -1, prob: 0.55, tier: c % 3 ? 'quota' : 'strong', forced: false, run: c % 2 ? -5 : 5, y: c % 5 ? 1 : 0 });
  }
  const meta = { days: 2, candles: 600, ties: 0, period: { from: new Date(0).toISOString(), to: new Date(600 * M5_MS).toISOString() } };
  const split = 400 * M5_MS;
  const hoursByHour = Array(24).fill(50 / 24);
  const signal = { list, hoursByHour, forwardHoursByHour: hoursByHour.map((h) => h / 3), days: [0] };
  const r = m5Report(meta, { forwardFrom: split, signal, reps: 200 });
  assert.equal(r.kind, 'm5');
  assert.equal(r.m5Signal.whole.n, list.length);
  assert.equal(r.m5Signal.forward.n, list.filter((x) => x.t >= split).length);
  assert.equal(r.forward.from, new Date(split).toISOString());
  const md = m5Markdown(r);
  for (const h of ['# M5 সিগনাল স্কোরবোর্ড', '## ১. M5 সিগনাল', '## ২. ফরওয়ার্ড টেস্ট: 1970-01-02', '### M5 সিগনাল: শুধু নতুন ক্যান্ডেলে']) assert.ok(md.includes(h), h);
  assert.match(md, /শক্তিশালী \(strong\) সিগনাল/);
  assert.match(md, /চলমান ক্যান্ডেলের উল্টো রং/);
  assert.match(md, /প্রকল্পের নিয়মে Down/);
  assert.match(md, /জেতার হার − ৫০%/);
  assert.doesNotMatch(md, /undefined|NaN|null|Infinity/);
  // the user's rule: no money, fee, spread or price in cents anywhere in the report or the page
  assert.doesNotMatch(`${md}\n${JSON.stringify(r)}`, /¢|\bcents?\b|spread|স্প্রেড|USDT|One-Tap|fair price|ন্যায্য দাম|লাভ|\bpnl\b|payout|\bev\b|\bpaid\b/i);
  for (const gone of ['SPREAD', 'dollarTable', 'edgeOf', 'withFair', 'signalTable', 'tradesOf', 'calibration', 'niceDollars', 'phi']) assert.equal(m5Tool[gone], undefined, gone);
  assert.match(m5Markdown(m5Report(meta, { forwardFrom: split, signal: { list: [], hoursByHour, days: [0] } })), /কোনো সিগনাল আসেনি/);
  const later = m5Markdown(m5Report(meta, { forwardFrom: 700 * M5_MS, signal: { list: [], hoursByHour, days: [0] } }));
  assert.match(later, /শুরু হবে 1970-01-03 থেকে/);
  const off = m5Markdown(m5Report(meta, { forwardFrom: null, signal }));
  assert.match(off, /বন্ধ ছিল/);
  assert.doesNotMatch(off, /undefined|NaN|null|Infinity/);
});

test('sigma of 1-minute closes (the same function as the app\'s M5 signal)', () => {
  assert.equal(sigmaOf([{ c: 1 }, { c: 2 }]), null); // too few
  const bars = Array.from({ length: 61 }, (_, i) => ({ c: 100 * Math.exp((i % 2 ? 1 : -1) * 0.001) }));
  assert.ok(Math.abs(sigmaOf(bars) - 0.002) < 1e-9);
});

test('the M5 signal\'s own numbers: per hour and per clock hour, win rate with its range, strong and quota, Up and Down apart, ties as Down, edge = win rate − 50%', () => {
  const day = 86_400_000, H = 3_600_000;
  // a signal sounds in one candle (m5) about the next (target)
  const s = (t, side, y, extra = {}) => {
    const m5 = Math.floor(t / M5_MS) * M5_MS;
    return { t, m5, target: m5 + M5_MS, off: 240, side, prob: 0.6, tier: 'strong', forced: false, run: -side * 10, y, ...extra };
  };
  const list = [
    s(H + 240_000, 1, 1), s(H + 540_000, 1, 0, { tier: 'quota' }), s(2 * H + 240_000, -1, 0), s(2 * H + 540_000, -1, null, { tier: 'quota', forced: true }), // a tie: the Down signal wins it
    s(day + H + 240_000, 1, null), // a tie: the Up signal loses it
  ];
  const hoursByHour = Array(24).fill(2); // two whole days
  const x = signalSummary(list, { hoursByHour, days: [0, day], reps: 200 });
  assert.equal(x.n, 5);
  assert.equal(x.hours, 48);
  assert.ok(Math.abs(x.perHour - 5 / 48) < 1e-12);
  assert.equal(x.byHourUtc[1], 1.5); // three signals sounded in hour 01 over two days
  assert.equal(x.byHourUtc[5], 0);
  assert.equal(x.daysWithout, 0);
  assert.deepEqual([x.perDay.min, x.perDay.max, x.perDay.days], [1, 4, 2]);
  // the clock hours of the next candles: none reached 3 here
  assert.deepEqual([x.clockHours, x.hoursUnderMin, x.mostInHour], [48, 1, 2]);
  assert.equal(x.ties, 2);
  assert.equal(x.win, 3 / 5);
  const [lo, hi] = wilson(3, 5);
  assert.deepEqual([x.lo, x.hi], [lo, hi]);
  assert.deepEqual([x.up.n, x.up.win, x.down.n, x.down.win], [3, 1 / 3, 2, 1]);
  assert.deepEqual([x.strong.n, x.strong.win, x.quota.n, x.quota.win, x.forced.n, x.forced.win], [3, 2 / 3, 2, 1 / 2, 1, 1]);
  // the edge: the win rate above a coin flip (the next candle has not opened)
  assert.equal(x.edge.n, 5);
  assert.ok(Math.abs(x.edge.edge - (0.6 - 0.5)) < 1e-12);
  assert.ok(x.edge.lo <= x.edge.edge && x.edge.edge <= x.edge.hi);
  // the simple rule at the same moments: against the running candle (these signals all are)
  assert.equal(x.simple.agree, 1);
  assert.equal(x.simple.win, x.win);
  assert.deepEqual([x.meanLeadSec, x.minLeadSec, x.maxLeadSec], [60, 60, 60]);
  assert.equal(x.ruleVersion, SIGNAL.ruleVersion);
  assert.deepEqual(wilson(0, 0), [null, null]);
  const none = signalSummary([], {});
  assert.equal(none.n, 0);
  assert.equal(none.win, null);
});

test('measure-m5: replays the three dashboards and the M5 signal as the page runs it', { timeout: 300_000 }, async () => {
  const S = 1000;
  const now = Date.UTC(2026, 0, 10, 0, 7, 30);
  const p = (sec) => 100_000 + 300 * Math.sin(sec / 700) + 120 * Math.sin(sec / 130) + 20 * Math.sin(sec * 1.7) + 9 * Math.sin(sec * 0.31);
  const asked = [];
  const source = {
    serverTime: async () => now,
    klineRange: async (interval, step, from, to) => {
      asked.push(interval);
      const out = [];
      for (let t = Math.ceil(from / step) * step; t < Math.min(to, now); t += step) {
        const a = t / S, b = (t + step) / S - 1;
        const o = p(a), c = p(b);
        const v = 0.1 * (step / S);
        out.push({ t, o, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, c, v, bv: v * (0.5 + 0.15 * Math.sign(p(b) - p(b - 1))), n: 3 });
      }
      return out;
    },
  };
  const { report, moments, signals } = await measureM5({ source, days: 1, keepRows: true, forwardFrom: null, reps: 200 });
  const end = Date.UTC(2026, 0, 10, 0, 5);
  const first = Date.UTC(2026, 0, 9, 0, 0); // the UTC day before end − 1 day
  assert.equal(report.kind, 'm5');
  assert.equal(report.period.from, new Date(first).toISOString());
  assert.equal(report.period.to, new Date(end).toISOString());
  assert.equal(report.candles, (end - first) / M5_MS);
  assert.equal(report.forward, null);
  // the warm-up from 1-minute and longer klines, 1s bars only for the replay and the 2 days before
  for (const k of ['1m', '3m', '5m', '15m', '1h', '4h', '8h', '1s']) assert.ok(asked.includes(k), k);
  // a moment every 5 s, at 5 … 295 s into its 5-minute candle
  assert.ok(moments > 0.95 * ((end - first) / 5000) * (59 / 60));
  assert.equal(report.moments, moments);
  // the M5 signal: at most once per next candle, only inside its window, on its grid, Up or Down,
  // at least 3 and at most 5 for the next candles of each whole clock hour replayed
  const per = new Map(), hours = new Map();
  for (const x of signals) {
    per.set(x.target, (per.get(x.target) ?? 0) + 1);
    hours.set(Math.floor(x.target / 3_600_000), (hours.get(Math.floor(x.target / 3_600_000)) ?? 0) + 1);
  }
  assert.ok(signals.length > 0);
  assert.ok([...per.values()].every((k) => k === 1));
  assert.ok(signals.every((x) => x.target === targetOf(x.m5) && x.off >= SIGNAL.window.fromSec && x.off <= SIGNAL.window.toSec && x.off % SIGNAL.gridSec === 0 && (x.side === 1 || x.side === -1)));
  assert.ok(signals.every((x) => x.y === 0 || x.y === 1 || x.y === null), 'scored on the next candle');
  // (the replay's first hour misses its first decision: the app counts it as opened mid-hour, less is needed)
  const whole = [...hours.entries()].filter(([h]) => h * 3_600_000 > first && (h + 1) * 3_600_000 <= end - M5_MS);
  assert.ok(whole.length > 0 && whole.every(([, k]) => k >= SIGNAL.quota.minPerHour && k <= SIGNAL.quota.maxPerHour), JSON.stringify(whole));
  assert.equal(report.m5Signal.whole.n, signals.length);
  // every signal leaves the next candle's 30 s or more (the page's lead condition; the replay looks on time)
  assert.ok(signals.every((x) => (x.target - x.t) / 1000 >= SIGNAL.minLeadSec && (x.target - x.t) / 1000 <= 300 - SIGNAL.window.fromSec));
  assert.doesNotMatch(m5Markdown(report), /undefined|NaN|null|Infinity/);
});

test('the M5 signal in the replay: the inputs the page hands the rule, the first firing for each next candle', () => {
  // the replay's sample: what signalInput reads of it
  const ids = ['vwap', 'structure', 'flow', 'volume', 'price', 'levels', 'pressure', 'wick', 'momentum'];
  const m5 = { ready: true, net: 40, rows: ids.map((id) => ({ id, bull: 100 })), bull: { close: 0.5 }, pointer: { net: 30 } };
  const T = Date.UTC(2026, 0, 9, 10, 35);
  const snap = { high: 100_150, low: 99_980, volume: { total: 6, buy: 4 }, levels: [{ price: 100_300 }], structure: { internal: { trend: 1, bos: 1, choch: 0 }, external: null } };
  const at = { tau: T + 240_000, m5: T, off: 240, price: 100_100, frames: {
    M5: { session: { context: { atr: 100, prevHigh: 100_050, prevLow: 99_950 } }, snap, model: m5 },
    M15: { session: { open: 100_020 }, model: m5 }, M1: { session: { open: 100_090 }, model: m5 },
  } };
  const candles = [{ t: Date.UTC(2026, 0, 9, 10), o: 99_950, h: 100_000, l: 99_900, c: 99_980, v: 9, bv: 4 }, { t: T - M5_MS, o: 100_000, h: 100_100, l: 99_900, c: 100_050, v: 10, bv: 6 }];
  const x = signalInput(at, 100_000, 0.0005, candles, { count: 1, slot: 8, first: 0 });
  assert.deepEqual([x.off, x.price, x.open, x.high, x.low, x.volume, x.buyVolume, x.m15Open, x.h1Open], [240, 100_100, 100_000, 100_150, 99_980, 6, 4, 100_020, 99_950]);
  assert.deepEqual([x.atr, x.prevHigh, x.prevLow, x.levels.length, x.structure.internal.trend, x.structure.external], [100, 100_050, 99_950, 1, 1, null]);
  assert.deepEqual(x.quota, { count: 1, slot: 8, first: 0 });
  assert.equal(signalInput({ ...at, m5: Date.UTC(2026, 0, 9, 10) }, 100_000, 0.0005, candles).h1Open, 100_000, 'the first candle of the hour: its own open');
  const f = featuresOf(x);
  assert.ok(f.pr > 0 && f.imb > 0 && f.r1 > 0 && f.iTrend === 1 && f.m15pos > 0, JSON.stringify(f));
  // SignalState keeps the first firing for each next candle, as the page does
  const st = new SignalState();
  const rule = { ...SIGNAL, strong: 0.6, model: [{ toSec: 300, intercept: 0, weights: { pr: -1.5 } }] };
  const look = (off) => evaluateSignal({ ...x, off, quota: undefined }, rule);
  const first = st.step(targetOf(T), look(SIGNAL.window.fromSec));
  assert.ok(first?.fire, 'fires');
  assert.equal(st.step(targetOf(T), look(SIGNAL.window.fromSec + SIGNAL.gridSec)), null, 'once per next candle');
  assert.equal(st.step(targetOf(T + M5_MS), look(SIGNAL.window.fromSec - SIGNAL.gridSec)), null, 'not before the window');
  assert.ok(st.step(targetOf(T + M5_MS), look(SIGNAL.window.fromSec))?.fire, 'the candle after again');
});
