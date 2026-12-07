import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded, fitLogistic } from '../tools/sectionStats.js';
import {
  phi, sideCode, allOf, withFair, edgeOf, tradesOf, signalTable, calibration, dollarTable, niceDollars,
  m5Report, m5Markdown, fitCalibrated, logitPhi, findings, SIGNALS, OFFSETS, M5_MS,
} from '../tools/m5.js';
import { measureM5, sigmaOf } from '../tools/measure-m5.mjs';
import { TIMEFRAMES } from '../src/config.js';

const randn = (rnd) => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());

/**
 * Random-walk 5-minute candles, one row every 30 s like measure-m5. Each row also carries
 * `rest`: the move still to come (to plant a signal that knows part of the future).
 * sides(rnd, rest, z) → the four timeframe codes.
 */
function walk(n, seed, sides = () => [null, null, null, null]) {
  const rnd = seeded(seed);
  const rows = [];
  const step = 0.0004; // log move per 30 s; sigma per minute = step × √2
  for (let c = 0; c < n; c++) {
    const inc = Array.from({ length: 10 }, () => step * randn(rnd));
    const y = inc.reduce((a, b) => a + b, 0) > 0 ? 1 : 0;
    let x = 0;
    for (let k = 0; k < 10; k++) {
      const left = (10 - k) / 2; // minutes
      const z = x / (step * Math.SQRT2 * Math.sqrt(left));
      const rest = inc.slice(k).reduce((a, b) => a + b, 0);
      rows.push({ t: c * M5_MS + k * 30_000, m5: c * M5_MS, off: k * 30, z, y, sides: sides(rnd, rest, z), chime: null });
      x += inc[k];
    }
  }
  return rows;
}

