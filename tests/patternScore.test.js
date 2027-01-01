import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE, FEWEST, FRAMES, HALF, LIFE, READ, RULE, STATES, WEIGHT, lifeOf, patternAnswer, readFrame, shareOf, strengthOf } from '../src/analyzers/patternScore.js';
import { CODES, SMALL, classicShapes, grade, hintOf, historiesOf, ramp } from '../src/analyzers/patternShapes.js';
import { MOVES, moveShapes, pivots } from '../src/analyzers/patternMoves.js';
import { ASKED, HINT_MS, LATE_MS, LONGEST_MS, PatternScoreFeed, RETRY_MS } from '../src/data/patternScoreFeed.js';
import { atrSeries } from '../src/analyzers/range.js';
import { REAL, walk } from './patternScenes.js';
import { M5, SCENES as S, T0, and, flip, heard, quiet, through } from './patternScoreScenes.js';

/*
 * The Pattern Engine: the patterns of one timeframe (src/analyzers/patternShapes.js, patternMoves.js), their life, what the six timeframes say together (src/analyzers/patternScore.js) and the data (src/data/patternScoreFeed.js), on
 * made-up candles whose prices are known by hand (tests/patternScoreScenes.js). Its card: tests/patternScoreCard.test.js. No test looks at what price did after a pattern: the score is no chance to win.
 */
const M1 = FRAMES.M1, file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), read = (C, ms = M5) => readFrame(C, ms), near = (a, b, e = 0.011) => assert.ok(Math.abs(a - b) < e, `${a} ${b}`);
/** Every pattern found in the candles, in the common form, with its life. */
const found = (C) => { const H = historiesOf(C); return [...classicShapes(C, H), ...moveShapes(C, atrSeries(C, 14))].map((P) => ({ ...P, L: lifeOf(P, C) })); };
const codes = (C) => [...new Set(found(C).map((P) => P.code))], of = (C, code) => found(C).filter((P) => P.code === code);
/** A scene is caught: its code, name, side and state, its trigger and its end; and its mirror, the other way round. */
function caught(C, [code, name, dir, st, trig, out], other) {
  const R = read(C); assert.ok(R, name); assert.deepEqual([R.code, R.name, R.dir, R.st], [code, name, dir, st]); if (dir) { near(R.trig, trig); near(R.out, out); } else { near(R.edges[0], trig); near(R.edges[1], out); }
  const F = read(flip(C)); assert.deepEqual([F.code, F.name, F.dir, F.st], [code, other ?? name, -dir || 0, st], `${name}: its mirror`); if (dir) { near(F.trig, 2000 - trig); near(F.out, 2000 - out); } else { near(F.edges[0], 2000 - out); near(F.edges[1], 2000 - trig); } near(F.q, R.q, 1e-9); return R;
}

test('the reversals of a chart: double, triple and head and shoulders, ready with the neckline as trigger and the shape\'s far end as invalidation, confirmed by a close beyond it', () => {
  caught(S.double([1030, 1015]), ['DBL', 'DOUBLE TOP', -1, 'ready', 990, 1050], 'DOUBLE BOTTOM'); caught(S.double([1030, 1015, 1000, 980]), ['DBL', 'DOUBLE TOP', -1, 'done', 990, 1050], 'DOUBLE BOTTOM');
  caught(S.triple(), ['TPL', 'TRIPLE TOP', -1, 'ready', 1010, 1080], 'TRIPLE BOTTOM'); caught(S.triple([1030, 1015, 1000]), ['TPL', 'TRIPLE TOP', -1, 'done', 1010, 1080], 'TRIPLE BOTTOM');
  caught(S.shoulders([1030, 1015]), ['H&S', 'HEAD & SHOULDERS', -1, 'ready', 990, 1050], 'INVERSE H&S'); caught(S.shoulders([1030, 1015, 1000, 980]), ['H&S', 'HEAD & SHOULDERS', -1, 'done', 990, 1050], 'INVERSE H&S');
  // near misses: the second top much lower, a middle top far over the others (then it is a head), a right shoulder nearly as high as the head
  assert.ok(!codes(through(quiet(), [8, 1040], [6, 1000], [6, 1018], [4, 1000])).includes('DBL')); assert.ok(!codes(S.triple([], [80, 125, 80])).includes('TPL')); assert.equal(read(S.triple([], [80, 125, 80])).code, 'H&S'); assert.ok(!codes(S.shoulders([1060, 1050], 1075)).includes('H&S'));
});

