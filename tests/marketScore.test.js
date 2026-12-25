import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKET, litOf, marketPercents, marketEvidence, marketScore } from '../src/analyzers/marketScore.js';

/*
 * The market score's arithmetic (src/analyzers/marketScore.js), on engines' words made up for the situations it must tell apart. Nothing here says that a
 * number comes true: only that the three numbers say what the engines say, no more and no less.
 */
const TFS = ['M1', 'M5', 'M15'], EVENTS = ['MOMENTUM', 'VOLUME', 'PATTERN'], each = (f) => Object.fromEntries(TFS.map((tf) => [tf, f(tf)]));
const depths = (micro, middle, main, phase = 'rising') => ({ micro: { side: micro, phase }, middle: { side: middle, phase }, main: { side: main, phase: main ? phase : 'flat' } });
const breaks = (side, age = 3, o = {}) => ['E', 'I'].map((scope) => ({ scope, kind: 'BOS', side, age, run: 0, ...o }));
const broke = (side, age = 2, failed = false) => ({ runs: false, out: { side, age, failed } });
const QUIET = { T: 0, fast: false, trend: each(() => depths(0, 0, 0)), hour: 0.05, score: { bull: 50, step: 1 }, breaks: each(() => []), range: each(() => ({ runs: true, out: null })), lines: each(() => []), key: null,
  rsi: { state: 'none', side: 0 }, dip: null, five: null, flow: { kind: 'market', word: null, side: 0, src: 'both' }, patterns: [], vol: 0 };
const oneWay = (s) => ({ ...QUIET, vol: 3, trend: each(() => depths(s, s, s)), hour: 1.2 * s, score: { bull: 50 + 30 * s, step: 3 }, breaks: each(() => breaks(s)), range: each(() => broke(s)),
  lines: each(() => [{ side: s, st: 'strong', age: null, sure: false }, { side: -s, st: 'broken', age: 2, sure: true }]), key: { role: s > 0 ? 'SUP' : 'RES', st: 'REJECT', d: -s, str: 3 }, rsi: { state: 'entry', side: s }, five: { side: s, grade: 2 },
  flow: { kind: 'back', word: 'strong', side: s, src: 'both' } });
const UP = oneWay(1);
/** The same market upside down. */
function mirror(f) {
  const m = structuredClone(f), turn = (o, k = 'side') => { if (o) o[k] = -o[k] || 0; };
  for (const tf of TFS) { if (m.trend[tf]) Object.values(m.trend[tf]).forEach((x) => turn(x)); m.breaks[tf].forEach((x) => turn(x)); turn(m.range[tf].out); m.lines[tf].forEach((x) => turn(x)); }
  if (m.hour != null) m.hour = -m.hour;
  if (m.score) m.score.bull = 100 - m.score.bull;
  if (m.key) { m.key.role = { SUP: 'RES', RES: 'SUP', BSL: 'SSL', SSL: 'BSL' }[m.key.role]; turn(m.key, 'd'); }
  [m.rsi, m.dip, m.five, m.flow, ...m.patterns].forEach((x) => turn(x));
  return m;
}
const three = (x) => [x.bull, x.bear, x.neutral], say = (f) => three(marketScore(f)), piece = (f, name) => marketScore(f).ledger.find((x) => x.name === name);
// The photo of the wrong UP: M1 and M5 fall hard, M15's Main is still up and weakening, the five-minute call says UP
const PHOTO = { ...UP, trend: { M1: depths(-1, -1, -1), M5: depths(-1, -1, -1), M15: depths(-1, 0, 1, 'weakening') }, hour: 0.5, score: { bull: 64, step: 3 },
  breaks: { M1: breaks(-1, 1), M5: breaks(-1, 1), M15: [{ scope: 'E', kind: 'BOS', side: 1, age: 20, run: 0 }, { scope: 'I', kind: 'CHoCH', side: -1, age: 1, run: 1 }] }, range: { M1: broke(-1, 1), M5: broke(-1, 0), M15: { runs: true, out: null } },
  lines: { M1: [{ side: -1, st: 'active' }], M5: [{ side: 1, st: 'broken', age: 0, sure: true }], M15: [{ side: 1, st: 'forming' }] }, key: { role: 'SSL', st: 'FRESH', d: -1, str: 2 }, rsi: { state: 'none', side: 0 }, five: { side: 1, grade: 1 }, flow: { kind: 'market', word: 'even', side: 0, src: 'both' } };
