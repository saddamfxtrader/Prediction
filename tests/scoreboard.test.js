import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { blockBootstrapCI, walkForwardSkill, forwardSkill, verdictOf, seeded } from '../tools/sectionStats.js';
import {
  scoreCheckpoint, scoreboard, randomWalkHitRate, headline, scoreboardMarkdown, outcomeOf, FORWARD,
} from '../tools/scoreboard.js';
import { TIMEFRAMES, TIMEFRAME_ORDER } from '../src/config.js';

const randn = (rnd) => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());

test('block bootstrap: deterministic, contains the mean, null without data', () => {
  const rnd = seeded(3);
  const v = Array.from({ length: 500 }, () => rnd());
  const a = blockBootstrapCI(v), b = blockBootstrapCI(v);
  assert.deepEqual(a, b); // same seed = same interval, run after run
  assert.ok(a.lo < a.mean && a.mean < a.hi);
  assert.ok(Math.abs(a.mean - 0.5) < 0.05 && a.hi - a.lo < 0.12);
  assert.deepEqual(blockBootstrapCI([2, 2, 2, 2]), { mean: 2, lo: 2, hi: 2, n: 4 });
  assert.equal(blockBootstrapCI([1]), null);
  assert.equal(blockBootstrapCI([null, NaN]), null);
});

test('walk-forward skill: real information helps, reversed is flagged, noise is unproven', () => {
  const rnd = seeded(11);
  const rows = Array.from({ length: 1500 }, () => {
    const z = randn(rnd), x = Math.tanh(randn(rnd));
    const p = 1 / (1 + Math.exp(-(1.6 * z + 1.5 * x)));
    return { z, x, y: rnd() < p ? 1 : 0 };
  });
  const good = walkForwardSkill(rows);
  assert.equal(verdictOf(good), 'helps');
  assert.ok(good.coef > 0 && good.foldsAgree === 1 && good.n > 1100);
  // the same information pointing the wrong way: still information, but reversed
  const flipped = walkForwardSkill(rows.map((r) => ({ ...r, x: -r.x })));
  assert.equal(verdictOf(flipped), 'reversed');
  assert.ok(flipped.coef < 0);
  // no information beyond z: cannot be told apart from luck
  const noise = walkForwardSkill(rows.map((r) => ({ ...r, x: Math.tanh(randn(rnd)) })));
  assert.equal(verdictOf(noise), 'unproven');
  assert.equal(walkForwardSkill(rows.slice(0, 60)), null); // too few candles
  assert.equal(verdictOf(null), null);
  assert.equal(verdictOf({ lo: -0.02, hi: -0.001, coef: 1 }), 'hurts');
});

test('random walk: the simple rule is right 2/3, 3/4 and 5/6 of the time at 25/50/75%', () => {
  assert.ok(Math.abs(randomWalkHitRate(0.25) - 2 / 3) < 1e-12);
  assert.ok(Math.abs(randomWalkHitRate(0.5) - 0.75) < 1e-12);
  assert.ok(Math.abs(randomWalkHitRate(0.75) - 5 / 6) < 1e-12);
  // simulated Brownian candles agree with the formula
  const rnd = seeded(5);
  let hits = 0;
  const N = 20_000;
  for (let i = 0; i < N; i++) {
    const half = randn(rnd), rest = randn(rnd);
    if (Math.sign(half) === Math.sign(half + rest)) hits++;
  }
  assert.ok(Math.abs(hits / N - 0.75) < 0.01);
});

test('scoreCheckpoint: paired hit rates, disagreements and ties, counted by hand', () => {
  const rows = [
    { z: 1, side: 'Bullish', score: 40, y: 1 },    // agree: both right
    { z: 1, side: 'Bullish', score: 30, y: 0 },    // agree: both wrong
    { z: -1, side: 'Bullish', score: 20, y: 1 },   // disagree: meter right
    { z: 0.5, side: 'Bearish', score: -25, y: 0 }, // disagree: meter right
    { z: -0.5, side: 'Bullish', score: 18, y: 0 }, // disagree: meter wrong
    { z: -2, side: 'Balanced', score: 5, y: 0 },   // no call: only the rule counts (right)
    { z: 2, side: 'Bullish', score: 60, y: null }, // tie (close = open): left out
  ];
  const r = scoreCheckpoint(rows);
  assert.equal(r.candles, 6);
  assert.equal(r.rule.n, 6);
  assert.equal(r.rule.rate, 3 / 6);
  assert.equal(r.calls.n, 5);
  assert.equal(r.paired.n, 5);
  assert.equal(r.paired.score, 3 / 5);
  assert.equal(r.paired.rule, 2 / 5);
  assert.ok(Math.abs(r.paired.diff.mean - 0.2) < 1e-12);
  assert.equal(r.disagree.n, 3);
  assert.equal(r.disagree.rate, 2 / 3);
  assert.equal(r.info, null); // far too few candles for the walk-forward skill
  assert.equal(r.verdict, null);
});

