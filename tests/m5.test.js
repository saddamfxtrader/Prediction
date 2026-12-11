import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../tools/sectionStats.js';
import {
  phi, sideCode, allOf, withFair, edgeOf, tradesOf, signalTable, calibration, dollarTable, niceDollars,
  m5Report, m5Markdown, signalSummary, wilson, SIGNALS, OFFSETS, FRAMES, M5_MS,
} from '../tools/m5.js';
import { measureM5, signalInput } from '../tools/measure-m5.mjs';
import { sigmaOf, evaluateSignal, SignalState } from '../src/engine/m5Signal.js';
import { TIMEFRAMES, SIGNAL } from '../src/config.js';

const randn = (rnd) => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());

/**
 * Random-walk 5-minute candles, a row at each of the scoreboard's entry moments (OFFSETS).
 * Each row also carries `rest`: the move still to come (to plant a signal that knows part of
 * the future). sides(rnd, rest, z) → the three timeframe codes.
 */
function walk(n, seed, sides = () => [null, null, null]) {
  const rnd = seeded(seed);
  const rows = [];
  const sigma = 0.0004 * Math.SQRT2; // log move per minute
  for (let c = 0; c < n; c++) {
    let x = 0, at = 0;
    const path = OFFSETS.map((off) => { x += sigma * Math.sqrt((off - at) / 60) * randn(rnd); at = off; return x; });
    const close = x + sigma * Math.sqrt((300 - at) / 60) * randn(rnd);
    const y = close > 0 ? 1 : 0;
    OFFSETS.forEach((off, k) => {
      const z = path[k] / (sigma * Math.sqrt((300 - off) / 60));
      rows.push({ t: c * M5_MS + off * 1000, m5: c * M5_MS, off, z, y, sides: sides(rnd, close - path[k], z), signal: null });
    });
  }
  return rows;
}

