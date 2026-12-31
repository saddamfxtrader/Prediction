import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trendHistory, trendAhead, TREND_DEPTHS, TREND_LENGTH, TREND_NOISE, TREND_WARM, TREND_USUAL, TREND_ATR } from '../src/analyzers/trend.js';
import { nextSwing, measuresOf, chancesOf, sureSide, percent, SURE_TURN, SURE_LENGTH, SURE_ON, SURE_GIVE, SURE_AGAINST, SURE_MEASURES } from '../src/analyzers/trendSure.js';
import { SURE_TREES } from '../src/analyzers/trendSureTable.js';
import { trendBias, trendOutput, cardSteps, HINT_ON, HINT_OFF, SOUND_QUIET } from '../src/analyzers/trendBias.js';
import { atrSeries } from '../src/analyzers/range.js';
import { TrendFeed } from '../src/data/trendFeed.js';
import { drawPip, trendOf, chartOf, smcOf, TREND_COLORS } from '../src/ui/pipDraw.js';

/*
 * How sure a side is (src/analyzers/trendSure.js): the chance of up and down, and CONFIRMED, the second grade of a side, made of them. Held
 * against the study's own program (mockups/confirmed-2/README.md), and what the card says of it (src/ui/adxCard.js). On the chart's lines:
 * tests/m5CardsOnChart.test.js.
 *
 * What must hold: it is the measured formula and no other; nothing repaints, nothing looks ahead; never on WAIT, on a depth without a side,
 * or on the running candle; unknown is never confirmed; and a card without it is drawn as it was before.
 *
 * Until v75 CONFIRMED was a rule of six conditions (now only in mockups/adx-v2/lib/confirmed.js, to compare with). The owner asked for a better one, so what
 * the tests of that rule stood for has changed. Each old question and what became of it:
 *  - it is the measured rule: still asked, of the new formula, and now against another program (Python) instead of a second copy in JavaScript;
 *  - the rule the long way (Strong, not running out, near a fresh best): those conditions are gone. In their place: the eight measures and the limits, the long way;
 *  - every condition of a depth's own part is needed: gone with the conditions. In its place: what makes a side sure and what ends it;
 *  - never against the next larger depth or timeframe: no condition any more, a timeframe's chances come from its own candles only. In its place: just that is
 *    asked. For the answer it still holds: M15 against M5 is WAIT (asked at the feed, as before), and WAIT is never confirmed;
 *  - the swing, the mirror image, no repaint, the answer, the feed, the card: asked as before.
 *
 * v77: the owner asked for a larger percent, for a hint from 70 % on and for a sound when the card becomes CONFIRMED. The percent now stands in its own end of the box,
 * half way up, so it must be clear of both words beside it (it was asked of the one on its own height); its ink is the dark one on the hint too, whose end of the
 * box is filled. New: when the hint is on and when the sound comes (cardSteps, the feed's card), and what the hint looks like.
 */
const DATA = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8'));
const CHECK = JSON.parse(readFileSync(new URL('../mockups/confirmed-2/data/check.json', import.meta.url), 'utf8'));
const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, IDS = ['M1', 'M5', 'M15'];
/** Real BTC/USDT candles, December 2026. */
const REAL = Object.fromEntries(IDS.map((id) => [id, DATA[id].map(([t, o, h, l, c]) => ({ t, o, h, l, c }))]));
const newest = (H) => H.rows.at(-1), sures = (r) => TREND_DEPTHS.map((d) => r[d].confirmed), told = (r) => TREND_DEPTHS.map((d) => [r[d].up, r[d].down, r[d].confirmed]);
const done = (id, now, keep = 999) => REAL[id].filter((b) => b.t + MS[id] <= now).slice(-keep);
/** The three histories as the feed has them at a time. */
const at = (now) => Object.fromEntries(IDS.map((id) => [id, trendHistory(done(id, now), id)]));
const NOW = Date.parse('2026-12-18T00:00:00Z');

// ---------- the formula ----------

test('the chances are the measured ones: on real candles, every depth of every timeframe, as the study\'s own program says', () => {
  const off = [];
  for (const id of IDS) {
    const rows = trendHistory(REAL[id].slice(-CHECK.keep), id).rows.slice(-CHECK.last);
    for (const d of TREND_DEPTHS) rows.forEach((r, i) => off.push(Math.abs(r[d].up - CHECK[id][d][i][0]), Math.abs(r[d].down - CHECK[id][d][i][1])));
  }
  assert.equal(off.length, 9 * 2 * CHECK.last);
  // (the table's limits are written with three digits: a measure that falls between a limit and its rounding takes the other branch, now and then)
  assert.ok(off.filter((x) => x > 0.01).length <= 0.02 * off.length, `${off.filter((x) => x > 0.01).length} of ${off.length} differ`);
  assert.ok(Math.max(...off) < 0.12, `${Math.max(...off)}`);
});

