/* §16, test 5 (one move is not five proofs), and what each condition, layer and veto says: those that test 1's hand-made candles do not reach. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONDITIONS, LAYERS, scoreOf, gradeOf, shiftsOf, smcRun, smcAt, judge, waitsOf, signalWord, explain } from '../src/analyzers/smcConfluence.js';
import { SMC, MS, sameLeg } from '../src/analyzers/smcContext.js';
import { REVERSAL, WAY_A, WAY_B, build, worldOf, simulate } from './smcMoves.js';

const read = (id, c) => CONDITIONS.find((x) => x.id === id).read(c), raw = (set) => CONDITIONS.map((k) => ({ ...k, x: set[k.id] ?? { d: 0, r: 0, why: '' } })), leg = (side, t0, t1) => ({ side, t0, t1 });

test('twenty-eight conditions weigh 100 together; there are ten layers', () => { assert.equal(CONDITIONS.length, 28); assert.equal(CONDITIONS.reduce((s, c) => s + c.weight, 0), 100); assert.deepEqual(CONDITIONS.map((c) => c.weight), [8, 3, 6, 5, 3, 8, 4, 3, 2, 5, 5, 2, 4, 4, 3, 6, 4, 3, 3, 2, 4, 4, 2, 1, 2, 2, 1, 1]); assert.equal(LAYERS.length, 10); });

test('test 5: one move, told by the breaks, the blocks and the gaps of two timeframes, is at most two of `matched`', () => {
  const one = leg(1, 0, 60), s = scoreOf(raw(Object.fromEntries([1, 2, 3, 4, 10, 11, 13, 14, 15, 18, 28].map((id) => [id, { d: 1, r: 1, why: '', leg: leg(1, id < 3 ? 0 : 10, 60) }])))); assert.equal(s.matched, 2); assert.equal(s.events, 1); assert.equal(s.neutral, 26); assert.equal(s.conditions.filter((c) => c.state === 'SHARED').length, 9);
  assert.equal(s.sumBull, 8 + 0.5 * 6, 'the heaviest whole, the next half'); assert.ok(s.bull < 65);
  const two = scoreOf(raw({ 1: { d: 1, r: 1, leg: one }, 3: { d: 1, r: 1, leg: leg(1, 40, 100) } })); assert.equal(two.events, 2, 'less than half of the shorter one in common: two events'); assert.equal(scoreOf(raw({ 1: { d: 1, r: 1, leg: one }, 3: { d: -1, r: 1, leg: leg(-1, 0, 60) } })).conditions[2].state, 'BEAR', 'the other way is never the same event');
  assert.equal(scoreOf(raw({ 6: { d: 1, r: 1, key: 'S' }, 8: { d: 1, r: 1, key: 'S' }, 12: { d: 1, r: 1, key: 'S' }, 24: { d: 1, r: 1, key: 'S' } })).matched, 2, 'a sweep of a day\'s low that is a session\'s low, a wick and a CRT too');
});
test('test 5 on candles: a quiet market, a single hard move, and price back in the zones it left', () => {
  const D = 1440, Z = 10 * D, S = build({ days: [[0, 100000], [Z, 100000]], tail: [[Z, 100000], [Z + 30, 99990], [Z + 45, 101000, 0.6, 2], [Z + 60, 101010], [Z + 105, 100300]] }), W = worldOf(S, { level: () => null, lines: () => null }), T = S.m1.at(-1).t + MS.M1, move = leg(1, T - 75 * MS.M1, T - 60 * MS.M1); let most = 0;
  for (let t = T - 60 * MS.M1; t <= T; t += MS.M5) { const J = judge(W, t), of = J.conditions.filter((c) => c.leg && c.r >= SMC.score.least && sameLeg(c.leg, move)); most = Math.max(most, of.length); assert.ok(of.filter((c) => c.u).length <= 2, `${of.map((c) => `${c.id}:${c.u}`)}`); assert.equal(smcAt(W, t).signal, 'NO TRADE'); }
  assert.ok(most >= 6, `only ${most} conditions told it at one time`);
});
test('the numbers: little proof stays near 50, unknown weight under 80 gives no percent, both sides change places', () => {
  assert.equal(scoreOf(raw({})).bull, 50); assert.equal(scoreOf(raw({ 1: { d: 1, r: 1, key: 'a' } })).bull, 61); assert.equal(scoreOf(raw({ 1: { d: -1, r: 1, key: 'a' } })).bear, 61); assert.equal(scoreOf(raw({ 1: { d: 1, r: 0.3, key: 'a' } })).bullish, 0, 'r under 0.35 is not worth counting');
  const gone = (ids) => scoreOf(raw(Object.fromEntries(ids.map((id) => [id, { missing: true, d: 0, r: 0 }])))); assert.equal(gone([1, 6]).bull, 50); assert.equal(gone([1, 3, 6]).bull, null, '78 known'); assert.equal(gone([25]).total, 27); assert.equal(gone([25]).known, 98);
});

test('break conditions: whipsaw, a failed break, age, and the way against a reversal', () => {
  const c = (more, S) => ({ T: 1000, q5: 40, q15: 0, S, W: { H: { M5: { slots: { I: { last: [], run: [], ...more.slot } } } }, breaks: { M5: { I: [{ side: 1, type: 'choch', i: 38, failAt: Infinity, shiftAt: 900, ...more.b }] } } } }), ask = (b = {}, run = 1) => { const x = c({ b }); x.W.H.M5.slots.I.last[40] = 0; x.W.H.M5.slots.I.run[40] = run; return read(4, x); };
  assert.deepEqual([ask().d, ask().r, ask().why], [1, 1, 'MSS 2 AGO']); assert.equal(ask({ shiftAt: Infinity }).r, 0.6); assert.equal(ask({ shiftAt: Infinity, type: 'bos' }).r, 0.7); assert.equal(ask({}, 2).r, 0.6, 'whipsaw'); assert.equal(ask({ failAt: 1000 }).d, 0); assert.equal(ask({ failAt: 1001 }).d, 1); assert.equal(ask({ i: 28 }).r, 1); assert.ok(Math.abs(ask({ i: 16 }).r - 0.7) < 1e-9); assert.equal(ask({ i: 0 }).r, 0.4);
});
test('draw and room: the wider side, narrower with zones in the way (HRLR), never a direction of its own', () => {
  const z = (lo, hi, side = -1) => ({ kind: 'FVG', side, lo, hi, born: 0, tapAt: Infinity, midAt: Infinity, badAt: Infinity, end: Infinity }), ask = (up, down, zones = []) => read(9, { price: 100, T: 5, pools: { up: [up], down: [down] }, open: { M5: zones, M15: [] } });
  assert.deepEqual([ask(130, 90).d, ask(130, 90).r], [1, 0.75]); assert.equal(ask(110, 70).d, -1); assert.equal(ask(110, 92).d, 0, 'nearly even'); assert.ok(Math.abs(ask(130, 90, [z(110, 112)]).r - 0.6) < 1e-9); assert.ok(Math.abs(ask(130, 90, [z(110, 112), z(120, 121)]).r - 0.45) < 1e-9); assert.match(ask(130, 90, [z(110, 112), z(120, 121)]).why, /HARD/); assert.match(ask(130, 90, [z(131, 140), z(110, 112, 1)]).why, /CLEAN/); assert.equal(read(9, { price: 100, pools: { up: [], down: [90] } }).missing, true);
});
test('premium, discount and OTE', () => {
  const p = (place) => read(16, { place }); assert.deepEqual([p(0.2).d, p(0.2).r], [1, 1]); assert.equal(p(0.46).d, 0); assert.equal(p(0.5).d, 0); assert.equal(p(0.56).d, -1); assert.ok(Math.abs(p(0.4).r - 0.4) < 1e-9); assert.equal(p(NaN).missing, true);
  const o = (back, side = 1) => read(17, { ote: { side, back } }); assert.deepEqual([o(0.705).d, o(0.705).r], [1, 1]); assert.ok(Math.abs(o(0.62).r - 0.8) < 1e-9 && Math.abs(o(0.79).r - 0.8) < 1e-9); assert.equal(o(0.61).d, 0); assert.equal(o(0.8).d, 0); assert.equal(o(0.7, -1).d, -1);
});
test('the app\'s own level and lines: which way they push, only where they do', () => {
  const l = (role, st) => read(19, { T: 0, W: { level: () => ({ role, st, price: 5 }) } }); assert.deepEqual([l('SUP', 'REJECT').d, l('SUP', 'REJECT').r], [1, 0.9]); assert.equal(l('RES', 'SWEPT').d, -1); assert.deepEqual([l('SUP', 'RETEST').d, l('SUP', 'RETEST').r], [1, 0.8], 'a role turned round'); assert.equal(l('SSL', 'TESTING').r, 0.5); for (const st of ['FRESH', 'APPROACH', 'BROKEN', 'TESTED']) assert.equal(l('SUP', st).d, 0); assert.equal(read(19, { W: { level: () => null } }).d, 0); assert.equal(read(19, { W: {} }).missing, true);
  const t = (line) => read(20, { T: 0, W: { lines: () => ({ lines: [{ id: 1, d: 1, st: 'active', touches: [9], fails: [], rt: null, ...line }] }) } }); assert.equal(t({}).d, 0, 'its being there is no proof'); assert.deepEqual([t({ touches: [1, 9] }).d, t({ touches: [1, 9] }).r], [1, 0.7]); assert.equal(t({ st: 'strong', touches: [0] }).r, 0.9); assert.deepEqual([t({ st: 'retest', rt: 2 }).d, t({ st: 'retest', rt: 2 }).r], [-1, 0.8]); assert.deepEqual([t({ fails: [2] }).d, t({ fails: [2] }).why], [1, 'ITS STOPS TAKEN'], 'trendline liquidity'); assert.equal(t({ fails: [3] }).d, 0); assert.equal(t({ st: 'forming', touches: [0] }).d, 0);
});
test('swing order: HH HL, LH LL, and a failure swing speaks softly for the other side', () => {
  const ask = (side, order, weak = 0, trend = side) => read(28, { q5: 0, W: { H: { M5: { slots: { E: { last: [0], weak: [weak], trend: [trend] } } } }, breaks: { M5: { E: [{ side, order, leg: leg(side, 0, 1) }] } } } }); assert.deepEqual([ask(1, 1).d, ask(1, 1).r, ask(1, 1).why], [1, 0.7, 'HH HL']); assert.equal(ask(-1, 1).why, 'LH LL'); assert.equal(ask(1, 0).d, 0); assert.deepEqual([ask(1, 1, 1).d, ask(1, 1, 1).r], [-1, 0.4]);
});
test('sweeps in the score: weight and age; a candle that took both sides says the heavier one, or nothing', () => {
  const w = (side, i, more = {}) => ({ side, i, t: i, w: 1, names: ['PDL'], key: 'k', external: true, sessions: [], ...more }), ask = (list, q5) => read(6, { T: q5, q5, W: { outside: list } }); assert.equal(ask([w(1, 10)], 10).r, 1); assert.ok(Math.abs(ask([w(1, 10)], 34).r - 0.4) < 1e-9); assert.equal(ask([w(1, 10)], 35).d, 0); assert.equal(ask([w(1, 10), w(-1, 10, { w: 0.8 })], 10).d, 1); assert.equal(ask([w(1, 10), w(-1, 10)], 10).d, 0);
  const s = (weekend, t) => read(8, { T: t + 1, q5: 1, clock: { weekend }, W: { ofSession: [w(-1, 1, { t, names: ['iBSL', 'ASH'] })] } }), noon = Date.UTC(2026, 0, 14, 9); assert.equal(s(false, noon).why, 'ASH TAKEN NOW'); assert.ok(Math.abs(s(false, noon).r - 0.8) < 1e-9, 'in London\'s first hours'); assert.ok(Math.abs(s(false, Date.UTC(2026, 0, 14, 12, 30)).r - 0.64) < 1e-9, 'later'); assert.equal(s(true, noon).d, 0);
});

/** The perfect sequence with something changed, judged at the moment it was 10/10. */
const full = (S, touch = () => {}) => { const W = worldOf(S); touch(W); const T = S.m1.at(-1).t + MS.M1; let best = null; for (let t = T - 60 * MS.M1; t <= T; t += MS.M1) { const a = smcAt(W, t); if (!best || a.passed > best.passed || (a.signal !== 'NO TRADE' && best.signal === 'NO TRADE')) best = a; } return best; };
test('news: only a new signal is stopped, and it is said why', () => { const a = full(WAY_A(), (W) => { W.news = () => true; }); assert.equal(a.signal, 'NO TRADE'); assert.equal(a.veto, 'NEWS'); });
test('the takers sell and nobody turns on M1: fewer layers, no 10/10', () => { const S = WAY_A(), flat = (l) => l.map((b) => ({ ...b, bv: b.v * 0.5 })), a = full({ ...S, m1: flat(S.m1), m5: flat(S.m5), m15: flat(S.m15) }); assert.equal(a.conditions.find((c) => c.id === 26).d, 0); });
test('what a setup waits for, step by step', () => {
  const seen = new Set(), S = WAY_B(), W = worldOf(S), T = S.m1.at(-1).t + MS.M1; for (let t = T - 100 * MS.M1; t < T; t += MS.M5) { const a = smcAt(W, t); if (a.waits) seen.add(a.waits); if (a.waits === 'WAITS IDM') assert.equal(a.stage, 'WATCH'); if (a.waits === 'WAITS RETURN') assert.equal(a.stage, 'ARMED'); assert.ok(a.stage !== 'WATCH' && a.stage !== 'ARMED' || a.signal === 'NO TRADE'); } assert.ok(seen.has('WAITS IDM') && seen.has('WAITS RETURN'), [...seen].join()); assert.equal(waitsOf({ shift: null }), 'WAITS SHIFT');
});
test('a signal\'s life: it may go up while NEW and never down, NEW ends, and what ends it is told', () => {
  const S = WAY_A(), W = worldOf(S), q = W.X.M5.n - 1, run = simulate(W, q - 60, q), g = run.signals.at(-1); assert.ok(g.steps.length > 1); for (let i = 1; i < g.steps.length; i++) assert.ok(g.steps[i].grade > g.steps[i - 1].grade); assert.equal(run.signals.length, 1, 'one setup gives one signal'); assert.match(g.setup, /^CONTINUATION:1:\d+$/);
  const on = (moves) => { const m1 = [...S.m1]; let c = m1.at(-1).c; for (const [n, d] of moves) for (let i = 0; i < n; i++) { const o = c; c += d * 100; m1.push({ t: m1.at(-1).t + MS.M1, o, h: Math.max(o, c) + 1000, l: Math.min(o, c) - 1000, c, v: 1000, bv: 500 }); } while (m1.length % 15) m1.pop(); const grp = (src, n) => Array.from({ length: src.length / n }, (_, k) => { const x = src.slice(k * n, k * n + n); return { t: x[0].t, o: x[0].o, h: Math.max(...x.map((b) => b.h)), l: Math.min(...x.map((b) => b.l)), c: x.at(-1).c, v: 1000 * n, bv: 500 * n }; }), m5 = grp(m1, 5), w = worldOf({ ...S, m1, m5, m15: grp(m5, 3) }, { level: () => null }), n = w.X.M5.n - 1; return simulate(w, n - 120, n).signals[0]; };
  assert.equal(on([[15, 40], [60, 20]]).stage, 'REACHED'); const bad = on([[45, -20]]); assert.equal(bad.stage, 'INVALID'); assert.ok(['LEVEL BROKEN', 'OPPOSITE MSS'].includes(bad.why)); const old = on([[250, 0]]); assert.deepEqual([old.stage, (old.end - old.t) / MS.M5 >= SMC.chain.run], ['EXPIRED', true]); assert.equal(on([[15, 15], [15, 0]]).late, true, 'one stop\'s distance on its way: LATE');
});
test('a reversal\'s words, and explain() adds up', () => {
  assert.equal(signalWord(1, 3), 'STRONG BUY'); assert.equal(signalWord(-1, 1), 'SELL'); assert.equal(signalWord(1, 0), 'NO TRADE'); const a = full(REVERSAL()), E = explain(a); assert.equal(E.length, 28); assert.ok(E.every((x) => x.part === x.d * x.w * x.u * x.r)); assert.ok(a.t1 === null || a.t1 > a.price);
});