test('the pauses: flag, pennant, triangle, wedge; a triangle has no side until price leaves it', () => {
  caught(S.flag(), ['FLAG', 'BULL FLAG', 1, 'ready', 1094, 1056], 'BEAR FLAG'); const done = caught(S.flag([1080, 1088, 1100]), ['FLAG', 'BULL FLAG', 1, 'done', 1090, 1062], 'BEAR FLAG'); assert.equal(done.kind, 'cont');
  caught(S.pennant(), ['PENN', 'BULL PENNANT', 1, 'ready', 1080, 1071], 'BEAR PENNANT'); caught(S.pennant([1085, 1100]), ['PENN', 'BULL PENNANT', 1, 'done', 1078, 1060], 'BEAR PENNANT'); assert.ok(!codes(S.pennant()).includes('FLAG'), 'one pole, one pattern');
  caught(S.triangle('sym'), ['TRI', 'TRIANGLE', 0, 'ready', 1051, 1020]); caught(S.triangle('rise'), ['WDG', 'RISING WEDGE', 0, 'ready', 1116, 1060], 'FALLING WEDGE'); assert.ok(codes(S.triangle('asc')).includes('TRI'));
  caught(S.triangle('sym', [1060, 1080, 1090]), ['TRI', 'TRIANGLE', 1, 'done', 1051, 1020]);
  // near misses: no pole, a pole that is given back by more than half before the second high, edges that do not close in
  assert.ok(!codes(through(quiet(), [8, 1012], [5, 1000], [5, 1010], [2, 1004])).some((c) => ['FLAG', 'PENN'].includes(c))); assert.ok(!codes(through(quiet(), [5, 1100], [4, 1030], [4, 1090], [2, 1076])).some((c) => ['FLAG', 'PENN'].includes(c)));
  assert.ok(!codes(through(quiet(), [5, 1040], [6, 1000], [6, 1040], [6, 1000], [6, 1040], [2, 1030])).some((c) => ['TRI', 'WDG'].includes(c)));
});

test('the candles: pin bar, engulfing, star, inside bar: ready at their own close, confirmed by a later close beyond them; and the context decides what they are worth', () => {
  const pin = caught(S.hammer(), ['PIN', 'HAMMER', 1, 'ready', 941, 907], 'SHOOTING STAR'); assert.equal(pin.kind, 'rev'); caught(and(S.hammer(), [[939, 947, 936, 945]]), ['PIN', 'HAMMER', 1, 'done', 941, 907], 'SHOOTING STAR');
  caught(S.engulf(), ['ENG', 'BULL ENGULFING', 1, 'ready', 951, 920], 'BEAR ENGULFING'); caught(S.star(), ['STAR', 'MORNING STAR', 1, 'ready', 939, 907], 'EVENING STAR');
  caught(S.inside(), ['INS', 'INSIDE BAR', 0, 'ready', 1035, 995]); caught(and(S.inside(), [[1025, 1042, 1024, 1040]]), ['INS', 'INSIDE BAR', 1, 'done', 1035, 995]);
  // near misses: a whole body instead of the wick, a green candle that does not cover the red one, a third candle that hardly comes back, a candle that sticks out of its mother
  for (const [C, code] of [[S.hammer({ o: 915 }), 'PIN'], [S.engulf({ c: 934, h: 936 }), 'ENG'], [S.star({ c: 921, h: 925 }), 'STAR'], [S.inside({ h: 1037 }), 'INS']]) assert.ok(!codes(C).includes(code), code);
  // a hammer without a fall before it is no reversal: after a rise it is not one at all, and the less price has fallen the less its context gives
  assert.ok(!of(S.hanging(), 'PIN').some((P) => P.dir > 0)); assert.equal(pin.context.prior, 1); const slight = read(S.hammer({ o: 985, h: 989, l: 955, c: 987 }, through(quiet(), [4, 992]))); assert.equal(slight.code, 'PIN'); assert.ok(slight.context.prior < 0.8);
  // it waits six candles for its trigger, then its time is over; a close under its low is its failure
  const wait = (n) => of(and(S.hammer(), Array.from({ length: n }, () => [936, 940, 932, 935])), 'PIN')[0].L.st; assert.deepEqual([5, 6].map(wait), ['ready', 'old']); assert.equal(LIFE.wait, 6);
  const under = and(S.hammer(), [[939, 940, 900, 902]]); assert.equal(of(under, 'PIN')[0].L.st, 'fail'); const R = read(under); assert.deepEqual([R.code, R.st, R.dir, R.trig, R.context], ['PIN', 'fail', 0, null, null], 'a failure is told, and has no side');
});