const FIGHT = { ...PHOTO, score: { bull: 50, step: 2 }, trend: { M1: depths(-1, -1, -1), M5: depths(-1, -1, -1), M15: depths(1, 1, 1) }, hour: 1.2, breaks: { M1: breaks(-1), M5: breaks(-1), M15: breaks(1) }, range: { M1: broke(-1), M5: broke(-1), M15: broke(1) },
  lines: { M1: [], M5: [{ side: -1, st: 'strong' }], M15: [{ side: 1, st: 'strong' }] }, key: { role: 'SUP', st: 'TESTING', d: -0.3, str: 3 }, five: { side: 1, grade: 1 } };
/** A market made up at random (seeded): anything the engines can say. */
function madeUp(seed) {
  let a = seed; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, of = (...a) => a[Math.floor(rnd() * a.length)], age = () => Math.floor(rnd() * 40), side = () => of(1, -1), phase = () => of('rising', 'strong', 'weakening', 'ending', 'flat');
  const depth = () => ({ side: of(1, -1, 0), phase: phase() });
  return { T: 0, fast: rnd() < 0.2, trend: each(() => ({ micro: depth(), middle: depth(), main: depth() })), hour: rnd() * 4 - 2, score: { bull: rnd() * 100, step: of(1, 2, 3) }, breaks: each(() => ['E', 'I'].filter(() => rnd() < 0.8).map((scope) => ({ scope, kind: of('BOS', 'CHoCH'), side: side(), age: age(), run: of(0, 1, 2, 3) }))),
    range: each(() => ({ runs: rnd() < 0.4, out: rnd() < 0.7 ? { side: side(), age: age(), failed: rnd() < 0.3 } : null })), lines: each(() => Array.from({ length: of(0, 1, 2) }, () => ({ side: side(), st: of('forming', 'active', 'strong', 'broken', 'retest'), age: age(), sure: rnd() < 0.5 }))),
    key: rnd() < 0.7 ? { role: of('SUP', 'RES', 'BSL', 'SSL'), st: of('BROKEN', 'RETEST', 'SWEPT', 'REJECT', 'TESTING', 'APPROACH', 'TESTED', 'FRESH'), d: rnd() * 8 - 4, str: of(1, 2, 3) } : null, rsi: { state: of('none', 'setup', 'entry', 'pullback'), side: side() },
    dip: rnd() < 0.5 ? { side: side(), kind: of('dip', 'chase'), strong: rnd() < 0.5 } : null, five: rnd() < 0.3 ? { side: side(), grade: of(0, 1, 2) } : null, flow: { ...of({ kind: 'push', word: 'heavy' }, { kind: 'dip', word: 'strong' }, { kind: 'back', word: 'quiet' }, { kind: 'now', word: 'less' }, { kind: 'market', word: 'even' }), side: side(), src: of('both', 'spot') },
    patterns: Array.from({ length: of(0, 1, 2, 3) }, (_, i) => ({ name: ['Double', 'Flag', 'Engulfing'][i], side: side(), st: of('confirmed', 'fresh', 'armed', 'done', 'failed', 'void'), why: of('hit', 'old', null), age: age() })), vol: of(0, 1, 2, 3, 4, 5) };
}
const MANY = Array.from({ length: 600 }, (_, i) => madeUp(1000 + 7 * i));

test('the prompt\'s own table, to the digit: 21 / 43 / 36', () => {
  const rows = [['TREND', 0.18, -1, 0.9], ['TREND', 0.4, -1, 0.9], ['TREND', 0.32, 0.5, 0.9], ['TREND', 0.1, 0.5, 0.9], ['STRUCTURE', 0.5, 0.28, 0.9], ['STRUCTURE', 0.1, -1, 0.9], ['STRUCTURE', 0.22, -1, 0.9], ['STRUCTURE', 0.18, 0.5, 0.9],
    ['LOCATION', 0.4, -0.6, 0.9], ['LOCATION', 0.35, -1, 0.9], ['LOCATION', 0.25, 0, 0.9], ['MOMENTUM', 0.45, 1, 0.6]];
  const x = marketPercents(rows.map(([family, share, d, r]) => ({ family, name: '', share, d, r, state: 'READY' })));
  assert.deepEqual(three(x), [21, 43, 36]); assert.equal(x.lit, 'bear');
});