test('the eight measures, the long way', () => {
  let n = 0;
  for (const id of IDS) {
    const list = done(id, NOW), atr = atrSeries(list, TREND_ATR), H = trendHistory(list, id);
    for (const d of TREND_DEPTHS) {
      const len = TREND_LENGTH[d], k = 2 / (len + 1), ema = [];
      list.forEach((b, i) => ema.push(i ? ema[i - 1] + k * (b.c - ema[i - 1]) : b.c));
      for (let i = TREND_WARM; i < list.length; i += 7) {
        const usual = atr.slice(i - TREND_USUAL + 1, i + 1).sort((p, q) => p - q)[TREND_USUAL / 2], unit = usual * Math.sqrt(len) * TREND_NOISE[id][d];
        const w = list.slice(i - len + 1, i + 1), hi = Math.max(...w.map((b) => b.h)), lo = Math.min(...w.map((b) => b.l)), c = list[i].c, way = c - list[i - len].c;
        const steps = w.reduce((s, b, j) => s + Math.abs(b.c - list[i - len + j].c), 0), r = H.rows[i - TREND_WARM][d];
        const half = { dir: 1, hi: 107, hiAt: i, lo: 100, loAt: i - 9 }, whole = { dir: -1, hi: 107, hiAt: i - 30, lo: 95, loAt: i - 4 };
        const got = measuresOf(list, i, { n: len, unit, ema: ema[i], v: r.v, half, whole, turn: 10, length: 26 });
        const want = [(c - ema[i]) / unit, (ema[i] - ema[i - 1]) / usual * Math.sqrt(len) / TREND_NOISE[id][d], ((c - lo) - (hi - c)) / (hi - lo), way / steps, way / unit, (hi - lo) / unit, 7 / 5, -4 / 26];
        got.forEach((x, j) => assert.ok(Math.abs(x - want[j]) < 1e-9, `${id} ${d} ${SURE_MEASURES[j]}: ${x}, ${want[j]}`));
        n++;
      }
    }
  }
  assert.ok(n > 500, `${n}`);
  const flat = Array.from({ length: 6 }, () => ({ h: 5, l: 5, c: 5 })), none = { dir: 0, hi: 5, hiAt: 0, lo: 5, loAt: 0 };
  assert.ok(measuresOf(flat, 5, { n: 4, unit: 1, ema: 5, v: 0, half: none, whole: none, turn: 1, length: 7 }).every((x) => x === 0 || Object.is(x, -0)), 'a market that does not move: nothing, never NaN');
});

test('the table: whole and in range; the chances stay between 0 and 1, up and down change places when every sign turns, and nothing that speaks for a side makes it less likely', () => {
  const size = (q) => { if (typeof q === 'number') { assert.ok(Math.abs(q) < 1); return 1; } assert.equal(q.length, 4); assert.ok(Number.isInteger(q[0]) && SURE_MEASURES[q[0]] && Number.isFinite(q[1])); return size(q[2]) + size(q[3]); };
  assert.equal(SURE_TREES.length, 40);
  assert.ok(SURE_TREES.every((t) => size(t) <= 8));
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), wide = SURE_MEASURES.indexOf('wide'), fresh = SURE_MEASURES.indexOf('fresh');
  for (let k = 0; k < 3000; k++) {
    const x = SURE_MEASURES.map((m, j) => (j === wide ? 4 * rnd() : j === 2 || j === 3 ? 2 * rnd() - 1 : 5 * rnd() - 2.5)), p = chancesOf(x), q = chancesOf(x.map((v, j) => (j === wide ? v : -v)));
    assert.ok(p.up > 0 && p.up < 1 && p.down > 0 && p.down < 1);
    assert.deepEqual([q.up, q.down], [p.down, p.up]);
    const j = Math.floor(8 * rnd()); if (j === wide || j === fresh) continue;
    const more = chancesOf(x.map((v, i) => (i === j ? v + rnd() : v)));
    assert.ok(more.up >= p.up - 1e-12 && more.down <= p.down + 1e-12, `${SURE_MEASURES[j]} at ${x}`);
  }
});

test('a side is confirmed from its limit on and until it has given back SURE_GIVE; the other side\'s chance counts against it twice; the other side only when it reaches the limit itself', () => {
  for (const d of TREND_DEPTHS) {
    const on = SURE_ON[d], ask = (was, side, p, o = 0) => sureSide(was, side > 0 ? { up: p, down: o } : { up: o, down: p }, d);
    for (const side of [1, -1]) {
      assert.deepEqual([ask(0, side, on), ask(0, side, on - 0.001)], [side, 0]);
      assert.deepEqual([ask(side, side, on - SURE_GIVE + 1e-9), ask(side, side, on - SURE_GIVE - 0.001)], [side, 0]);
      assert.deepEqual([ask(0, side, on + 0.1, 0.1 / SURE_AGAINST - 1e-9), ask(0, side, on + 0.1, 0.1 / SURE_AGAINST + 0.001)], [side, 0]);
      assert.equal(ask(-side, side, on + 0.05), side, 'at once from one to the other');
      assert.equal(ask(-side, side, on - 0.05), 0);
    }
  }
  assert.deepEqual([0, 0.004, 0.5, 0.876, 0.999, 1].map(percent), [1, 1, 50, 88, 99, 99]);
});