test('phi, side codes and the ALL 4 banner', () => {
  assert.ok(Math.abs(phi(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(phi(1.959964) - 0.975) < 1e-6);
  assert.ok(Math.abs(phi(-1) + phi(1) - 1) < 1e-7);
  assert.equal(phi(NaN), null);
  assert.deepEqual(['Bullish', 'Bearish', 'Balanced', null].map(sideCode), [1, -1, 0, null]);
  assert.equal(allOf([1, 1, 1, 1]), 1);
  assert.equal(allOf([-1, -1, -1, -1]), -1);
  assert.equal(allOf([1, 1, 0, 1]), 0);
  assert.equal(allOf([1, 1, null, 1]), 0); // a timeframe without a reading breaks ALL 4, as in the PiP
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
    return [knows, noise, Math.sign(z) || 0, null];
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
    assert.equal(row('H8')[off].verdict, 'helps', `knows the future at ${off}s`);
    assert.ok(row('H8')[off].edge > 0.05);
    assert.ok(Math.abs(row('H4')[off].edge) < 0.04, `noise at ${off}s: ${row('H4')[off].edge}`);
    if (off > 0) assert.ok(Math.abs(row('price')[off].edge) < 0.03, `price at ${off}s: ${row('price')[off].edge}`);
  }
  // pure noise: at most one lucky ✅ among the six entry moments (many cells are tested at once,
  // which is why the page trusts only the forward test)
  assert.ok(OFFSETS.filter((off) => row('H4')[off].verdict === 'helps').length <= 1);
  // the price side wins often late in the candle, but it also costs as much
  const late = row('price')[270];
  assert.ok(late.win > 0.85 && Math.abs(late.win - late.pay) < 0.03);
  assert.deepEqual(table.map((s) => s.id), SIGNALS.map((s) => s.id));
  assert.deepEqual(Object.keys(row('chime')), ['any']);
});

/**
 * Rows shaped like real BTC (run of 6 Dec 2026): logit P(Up) = 1.24 L − 0.0847 L·|L|, L = logit Φ(z).
 * A moderate lead holds more often than Φ says, a big lead less often (fat tails).
 */
const btcTruth = (z) => { const L = logitPhi(z); return 1 / (1 + Math.exp(-(1.24 * L - 0.0847 * L * Math.abs(L)))); };
function btcShaped(n, seed) {
  const rnd = seeded(seed);
  const rows = [];
  for (let c = 0; c < n; c++) {
    for (const off of OFFSETS.slice(1)) {
      const z = randn(rnd) * Math.sqrt(off / (300 - off));
      rows.push({ t: c * M5_MS + off * 1000, m5: c * M5_MS, off, z, y: rnd() < btcTruth(z) ? 1 : 0, sides: [null, null, null, null], chime: null });
    }
  }
  return rows;
}

test('fat tails like BTC: the fair price follows the real curve, so "buy the side the price is on" shows no edge', () => {
  const rows = btcShaped(6000, 3);
  // the calibration table shows the shape: a 60–70% lead wins more, a 98%+ lead wins less
  const bins = calibration(rows);
  assert.ok(bins[1].was > bins[1].said + 0.02);
  assert.ok(bins.at(-1).was < bins.at(-1).said);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  // on the leading side: + = the fair price is dearer than the truth, − = cheaper (a false edge
  // for "buy the side the price is on"); and the typical miss, over the moments that happen
  const lead = (at, f) => mean(at.filter((r) => r.z !== 0).map((r) => (r.z > 0 ? f(r.z) - btcTruth(r.z) : btcTruth(r.z) - f(r.z))));
  const miss = (at, f) => mean(at.map((r) => Math.abs(f(r.z) - btcTruth(r.z))));
  for (const off of OFFSETS.slice(1)) {
    const at = rows.filter((r) => r.off === off);
    const fit = fitCalibrated(at);
    assert.ok(Math.abs(lead(at, fit)) < 0.012 && miss(at, fit) < 0.015, `${off}s: ${lead(at, fit)} ${miss(at, fit)}`);
    for (let z = -5; z < 5; z += 0.1) assert.ok(fit(z + 0.1) >= fit(z) && (Math.abs(z) > 3 || fit(z + 0.1) > fit(z))); // never falls
  }
  // a plain logistic on z (the first version) prices the leading side too cheap late in the
  // candle: "buy the side the price is on" then looks like a ✅ it is not
  const late = rows.filter((r) => r.off === 270);
  const w = fitLogistic(late.map((r) => [r.z]), late.map((r) => r.y));
  const plain = (z) => 1 / (1 + Math.exp(-(w[0] + w[1] * z)));
  assert.ok(lead(late, plain) < -0.01 && miss(late, plain) > 2 * miss(late, fitCalibrated(late)));
  const price = signalTable(withFair(rows)).find((s) => s.id === 'price').cells;
  for (const off of OFFSETS.slice(1)) {
    assert.ok(Math.abs(price[off].edge) < 0.02, `price at ${off}s: ${price[off].edge}`);
    assert.notEqual(price[off].verdict, 'helps');
  }
  assert.equal(fitCalibrated(rows.slice(0, 10)), null); // too few rows to fit
  // a random walk gets Φ back (K = ∞, b ≈ 1)
  const rw = walk(3000, 5).filter((r) => r.off === 150);
  const f = fitCalibrated(rw);
  for (const z of [-2, -1, 0.5, 1.5]) assert.ok(Math.abs(f(z) - phi(z)) < 0.03, `rw z=${z}: ${f(z)} vs ${phi(z)}`);
});

test('findings: proven cells only, strongest first, ❌ explained as the other side', () => {
  const c = (verdict, edge, n = 300) => ({ n, win: 0.5 + edge, pay: 0.5, edge, lo: edge - 0.01, hi: edge + 0.01, ev: 0, verdict });
  const signals = [
    { id: 'price', label: 'দাম যেদিকে', cells: { 0: c('helps', 0.2) } }, // the reference row never counts
    { id: 'all4', label: 'ALL 4 একমত', cells: { 0: c('hurts', -0.058), 60: c('unproven', 0.01), 120: { n: 5 } } },
    { id: 'chime', label: 'সাউন্ড বাজার মুহূর্তে', cells: { any: c('hurts', -0.012) } },
    { id: 'H8', label: 'H8 মিটার', cells: { 240: c('helps', 0.021) } },
  ];
  const lines = findings(signals);
  assert.equal(lines.length, 3);
  assert.match(lines[2], /^- ❌ \*\*সাউন্ড বাজার মুহূর্তে, যেকোনো মিনিটে সেই দিকে কিনলে:\*\*/);
  assert.match(lines[0], /^- ❌ \*\*ALL 4 একমত, ক্যান্ডেলের 0:00-এ \(বাকি 5:00\)/);
  assert.match(lines[0], /উল্টো দিকে\*\* কিনলে স্প্রেডের আগে প্রায় \+5\.8¢/);
  assert.match(lines[1], /^- ✅ \*\*H8 মিটার, ক্যান্ডেলের 4:00-এ \(বাকি 1:00\)/);
  assert.match(lines[1], /এজ \+2\.1¢ \[\+1\.1¢, \+3\.1¢\]/);
  assert.equal(findings(signals, 1).length, 1);
  assert.deepEqual(findings([]), []);
  // with nothing proven the page says so in one line
  const rows = walk(300, 11);
  const md = m5Markdown(m5Report(rows, { days: 1, candles: 300, ties: 0, sigmaUsd: 56, period: { from: new Date(0).toISOString(), to: new Date(300 * M5_MS).toISOString() } }, { forwardFrom: null }));
  assert.match(md, /## সংক্ষেপে[^\n]*\n\n- কোনো সংকেতই ন্যায্য দামের চেয়ে প্রমাণিতভাবে ভালো বা খারাপ নয়/);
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
  const rows = walk(600, 4, (rnd) => [1, 1, 1, rnd() < 0.5 ? 1 : -1]);
  rows.forEach((r, i) => { if (i % 37 === 0) r.chime = 1; });
  const meta = { days: 2, candles: 600, ties: 0, sigmaUsd: 56, period: { from: new Date(0).toISOString(), to: new Date(600 * M5_MS).toISOString() } };
  const split = 400 * M5_MS;
  const r = m5Report(rows, meta, { forwardFrom: split });
  assert.equal(r.kind, 'm5');
  assert.equal(r.forward.candles, 200);
  const md = m5Markdown(r);
  for (const h of ['# M5 Up/Down', '## ১.', '## ২.', '## ৩.', '## ৪. ফরওয়ার্ড টেস্ট: 1970-01-02']) assert.ok(md.includes(h), h);
  assert.match(md, /200টি নতুন ক্যান্ডেল/);
  assert.match(md, /ALL 4 একমত/);
  assert.doesNotMatch(md, /undefined|NaN|null|Infinity/);
  const later = m5Markdown(m5Report(rows, meta, { forwardFrom: 700 * M5_MS }));
  assert.match(later, /শুরু হবে 1970-01-03 থেকে/);
  const off = m5Markdown(m5Report(rows, { ...meta, sigmaUsd: null }, { forwardFrom: null }));
  assert.match(off, /বন্ধ ছিল/);
  assert.doesNotMatch(off, /## ১\./); // no fair-price table without a volatility
  assert.doesNotMatch(off, /undefined|NaN|null|Infinity/);
});

test('sigma of 1-minute closes', () => {
  assert.equal(sigmaOf([{ c: 1 }, { c: 2 }]), null); // too few
  const bars = Array.from({ length: 61 }, (_, i) => ({ c: 100 * Math.exp((i % 2 ? 1 : -1) * 0.001) }));
  assert.ok(Math.abs(sigmaOf(bars) - 0.002) < 1e-9);
});

test('measure-m5: replays the four dashboards and records what the PiP showed every 30 s', { timeout: 120_000 }, async () => {
  const S = 1000;
  const now = Date.UTC(2026, 0, 10, 0, 7, 30);
  const p = (sec) => 100_000 + 300 * Math.sin(sec / 700) + 120 * Math.sin(sec / 130) + 20 * Math.sin(sec * 1.7) + 9 * Math.sin(sec * 0.31);
  const source = {
    serverTime: async () => now,
    klineRange: async (interval, step, from, to) => {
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
  const { report, rows } = await measureM5({ source, days: 1, keepRows: true, forwardFrom: null, reps: 200 });
  const end = Date.UTC(2026, 0, 10, 0, 5);
  const first = Date.UTC(2026, 0, 9, 0, 0); // the H8 open before end − 1 day
  assert.equal(report.kind, 'm5');
  assert.equal(report.period.from, new Date(first).toISOString());
  assert.equal(report.period.to, new Date(end).toISOString());
  assert.equal(report.candles, (end - first) / M5_MS);
  assert.equal(report.forward, null);
  // one row every 30 s, at 0, 30 … 270 s into its 5-minute candle, with the outcome of that candle
  assert.ok(rows.length > 0.95 * ((end - first) / 30_000));
  assert.ok(rows.every((r) => r.off % 30 === 0 && r.off >= 0 && r.off < 300 && r.t - r.m5 === r.off * 1000));
  assert.ok(rows.every((r) => r.sides.length === 4 && r.sides.every((x) => x === null || [1, 0, -1].includes(x))));
  // a timeframe has no reading at the start of its own candle (the PiP's WAIT)
  const M15 = TIMEFRAMES.M15, H8 = TIMEFRAMES.H8;
  assert.ok(rows.filter((r) => r.t % M15.ms === 0).every((r) => r.sides[3] === null));
  assert.ok(rows.filter((r) => r.t % H8.ms < H8.meter.minElapsedSec * 1000).every((r) => r.sides[0] === null));
  // …and readings later on, including whole ALL 4 moments
  assert.ok(rows.filter((r) => r.t % M15.ms >= 120_000).some((r) => r.sides[3] !== null));
  // the sound rings only when all four agree, and not twice in a row for the same side
  const rings = rows.filter((r) => r.chime);
  for (const r of rings) assert.equal(allOf(r.sides), r.chime);
  for (let i = 1; i < rows.length; i++) if (rows[i].chime && rows[i - 1].chime) assert.notEqual(rows[i].chime, rows[i - 1].chime);
  // z: price against the 5-minute open, in sigmas of the time left; sign agrees with the price
  assert.ok(rows.every((r) => Number.isFinite(r.z)));
  assert.ok(report.sigmaUsd > 0);
  assert.deepEqual(report.signals.map((s) => s.id), SIGNALS.map((s) => s.id));
  assert.doesNotMatch(m5Markdown(report), /undefined|NaN|null|Infinity/);
});