test('one frozen config; the families and the shares inside each are whole: nothing is counted twice or lost', () => {
  const frozen = (o) => Object.isFrozen(o) && Object.values(o).every((v) => !v || typeof v !== 'object' || frozen(v)), sum = (...o) => +o.flatMap((x) => Object.values(x)).reduce((a, b) => a + b, 0).toFixed(9);
  assert.ok(frozen(MARKET)); assert.equal(sum(MARKET.family), 1); assert.equal(sum(MARKET.trend.share), 1); assert.equal(sum(MARKET.trend.depth), 1);
  assert.equal(sum(MARKET.structure.share, [MARKET.structure.score]), 1); assert.equal(sum(MARKET.range.share, MARKET.line.share, [MARKET.key.share]), 1); assert.equal(sum(MARKET.momentum.share), 1);
  for (const f of [UP, PHOTO, QUIET, ...MANY]) for (const family of Object.keys(MARKET.family)) assert.ok(Math.abs(marketEvidence(f).filter((x) => x.family === family).reduce((s, x) => s + x.share, 0) - 1) < 1e-9, family);
});

test('whatever the engines say: whole numbers from 0 to 100, 100 together; the market upside down is the same with Bull and Bear changed over; no side passes 91', () => {
  for (const f of MANY) {
    const x = marketScore(f), y = marketScore(mirror(f));
    for (const v of three(x)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 100);
    assert.equal(x.bull + x.bear + x.neutral, 100); assert.deepEqual(three(y), [x.bear, x.bull, x.neutral]); assert.equal(y.lit, { bull: 'bear', bear: 'bull' }[x.lit] ?? x.lit); assert.ok(Math.max(x.bull, x.bear) <= 91);
    assert.deepEqual(marketScore(structuredClone(f)), x, 'nothing is remembered');
  }
});

test('the eleven situations', () => {
  const up = say(UP), down = say(mirror(UP)), quiet = say(QUIET);
  assert.ok(up[0] >= 65 && up[1] <= 5, '1: everything up'); assert.deepEqual(down, [up[1], up[0], up[2]], '2: everything down');
  const photo = say(PHOTO); assert.deepEqual(photo, [21, 43, 36], '3: M1 and M5 fall, M15 is not turned yet');
  const pull = say({ ...UP, trend: { ...UP.trend, M1: depths(-1, -1, 1) }, breaks: { ...UP.breaks, M1: breaks(-1, 1) }, range: { ...UP.range, M1: broke(-1, 1) }, lines: { ...UP.lines, M1: [{ side: 1, st: 'broken', age: 1, sure: true }] }, five: null, rsi: { state: 'pullback', side: 1 }, flow: { kind: 'dip', word: 'weak', side: 1, src: 'both' } });
  assert.ok(pull[0] > pull[1] && pull[0] > pull[2] && pull[0] < up[0], '4: a small pullback on M1 inside a rise');
  assert.ok(quiet[2] >= 90, '5: sideways and quiet');
  assert.ok(say({ ...UP, key: { role: 'RES', st: 'TESTING', d: 0.1, str: 3 } })[0] < say({ ...UP, key: null })[0], '6: a strong level right above');
  const fight = say(FIGHT); assert.ok(Math.abs(fight[0] - fight[1]) <= 10 && fight[2] <= 40, '7: a fight'); assert.equal(marketScore(FIGHT).lit, null); assert.ok(quiet[2] - fight[2] >= 50, 'a fight is not a quiet market');
  for (const family of Object.keys(MARKET.family)) { // 8: one family alone, as plain as can be, never makes the majority
    const alone = marketEvidence(UP).map((x) => (x.family === family ? { ...x, u: 1, d: 1, r: 1, state: 'READY' } : { ...x, u: 1, d: 0, r: 1, state: EVENTS.includes(x.family) ? 'SILENT' : 'READY' }));
    assert.ok(marketPercents(alone).bull < 50, family);
  }
  const pattern = say({ ...QUIET, patterns: [{ name: 'Double', side: 1, st: 'confirmed', why: null, age: 0 }] }); assert.ok(pattern[0] > 0 && pattern[2] >= 85, '9: a pattern alone');
  assert.deepEqual(say({ ...UP, trend: { ...UP.trend, M5: null, M15: null }, hour: null, score: null }), [null, null, null], '10: too little is known');
  const spot = say({ ...UP, flow: { ...UP.flow, src: 'spot' } }); assert.ok(spot[0] >= 65 && spot[0] + spot[1] + spot[2] === 100, '11: without the futures\' volume');
});