test('on real candles a side is confirmed exactly where its chances say so, and only on a depth that has that side', () => {
  let yes = 0, n = 0, no = 0;
  for (const id of IDS) for (const d of TREND_DEPTHS) {
    let was = null;
    for (const r of trendHistory(done(id, NOW), id).rows) {
      const s = r[d], score = Math.max(s.up - SURE_AGAINST * s.down, s.down - SURE_AGAINST * s.up), side = s.up > s.down ? 1 : -1;
      n++;
      if (s.confirmed) { yes++; assert.equal(s.side, side); assert.ok(score >= SURE_ON[d] - SURE_GIVE); if (was !== null && was < SURE_ON[d] - SURE_GIVE) assert.ok(score >= SURE_ON[d], 'it begins at the limit'); }
      else if (score >= SURE_ON[d]) { no++; assert.notEqual(s.side, side, 'sure enough and not confirmed: only when the engine has another side, or none'); }
      was = score;
    }
  }
  assert.ok(yes > 250 && n > 4000 && no < yes, `${yes} of ${n}, ${no}`);
});

test('the swing: it follows the best, turns only once price is more than `turn` back from it; before its first turn it has no way and follows both ends; not known how far: it never turns', () => {
  const b = (h, l) => ({ h, l }), run = (list, turn = 10) => { let w = null; return list.map((x, i) => (w = nextSwing(w, x, i, turn))); };
  const w = run([b(100, 99), b(104, 101), b(103, 95), b(102, 93.9), b(99, 95), b(98, 94), b(98, 93.95), b(97, 90), b(99.9, 95), b(100.1, 96), b(103, 99), b(102, 93), b(102, 92.9)]);
  assert.deepEqual(w.map((q) => q.dir), [0, 0, 0, 0, 0, 0, -1, -1, -1, 1, 1, 1, -1], 'exactly `turn` back (the 6th, the 12th) is not enough');
  assert.deepEqual([w[5].hi, w[5].lo], [104, 93.9]);
  assert.deepEqual([w[7].lo, w[7].loAt, w[10].hi, w[10].hiAt, w[12].lo, w[12].loAt], [90, 7, 103, 10, 92.9, 12]);
  assert.equal(run([b(100, 99), b(150, 99), b(150, 1)], NaN).at(-1).dir, 0);
  const seen = JSON.stringify(w[7]); nextSwing(w[7], b(99, 80), 8, 10); assert.equal(JSON.stringify(w[7]), seen, 'the swing given is not changed');
});

test('upside down candles give the mirror image', () => {
  const flip = (l) => l.map((b) => ({ t: b.t, o: 2e5 - b.o, c: 2e5 - b.c, h: 2e5 - b.l, l: 2e5 - b.h })), grades = (f) => {
    return ['M15', 'M5'].map((id) => trendHistory(f(done(id, NOW)), id)).map((H) => H.rows.map((r) => TREND_DEPTHS.map((d) => (r[d].confirmed ? r[d].side : 0))));
  };
  const a = grades((l) => l), b = grades(flip);
  assert.deepEqual(b.map((H) => H.map((r) => r.map((x) => -x || 0))), a);
  assert.ok(a.flat(2).filter(Boolean).length > 100);
});

// ---------- a timeframe's own candles, and only those that are finished ----------

/** A history of rows made by hand: Main's side at each, as the engine gives them. */
const S = (side, o = {}) => ({ v: side, side, was: side, to: 0, level: 3 * side, phase: side ? 'steady' : 'flat', way: null, fast: 0, last: side, age: 4, more: false, strength: side ? 70 : 12, hit: false, up: null, down: null, confirmed: false, ...o });
const row = (t, micro, middle, main, o = {}) => ({ t, micro: S(micro, o.micro), middle: S(middle, o.middle), main: S(main, o.main) });
test('no repaint, no lookahead: what was said when a candle closed is what every later history says of it, chances and all, up to the oldest one it still shows', () => {
  const last = at(NOW), said = Object.fromEntries(IDS.map((id) => [id, new Map(last[id].rows.map((r) => [r.t, told(r)]))]));
  let n = 0;
  for (let k = 1; k <= 60; k++) {
    const H = at(NOW - k * 35 * MS.M1);
    for (const id of IDS) for (const r of H[id].rows.slice(-40)) { const now = said[id].get(r.t); if (now) { assert.deepEqual(told(r), now, `${id} ${new Date(r.t).toISOString()}`); n++; } }
  }
  assert.ok(n > 4000, `${n}`);
  const G = last.M5, ahead = trendAhead(G, { t: G.t + MS.M5, c: done('M5', NOW).at(-1).c });
  assert.ok(G.rows.some((r) => r.main.confirmed));
  assert.deepEqual(told(ahead), TREND_DEPTHS.map(() => [null, null, false]), 'the running candle has no chance and is never confirmed');
});