test('what price does at a place: squeeze and the way out of it, breakout, failed breakout, sweep', () => {
  caught(S.squeeze(), ['SQZ', 'SQUEEZE', 0, 'ready', 1010, 990]); caught(and(S.squeeze(), [[1005, 1024, 1004, 1022]]), ['BRK', 'SQUEEZE BREAK', 1, 'done', 1010, 990]);
  const up = and(S.level(), [[1000, 1050, 999, 1048]]), back = and(S.level(), [[1000, 1046, 999, 1044], [1044, 1046, 1018, 1020]]); caught(up, ['BRK', 'BREAKOUT UP', 1, 'done', 1040, 990], 'BREAKOUT DOWN'); caught(back, ['FAKE', 'FAILED BREAKOUT', -1, 'done', 1040, 1046], 'FAILED BREAKDOWN');
  const swept = and(S.low(), [[985, 988, 952, 982]]); caught(swept, ['SWP', 'SWEEP OF LOWS', 1, 'ready', 988, 952], 'SWEEP OF HIGHS'); caught(and(swept, [[982, 997, 980, 995]]), ['SWP', 'SWEEP OF LOWS', 1, 'done', 988, 952], 'SWEEP OF HIGHS');
  // near misses: only four small candles, a box of candles as high as ever; a close that is only just beyond the level (the next one makes it a break); a wick beyond it; a wick that does not reach the low, one that closes under it
  assert.ok(!codes(S.squeeze(4)).includes('SQZ')); assert.ok(!codes(S.squeeze(8, 9)).includes('SQZ')); const just = [1000, 1046, 999, 1044]; assert.equal(of(and(S.level(), [just]), 'BRK').length, 0); assert.equal(of(and(S.level(), [just, [1044, 1048, 1040, 1043]]), 'BRK').length, 1, 'the second close beyond it in a row');
  assert.equal(of(and(S.level(), [[1000, 1046, 999, 1038]]), 'BRK').length + of(and(S.level(), [[1000, 1046, 999, 1038], [1038, 1040, 1018, 1020]]), 'FAKE').length, 0, 'a wick is no breakout, so there is none that fails');
  assert.equal(of(and(S.low(), [[985, 988, 962, 982]]), 'SWP').length + of(and(S.low(), [[985, 988, 952, 957]]), 'SWP').length, 0);
  // the breakout that price took back is over: it is not there beside the failed one
  const both = and(S.level(), [[1000, 1050, 999, 1048], [1048, 1049, 1018, 1020]]); assert.equal(of(both, 'BRK')[0].L.st, 'fail'); assert.equal(read(both).code, 'FAKE'); assert.deepEqual(pivots(S.level(), 1).slice(-2), [64, 74]);
  assert.equal(of(and(S.squeeze(), Array.from({ length: MOVES.squeeze.wait }, (_, i) => (i % 2 ? [1003, 1008, 1000, 1005] : [1005, 1008, 1000, 1003]))), 'SQZ')[0].L.st, 'old', 'nothing came of it');
});

test('a pattern\'s life goes one way: ready, done, over; its trigger and its end stay what they were when it was confirmed; it weighs less with every candle', () => {
  assert.deepEqual([...STATES], ['form', 'ready', 'done', 'fail', 'old']); const life = (tail) => of(S.double(tail), 'DBL')[0].L, on = (...x) => [1030, 1015, 1000, 980, ...x];
  assert.equal(life([1030, 1015, 1000]).st, 'ready'); assert.equal(life(on()).st, 'done'); assert.equal(life(on(985)).back, false); const back = life(on(985, 1000)); assert.deepEqual([back.st, back.back], ['done', true], 'back behind the trigger: it was confirmed, that stays, but it weighs half');
  assert.equal(life(on(1000, 1000, 1000, 1000, 1000)).st, 'done'); assert.equal(life(on(1000, 1000, 1000, 1000, 1000, 1000)).st, 'old', 'too long behind it'); assert.equal(life(on(1010, 1030, 1056)).st, 'fail', 'a close beyond its end'); assert.equal(life([1030, 1040, 1055]).st, 'fail', 'before it was confirmed');
  assert.equal(life(on(960, 945, 925)).st, 'old', 'its measured move is made'); assert.equal(life(on(...Array.from({ length: 23 }, (_, i) => 975 + (i % 2) * 5))).st, 'done'); assert.equal(life(on(...Array.from({ length: 24 }, (_, i) => 975 + (i % 2) * 5))).st, 'old', 'its time is over');
  for (const n of [1, 5, 12]) { const L = life(on(...Array.from({ length: n }, (_, i) => 975 + (i % 2) * 5))); assert.deepEqual([L.at, L.trig, L.out], [83, 990, 1050]); }
  const P = { code: 'DBL', q: 1 }, q = (st, age, more = {}) => strengthOf({ ...P, ...more }, { st, at: 100, back: false }, 100 + age); near(q('done', 0), 0.95); near(q('ready', 0), 0.7 * 0.95); near(q('done', HALF.big), 0.95 / 2); near(q('done', HALF.small, { code: 'PIN' }), 0.75 / 2); assert.equal(q('fail', 0), 0); assert.equal(q('old', 0), 0); near(strengthOf(P, { st: 'done', at: 100, back: true }, 100), 0.95 / 2);
  for (const c of CODES) assert.ok(BASE[c] > 0.5 && BASE[c] <= 1, c); assert.ok(SMALL.every((c) => CODES.includes(c))); assert.deepEqual([grade([1, 0]), grade([1, 1]), grade([1, 9], [1, -9]), ramp(5, 0, 10), ramp(-1, 0, 10), ramp(1, -0.5, -0.2)], [0.6, 1, 0.8, 0.5, 0, 1]);
});