/** §16, test 6. The rule of §10.1 in a table: what each layer alone, and each other demand alone, takes away. */
const plan = (more = {}, out = {}) => ({ layers: LAYERS.map((l) => ({ name: l.name, state: out[l.name] ?? 'PASS' })), pct: 70, known: 98, risk: 1.5, veto: null, against: [], ...more });
test('test 6: each layer alone taken away', () => {
  assert.equal(gradeOf(plan()), 3); for (const state of ['PART', 'FAIL', 'UNKNOWN']) for (const { name } of LAYERS) assert.equal(gradeOf(plan({}, { [name]: state })), { LIQ: 0, SHIFT: 0, POI: 0, STRUCT: 1 }[name] ?? 2, `${name} ${state}`);
  const less = (names) => gradeOf(plan({}, Object.fromEntries(names.map((n) => [n, 'FAIL'])))); assert.equal(less(['HTF', 'TIME']), 1, 'eight: plain'); assert.equal(less(['HTF', 'TIME', 'LOC']), 1, 'seven: still plain'); assert.equal(less(['HTF', 'TIME', 'LOC', 'PROOF']), 0, 'six: none'); assert.equal(less(['STRUCT', 'TIME', 'LOC']), 1);
});
test('test 6: each other demand alone not met', () => {
  for (const [what, more, grade] of [['its own percent under 55', { pct: 54.9 }, 0], ['55 is enough', { pct: 55 }, 3], ['under 80 known', { known: 79 }, 0], ['80 is enough', { known: 80 }, 3], ['the stop nearer than half an ATR', { risk: 0.49 }, 0], ['no stop at all', { risk: undefined }, 0], ['any veto', { veto: 'NEWS' }, 0], ['one weighty condition against: never STRONG', { against: [6] }, 1], ['two: nothing', { against: [6, 16] }, 0]]) assert.equal(gradeOf(plan(more)), grade, what);
});
test('test 6: each veto alone, on the perfect sequence at its 10/10', () => {
  for (const make of [REVERSAL, WAY_A, WAY_B]) {
    const S = make(), end = S.m1.at(-1).t + MS.M1, first = smcRun(worldOf(S), end).signals.at(-1).steps.find((x) => x.grade === 3).t, cut = (l, ms) => l.filter((b) => b.t + ms <= first), W = worldOf({ ...S, m1: cut(S.m1, MS.M1), m5: cut(S.m5, MS.M5), m15: cut(S.m15, MS.M15) }), R = smcRun(W, first), T = R.t, own = R.active.S, X = W.X.M5, ask = (set = {}, setup = {}) => judge({ ...W, ...set }, T, { ...own, ...setup }, { Tm: first });
    const whole = ask(), { price } = whole, stop = Math.abs(price - whole.goal.stop); assert.equal(whole.grade, 3); assert.equal(whole.veto, null);
    const foe = { side: -1, choch: true, shiftAt: T, i: R.q }, zone = (lo, hi, more = {}) => ({ M5: W.zones.M5, M15: [...W.zones.M15, { kind: 'OB', side: -1, tags: [], lo, hi, i: 1, born: T, tapI: -1, tapAt: Infinity, midAt: Infinity, badAt: Infinity, end: Infinity, leg: leg(-1, 0, 1), ...more }] }), slots = (tf, run) => ({ ...W.H[tf], slots: { ...W.H[tf].slots, E: { ...W.H[tf].slots.E, run: W.H[tf].slots.E.run.map(() => run) } } });
    const cases = [
      ['OPPOSITE MSS', { shifts: [...W.shifts, foe] }], [null, { shifts: [...W.shifts, { ...foe, choch: false }] }, 'a BOS the other way is no MSS'], [null, { shifts: [...W.shifts, { ...foe, side: 1 }] }, 'a shift our way'],
      ['OPPOSITE SWEEP', { outside: [...W.outside, { side: -1, t: T, i: R.q, w: 0.2, names: ['x'], sessions: [], external: true }] }],
      ['M15 ZONE IN THE WAY', { zones: zone(price + 0.5 * stop, price + 0.8 * stop) }], [null, { zones: zone(price + 1.2 * stop, price + 1.5 * stop) }, 'farther than the stop'], [null, { zones: zone(price + 0.5 * stop, price + 0.8 * stop, { tapAt: T }) }, 'touched already'],
      ['TARGET TAKEN', {}, 'price went there', { target: Math.max(...X.h.slice(own.shift.i, R.q + 1)), targetI: own.shift.i - 1 }],
      ['WHIPSAW', { H: { ...W.H, M5: slots('M5', 2), M15: slots('M15', 2) } }], [null, { H: { ...W.H, M5: slots('M5', 2) } }, 'on M5 alone'],
      ['NEWS', { news: () => true }],
    ];
    for (const [veto, set, what = '', setup] of cases) { const J = ask(set, setup); assert.equal(J.veto, veto, `${own.id} ${veto} ${what}`); if (veto) assert.equal(J.grade, 0); }
  }
});

test('two structures breaking on one candle are one shift, and what is known of it never changes later', () => {
  const b = (type, shiftAt, i = 5, side = 1) => ({ type, side, i, shiftAt }), at = (list, T) => shiftsOf(list.filter((x) => x.shiftAt <= T)).map(({ choch, shiftAt }) => [choch, shiftAt]);
  assert.deepEqual(at([b('choch', 10), b('bos', 10)], 99), [[true, 10]]); assert.deepEqual(at([b('bos', 10), b('choch', 10)], 99), [[true, 10]]); assert.deepEqual(at([b('choch', 10), b('bos', 12)], 99), [[true, 10]], 'the later one adds nothing');
  const late = [b('bos', 10), b('choch', 12)]; assert.deepEqual(at(late, 11), [[false, 10]]); assert.deepEqual(at(late, 99), [[false, 10], [true, 12]], 'what was said at 10 still stands at 12'); assert.equal(shiftsOf([b('choch', Infinity), b('choch', 10, 6), b('choch', 10, 6, -1)]).length, 2);
});