// ---------- the answer, the output, the feed ----------

test('the answer is confirmed only with a side, and only by M5\'s Main; WAIT never is', () => {
  const sure = { main: { confirmed: true, up: 0.876, down: 0.05 } }, up = row(1, 1, 1, 1, sure), ask = (M5, M15) => { const b = trendBias({ M5, M15 }); return [b.side, b.confirmed]; };
  assert.deepEqual(ask(up, row(1, 1, 1, 1)), [1, true]);
  assert.deepEqual(ask(row(1, -1, -1, -1, sure), row(1, 0, 0, 0)), [-1, true]);
  assert.deepEqual(ask(row(1, 1, 1, 1, { micro: { confirmed: true }, middle: { confirmed: true } }), row(1, 1, 1, 1, sure)), [1, false]);
  for (const [M5, M15] of [[up, null], [null, up], [up, row(1, 1, 1, -1)], [row(1, 1, -1, 1, sure), up], [row(1, 1, 1, 1, { main: { confirmed: true, phase: 'ending' } }), up]]) assert.deepEqual(ask(M5, M15), [0, false]);
  const how = (M5, M15) => trendBias({ M5, M15 }).sure, two = { main: { up: 0.31, down: 0.624 } };
  assert.deepEqual([how(up, up), how(row(1, 1, 1, 1, two), up), how(row(1, -1, -1, -1, two), row(1, 0, 0, 0)), how(row(1, 1, 1, 1), up)], [88, 31, 62, null], 'the chance of the side it says, whatever it is');
  assert.deepEqual([how(up, null), how(up, row(1, 1, 1, -1)), how(row(1, 1, -1, 1, sure), up)], [null, null, null], 'WAIT has none');
  const out = trendOutput({ M1: null, M5: up, M15: up });
  assert.deepEqual([out.sure, out.M5.main.up, out.M5.main.down, out.M5.micro.up], [88, 88, 5, null]);
  assert.deepEqual([out.bias, out.confirmed, out.M5.main.confirmed, out.M5.micro.confirmed], ['BULL', true, true, false]);
  assert.throws(() => { out.confirmed = false; }, TypeError);
});