test('no side, nothing to say and not known are three different things', () => {
  const base = marketScore(QUIET), of = (name) => base.ledger.find((x) => x.name === name);
  assert.equal(of('Range M5').state, 'READY'); assert.equal(of('Range M5').d, 0); assert.ok(of('Range M5').n > 0, 'no side: Neutral\'s');
  for (const name of ['RSI Pullback', 'DIP', '5 MIN', 'FLOW', 'Patterns']) { const x = of(name); assert.equal(x.state, 'SILENT', name); assert.ok(x.m > 0 && x.b === 0 && x.s === 0 && x.n === 0, `${name}: nobody's, not Neutral's`); }
  assert.equal(base.coverage, 1, 'an engine with nothing to say is known');
  for (const f of [UP, PHOTO, ...MANY]) for (const x of marketScore(f).ledger) if (x.state === 'SILENT') assert.ok(EVENTS.includes(x.family), x.name);
  const gone = marketScore({ ...UP, rsi: null, flow: null }); // not known: out of the sum, the coverage falls
  assert.deepEqual(gone.ledger.filter((x) => x.state === 'MISSING').map((x) => x.name), ['RSI Pullback', 'FLOW']); assert.ok(Math.abs(gone.coverage - (1 - 0.18 * 0.3 - 0.08)) < 1e-9); assert.ok(gone.bull > 0);
  const edge = (share) => marketPercents([{ family: 'TREND', share: 1 - share, d: 1, r: 1, state: 'READY' }, { family: 'TREND', share, d: 0, r: 0, state: 'MISSING' }]);
  assert.ok(edge(0.2).bull > 0); const none = edge(0.21); assert.deepEqual([...three(none), none.lit], [null, null, null, null]);
});

test('every engine counts: taken away it changes the sums; the ledger tells who gave what', () => {
  const full = { ...UP, dip: { side: 1, kind: 'dip', strong: true }, patterns: [{ name: 'Double', side: 1, st: 'confirmed', why: null, age: 1 }, { name: 'Flag', side: 1, st: 'armed', why: null, age: 0 }] }, list = marketEvidence(full), whole = marketPercents(list);
  assert.equal(list.length, 4 + 4 + 7 + 3 + 1 + 2); assert.equal(new Set(list.map((x) => x.name)).size, list.length);
  list.forEach((x, i) => { const less = marketPercents(list.toSpliced(i, 1)); assert.ok(whole.B - less.B > 1e-4, x.name); });
  for (const f of [full, ...MANY]) { const x = marketScore(f); for (const [k, total] of [['b', 'B'], ['s', 'S'], ['n', 'N']]) assert.ok(Math.abs(x.ledger.reduce((a, r) => a + r[k], 0) - x[total]) < 1e-12); }
});

test('the trend: the deeper the side the heavier, a tired one speaks lower; a FAST CHANGE halves what still holds with the old side, M5 itself not twice', () => {
  const r = (phase) => piece({ ...UP, trend: { ...UP.trend, M5: depths(1, 1, 1, phase) } }, 'Trend M5').r; assert.deepEqual([r('rising'), r('strong'), r('weakening'), r('ending')], [1, 1, 0.7, 0.4]);
  assert.equal(piece({ ...UP, trend: { ...UP.trend, M5: depths(-1, -1, 1) } }, 'Trend M5').d, 0); assert.equal(piece({ ...UP, trend: { ...UP.trend, M5: depths(1, 1, 0, 'weakening') } }, 'Trend M5').r, 0.7, 'without a Main its Middle\'s');
  const turn = { ...UP, fast: true, trend: { M1: depths(-1, -1, -1), M5: depths(-1, 0, 1, 'ending'), M15: depths(1, 1, 1) } }, was = { ...turn, fast: false };
  assert.deepEqual(TFS.map((tf) => piece(turn, `Trend ${tf}`).r / piece(was, `Trend ${tf}`).r), [1, 1, 0.5]);
  assert.deepEqual([0.05, 0.6, 3].map((hour) => piece({ ...UP, hour }, 'EMA H1').r), [0.2, 0.6, 1]); assert.equal(piece({ ...UP, hour: -0.6 }, 'EMA H1').d, -1);
});