test('nothing is taken back: candle by candle on real and made-up candles, a pattern once told of stays what it was, and a longer history says the same', () => {
  const order = { ready: 0, done: 1, fail: 2, old: 3 }; let told = 0;
  for (const C of [REAL.slice(0, 640), flip(walk(560, 7), 200_000).map((b) => ({ ...b }))]) {
    const said = new Map();
    for (let e = 420; e <= C.length; e += 1) {
      const B = C.slice(e - READ, e), last = B.length - 1, H = historiesOf(B);
      for (const P of [...classicShapes(B, H, last - 78), ...moveShapes(B, atrSeries(B, 14), last - 78)]) {
        const L = lifeOf(P, B), key = `${P.code}${P.dir}${B[P.i0].t}-${B[P.i1].t}`, was = said.get(key), at = B[L.at]?.t; told++;
        if (was) { assert.ok(order[L.st] >= order[was.st], `${key}: ${was.st} → ${L.st}`); if (was.st === 'done' && L.st === 'done') { assert.equal(at, was.at, key); near(L.trig, was.trig, 1e-6); near(L.out, was.out, 1e-6); } } said.set(key, { st: L.st, at, trig: L.trig, out: L.out });
      }
      if (e % 25 === 0 && e >= 500) { const view = (R) => [R.code, R.name, R.dir, R.st, R.q.toFixed(9), R.trig?.toFixed(6), R.out?.toFixed(6), R.back]; assert.deepEqual(view(read(C.slice(0, e))), view(read(B)), `${e}: as with more candles before`); }
    }
  }
  assert.ok(told > 2000, `${told}`);
  // a later candle of any kind does not touch what the earlier ones made: the found shapes are the same without it
  const C = REAL.slice(0, 400), a = moveShapes(C, atrSeries(C, 14)).map((P) => [P.code, P.dir, P.i0, P.i1, P.born]), D = and(C, [[C.at(-1).c, C.at(-1).c * 1.01, C.at(-1).c * 0.99, C.at(-1).c]]); assert.deepEqual(moveShapes(D, atrSeries(D, 14)).filter((P) => P.born < 400).map((P) => [P.code, P.dir, P.i0, P.i1, P.born]), a);
});

test('one timeframe: all measures are its own ATR\'s, so any price and any timeframe is read alike; nothing is guessed without candles; no pattern: what price does', () => {
  const C = S.double([1030, 1015, 1000, 980]), R = read(C); for (const [k, ms] of [[60, M1], [0.01, FRAMES.H4]]) { const X = read(C.map((b, i) => ({ t: i * ms, o: k * b.o, h: k * b.h, l: k * b.l, c: k * b.c })), ms); assert.deepEqual([X.code, X.dir, X.st], [R.code, R.dir, R.st]); near(X.q, R.q, 1e-9); near(X.trig / k, 990, 1e-6); }
  assert.equal(read(C.slice(-FEWEST + 1)), null); assert.equal(read(C.filter((_, i) => i !== C.length - 9)), null, 'a hole'); assert.equal(read(C.map((b, i) => (i === 70 ? { ...b, h: NaN } : b))), null); assert.equal(read(C.map((b) => ({ ...b, o: 5, h: 5, l: 5, c: 5 }))), null); for (const x of [null, undefined, []]) assert.equal(read(x), null);
  const flat = read(quiet()), rise = read(through(quiet(), [20, 1100])), fall = read(through(quiet(), [20, 900])); assert.deepEqual([flat.code, flat.name, flat.dir, flat.st, flat.edges], ['FLAT', 'SIDEWAYS', 0, 'none', [1010, 990]]); assert.deepEqual([rise.name, rise.dir, rise.st, fall.name, fall.dir], ['RISING', 1, 'none', 'FALLING', -1]);
  assert.ok(rise.q <= RULE.trend && rise.q > 0.2); assert.ok(RULE.trend < RULE.against, 'where price goes is never enough for a conflict');
  // the context, from the candles alone: a loud confirmation, a quiet one, no volume known
  const vol = (v) => read(heard(C, { [-1]: v })).context.volume; assert.deepEqual([vol(30), vol(8), R.context.volume], [1, 0, null]);
});

// ---- the six together
const NONE = { up: [], down: [] }, R = (dir, q, o = {}) => ({ t: 0, close: 1000, atr: 10, code: 'BRK', name: 'BREAKOUT', dir, st: 'done', q, trig: 995, out: 985, edges: null, back: false, kind: 'brk', from: null, to: null, swings: NONE, context: { prior: 1, place: 1, volume: 1 }, H: null, ...o });
const six = (o = {}) => ({ H4: R(1, 0.7), H1: R(1, 0.7), M30: R(1, 0.7), M15: R(1, 0.7), M5: R(1, 1), M1: R(1, 0.7), ...o });