test('feed: the grades are in the card\'s rows and the chart\'s, worked out once; M5\'s are its own whatever M15 does, but the answer waits at once when M15 turns against it', () => {
  const src = readFileSync(new URL('../src/analyzers/trendSure.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /rest\.js|fetch\(/, 'no data of its own');
  assert.deepEqual(src.match(/^import .*$/gm), ["import { SURE_TREES } from './trendSureTable.js';"]);
  const state = () => ({ M1: { candles: done('M1', NOW) }, M15: { candles: done('M15', NOW) } }), m5 = { history: done('M5', NOW), running: null };
  const structures = { state: state() }, feed = new TrendFeed({ structures }), a = feed.value({ now: NOW, m5 }), H = at(NOW);
  for (const id of IDS) assert.deepEqual(a.rows[id], newest(H[id]), id);
  assert.equal(a.rows.M5.main.confirmed, true, 'a moment with a confirmed M5 Main');
  assert.deepEqual([feed.output().confirmed, feed.output().bias, feed.output().sure], [true, 'BEAR', percent(a.rows.M5.main.down)]);
  assert.deepEqual(a.adx.rows, H.M5.rows);
  assert.equal(feed.value({ now: NOW + 500, m5 }).adx.rows, a.adx.rows, 'nothing new: the same rows');
  // the same M15 candles after a rise as steep as it takes
  const up = done('M15', NOW).map((b, i) => { const f = i < 900 ? 1 : 1 + (i - 899) * 0.01; return { t: b.t, o: b.o * f, h: b.h * f, l: b.l * f, c: b.c * f }; });
  structures.state = { ...state(), M15: { candles: up } };
  const b = feed.value({ now: NOW + 1000, m5 });
  assert.equal(b.rows.M15.main.side, 1);
  assert.equal(b.rows.M5, a.rows.M5, 'the very same row');
  assert.deepEqual([feed.output().bias, feed.output().confirmed, feed.output().sure], ['WAIT', false, null]);
  structures.state = { ...state(), M15: null };
  feed.value({ now: NOW + 2000, m5 });
  assert.deepEqual([feed.output().bias, feed.output().confirmed, feed.output().reason], ['WAIT', false, 'NO DATA'], 'M15 unknown');
});

// ---------- the hint and the sound ----------

/** M5 candles from a quarter of an hour on, each [side, percent, confirmed], and the M15 candles without a side that go with them; late: the newest M15 one is not there yet. */
const Q = Date.parse('2026-12-10T00:00:00Z');
const run = (list, late = false) => {
  const m5 = list.map(([side, p = 0, confirmed = false], i) => row(Q + i * MS.M5, side, side, side, { main: { confirmed, up: side > 0 ? p / 100 : 0.01, down: side < 0 ? p / 100 : 0.01 } }));
  const last = Math.floor((m5.at(-1).t + MS.M5) / MS.M15) * MS.M15 - MS.M15, m15 = [];
  for (let t = Q - MS.M15; t <= last - (late ? MS.M15 : 0); t += MS.M15) m15.push(row(t, 0, 0, 0));
  return cardSteps(m5, m15);
};
/** The same after each candle of the list. */
const story = (list) => list.map((_, i) => run(list.slice(0, i + 1)));

test('the hint: on from 70 %, kept until under 65 %, off with the side or its turn, never together with CONFIRMED, and still on after it', () => {
  assert.deepEqual([HINT_ON, HINT_OFF, SOUND_QUIET], [70, 65, 12]);
  const hints = (list) => story(list).map((q) => q.hint);
  assert.deepEqual(hints([[1, 69], [1, 70], [1, 66], [1, 65], [1, 64], [1, 69], [1, 71]]), [false, true, true, true, false, false, true]);
  assert.deepEqual(hints([[1, 80], [0], [1, 68], [-1, 68], [-1, 75], [1, 66]]), [true, false, false, false, true, false], 'another side, or none between: from the start again');
  assert.deepEqual(hints([[-1, 88, true], [-1, 67], [-1, 60], [-1, 62, true], [-1, 66], [-1, 64]]), [false, true, false, false, true, false]);
  assert.deepEqual(cardSteps(), { hint: false, sound: 0 }); assert.deepEqual(cardSteps([], []), { hint: false, sound: 0 });
});

test('the sound: at the candle that makes a side CONFIRMED and no other; the same side not again within an hour of its last end, the other side at once; the hint has none', () => {
  const Y = [1, 90, true], N = [1, 72], S = [-1, 90, true], sounds = (list) => story(list).flatMap((q, i) => (q.sound ? [[i, q.sound]] : []));
  assert.deepEqual(sounds([N, N, Y, Y, Y, N]), [[2, 1]]);
  assert.deepEqual(sounds([N, Y, ...Array(11).fill(N), Y]), [[1, 1]], '55 minutes after its end: silent');
  assert.deepEqual(sounds([N, Y, ...Array(12).fill(N), Y]), [[1, 1]], 'an hour: silent');
  assert.deepEqual(sounds([N, Y, ...Array(13).fill(N), Y]), [[1, 1], [15, 1]], 'longer: it sounds');
  assert.deepEqual(sounds([N, Y, ...Array(8).fill(N), Y, ...Array(8).fill(N), Y]), [[1, 1]], 'counted from the last one, silent or not');
  assert.deepEqual(sounds([Y, N, S, S, [0], Y]), [[0, 1], [2, -1], [5, 1]], 'the other side: at once');
  // M15's candle comes a moment after M5's: the sound waits for it
  const list = [N, N, N, N, N, Y];
  assert.deepEqual(run(list, true), { hint: false, sound: 0 }); assert.equal(run(list).sound, 1);
  assert.equal(run(list.slice(1), true).sound, 0); // (between two M15 closes the newest one has long been there: late by a whole candle is a gap)
});

test('on real candles the hint and the sound are what the rules say, the long way, for BULL and BEAR, and never change afterwards', () => {
  const m5 = trendHistory(REAL.M5, 'M5').rows.slice(-2600), m15 = trendHistory(REAL.M15, 'M15').rows, by = new Map(m15.map((r) => [r.t, r]));
  const says = m5.map((r) => trendBias({ M5: r, M15: by.get(Math.floor((r.t + MS.M5) / MS.M15) * MS.M15 - MS.M15) ?? null }));
  const first = m5.findIndex((r) => r.t >= m15[0].t + 3 * MS.M15), seen = { hint: 0, 1: 0, '-1': 0 };
  for (let i = Math.max(first, 300); i < m5.length; i++) {
    const b = says[i], got = cardSteps(m5.slice(Math.max(0, i - 299), i + 1), m15.filter((r) => r.t <= m5[i].t));
    // back over the candles of the same side at 65 % or more (or confirmed) to one that puts it on
    let j = i, on = false;
    while (!on && b.side && says[j]?.side === b.side && (says[j].confirmed || says[j].sure >= 65)) { on = says[j].confirmed || says[j].sure >= 70; j--; }
    assert.equal(got.hint, on && !b.confirmed, `${new Date(m5[i].t).toISOString()} hint`);
    const sure = (k) => says[k].confirmed && says[k].side === b.side, starts = b.confirmed && !sure(i - 1);
    let k = i - 1;
    while (k >= i - 13 && !says[k].confirmed) k--;
    assert.equal(got.sound, starts && !(k >= i - 13 && sure(k)) ? b.side : 0, `${new Date(m5[i].t).toISOString()} sound`);
    seen.hint += got.hint; if (got.sound) seen[got.sound]++;
  }
  assert.ok(seen.hint > 100 && seen[1] >= 3 && seen[-1] >= 3, JSON.stringify(seen));
});

test('feed: the card\'s hint and sound, from the same candles as the answer, worked out once; the sound only while its candle is the newest closed one', () => {
  const all = trendHistory(REAL.M5, 'M5').rows, m15 = trendHistory(REAL.M15, 'M15').rows;
  let i = all.length - 1;
  while (!cardSteps(all.slice(0, i + 1), m15.filter((r) => r.t <= all[i].t)).sound || (all[i].t + MS.M5) % MS.M15) i--; // the last sound that came with an M15 close
  const t = all[i].t, now = t + MS.M5 + 2000, m5 = { history: done('M5', now) }, structures = { state: { M15: { candles: done('M15', now - MS.M15) } } }, feed = new TrendFeed({ structures });
  assert.equal(feed.card({ now, m5 }).sound, null, 'M15 is not there yet');
  structures.state = { M15: { candles: done('M15', now) } };
  const { side } = trendBias(feed.value({ now, m5 }).rows), a = feed.card({ now, m5 }), kept = feed.steps;
  assert.deepEqual(a, { hint: false, sound: { t, dir: side } });
  assert.deepEqual(feed.card({ now: now + 60_000, m5 }), a); assert.equal(feed.steps, kept, 'worked out once');
  assert.equal(feed.card({ now: now + MS.M5, m5 }).sound, null, 'the next candle has closed: too late');
  assert.deepEqual(new TrendFeed({ structures }).card({ now, m5 }), a, 'a page opened now says the same');
  for (const [s, q] of [[structures, null], [{ state: {} }, m5], [null, null]]) assert.deepEqual(new TrendFeed({ structures: s }).card({ now, m5: q }), { hint: false, sound: null });
  // src/main.js: the feed's sound to the speaker the breakout has too
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /const speaker = new Speaker\(\), breakoutSound = new BreakoutSound\(\{ speaker \}\), confirmedSound = new ConfirmedSound\(\{ speaker \}\);/);
  assert.match(main, /breakoutSound\.check\(m5\.session, m5\.tf\.ms, chaseNow\(.*\)\);\n  if \(CONFIRMED_SOUND\) confirmedSound\.check\(trends\.card\(\{ now: market\.now\(\), m5: m5Candles\(m5\) \}\)\.sound\);/, 'the breakout first');
});

// ---------- the card ----------

/** A 2D context that records every call with the inks it is made in. */
function recorder() {
  const calls = [], c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: 'left', calls };
  c.measureText = (s) => ({ width: String(s).length * 0.6 * parseFloat(/([\d.]+)px/.exec(c.font)[1]) });
  let path = [];
  for (const k of ['fillRect', 'fillText', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'setLineDash', 'fill', 'stroke', 'save', 'restore', 'rect', 'clip', 'setTransform', 'clearRect', 'strokeText']) c[k] = (...a) => {
    if (k === 'beginPath') path = []; else if (/To$|arc|rect/.test(k)) path.push([k, ...a]);
    if (/^fill|^stroke/.test(k)) calls.push({ k, a, path: path.slice(), fill: c.fillStyle, ink: c.strokeStyle, w: c.lineWidth, font: c.font, align: c.textAlign });
  };
  return c;
}
const FRAMES = [[1280, 720], [960, 960], [720, 1280], [1280, 536], [536, 1280], [260, 175]];
function card(rows, [width, height] = FRAMES[0], hint = null) {
  const c = recorder(), L = drawPip(c, { live: true, chart: chartOf([], null), smc: smcOf(null), trend: trendOf(rows, hint) }, { width, height, radius: 60 }), r = L.rows[1];
  const inside = (q) => (q.k === 'fillText' ? q.a[2] >= r.y && q.a[2] <= r.y + r.h : q.path.length && q.path.every((p) => p[2] >= r.y - 1 && p[2] <= r.y + r.h + 1));
  return { r, line: L.line, calls: c.calls.filter(inside), all: c.calls };
}
const SURE = { main: { confirmed: true, up: 0.88, down: 0.88 } }, T = TREND_COLORS;