test('the structure: the score\'s full side at 80 / 20, by its strength; a BOS over a CHoCH over a whipsaw; an old break still stands, weaker', () => {
  const S = (bull, step) => piece({ ...UP, score: { bull, step } }, 'Structure Score'); assert.deepEqual([95, 80, 65, 50, 20].map((v) => +S(v, 3).d.toFixed(9)), [1, 1, 0.5, 0, -1]); assert.deepEqual([1, 2, 3].map((k) => S(80, k).r), [0.6, 0.8, 1]);
  const B = (...list) => piece({ ...UP, breaks: { ...UP.breaks, M15: list } }, 'CHoCH / BOS M15'), one = (o) => B({ scope: 'E', kind: 'BOS', side: 1, age: 0, run: 0, ...o });
  assert.ok(one({}).r > one({ kind: 'CHoCH' }).r && one({ kind: 'CHoCH' }).r > one({ kind: 'CHoCH', run: 2 }).r && one({}).r > one({ scope: 'I' }).r); assert.ok(one({ age: 20 }).r < one({}).r); assert.equal(one({ age: 500 }).r, one({}).r * MARKET.structure.stands);
  assert.deepEqual(B(...breaks(1, 0)).r, 1); const split = B({ scope: 'E', kind: 'BOS', side: 1, age: 0, run: 0 }, { scope: 'I', kind: 'BOS', side: -1, age: 0, run: 0 }); assert.ok(Math.abs(split.d - 0.2) < 1e-9, 'E up and I down: a little up'); assert.equal(B().r, 0);
});

test('the location: a range that runs has no side, its breakout has, a failed one the other; a line that breaks speaks against itself; the nearer the level the louder', () => {
  const R = (x) => piece({ ...UP, range: { ...UP.range, M15: x } }, 'Range M15'); assert.equal(R({ runs: true, out: { side: 1, age: 1, failed: false } }).d, 0); assert.equal(R(broke(1)).d, 1); assert.equal(R(broke(1, 2, true)).d, -0.5); assert.ok(Math.abs(R(broke(1, 12)).r - 0.5) < 1e-9);
  const L = (...x) => piece({ ...UP, lines: { ...UP.lines, M15: x } }, 'Trendline M15').d; assert.ok(L({ side: 1, st: 'strong' }) > L({ side: 1, st: 'active' }) && L({ side: 1, st: 'active' }) > L({ side: 1, st: 'forming' })); assert.ok(L({ side: 1, st: 'broken', age: 0, sure: true }) === -1 && L({ side: 1, st: 'retest', age: 0, sure: false }) === -0.6); assert.equal(L(), 0);
  const K = (o) => { const x = piece({ ...UP, key: { role: 'RES', st: 'REJECT', d: 0.3, str: 3, ...o } }, 'Key Level'); return x.d * x.r; };
  assert.ok(K({}) < K({ d: 1.5 }) && K({ d: 1.5 }) < 0 && K({ d: 4 }) === 0 && K({}) < K({ str: 1 }) && K({ role: 'SUP' }) > 0 && K({ role: 'BSL' }) === 0); assert.equal(piece({ ...UP, key: null }, 'Key Level').state, 'READY');
  assert.equal(piece({ ...UP, vol: 1 }, 'Range M15').r / piece(UP, 'Range M15').r, MARKET.calm, 'a break in a slow market');
});

test('DON\'T CHASE and a WILD market have no side: what they take goes to Neutral, never to the other side', () => {
  const calm = marketScore(UP), chase = marketScore({ ...UP, dip: { side: 1, kind: 'chase', strong: false } }), wild = marketScore({ ...UP, vol: 5 }), other = marketScore({ ...UP, dip: { side: -1, kind: 'chase', strong: false } });
  assert.ok(chase.bull < calm.bull && chase.bear <= calm.bear && chase.neutral > calm.neutral); assert.equal(chase.ledger.find((x) => x.name === 'DIP').state, 'SILENT'); assert.deepEqual(three(other), three(calm), 'it speaks of its own side alone');
  assert.ok(wild.bull < calm.bull && wild.neutral > calm.neutral); for (const x of wild.ledger) if (x.state === 'READY') assert.ok(Math.abs(x.r - 0.8 * calm.ledger.find((y) => y.name === x.name).r) < 1e-12);
});

