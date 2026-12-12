import test from 'node:test';
import assert from 'node:assert/strict';
import { pairVote, votesOf, sectionOf, sectionLine } from '../src/session/section.js';
import { CandleSession } from '../src/session/candleSession.js';
import { parseDepth } from '../src/analyzers/liquidity.js';

const ctx = { atr: 400, sigma1s: 0.00006, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2, n = 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n });
const depth = (mid, bidQ = 1, askQ = 1) => parseDepth({
  bids: Array.from({ length: 20 }, (_, i) => [String(mid - 0.01 - i), String(bidQ)]),
  asks: Array.from({ length: 20 }, (_, i) => [String(mid + 0.01 + i), String(askQ)]),
});
/** Every direction the old ten sections showed: 57 pairs and 26 single cards. */
const VOTES = 83;

test('a pair of cards is one vote: the larger side, none when equal, missing or both 0', () => {
  assert.equal(pairVote(3, 1), 1);
  assert.equal(pairVote(1, 3), -1);
  assert.equal(pairVote(-0.4, -0.1), 1, 'sizes are compared (From High is negative)');
  assert.equal(pairVote(2, 2), 0);
  assert.equal(pairVote(0, 0), null);
  assert.equal(pairVote(5, null), null);
  assert.equal(pairVote(NaN, 1), null);
});

test('Up % = Up ÷ (Up + Down), the rest is Down; no votes = --', () => {
  assert.deepEqual(sectionOf(null), { up: 0, down: 0, pct: null });
  assert.equal(sectionLine({ pct: 62 }), 'M15 ▲ 62% ▕██████░░░░▏ 38% ▼');
  assert.equal(sectionLine({ pct: 100 }), 'M15 ▲ 100% ▕██████████▏ 0% ▼');
  assert.equal(sectionLine({ pct: null }), 'M15 ▲ --% ▕░░░░░░░░░░▏ --% ▼');
  // a snapshot with only a few directions: two Up pairs, one Down pair, one tie
  const s = { price: { pctAbove: 70, pctBelow: 30 }, maxUpMove: 50, maxDownMove: 10, wick: { lower: 1, upper: 4 }, momentum: { bullish: 20, bearish: 20 } };
  const v = votesOf(s);
  assert.equal(v.length, VOTES);
  assert.deepEqual(sectionOf(s), { up: 2, down: 1, pct: 67 });
});

test('before the first bar only the UTC day\'s CVD votes; a steady rise with a bid-heavy book leans Up', () => {
  const empty = new CandleSession(0, 100_000, ctx).snapshot();
  assert.equal(votesOf(empty).length, VOTES);
  assert.deepEqual(sectionOf(empty), { up: 1, down: 0, pct: 100 }, 'the day\'s delta before the candle is +50');
  assert.equal(sectionOf(new CandleSession(0, 100_000, { ...ctx, priorDayDelta: null }).snapshot()).pct, null);
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  for (let i = 0; i < 900; i++) {
    const c = 100_000 + i;
    s.addBar(bar(i, o, c, 0.1, 0.07));
    s.addBook(depth(c, 2, 1), i * 1000 + 400);
    o = c;
  }
  const sec = sectionOf(s.snapshot());
  assert.ok(sec.up > sec.down && sec.pct > 80, JSON.stringify(sec));
});

test('votes are always +1, −1, 0 or none, with any data shape', () => {
  let x = 11;
  const r = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const s = new CandleSession(0, 100_000, ctx);
  let p = 100_000, o = p;
  for (let i = 0; i < 900; i++) {
    p += (r() - 0.5) * 60;
    const v = r() < 0.1 ? 0 : r() * 0.8;
    s.addBar(bar(i, o, p, v, v * r(), Math.round(r() * 9)));
    if (i % 7) s.addBook(depth(p, 0.5 + r() * 3, 0.5 + r() * 3), i * 1000 + 300);
    o = p;
    if (i % 60 === 0) {
      const votes = votesOf(s.snapshot());
      assert.equal(votes.length, VOTES);
      for (const d of votes) assert.ok([1, -1, 0, null].includes(d), String(d));
      const { up, down, pct } = sectionOf(s.snapshot());
      if (up + down) assert.equal(pct, Math.round((up / (up + down)) * 100));
    }
  }
});