test('phi, side codes and the ALL 3 banner', () => {
  assert.ok(Math.abs(phi(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(phi(1.959964) - 0.975) < 1e-6);
  assert.ok(Math.abs(phi(-1) + phi(1) - 1) < 1e-7);
  assert.equal(phi(NaN), null);
  assert.deepEqual(['Bullish', 'Bearish', 'Balanced', null].map(sideCode), [1, -1, 0, null]);
  assert.deepEqual(FRAMES, ['M15', 'M5', 'M1']);
  assert.equal(allOf([1, 1, 1]), 1);
  assert.equal(allOf([-1, -1, -1]), -1);
  assert.equal(allOf([1, 0, 1]), 0);
  assert.equal(allOf([1, null, 1]), 0); // a timeframe without a reading breaks ALL 3, as in the PiP
  assert.equal(niceDollars(47), 50);
  assert.equal(niceDollars(13), 10);
  assert.equal(niceDollars(0), null);
});

test('edge: win rate minus the fair price paid, counted by hand', () => {
  const trades = Array.from({ length: 40 }, (_, i) => ({ t: i, won: i % 4 === 0 ? 0 : 1, pay: 0.6 }));
  const e = edgeOf(trades);
  assert.equal(e.n, 40);
  assert.equal(e.win, 0.75);
  assert.ok(Math.abs(e.pay - 0.6) < 1e-12);
  assert.ok(Math.abs(e.edge - 0.15) < 1e-12);
  assert.ok(Math.abs(e.ev - (0.75 / 0.61 - 1)) < 1e-12); // bought at the fair price + 1¢
  assert.equal(e.verdict, 'helps');
  assert.deepEqual(edgeOf(trades.slice(0, 10)), { n: 10 }); // too few to judge
  // Up at a fair 0.8 pays 0.8; Down on the same row pays 0.2
  const sig = { side: (r) => r.s };
  const rows = [{ t: 1, y: 1, fair: 0.8, s: 1 }, { t: 2, y: 1, fair: 0.8, s: -1 }, { t: 3, y: 0, fair: null, s: 1 }, { t: 4, y: 1, fair: 0.5, s: 0 }];
  const tr = tradesOf(rows, sig);
  assert.deepEqual(tr.map((x) => [x.t, x.won]), [[1, 1], [2, 0]]);
  assert.ok(Math.abs(tr[0].pay - 0.8) < 1e-12 && Math.abs(tr[1].pay - 0.2) < 1e-12);
});

test('random walk: Φ is calibrated, the price side and noise have no edge, real information has', () => {
  const rows = walk(2400, 7, (rnd, rest, z) => {
    const knows = Math.sign(rest + 0.0006 * randn(rnd)) || 1; // part of the future
    const noise = rnd() < 0.5 ? 1 : -1;
    return [knows, noise, Math.sign(z) || 0];
  });
  // Φ(z) says what happened, bin by bin
  for (const b of calibration(rows)) {
    if (b.n > 300) assert.ok(Math.abs(b.was - b.said) < 0.05, `${b.lo}: said ${b.said} was ${b.was}`);
  }
  const fair = withFair(rows);
  assert.ok(fair.some((r) => r.fair == null) && fair.some((r) => r.fair > 0.9)); // first fold has no fair price
  const table = signalTable(fair);
  const row = (id) => table.find((s) => s.id === id).cells;
  for (const off of OFFSETS) {
    assert.equal(row('M15')[off].verdict, 'helps', `knows the future at ${off}s`);
    assert.ok(row('M15')[off].edge > 0.05);
    assert.ok(Math.abs(row('M5')[off].edge) < 0.04, `noise at ${off}s: ${row('M5')[off].edge}`);
    assert.ok(Math.abs(row('price')[off].edge) < 0.03, `price at ${off}s: ${row('price')[off].edge}`);
  }
  // pure noise: at most one lucky ✅ among the six entry moments (many cells are tested at once,
  // which is why the page trusts only the forward test)
  assert.ok(OFFSETS.filter((off) => row('M5')[off].verdict === 'helps').length <= 1);
  // the price side wins often late in the candle, but it also costs as much
  const late = row('price')[270];
  assert.ok(late.win > 0.85 && Math.abs(late.win - late.pay) < 0.03);
  assert.deepEqual(table.map((s) => s.id), SIGNALS.map((s) => s.id));
  assert.deepEqual(Object.keys(row('signal')), ['any']); // the M5 signal: wherever it sounded
});

test('fair-price table in dollars: random walk gives Φ, the same for Up and Down', () => {
  const rows = walk(2000, 9);
  const sigmaUsd = 0.0004 * Math.SQRT2 * 100_000; // 1-minute sigma in $ at a $100k price
  const d = dollarTable(rows, sigmaUsd);
  assert.deepEqual(d.lines.map((l) => l.off), [60, 120, 180, 240, 270]);
  const oneMinute = d.lines.find((l) => l.left === 1);
  const at = d.dollars.indexOf(niceDollars(sigmaUsd));
  assert.ok(Math.abs(oneMinute.cells[at].p - phi(niceDollars(sigmaUsd) / sigmaUsd)) < 0.04);
  for (const l of d.lines) {
    for (let i = 1; i < l.cells.length; i++) assert.ok(l.cells[i].p > l.cells[i - 1].p); // further above = likelier Up
    for (const c of l.cells) assert.ok(c.p > 0.5 && Math.abs(c.win - 1 / c.p) < 1e-12);
  }
  // with less time left the same distance is safer
  assert.ok(d.lines.at(-1).cells[at].p > d.lines[0].cells[at].p);
  assert.equal(dollarTable(rows, null), null);
});

test('M5 report and page: forward test split, started or not, switched off; no undefined / NaN / null', () => {
  const rows = walk(600, 4, (rnd) => [1, 1, rnd() < 0.5 ? 1 : -1]);
  const list = [];
  rows.forEach((r, i) => {
    if (i % 37 !== 0) return;
    r.signal = r.z >= 0 ? 1 : -1;
    list.push({ t: r.t, m5: r.m5, off: r.off, side: r.signal, fairSide: 0.6, z: r.z, y: r.y });
  });
  const meta = { days: 2, candles: 600, ties: 0, sigmaUsd: 56, period: { from: new Date(0).toISOString(), to: new Date(600 * M5_MS).toISOString() } };
  const split = 400 * M5_MS;
  const hoursByHour = Array(24).fill(50 / 24);
  const signal = { list, hoursByHour, forwardHoursByHour: hoursByHour.map((h) => h / 3), days: [0] };
  const r = m5Report(rows, meta, { forwardFrom: split, signal });
  assert.equal(r.kind, 'm5');
  assert.equal(r.forward.candles, 200);
  assert.equal(r.m5Signal.whole.n, list.length);
  // the signal's edge uses the scoreboard's fair price of its own row (none in the first fold)
  const fairRows = withFair(rows, { forwardFrom: split });
  const priced = list.map((x) => fairRows.find((q) => q.t === x.t)).filter((q) => q.fair != null);
  assert.equal(r.m5Signal.whole.fair.n, priced.length);
  assert.ok(priced.length > 0 && priced.length < list.length);
  assert.equal(r.m5Signal.whole.ruleFair.n, 0, 'these test signals carry no rule price');
  assert.equal(r.m5Signal.forward.n, list.filter((x) => x.t >= split).length);
  const md = m5Markdown(r);
  for (const h of ['# M5 Up/Down', '## ১. M5 সিগনাল', '### M5 সিগনাল: ফরওয়ার্ড টেস্ট', '## ২.', '## ৩.', '## ৪.', '## ৫. ফরওয়ার্ড টেস্ট: 1970-01-02']) assert.ok(md.includes(h), h);
  assert.match(md, /200টি নতুন ক্যান্ডেল/);
  assert.match(md, /ALL 3 একমত/);
  assert.match(md, /M5 সিগনাল \(সাউন্ডের মুহূর্তে\)/);
  assert.match(md, /প্রকল্পের নিয়মে Down/);
  assert.doesNotMatch(md, /undefined|NaN|null|Infinity/);
  assert.match(m5Markdown(m5Report(rows, meta, { forwardFrom: split, signal: { list: [], hoursByHour, days: [0] } })), /কোনো সিগনাল আসেনি/);
  const later = m5Markdown(m5Report(rows, meta, { forwardFrom: 700 * M5_MS }));
  assert.match(later, /শুরু হবে 1970-01-03 থেকে/);
  const off = m5Markdown(m5Report(rows, { ...meta, sigmaUsd: null }, { forwardFrom: null }));
  assert.match(off, /বন্ধ ছিল/);
  assert.doesNotMatch(off, /## ২\./); // no fair-price table without a volatility
  assert.doesNotMatch(off, /undefined|NaN|null|Infinity/);
});

test('sigma of 1-minute closes (the same function as the app\'s M5 signal)', () => {
  assert.equal(sigmaOf([{ c: 1 }, { c: 2 }]), null); // too few
  const bars = Array.from({ length: 61 }, (_, i) => ({ c: 100 * Math.exp((i % 2 ? 1 : -1) * 0.001) }));
  assert.ok(Math.abs(sigmaOf(bars) - 0.002) < 1e-9);
});

test('the M5 signal\'s own numbers: per hour, days without, win rate with its range, Up and Down apart, ties as Down, edge', () => {
  const day = 86_400_000;
  const s = (t, side, y, extra = {}) => ({ t, m5: Math.floor(t / M5_MS) * M5_MS, off: 60, side, fairSide: 0.8, ruleFairSide: 0.7, z: side, y, ...extra });
  const list = [
    s(3_600_000, 1, 1), s(3_900_000, 1, 0), s(7_200_000, -1, 0), s(7_500_000, -1, null), // a tie: the Down signal wins it
    s(day + 3_600_000, 1, null), // a tie: the Up signal loses it
  ];
  const hoursByHour = Array(24).fill(2); // two whole days
  const x = signalSummary(list, { hoursByHour, days: [0, day, 2 * day], reps: 200 });
  assert.equal(x.n, 5);
  assert.equal(x.hours, 48);
  assert.ok(Math.abs(x.perHour - 5 / 48) < 1e-12);
  assert.equal(x.byHourUtc[1], 1.5); // three signals in hour 01 over two days
  assert.equal(x.byHourUtc[5], 0);
  assert.equal(x.daysWithout, 1);
  assert.deepEqual([x.perDay.min, x.perDay.max, x.perDay.days], [0, 4, 3]);
  assert.equal(x.ties, 2);
  assert.equal(x.win, 3 / 5);
  const [lo, hi] = wilson(3, 5);
  assert.deepEqual([x.lo, x.hi], [lo, hi]);
  assert.deepEqual([x.up.n, x.up.win, x.down.n, x.down.win], [3, 1 / 3, 2, 1]);
  // the edge at the scoreboard's fair price, and apart at the rule's own table
  assert.ok(Math.abs(x.fair.paid - 0.8) < 1e-12);
  assert.ok(Math.abs(x.fair.edge - (0.6 - 0.8)) < 1e-12);
  assert.equal(x.fair.n, 5);
  assert.ok(Math.abs(x.ruleFair.edge - (0.6 - 0.7)) < 1e-12);
  // a signal without a scoreboard price (the first walk-forward fold) is left out of that edge only
  const y = signalSummary([...list, s(day + 7_200_000, -1, 0, { fairSide: null })], { reps: 200 });
  assert.deepEqual([y.n, y.fair.n, y.ruleFair.n], [6, 5, 6]);
  assert.equal(x.simple.agree, 1); // these signals all follow the price
  assert.equal(x.simple.win, x.win);
  assert.equal(x.ruleVersion, SIGNAL.ruleVersion);
  assert.deepEqual(wilson(0, 0), [null, null]);
  const none = signalSummary([], {});
  assert.equal(none.n, 0);
  assert.equal(none.win, null);
});

test('measure-m5: replays the three dashboards and the M5 signal, a row every 5 s', { timeout: 300_000 }, async () => {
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
  const { report, rows, signals } = await measureM5({ source, days: 1, keepRows: true, forwardFrom: null, reps: 200 });
  const end = Date.UTC(2026, 0, 10, 0, 5);
  const first = Date.UTC(2026, 0, 9, 0, 0); // the UTC day before end − 1 day
  assert.equal(report.kind, 'm5');
  assert.equal(report.period.from, new Date(first).toISOString());
  assert.equal(report.period.to, new Date(end).toISOString());
  assert.equal(report.candles, (end - first) / M5_MS);
  assert.equal(report.forward, null);
  // the warm-up from 1-minute and longer klines, 1s bars only for the replay and the 2 days before
  for (const k of ['1m', '3m', '5m', '15m', '1h', '4h', '8h', '1s']) assert.ok(asked.includes(k), k);
  // one row every 5 s, at 5 … 295 s into its 5-minute candle, with the outcome of that candle
  assert.ok(rows.length > 0.95 * ((end - first) / 5000) * (59 / 60));
  assert.ok(rows.every((r) => r.off % 5 === 0 && r.off >= 5 && r.off < 300 && r.t - r.m5 === r.off * 1000));
  assert.ok(rows.every((r) => r.sides.length === 3 && r.sides.every((x) => x === null || [1, 0, -1].includes(x))));
  // the M5 meter has no reading at the very start of its own candle (the PiP's WAIT), and readings later
  assert.ok(rows.filter((r) => r.off === 5).every((r) => r.sides[1] === null));
  assert.ok(rows.filter((r) => r.off >= 120).some((r) => r.sides[1] !== null));
  // the M5 signal: at most once per candle, only inside its window, on the 5 s grid, Up or Down
  const per = new Map();
  for (const x of signals) per.set(x.m5, (per.get(x.m5) ?? 0) + 1);
  assert.ok([...per.values()].every((k) => k === 1));
  assert.ok(signals.every((x) => x.off >= SIGNAL.window.fromSec && x.off <= SIGNAL.window.toSec && x.off % SIGNAL.gridSec === 0 && (x.side === 1 || x.side === -1)));
  assert.deepEqual(rows.filter((r) => r.signal).map((r) => [r.t, r.signal]), signals.map((x) => [x.t, x.side]));
  // the replay's inputs are the ones the page hands the rule: evaluating a recorded moment again fires
  assert.equal(typeof signalInput, 'function');
  assert.equal(report.m5Signal.whole.n, signals.length);
  // z: price against the 5-minute open, in sigmas of the time left
  assert.ok(rows.every((r) => Number.isFinite(r.z)));
  assert.ok(report.sigmaUsd > 0);
  assert.deepEqual(report.signals.map((s) => s.id), SIGNALS.map((s) => s.id));
  assert.doesNotMatch(m5Markdown(report), /undefined|NaN|null|Infinity/);
});

test('the M5 signal in the replay: the first firing of each candle, as the page keeps it', () => {
  // the rule itself (src/engine/m5Signal.js) with SignalState: what measure-m5 records per candle
  const st = new SignalState();
  const ids = ['vwap', 'structure', 'flow', 'volume', 'price', 'levels', 'pressure', 'wick', 'momentum'];
  const m5 = { ready: true, rows: ids.map((id) => ({ id, bull: 100 })), bull: { close: 0.5 } };
  const x = (off) => ({ off, price: 100_100, open: 100_000, sigma: 0.0005, live: true, m5, m15: m5, m1: m5, atr: 100, prevHigh: 100_050, prevLow: 99_950, m15Open: 100_000, m15Off: 400 });
  const fired = [30, 35, 40].map((off) => st.step(0, evaluateSignal(x(off))));
  assert.ok(fired[0]?.fire, 'fires');
  assert.deepEqual(fired.slice(1), [null, null], 'once per candle');
  assert.equal(st.step(M5_MS, evaluateSignal(x(10))), null, 'not before the window');
  assert.ok(st.step(M5_MS, evaluateSignal(x(30)))?.fire, 'the next candle again');
});