test('the score: 40 the M5 pattern, 25 its context, 35 the other timeframes; every point of it is told', () => {
  const W = WEIGHT, frames = Object.values(W.frames).reduce((a, b) => a + b, 0); assert.deepEqual([W.pattern, W.prior + W.place + W.room + W.volume, frames], [40, 25, 35]); const F = W.frames; assert.ok(F.H4 + F.H1 + F.M30 + F.M15 < W.pattern, 'the bigger ones are the background, M5 is the picture');
  const best = patternAnswer(six()); assert.deepEqual([best.kind, best.dir, best.score, best.agree, best.word, best.sub], ['side', 1, 100, 6, 'BULLISH', '6/6 AGREE']); const sum = (A) => A.parts.pattern + A.parts.prior + A.parts.place + A.parts.room + A.parts.volume + Object.values(A.parts.frames).reduce((a, b) => a + b, 0); near(sum(best), 100);
  // an example by hand: 0.72 × 40 = 28.8; a context of 0.5, 1, no swing in the way and an unknown volume: 5 + 5 + 5 + 0; M15 half as strong as needed for the whole: 6.5; H4 against with as much: −2; nothing else known
  const A = patternAnswer({ M5: R(1, 0.72, { context: { prior: 0.5, place: 1, volume: null } }), M15: R(1, 0.35), H4: R(-1, 0.35) }); assert.deepEqual(A.parts, { pattern: 28.8, prior: 5, place: 5, room: 5, volume: 0, frames: { M15: 6.5, M30: 0, H1: 0, M1: 0, H4: -2 } }); assert.deepEqual([A.score, A.agree, A.word, A.sub], [48, 2, 'WEAK BULL', '2/6 AGREE']);
  assert.deepEqual([patternAnswer(six({ M5: R(1, 1, { st: 'ready' }) })).word, patternAnswer(six({ M5: R(-1, 1, { st: 'ready' }), M15: null, M30: null, H1: null })).word], ['BULL SETUP', 'BEAR SETUP']);
  // a mirror says the mirror
  const back = (reads) => Object.fromEntries(Object.entries(reads).map(([tf, r]) => [tf, r && { ...r, dir: -r.dir, swings: { up: r.swings.down.map((p) => 2000 - p), down: r.swings.up.map((p) => 2000 - p) } }])), x = six({ M1: R(-1, 0.4), M15: R(1, 0.3, { swings: { up: [1012], down: [900] } }) }), a = patternAnswer(x), b = patternAnswer(back(x)); assert.deepEqual([b.dir, b.score, b.word], [-a.dir, a.score, 'BEARISH']);
  // room: a swing of M15 right in the way takes its five points, one far away does not; what is behind price does not matter
  const room = (p) => patternAnswer(six({ M15: R(1, 0.7, { swings: { up: p, down: [999] } }) })).parts.room; assert.deepEqual([room([1004]), room([1015]), room([1040]), room([]), room([990])], [0, 2.5, 5, 5, 5]);
});

test('one move is one proof: the same candles on M15 or M1 count half; what is not known counts nothing', () => {
  const M = R(1, 1, { from: 1000, to: 5000 }); assert.equal(shareOf(R(1, 0.7, { from: 2000, to: 5000 }), 1, M), 0.5); assert.equal(shareOf(R(1, 0.7, { from: -20_000, to: 5000 }), 1, M), 1, 'a longer story of its own'); assert.equal(shareOf(R(1, 0.7, { from: 6000, to: 7000 }), 1, M), 1); assert.equal(shareOf(R(-1, 0.7, { from: 2000, to: 5000 }), 1, M), -1, 'the other side: another story');
  const on = (o) => patternAnswer(six({ M5: M, M15: R(1, 0.7, o), M1: R(1, 0.7, o) })).parts.frames; assert.deepEqual([on({ from: 6000, to: 7000 }), on({ from: 2000, to: 5000 })].map((F) => [F.M15, F.M1]), [[13, 6], [6.5, 3]]);
  assert.deepEqual([shareOf(null, 1), shareOf(R(0, 0.7), 1), shareOf(R(1, 0.35), 1), shareOf(R(1, 9), 1)], [0, 0, 0.5, 1]);
});

test('no forced side: M15, or the bigger ones together, clearly against M5: a conflict, at 49 at most, and who it is; a trend or a weak pattern is not enough', () => {
  const c = patternAnswer(six({ M15: R(-1, 0.6) })); assert.deepEqual([c.kind, c.dir, c.word, c.rival, c.score <= RULE.cap], ['clash', 0, 'CONFLICT', 'M15', true]); assert.equal(RULE.cap, 49);
  const big = patternAnswer(six({ H4: R(-1, 0.7), H1: R(-1, 0.7), M30: R(1, 0.2) })); assert.deepEqual([big.kind, big.rival], ['clash', 'H1'], 'the one that weighs most'); for (const o of [{ M15: R(-1, 0.44) }, { M15: R(-1, 0.35, { st: 'none' }) }, { H4: R(-1, 0.9) }, { M1: R(-1, 1) }]) assert.equal(patternAnswer(six(o)).kind, 'side', JSON.stringify(Object.keys(o)));
  assert.ok(patternAnswer(six({ M1: R(-1, 0.7) })).score < patternAnswer(six({ M1: null })).score, 'one against takes off, one that is missing does not');
});