test('one event is one count: broken on the same M5 candle to the same side, the heaviest whole and the others half', () => {
  const at = (range, lines, brk) => ({ ...UP, breaks: { ...UP.breaks, M5: breaks(1, brk) }, range: { ...UP.range, M5: broke(1, range) }, lines: { ...UP.lines, M5: [{ side: -1, st: 'broken', age: lines, sure: true }] } }), u = (f) => ['CHoCH / BOS M5', 'Range M5', 'Trendline M5'].map((n) => piece(f, n).u);
  assert.deepEqual(u(at(0, 0, 0)), [1, 0.5, 0.5]); assert.deepEqual(u(at(1, 0, 2)), [1, 1, 1]); assert.deepEqual(u(at(4, 4, 0)), [1, 1, 0.5]);
  const against = at(0, 0, 0); against.range.M5 = broke(-1, 0); assert.deepEqual(u(against), [1, 1, 0.5]);
  const p = { ...at(0, 5, 5), patterns: [{ name: 'Double', side: 1, st: 'confirmed', why: null, age: 0 }] }; assert.equal(piece(p, 'Double').u, 1); assert.equal(piece(p, 'Range M5').u, 0.5);
});

test('the patterns share one weight; a target that was hit still counts a little, one that is over does not; a failed one speaks for the other side', () => {
  const G = (...patterns) => marketScore({ ...QUIET, patterns: patterns.map((x) => ({ why: null, age: 0, side: 1, ...x })) }).ledger.filter((x) => x.family === 'PATTERN');
  const two = G({ name: 'Flag', st: 'armed' }, { name: 'Double', st: 'confirmed' }); assert.deepEqual(two.map((x) => x.name), ['Double', 'Flag']); assert.ok(Math.abs(two[0].share - 2 / 3) < 1e-9 && Math.abs(two[1].share - 1 / 3) < 1e-9);
  assert.equal(G({ name: 'Flag', st: 'done', why: 'hit' })[0].d, 0.4); for (const x of [{ st: 'done', why: 'old' }, { st: 'void' }]) assert.equal(G({ name: 'Flag', ...x })[0].state, 'SILENT'); assert.equal(G({ name: 'Flag', st: 'failed' })[0].d, -0.5);
});

test('which number stands out: the biggest, five before the next; none in a fight, also when Neutral is the biggest', () => {
  const lit = (bull, bear, neutral) => litOf({ bull, bear, neutral });
  assert.equal(lit(72, 0, 28), 'bull'); assert.equal(lit(17, 47, 36), 'bear'); assert.equal(lit(9, 5, 86), 'neutral'); assert.equal(lit(45, 14, 41), null); assert.equal(lit(45, 15, 40), 'bull');
  assert.equal(lit(31, 29, 40), null, 'a fight'); assert.equal(lit(32, 27, 41), 'neutral'); assert.equal(lit(24, 24, 52), 'neutral', 'both small: no fight'); assert.equal(litOf({ bull: null, bear: null, neutral: null }), null);
});

/* With a main trend (facts.main): research/pullback/README.md. What speaks for a pullback, by the config itself, and what counts as ever. */
const SMALL = (x) => x.family === 'PATTERN' || / M[15]$/.test(x.name), lean = (x) => Math.sign(x.d), upside = (f) => ({ ...mirror(f), main: -f.main || 0 }), G_ON = MANY.flatMap((f) => [1, -1].map((main) => ({ ...f, main })));
test('without a main trend the score is what it always was, number for number', () => {
  for (const f of [UP, PHOTO, FIGHT, QUIET, ...MANY]) { const x = marketScore(f); for (const main of [0, null]) assert.deepEqual(marketScore({ ...f, main }), x); assert.equal(x.main, 0); assert.equal(x.back, 0); assert.equal(x.pullback, false); }
});

