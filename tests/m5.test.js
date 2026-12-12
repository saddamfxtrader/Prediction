import test from 'node:test';
import assert from 'node:assert/strict';
import { m5Report, m5Markdown, signalSummary, wilson, M5_MS } from '../tools/m5.js';
import * as m5Tool from '../tools/m5.js';
import { measureM5, signalAt, closestSummary } from '../tools/measure-m5.mjs';
import { REPLAY_SKIPPED, replayView } from '../tools/replay.js';
import { sigmaOf, targetOf, LAYERS } from '../src/engine/m5Signal.js';
import * as m5Signal from '../src/engine/m5Signal.js';
import { componentsOf, componentIds, CODE } from '../src/engine/agreement.js';
import { SIGNAL } from '../src/config.js';

test('M5 report and page: the signal\'s numbers for the whole period and the forward test; no money, no undefined / NaN / null', () => {
  const list = [];
  for (let c = 0; c < 600; c += 7) {
    const t = c * M5_MS + 240_000;
    list.push({ t, m5: c * M5_MS, target: (c + 1) * M5_MS, off: 240, side: c % 2 ? 1 : -1, strength: 60 + (c % 40), run: c % 2 ? 5 : -5, y: c % 5 ? 1 : 0 });
  }
  const meta = { days: 2, candles: 600, ties: 0, period: { from: new Date(0).toISOString(), to: new Date(600 * M5_MS).toISOString() }, closest: { candles: 600, layers: 8, max: 8, p90: 7, median: 5, all: 3 } };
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
  assert.match(md, /গড় শক্তি/);
  assert.match(md, /চলমান ক্যান্ডেলের রংই/);
  assert.match(md, /নিয়ম ৪: Trend Following, স্তরে স্তরে/);
  assert.match(md, /কতটা কাছে এসেছিল.*8টি স্তরের কতটি পূরণ: সবচেয়ে বেশি 8, ১০% ক্যান্ডেলে 7 বা বেশি, মাঝামাঝি 5; সব স্তর পূরণ 3টি ক্যান্ডেলে/);
  assert.doesNotMatch(md, /strong|quota|forced|শক্তিশালী|উল্টো রং/);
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

test('the M5 signal\'s own numbers: per hour and per clock hour (hours without one), win rate with its range, the mean strength, Up and Down apart, ties as Down, edge = win rate − 50%', () => {
  const day = 86_400_000, H = 3_600_000;
  // a signal sounds in one candle (m5) about the next (target)
  const s = (t, side, y, extra = {}) => {
    const m5 = Math.floor(t / M5_MS) * M5_MS;
    return { t, m5, target: m5 + M5_MS, off: 240, side, strength: 100, run: side * 10, y, ...extra };
  };
  const list = [
    s(H + 240_000, 1, 1), s(H + 540_000, 1, 0, { strength: 80 }), s(2 * H + 240_000, -1, 0, { strength: 90 }), s(2 * H + 540_000, -1, null, { strength: 70 }), // a tie: the Down signal wins it
    s(day + H + 240_000, 1, null, { strength: null }), // a tie: the Up signal loses it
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
  // the clock hours of the next candles: 45 of the 48 had none (no minimum: that is right)
  assert.deepEqual([x.clockHours, x.hoursWithout, x.mostInHour], [48, 45 / 48, 2]);
  assert.equal(x.ties, 2);
  assert.equal(x.win, 3 / 5);
  const [lo, hi] = wilson(3, 5);
  assert.deepEqual([x.lo, x.hi], [lo, hi]);
  assert.deepEqual([x.up.n, x.up.win, x.down.n, x.down.win], [3, 1 / 3, 2, 1]);
  assert.equal(x.meanStrength, (100 + 80 + 90 + 70) / 4, 'a signal without a strength is left out of the mean');
  for (const gone of ['strong', 'quota', 'forced', 'hoursUnderMin']) assert.equal(x[gone], undefined, gone);
  // the edge: the win rate above a coin flip (the next candle has not opened)
  assert.equal(x.edge.n, 5);
  assert.ok(Math.abs(x.edge.edge - (0.6 - 0.5)) < 1e-12);
  assert.ok(x.edge.lo <= x.edge.edge && x.edge.edge <= x.edge.hi);
  // the simple rule of the same kind at the same moments: the running candle's colour (these signals all are)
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
  // the page looks every second; the test replays every 5th (quicker), the rule unchanged
  const { report, moments, signals } = await measureM5({ source, days: 1, keepRows: true, forwardFrom: null, reps: 200, everySec: 5 });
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
  // the M5 signal (if any: every layer must pass, and an hour without one is right): at most
  // once per next candle, only inside its window, on its grid, Up or Down, at most SIGNAL.maxPerHour an hour
  const per = new Map(), hours = new Map();
  for (const x of signals) {
    per.set(x.target, (per.get(x.target) ?? 0) + 1);
    hours.set(Math.floor(x.target / 3_600_000), (hours.get(Math.floor(x.target / 3_600_000)) ?? 0) + 1);
  }
  assert.ok([...per.values()].every((k) => k === 1));
  assert.ok(signals.every((x) => x.target === targetOf(x.m5) && x.off >= SIGNAL.window.fromSec && x.off <= SIGNAL.window.toSec && x.off % SIGNAL.gridSec === 0 && (x.side === 1 || x.side === -1)));
  assert.ok(signals.every((x) => x.y === 0 || x.y === 1 || x.y === null), 'scored on the next candle');
  assert.ok([...hours.values()].every((k) => k <= SIGNAL.maxPerHour), JSON.stringify([...hours]));
  assert.equal(report.m5Signal.whole.n, signals.length);
  // how near each decision candle came: the most layers passed at one of its looks
  assert.ok(report.closest.candles > 0.9 * ((end - first) / M5_MS), JSON.stringify(report.closest));
  assert.ok(report.closest.median <= report.closest.p90 && report.closest.p90 <= report.closest.max && report.closest.max <= LAYERS.length);
  assert.ok(report.closest.all >= signals.length, 'every candle with a signal passed every layer');
  assert.deepEqual(closestSummary([5, 1, null, 3, 8]), { candles: 4, layers: 8, max: 8, p90: 8, median: 5, all: 1 });
  // every signal leaves the next candle's 30 s or more (the page's lead condition; the replay looks on time)
  assert.ok(signals.every((x) => (x.target - x.t) / 1000 >= SIGNAL.minLeadSec && (x.target - x.t) / 1000 <= 300 - SIGNAL.window.fromSec));
  assert.doesNotMatch(m5Markdown(report), /undefined|NaN|null|Infinity/);
});

test('the M5 signal in the replay: what agreement.js reads of a sample, the components the replay cannot rebuild left out (not against)', () => {
  const T = Date.UTC(2026, 0, 9, 10, 35);
  const frame = (ms, openTime) => ({ session: { openTime, tf: { ms } }, snap: { openTime, structure: { internal: { trend: 1, bos: 1, choch: 1 }, external: null } }, model: null });
  const at = { tau: T + 240_000, m5: T, off: 240, price: 100_100, frames: { M15: frame(900_000, T - 300_000), M5: frame(M5_MS, T), M1: frame(60_000, T + 240_000) } };
  const view = replayView(at);
  assert.deepEqual(Object.keys(view.frames), ['M15', 'M5', 'M1']);
  assert.equal(view.frames.M5.progress, 0.8);
  assert.deepEqual([view.frames.M5.sr, view.frames.M5.level, view.frames.M5.live, view.futures.on], [null, null, true, false]);
  // order book (Liquidity, Book Imbalance) and the Levels list (S/R badges, level triangle) have no history: left out
  const comps = componentsOf(view).components;
  const skipped = comps.filter(REPLAY_SKIPPED).map((c) => c.id);
  assert.ok(skipped.length > 0 && skipped.every((id) => / (Book Imbalance|liquidity square|S\/R badges|Level triangle)$/.test(id) || comps.find((c) => c.id === id).section === 'liquidity'));
  assert.ok(skipped.includes('M5 S/R badges') && skipped.includes('M15 Level triangle'));
  const r = signalAt(at, 0);
  assert.equal(r.agreement.code.length, componentIds().length);
  // not counted either: the Futures cards while their switch is off (9) and the M1 components that can never have data (5)
  const off = comps.filter((c) => c.counted === false);
  assert.deepEqual([off.filter((c) => !c.structural).length, off.filter((c) => c.structural).length], [9, 5]);
  assert.equal([...r.agreement.code].filter((k) => k === CODE.off).length, skipped.length + off.length, 'one "x" for each component left out');
  assert.equal(r.agreement.counts.total, componentIds().length - skipped.length - off.length);
  // no model and a bare snapshot: the I structure of every frame reads Up, the E structure has no break: no trend, no signal
  assert.equal(r.fire, false);
  assert.deepEqual([r.trend, r.conditions.find((c) => c.name === 'trend').ok], [0, false]);
  assert.equal(r.agreement.code[componentIds().indexOf('M5 I structure')], CODE.up);
  for (const gone of ['signalInput', 'SIGNAL_CANDLES']) assert.equal(m5Tool[gone], undefined, gone);
  for (const gone of ['featuresOf', 'probUp']) assert.equal(m5Signal[gone], undefined, gone);
});