test('without a pattern on M5: no score, but what the market does; M5 not known: what it waits for', () => {
  const none = (o) => ({ ...R(0, 0.1, { code: 'FLAT', name: 'SIDEWAYS', st: 'none', context: null, edges: [1010, 990] }), ...o }); const calm = patternAnswer({ M5: none() }); assert.deepEqual([calm.kind, calm.dir, calm.score, calm.word, calm.sub], ['calm', 0, null, 'NO PATTERN', 'M5 SIDEWAYS']);
  assert.deepEqual(patternAnswer({ M5: none(), H1: R(-1, 0.6), H4: R(1, 0.9) }).sub, { tf: 'H1', dir: -1, code: 'BRK' }); assert.equal(patternAnswer({ M5: none(), H1: R(-1, 0.3, { st: 'none' }) }).sub, 'M5 SIDEWAYS'); assert.deepEqual([patternAnswer({ M5: none({ dir: 1, name: 'RISING' }) }).sub, patternAnswer({ M5: none({ code: 'PIN', st: 'fail' }) }).sub], ['M5 RISING', 'M5 PIN FAILED']);
  const held = patternAnswer({ M5: none({ code: 'TRI', st: 'ready' }) }); assert.deepEqual([held.word, held.sub], ['NO SIDE YET', 'M5 TRI']);
  assert.deepEqual([patternAnswer({}).word, patternAnswer(null).kind, patternAnswer({ H4: R(1, 1) }).sub], ['LOADING', 'wait', 'H1 M30 M15']);
});

// ---- the feed
const HOUR = 3_600_000, T = Math.ceil(T0 / FRAMES.H4) * FRAMES.H4 + 400 * FRAMES.H4, series = (ms, end, seed, n = 400) => walk(n, seed).map((b, i) => ({ ...b, t: end - (n - i) * ms, v: 5 })), row = (b, ms) => [b.t, String(b.o), String(b.h), String(b.l), String(b.c), String(b.v ?? 1), b.t + ms - 1, '0', 1, '0', '0', '0'], settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const whole = (L) => ({ t: L[0].t, o: L[0].o, h: Math.max(...L.map((b) => b.h)), l: Math.min(...L.map((b) => b.l)), c: L[4].c, v: 25 });
/** An exchange whose clock is x.now, and the app's own candles beside it. */
function world({ at = T + 20_000, seed = 3, fail = () => false } = {}) {
  const x = { now: at, asked: [], changes: 0, cents: 0 }, all = Object.fromEntries(Object.entries(FRAMES).map(([tf, ms], i) => [tf, series(ms, T + 6 * FRAMES.H4, seed + i, tf === 'M1' ? 400 + 1440 : tf === 'M5' ? 400 + 288 : 500)])), upTo = (tf, t) => all[tf].filter((b) => b.t + FRAMES[tf] <= t);
  for (const b of all.M5) { const five = all.M1.filter((m) => m.t >= b.t && m.t < b.t + M5); if (five.length === 5) Object.assign(b, whole(five)); }
  x.all = all; x.structures = { get state() { return { M1: { candles: upTo('M1', x.now - (x.late ?? 1500)).slice(-399) }, M15: { candles: upTo('M15', x.now - 1500).slice(-399) } }; } };
  x.ctx = () => { const openTime = Math.floor(x.now / M5) * M5, closed = upTo('M5', openTime).slice(-399); closed[closed.length - 1] = { ...closed.at(-1), c: closed.at(-1).c + x.cents }; return { openTime, closed }; };
  const ask = async (urls, ms) => { x.asked.push(urls); assert.ok(ms > 0); if (fail(x)) throw new Error('no'); const u = new URL(urls[0]), tf = Object.keys(ASKED).find((k) => ASKED[k] === u.searchParams.get('interval')), limit = Number(u.searchParams.get('limit')), step = FRAMES[tf]; return all[tf].filter((b) => b.t <= x.now).slice(-limit).map((b) => row(b, step)); };
  x.feed = () => new PatternScoreFeed({ structures: x.structures, now: () => x.now, ask, onChange: () => x.changes++ }); x.f = x.feed(); x.value = (o = {}) => x.f.value({ live: true, ctx: x.ctx(), running: { t: x.ctx().openTime, o: 1, h: 100_000, l: 100_000, c: x.price ?? x.ctx().closed.at(-1).c }, ...o }); return x;
}
const kinds = (x) => x.asked.map((u) => new URL(u[0]).searchParams.get('interval'));