test('scoreboard: a meter that only repeats the price has no edge over the simple rule', () => {
  const rnd = seeded(21);
  const candles = Array.from({ length: 800 }, (_, i) => {
    const steps = [randn(rnd), randn(rnd), randn(rnd), randn(rnd)].map((x) => x * 0.5);
    const at = (k) => steps.slice(0, k).reduce((a, b) => a + b, 0);
    const final = at(4);
    const samples = [1, 2, 3].map((k) => {
      const z = at(k) / Math.sqrt(1 - k / 4);
      const meter = Math.max(-100, Math.min(100, 40 * z));
      const side = meter >= 15 ? 'Bullish' : meter <= -15 ? 'Bearish' : 'Balanced';
      return { t: k * 900, z, meter, meterSide: side, strength: meter, strengthSide: side };
    });
    return { openTime: i * 3_600_000, y: Math.abs(final) < 0.02 ? null : final > 0 ? 1 : 0, samples };
  });
  const sb = scoreboard(candles, [900, 1800, 2700], 3600, { forwardFrom: 600 * 3_600_000 });
  assert.equal(sb.checkpoints.length, 3);
  assert.ok(sb.ties > 0);
  assert.equal(sb.forward.candles, candles.slice(600).filter((c) => c.y != null).length);
  for (const c of sb.checkpoints) {
    assert.equal(c.meter.disagree.n, 0);           // never against the price
    assert.equal(c.meter.paired.diff.mean, 0);     // so exactly the simple rule's hit rate
    assert.ok(Math.abs(c.meter.rule.rate - c.randomWalk) < 0.05, `${c.minute}m ${c.meter.rule.rate} vs ${c.randomWalk}`);
    assert.notEqual(c.meter.verdict, 'helps');
    assert.equal(c.forward.candles, sb.forward.candles);
    assert.equal(c.forward.disagree.n, 0);
    assert.notEqual(c.forward.verdict, 'helps');
  }
  // without a forward date there is no forward test
  const off = scoreboard(candles, [900], 3600, { forwardFrom: null });
  assert.equal(off.forward, null);
  assert.equal(off.checkpoints[0].forward, null);
});

test('Binance Up/Down outcome: above the open = Up, below = Down, exactly equal = tie', () => {
  assert.equal(outcomeOf(100, 100.01), 1);
  assert.equal(outcomeOf(100, 99.99), 0);
  assert.equal(outcomeOf(100, 100), null);
  assert.equal(outcomeOf(null, 100), null);
  assert.equal(outcomeOf(100, NaN), null);
});

test('forward skill: fitted only on the earlier candles, scored only on the later ones', () => {
  const rnd = seeded(31);
  const make = (n, beta) => Array.from({ length: n }, () => {
    const z = randn(rnd), x = Math.tanh(randn(rnd));
    const p = 1 / (1 + Math.exp(-(1.6 * z + beta * x)));
    return { z, x, y: rnd() < p ? 1 : 0 };
  });
  const train = make(1500, 1.5);
  // the information holds in the new candles: proven
  const good = forwardSkill(train, make(1500, 1.5));
  assert.equal(verdictOf(good), 'helps');
  assert.equal(good.n, 1500);
  // it vanishes in the new candles: the earlier fit now costs a little, never "helps"
  assert.notEqual(verdictOf(forwardSkill(train, make(1500, 0))), 'helps');
  // it turns around in the new candles: the model learned before cannot see that, so it hurts
  assert.equal(verdictOf(forwardSkill(train, make(1500, -1.5))), 'hurts');
  // too few candles on either side
  assert.equal(forwardSkill(train.slice(0, 40), make(500, 1.5)), null);
  assert.equal(forwardSkill(train, make(20, 1.5)), null);
});

test('forward test: the frozen weights are the weights in src/config.js', () => {
  const from = Date.parse(FORWARD.from);
  assert.ok(Number.isFinite(from));
  for (const id of TIMEFRAME_ORDER) {
    assert.equal(from % TIMEFRAMES[id].ms, 0, `${id}: the forward test starts on a candle open`);
    // If this fails, the meter weights changed: the forward test no longer tests the meter it
    // was started for. Decide consciously: set FORWARD.from to a new date AND copy the new
    // weights into FORWARD.weights (tools/scoreboard.js); the forward test then starts over.
    assert.deepEqual(TIMEFRAMES[id].meter.weights, FORWARD.weights[id], `${id} weights changed during the forward test`);
  }
});