test('the card: a confirmed side fills its box whole and says ✓ CONFIRMED in the place of the reason, for BULL and BEAR, at every shape inside its box', () => {
  for (const side of [1, -1]) for (const frame of FRAMES) {
    const M5 = row(1, side, side, side, SURE), M15 = row(1, side, side, side), { calls } = card({ M1: null, M5, M15 }, frame), at = `${side} @ ${frame}`;
    const texts = calls.filter((q) => q.k === 'fillText'), say = (s) => texts.find((q) => q.a[0] === s), box = calls.find((q) => q.k === 'fill' && q.path.length > 4), xs = box.path.flatMap((p) => [p[1], p[3]].filter(Number.isFinite));
    assert.equal(box.fill, T[side > 0 ? 'bull' : 'bear'], `${at}: the whole colour`);
    const word = say('CONFIRMED'), name = say(side > 0 ? 'BULL SIDE ONLY' : 'BEAR SIDE ONLY');
    assert.ok(word && name && !say('M5 + M15'), at);
    for (const q of [word, name]) {
      assert.equal(q.fill, T.onSide);
      const width = q.a[0].length * 0.6 * parseFloat(/([\d.]+)px/.exec(q.font)[1]);
      assert.ok(q.a[1] >= Math.min(...xs) && q.a[1] + width <= Math.max(...xs), `${q.a[0]} in its box: ${at}`);
    }
    const tick = calls.filter((q) => q.k === 'stroke' && q.ink === T.onSide && q.path.length === 3);
    assert.equal(tick.length, 1, 'the tick is a path, not a letter of a font');
    assert.ok(Math.max(...tick[0].path.map((p) => p[1])) < word.a[1], 'left of the word');
  }
});