test('the feed: M30, H1 and H4 are asked for once at the start, without a key, then only after their closes; the rest is only read', async () => {
  const x = world(); let v = x.value(); assert.deepEqual(kinds(x).sort(), ['1h', '30m', '4h']); for (const urls of x.asked) for (const u of urls) { const q = new URL(u); assert.equal(q.pathname, '/api/v3/klines'); assert.deepEqual([...q.searchParams.keys()], ['symbol', 'interval', 'limit']); assert.equal(q.searchParams.get('limit'), String(READ + 1)); }
  assert.deepEqual(v.cells.map((c) => c.tf), ['H4', 'H1', 'M30', 'M15', 'M5', 'M1']); assert.deepEqual(v.cells.filter((c) => c.st === 'wait').map((c) => c.tf), ['H4', 'H1', 'M30'], 'the others speak at once'); await settle(); assert.equal(x.changes, 3); v = x.value(); assert.ok(v.cells.every((c) => c.st !== 'wait')); assert.equal(v.old, null);
  for (let m = 0; m < 29; m++) { x.now += 60_000; x.value(); await settle(); } assert.equal(x.asked.length, 3, 'nothing more until a close'); x.now += 60_000; x.value(); await settle(); assert.deepEqual(kinds(x).slice(3), ['30m']); assert.equal(new URL(x.asked[3][0]).searchParams.get('limit'), '4', 'only what is new');
  x.now += HOUR / 2; x.value(); await settle(); assert.deepEqual(kinds(x).slice(4).sort(), ['1h', '30m']); for (let h = 0; h < 6; h++) { x.now += HOUR / 2; x.value(); await settle(); } assert.equal(kinds(x).filter((k) => k === '4h').length, 2); assert.equal(kinds(x).filter((k) => k === '30m').length, 9);
  const same = x.feed(), now = x.f.explain(); same.value({ live: true, ctx: x.ctx() }); await settle(); same.value({ live: true, ctx: x.ctx() }); assert.deepEqual(same.explain().answer, now.answer, 'the same after a reload');
});

test('the feed: every timeframe\'s cell has its pattern whole: the name, the two prices or the two it waits for, in cents, and a second pattern of another kind or side; M5\'s are the card\'s own', async () => {
  const x = world(); x.value(); await settle(); const v = x.value(), m5 = v.cells.find((c) => c.tf === 'M5'), whole = (p) => Math.abs(p * 100 - Math.round(p * 100)) < 1e-6; if (m5.st !== 'fail') assert.deepEqual([m5.name, m5.trig, m5.out], [v.focus.name, v.focus.trig, v.focus.out]);
  for (const c of v.cells) { assert.ok(c.name.length > 1, c.tf); if (['ready', 'done'].includes(c.st)) assert.ok((c.dir && Number.isFinite(c.trig) && Number.isFinite(c.out)) || c.edges, `${c.tf} ${c.code}`); for (const p of [c.trig, c.out, ...(c.edges ?? [])]) if (p !== null) assert.ok(whole(p)); if (c.also) assert.ok((c.also.code !== c.code || c.also.dir !== c.dir) && c.also.name && ['ready', 'done'].includes(c.also.st), c.tf); }
  const y = world(); y.value(); for (const c of y.value().cells.filter((c) => c.st === 'wait')) assert.equal(c.name, undefined, 'nothing is told of one that is not known');
});

test('a second pattern of a timeframe: the next strongest one that lives, of another kind or to the other side; none: null', () => {
  const C = S.double([1030, 1015, 1000, 980]), R = read(C); assert.ok(R.also === null || R.also.code !== R.code || R.also.dir !== R.dir); assert.equal(read(quiet()).also, null); assert.equal(read(through(quiet(), [20, 1100])).also, null);
  let seen = 0; for (let n = 400; n <= 1400; n += 20) { const X = read(REAL.slice(n - 400, n)); if (!X?.also) continue; seen++; assert.ok(X.also.code !== X.code || X.also.dir !== X.dir); assert.ok(['ready', 'done'].includes(X.also.st) && X.also.name && X.q >= RULE.least); } assert.ok(seen > 5, `${seen}`);
});

test('the feed: a failure is asked again soon, then ever more seldom, and the card goes on without it', async () => {
  let down = true; const x = world({ fail: () => down }); x.value(); await settle(); assert.equal(x.asked.length, 3); x.now += RETRY_MS - 1; x.value(); assert.equal(x.asked.length, 3); x.now += 1; const v = x.value(); await settle(); assert.equal(x.asked.length, 6); assert.notEqual(v.kind, 'wait'); assert.deepEqual(v.cells.slice(0, 3).map((c) => c.st), ['wait', 'wait', 'wait']);
  x.now += RETRY_MS; x.value(); await settle(); assert.equal(x.asked.length, 6, 'twice as long now'); assert.ok(LONGEST_MS >= FRAMES.M30); down = false; x.now += RETRY_MS; x.value(); await settle(); assert.ok(x.value().cells.every((c) => c.st !== 'wait'));
});

test('the feed: each timeframe is read once, at its own close; the M5 candle is the exchange\'s five M1 ones; nothing in the running candle moves the score', async () => {
  const x = world({ at: T + 20_000 }); x.value(); await settle(); x.value(); const a = x.f.explain(), reads = { ...a.reads };
  for (const d of [0, 400, -400, 0]) { x.now += 5000; x.price = x.ctx().closed.at(-1).c + d; x.value(); assert.equal(x.f.explain().answer, a.answer, 'the very same answer, whatever price does'); } assert.equal(x.f.explain().reads.M5, reads.M5);
  x.now = T + 61_600; x.value(); const b = x.f.explain().reads; assert.notEqual(b.M1, reads.M1); for (const tf of ['M5', 'M15', 'M30', 'H1', 'H4']) assert.equal(b[tf], reads[tf], tf);
  // the engine's own newest candle a little off: not read; its M1 candles late: the old answer stands, and after LATE_MS the engine's is taken
  const y = world({ at: T + 20_000 }); y.cents = 7; y.value(); await settle(); y.value(); assert.equal(y.f.explain().reads.M5.close, reads.M5.close); y.late = 90_000; y.now = T + M5 + 3000; y.value(); assert.equal(y.f.explain().reads.M5.t, T - M5, 'on its way'); y.now = T + M5 + LATE_MS; y.value(); assert.equal(y.f.explain().reads.M5.t, T); near(y.f.explain().reads.M5.close, y.all.M5.find((c) => c.t === T).c + 7, 1e-6);
});