test('headline: proven only when every checkpoint helps; any harm is a warning', () => {
  assert.match(headline(['helps', 'helps', 'helps']), /^✅/);
  assert.match(headline(['helps', 'unproven', 'helps']), /^➖/);
  assert.match(headline(['unproven', 'hurts', 'helps']), /^❌/);
  assert.match(headline(['reversed', 'unproven', 'unproven']), /^❌/);
  assert.match(headline([null, null]), /^—/);
});

test('scoreboard page: timeframes in order, old reports handled, no undefined / NaN / null text', () => {
  const rnd = seeded(8);
  const sample = (k) => {
    const z = randn(rnd);
    const meter = 30 * z + 20 * randn(rnd);
    const side = meter >= 15 ? 'Bullish' : meter <= -15 ? 'Bearish' : 'Balanced';
    return { t: k * 900, z, meter, meterSide: side, strength: null, strengthSide: 'Insufficient data' };
  };
  const H = 3_600_000;
  const candles = Array.from({ length: 300 }, (_, i) => ({ openTime: i * H, y: rnd() < 0.5 ? 1 : 0, samples: [1, 2, 3].map(sample) }));
  const skill = { gain: 0.001, lo: -0.002, hi: 0.004, coef: 1, n: 240 };
  const report = (tf, forwardFrom = 200 * H, weights = FORWARD.weights[tf]) => ({
    timeframe: tf, days: 30, candles: 300, currentWeights: weights,
    period: { from: new Date(0).toISOString(), to: new Date(300 * H).toISOString() },
    sections: { vwap: { walkForward: { '15m': null, '30m': skill }, forward: { '15m': null, '30m': skill } } },
    scoreboard: scoreboard(candles, [900, 1800, 2700], 3600, { forwardFrom }),
  });
  const old = { timeframe: 'M5', days: 60, candles: 180 };
  const md = scoreboardMarkdown([report('M1'), old, report('M15')]);
  const order = ['## M15:', '## M5:', '## M1:'].map((h) => md.indexOf(h));
  assert.ok(order.every((i, k) => i >= 0 && (k === 0 || i > order[k - 1])), String(order));
  assert.match(md, /পুরোনো রিপোর্ট/);
  // a report of a timeframe the app no longer has (an old H8 / H4 / H1 artifact) is only named
  const removed = scoreboardMarkdown([report('M15'), { ...report('M15'), timeframe: 'H8' }, { timeframe: 'H1', days: 60, candles: 10 }]);
  assert.match(removed, /H8, H1: এই টাইমফ্রেম অ্যাপে আর নেই/);
  assert.doesNotMatch(removed, /## H8|## H1/);
  assert.doesNotMatch(removed, /undefined|NaN|null|Infinity/);
  assert.match(md, /ফরওয়ার্ড টেস্ট: 1970-01-09 থেকে/);
  assert.match(md, /100টি নতুন ক্যান্ডেল/);
  assert.match(md, /সেকশন, ফরওয়ার্ড টেস্ট/);
  assert.doesNotMatch(md, /ওজন বদলেছে/);
  assert.doesNotMatch(md, /undefined|NaN|null|Infinity/);
  // a report from before this version, a forward test not started yet, one switched off, changed weights
  const before = { ...report('M5'), scoreboard: { ...report('M5').scoreboard, ties: undefined } };
  const more = scoreboardMarkdown([before, report('M1', 400 * H), report('M15', null), report('M1', 200 * H, { vwap: 1 })]);
  assert.match(more, /আগের সংস্করণের/);
  assert.match(more, /শুরু হবে 1970-01-17 থেকে/);
  assert.match(more, /বন্ধ ছিল/);
  assert.match(more, /ওজন বদলেছে/);
  assert.doesNotMatch(more, /undefined|NaN|null|Infinity/);
});

test('every workflow only reports: none can change the weights, push or open a pull request', () => {
  const dir = new URL('../.github/workflows/', import.meta.url);
  const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
  assert.ok(files.length > 0);
  for (const f of files) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    for (const bad of [/apply-weights/, /gh pr create/, /git push/, /contents:\s*write/, /pull-requests:\s*write/]) {
      assert.doesNotMatch(text, bad, `${f} must stay report-only`);
    }
  }
  const sb = readFileSync(new URL('scoreboard.yml', dir), 'utf8');
  assert.match(sb, /tools\/measure-sections\.mjs/);
  assert.match(sb, /tools\/measure-m5\.mjs/);
  assert.match(sb, /tools\/scoreboard-summary\.mjs/);
  assert.match(sb, /GITHUB_STEP_SUMMARY/);
  // the backtest runs only when started by hand: no weekly schedule
  assert.doesNotMatch(sb, /schedule:|cron:/);
  assert.match(sb, /workflow_dispatch:/);
});