test('the card: how sure the side is stands at the box\'s right, clear of the words beside it, at every shape; WAIT has no number', () => {
  const wide = (q) => { const w = q.a[0].length * 0.6 * parseFloat(/([\d.]+)px/.exec(q.font)[1]), x = q.align === 'right' ? q.a[1] - w : q.a[1]; return [x, x + w]; };
  for (const frame of FRAMES) for (const side of [1, -1]) for (const confirmed of [true, false]) for (const phase of ['steady', 'ending']) for (const p of [0.07, 0.784, 1]) {
    const M5 = row(1, side, side, side, { main: { confirmed, up: side > 0 ? p : 0.02, down: side > 0 ? 0.02 : p } }), { calls } = card({ M1: null, M5, M15: row(1, side, side, side, { main: { phase } }) }, frame), at = `${side} ${confirmed} ${p} @ ${frame}`;
    const box = calls.find((q) => q.k === 'fill' && q.path.length > 4), xs = box.path.flatMap((o) => [o[1], o[3]].filter(Number.isFinite)), texts = calls.filter((q) => q.k === 'fillText' && q.a[1] <= Math.max(...xs)), num = texts.filter((q) => /%$/.test(q.a[0]));
    assert.deepEqual(num.map((q) => q.a[0]), [`${percent(p)}%`], at);
    assert.equal(num[0].fill, confirmed || p > 0.7 ? T.onSide : T.text);
    const [from, to] = wide(num[0]), size = (q) => parseFloat(/([\d.]+)px/.exec(q.font)[1]);
    assert.ok(to <= Math.max(...xs), at);
    const beside = texts.filter((q) => q !== num[0]);
    assert.equal(beside.length, 2, `${at}: the answer and under it the reason`);
    for (const q of beside) { assert.ok(wide(q)[1] <= from, `${q.a[0]} runs into the number: ${at}`); assert.ok(size(q) < size(num[0]), 'the number is the largest'); }
  }
  for (const M5 of [row(1, 0, 0, 0, SURE), row(1, 1, -1, 1, SURE), row(1, 1, 1, 1, { main: { phase: 'ending', up: 0.6, down: 0.1 } }), row(1, 1, 1, 1)]) {
    const { calls } = card({ M1: null, M5, M15: row(1, 1, 1, 1) }), m1 = calls.find((q) => q.k === 'fillText' && q.a[0] === 'M1').a[1];
    assert.ok(!calls.some((q) => q.k === 'fillText' && /%/.test(q.a[0]) && q.a[1] < m1), 'none in the answer (M5\'s own, further right, says something else: tests/trendSoon.test.js)');
  }
});