test('the feed: it always answers: waiting before the first candles, the last answer with its age when not live, nothing of a timeframe that is too old', async () => {
  const bare = new PatternScoreFeed({ ask: async () => { throw new Error('no'); }, now: () => T }); for (const o of [undefined, {}, { live: false }, { live: true }, { live: true, ctx: { openTime: T, closed: [] } }, { live: true, ctx: {}, running: {} }]) { const v = bare.value(o); assert.deepEqual([v.kind, v.word, v.score, v.focus, v.cells.length], ['wait', 'LOADING', null, null, 6]); }
  const x = world(); x.value(); await settle(); const v = x.value(); x.now += 30_000; const off = x.f.value({ live: false }); assert.deepEqual({ ...off, old: null }, v); assert.equal(off.old, 0); x.now += 4 * 60_000; assert.equal(x.f.value().old, 4); assert.equal(x.asked.length, 3, 'nothing is asked for meanwhile');
  x.now += 3 * HOUR; x.f.value({ live: true, ctx: null }); assert.ok(x.f.explain().reads.M5 === null && x.f.explain().reads.M1 !== undefined); assert.equal(x.f.value({ live: true, ctx: null }).kind, 'wait', 'long away: the old answer is not told as now\'s'); await settle(); assert.notEqual(x.value().kind, 'wait');
  // its own trouble never stops the picture
  const err = console.error; let said = 0; console.error = () => said++; try { const bad = new PatternScoreFeed({ structures: { get state() { throw new Error('x'); } }, ask: async () => [], now: () => T }); for (let i = 0; i < 3; i++) assert.equal(bad.value({ live: true, ctx: { openTime: T, closed: [] } }).kind, 'wait'); assert.equal(said, 1); } finally { console.error = err; }
});

test('the running candle\'s hint: forming, dotted, never in the score or the count; gone when price leaves; at most once a second', () => {
  // the double top's second top is there and price turns down from it: its engine says "developing" before the top is a swing
  const C = S.double(), H = historiesOf(C), hint = hintOf(H, { h: 1040, l: 1020, c: 1024 }); assert.ok(hint, 'a hint'); assert.ok(CODES.includes(hint.code) && hint.name && [-1, 0, 1].includes(hint.dir)); assert.equal(hintOf(historiesOf(quiet(70)), { h: 1005, l: 995, c: 1000 }), null);
  const shift = T - C.at(-1).t - M5, closed = C.map((b) => ({ ...b, t: b.t + shift, v: 5 })); let now = T + 30_000; const f = new PatternScoreFeed({ now: () => now, ask: async () => { throw new Error('no'); } }), at = (c, h = 1040, l = 1020) => f.value({ live: true, ctx: { openTime: T, closed }, running: { t: T, o: 1040, h, l: Math.min(l, c), c } });
  const v = at(1024), M = f.explain().reads.M5; assert.ok(M); if (M.st === 'none' || M.st === 'fail') { assert.deepEqual([v.cells[4].st, v.word, v.focus.say, v.score], ['form', 'NOT YET', 'FORMING', null]); const same = at(1200, 1200); assert.equal(same.cells[4].st, 'form', 'not looked at again so soon'); now += HINT_MS; const gone = at(1200, 1200); assert.notEqual(gone.cells[4].code, v.cells[4].code); }
  else assert.fail(`the scene has a whole pattern: ${M.code}`); assert.equal(f.explain().answer.kind, 'calm');
});

test('the app: one request source, no timer, connection or storage of its own; its files are in the offline shell; no other engine is touched by it', () => {
  const main = file('src/main.js'), sw = file('sw.js'), feed = file('src/data/patternScoreFeed.js'), own = ['src/analyzers/patternScore.js', 'src/analyzers/patternShapes.js', 'src/analyzers/patternMoves.js', 'src/data/patternScoreFeed.js', 'src/ui/patternScoreDraw.js'];
  for (const f of own) { assert.ok(sw.includes(`'./${f}'`), f); assert.ok(!/setInterval|setTimeout|WebSocket|localStorage|fetch\(|document\.|window\./.test(file(f)), f); } assert.ok(!sw.includes('patternScoreTable'));
  assert.ok(main.includes('new PatternScoreFeed({ structures, now: () => market.now(), onChange: () => loop.change() })')); assert.ok(main.includes('patternScore: patternScoreFeed.value({ live, ctx, running })')); assert.ok(!/apiKey|X-MBX/i.test(feed));
});