test('with a main trend: what M1, M5 and M5\'s patterns say against it goes to Neutral, whole; every other word counts as ever, against it too', () => {
  const seen = new Set();
  for (const f of G_ON) {
    const was = marketScore({ ...f, main: 0 }).ledger, x = marketScore(f), chased = f.dip?.kind === 'chase' && f.dip.side === f.main; assert.equal(x.ledger.length, was.length);
    x.ledger.forEach((r, i) => {
      const o = was[i], against = o.state === 'READY' && lean(o) === -f.main; assert.deepEqual([r.name, r.d, r.m, r.state, r.u], [o.name, o.d, o.m, o.state, o.u]);
      if (against && SMALL(o)) { assert.deepEqual([r.b, r.s, r.n], [0, 0, r.m], r.name); assert.ok(Math.abs(r.m * r.back - o.b - o.s) < 1e-12); seen.add(o.name); }
      else if (!chased || against || !o.d) assert.deepEqual([r.b, r.s, r.n, r.back], [o.b, o.s, o.n, undefined], r.name);
    });
  }
  assert.deepEqual([...seen].sort(), ['CHoCH / BOS M1', 'CHoCH / BOS M5', 'Double', 'Engulfing', 'Flag', 'Range M1', 'Range M5', 'Trend M1', 'Trend M5', 'Trendline M1', 'Trendline M5']);
  // (these speak against it aloud: a big timeframe's turn is never called a pullback)
  const turned = marketScore({ ...mirror(UP), main: 1 }); for (const name of ['Trend M15', 'EMA H1', 'Structure Score', 'CHoCH / BOS M15', 'Range M15', 'Trendline M15', 'Key Level', 'RSI Pullback', '5 MIN', 'FLOW']) assert.ok(turned.ledger.find((x) => x.name === name).s > 0, name); assert.ok(turned.bear > turned.bull);
});

test('a pullback is told from the other side\'s strength and from a quiet market: whole numbers, 100 together, upside down the same; its points are Neutral\'s own', () => {
  let runs = 0;
  for (const f of G_ON) {
    const x = marketScore(f), y = marketScore(upside(f)); assert.equal(x.bull + x.bear + x.neutral, 100); assert.ok(three(x).every((v) => Number.isInteger(v) && v >= 0)); assert.ok(Math.max(x.bull, x.bear) <= 91);
    assert.deepEqual(three(y), [x.bear, x.bull, x.neutral]); assert.equal(y.pullback, x.pullback); assert.ok(Math.abs(y.back - x.back) < 1e-9); assert.equal(x.main, f.main); assert.ok(x.back >= 0 && x.back <= x.neutral + 1); assert.ok(Math.abs(x.back - (100 * MARKET.eta * x.ledger.reduce((s, r) => s + r.m * (r.back ?? 0), 0)) / x.D) < 1e-9); assert.equal(x.pullback, x.back >= MARKET.main.shown); if (x.pullback) runs++;
    if (f.dip?.kind !== 'chase') { const was = marketScore({ ...f, main: 0 }), [mine, other] = f.main > 0 ? ['bull', 'bear'] : ['bear', 'bull']; assert.ok(x[mine] >= was[mine] && x[other] <= was[other], 'never the other way'); }
  }
  assert.ok(runs > 100 && runs < G_ON.length - 100);
  const photo = marketScore({ ...PHOTO, main: 1 }); assert.deepEqual(three(photo), [27, 0, 73]); assert.equal(photo.pullback, true); assert.deepEqual(say(PHOTO), [21, 43, 36]);
  const quiet = marketScore({ ...QUIET, main: 1 }); assert.ok(quiet.neutral >= 90); assert.equal(quiet.pullback, false);
  const none = marketScore({ ...PHOTO, main: 1, trend: { ...PHOTO.trend, M5: null, M15: null }, hour: null, score: null }); assert.deepEqual([...three(none), none.main, none.back, none.pullback], [null, null, null, 0, 0, false]);
});

test('DON\'T CHASE in the main trend lowers what speaks with the trend, of every family; for the other side, or without a main trend, nothing more than ever', () => {
  const on = { ...UP, dip: { side: 1, kind: 'chase', strong: false } }, was = marketScore(on), x = marketScore({ ...on, main: 1 }), r = (s, n) => s.ledger.find((q) => q.name === n).r;
  for (const q of was.ledger.filter((q) => q.state === 'READY' && q.d > 0)) assert.ok(Math.abs(r(x, q.name) - q.r * (['TREND', 'MOMENTUM'].includes(q.family) ? 1 : 0.8)) < 1e-12, q.name);
  assert.ok(x.bull < was.bull && x.neutral > was.neutral && x.bear <= was.bear); assert.deepEqual(three(marketScore({ ...UP, main: 1, dip: { side: -1, kind: 'chase', strong: false } })), three(marketScore({ ...UP, main: 1 })));
});