test('the card: the hint fills the percent\'s end of the box, behind the number and nothing else, for BULL and BEAR, at every shape; a plain side, CONFIRMED and WAIT have none', () => {
  const rows = (side, p, confirmed = false) => ({ M1: null, M5: row(1, side, side, side, { main: { confirmed, up: side > 0 ? p : 0.02, down: side > 0 ? 0.02 : p } }), M15: row(1, side, side, side) });
  const answer = (list) => { const m1 = list.find((q) => q.k === 'fillText' && q.a[0] === 'M1').a[1]; return (q) => q.a[0] < m1; }; // (left of the timeframes: M5's chip has a bar of its own)
  const ends = (q) => q.calls.filter((x) => x.k === 'fillRect' && [T.bull, T.bear].includes(x.fill)).filter(answer(q.calls));
  for (const frame of FRAMES) for (const side of [1, -1]) {
    const c = recorder(), L = drawPip(c, { live: true, chart: chartOf([], null), smc: smcOf(null), trend: trendOf(rows(side, 0.75)) }, { width: frame[0], height: frame[1], radius: 60 }), r = L.rows[1], at = `${side} @ ${frame}`;
    const mine = c.calls.filter((q) => (q.k === 'fillRect' || q.k === 'fillText') && q.a[q.k === 'fillRect' ? 1 : 2] >= r.y && q.a[q.k === 'fillRect' ? 1 : 2] <= r.y + r.h), end = mine.filter((q) => q.k === 'fillRect' && q.fill === T[side > 0 ? 'bull' : 'bear']).filter(answer(mine));
    assert.equal(end.length, 1, at);
    const [x, y, w, h] = end[0].a, wide = (q) => { const n = q.a[0].length * 0.6 * parseFloat(/([\d.]+)px/.exec(q.font)[1]); return q.align === 'right' ? [q.a[1] - n, q.a[1]] : [q.a[1], q.a[1] + n]; };
    const num = mine.find((q) => q.a[0] === '75%'), words = mine.filter((q) => q.k === 'fillText' && ['BULL SIDE ONLY', 'BEAR SIDE ONLY', 'M5 + M15'].includes(q.a[0]));
    assert.ok(num.fill === T.onSide && wide(num)[0] > x && wide(num)[1] < x + w && num.a[2] > y && num.a[2] < y + h, at);
    assert.equal(words.length, 2); for (const q of words) assert.ok(wide(q)[1] <= x, `${q.a[0]} outside it: ${at}`);
  }
  // the feed's word counts, not the percent alone; without it from 70 on
  const has = (q, hint) => trendOf(q, hint).bias.hint;
  assert.deepEqual([has(rows(1, 0.67), true), has(rows(1, 0.67), false), has(rows(1, 0.67)), has(rows(-1, 0.70)), has(rows(-1, 0.694))], [true, false, false, true, false]);
  assert.deepEqual([has(rows(1, 0.9, true), true), has({ ...rows(1, 0.9), M15: null }, true), has(null, true)], [false, false, false], 'CONFIRMED has its own look, WAIT none');
  const line = (q, hint) => JSON.stringify(card(q, FRAMES[0], hint).calls);
  assert.notEqual(line(rows(1, 0.67), true), line(rows(1, 0.67), false)); assert.equal(line(rows(1, 0.9, true), true), line(rows(1, 0.9, true), false));
  assert.equal(ends(card(rows(1, 0.69))).length, 0);
});

test('the card: a confirmed depth has a white rim, in any timeframe and whatever the answer; an amber one only Main at risk or, without a Main, Middle running out', () => {
  const rims = (rows) => card(rows).calls.filter((q) => q.k === 'stroke' && q.path.length === 3 && q.ink !== T.onSide).map((q) => q.ink);
  const flat = row(1, 0, 0, 0);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1, { micro: { confirmed: true }, main: { confirmed: true } }) }), [T.sure, T.sure]);
  assert.deepEqual(rims({ M1: row(1, 1, -1, 0, { middle: { confirmed: true } }), M5: flat, M15: flat }), [T.sure]);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1, { micro: { phase: 'weakening' }, middle: { phase: 'weakening' }, main: { phase: 'weakening' } }) }), [], 'a normal pullback');
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1, { main: { phase: 'weakening', risk: true } }) }), [T.warn]);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 0, { micro: { phase: 'weakening' }, middle: { phase: 'weakening' } }) }), [T.warn]);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1, { main: { confirmed: true, risk: true } }) }), [T.sure]);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1) }), []);
});

test('the card: without a confirmed depth nothing in it is new, and what is confirmed changes only the card\'s own line', () => {
  const plain = card({ M1: row(1, 1, 0, -1), M5: row(1, 1, 1, 1), M15: row(1, 0, 1, 1) });
  assert.ok(!JSON.stringify(plain.calls).includes(T.onSide) && !plain.calls.some((q) => q.ink === T.sure), 'neither ink is used');
  assert.ok(plain.calls.some((q) => q.a[0] === 'M5 + M15'));
  const sure = card({ M1: row(1, 1, 0, -1), M5: row(1, 1, 1, 1, SURE), M15: row(1, 0, 1, 1) }), rest = (x) => x.all.filter((q) => !x.calls.includes(q));
  assert.deepEqual(rest(sure), rest(plain));
});
