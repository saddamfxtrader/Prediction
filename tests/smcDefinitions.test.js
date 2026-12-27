/* §16, test 1: each of SMC's ideas on hand-made candles: a valid one, one that only just is not, and every change of its state. Everything is asked upside down too. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SMC, MS, indexAt, displacementAt, gapsOf, volumeGapsOf, voidsOf, filledOf, breaksOf, rangesOf, rangeAt, placeIn, fade, sameLeg } from '../src/analyzers/smcContext.js';
import { sweepsOf, inducementAt, longPools, sessionsOf, poolsKnown } from '../src/analyzers/smcLiquidity.js';
import { zonesOf, touches, stateAt, strengthAt, balanced } from '../src/analyzers/smcZones.js';
import { hoursOf, biasAt, crtAt, clockAt, earlyIn, threeAt, smtOf, deltaAt, minuteAt } from '../src/analyzers/smcStory.js';
import { quiet, list, flip, columns, brk, T0 } from './smcHand.js';

/** Both ways up: f(rows' candles, side). */
const both = (rows, f, tf) => { f(columns(rows, tf), 1); f(columns(flip(rows), tf), -1); };
const last = (c) => displacementAt(c.X, c.X.n - 1), at5 = (i) => T0 + i * MS.M5;
const zones = (c, more = {}) => touches(zonesOf(c.X, 'M5', { disp: c.disp, gaps: c.gaps, breaks: [], ...more }), c.X);

test('displacement: one candle of 1.5 ATR and 0.6 of its range, or up to three of 2 ATR, closing in the far 30 %', () => {
  both([...quiet(), [1000, 1016, 999, 1015]], (c, s) => { const d = last(c); assert.equal(d.side, s); assert.ok(Math.abs(d.size - 1.5) < 0.02); assert.equal(d.i0, d.i1); });
  both([...quiet(), [1000, 1015, 999, 1014]], (c) => assert.equal(last(c), null, 'a body of 1.4'));
  both([...quiet(), [1000, 1022, 994, 1016]], (c) => assert.equal(last(c), null, 'a body of only 0.57 of the range'));
  const three = [[1000, 1008, 999, 1007], [1007, 1015, 1006, 1014], [1014, 1022, 1013, 1021]];
  both([...quiet(), ...three], (c, s) => { const d = last(c); assert.equal(d.side, s); assert.equal(d.i1 - d.i0, 2); });
  both([...quiet(), ...three.slice(0, 2), [1014, 1020, 1013, 1019]], (c) => assert.equal(last(c), null, 'three candles of 1.9'));
  both([...quiet(), [1000, 1006, 999, 1005], [1005, 1011, 1004, 1010], [1010, 1016, 1009, 1015], [1015, 1021, 1014, 1020]], (c) => assert.equal(last(c), null, 'it took four'));
  both([...quiet(), ...three.slice(0, 2), [1014, 1035, 1013, 1021]], (c) => assert.equal(last(c), null, 'it gave back more than 30 % of the move'));
});
test('displacement: the takers on the other side make it weak, never something else', () => {
  both([...quiet(), [1000, 1016, 999, 1015, 0.45]], (c) => assert.equal(last(c).weak, true)); both([...quiet(), [1000, 1016, 999, 1015, 0.55]], (c) => assert.equal(last(c).weak, false));
  const c = columns([...quiet(), [1000, 1016, 999, 1015, 0.5, 0]]); assert.equal(last(c).weak, false, 'no volume: not known, not weak');
});

const GAP = [[1000, 1004, 996, 1003], [1003, 1017, 1002, 1016], [1016, 1020, 1008, 1018]]; // 1004 … 1008
test('fair value gap: a gap of a quarter ATR about a body of one ATR, known at the third close', () => {
  both([...quiet(), ...GAP], (c, s) => { const g = c.gaps.at(-1); assert.deepEqual([g.side, g.i, s > 0 ? g.lo : 2000 - g.hi, s > 0 ? g.hi : 2000 - g.lo, g.implied], [s, 31, 1004, 1008, false]); assert.equal(zones(c).at(-1).born, at5(33)); });
  both([...quiet(), GAP[0], GAP[1], [1016, 1020, 1006, 1018]], (c) => assert.equal(c.gaps.length, 0, 'a gap of 2: 0.2 ATR'));
  both([...quiet(), [1000, 1004, 996, 1003], [1007, 1017, 1006, 1016], GAP[2]], (c) => assert.equal(c.gaps.length, 0, 'a middle body of 9'));
  assert.equal(columns([...quiet(), GAP[0], GAP[1]]).gaps.length, 0, 'nothing before the third candle has closed');
});
test('implied gap: the two wicks meet, the bodies do not', () => {
  both([...quiet(), [1000, 1010, 996, 1002], [1002, 1022, 1001, 1020], [1020, 1024, 1008, 1018]], (c, s) => { const g = c.gaps.at(-1); assert.equal(g.implied, true); assert.deepEqual(s > 0 ? [g.lo, g.hi] : [2000 - g.hi, 2000 - g.lo], [1006, 1013]); });
  both([...quiet(), [1000, 1010, 996, 1002], [1002, 1018, 1001, 1013], [1013, 1024, 1008, 1018]], (c) => assert.equal(c.gaps.length, 0, 'a middle candle that is no displacement'));
});
test('volume imbalance: two bodies apart, their wicks not (BTC hardly has any)', () => {
  const c = columns([...quiet(), [1000, 1006, 998, 1003], [1004, 1008, 1002, 1007]]); assert.deepEqual(volumeGapsOf(c.X).at(-1), { side: 1, i: 31 });
  assert.equal(volumeGapsOf(columns([...quiet(), [1000, 1006, 998, 1003], [1003.4, 1008, 1002, 1007]]).X).length, volumeGapsOf(columns([...quiet(), [1000, 1006, 998, 1003]]).X).length, 'a gap of 0.04 ATR');
});
test('liquidity void: 3 ATR one way, and how much of it has been filled since', () => {
  const run = [[1000, 1011, 999, 1010], [1010, 1021, 1009, 1020], [1020, 1031, 1019, 1030]], V = columns([...quiet(), ...run, [1030, 1031, 1015, 1016], [1016, 1017, 990, 995]]), v = voidsOf(V.X)[0];
  assert.deepEqual([v.side, v.i0, v.i1, v.from, v.to], [1, 30, 32, 1000, 1030]); assert.equal(filledOf(v, V.X, 32), 0); assert.equal(filledOf(v, V.X, 33), 0.5); assert.equal(filledOf(v, V.X, 34), 1);
  assert.equal(voidsOf(columns([...quiet(), run[0], run[1], [1020, 1029, 1019, 1028]]).X).length, 0, '2.8 ATR');
});

test('a break: MSS with displacement and gap; without them it fails when price is back within three candles', () => {
  const mk = (rows, type) => { const c = columns(rows), H = { X: c.X, slots: { I: { events: [{ side: 1, type, i: 31, L: 1005, ext: 995, extAt: 29, order: 0 }] } } }; return breaksOf(H, 'I', c.disp, c.gaps)[0]; };
  const mss = mk([...quiet(), [1000, 1004, 996, 1003], [1003, 1021, 1002, 1019], [1019, 1024, 1008, 1022], [1022, 1023, 1000, 1001]], 'choch'); assert.equal(mss.shiftAt, at5(33), 'known with its gap, not at the break'); assert.equal(mss.failAt, Infinity, 'coming back inside is the return, not a failure');
  const calm = [[1000, 1004, 996, 1003], [1003, 1012, 1002, 1008]]; // no displacement, no gap
  assert.equal(mk([...quiet(), ...calm, [1008, 1010, 1000, 1007], [1007, 1009, 1003, 1006], [1006, 1007, 1000, 1004]], 'bos').failAt, at5(35), 'the third candle after it');
  const late = mk([...quiet(), ...calm, [1008, 1010, 1000, 1007], [1007, 1009, 1003, 1006], [1006, 1009, 1000, 1006], [1006, 1007, 1000, 1004]], 'bos'); assert.equal(late.failAt, Infinity, 'the fourth is too late'); assert.equal(late.shiftAt, Infinity);
});
test('dealing range: a BOS makes it, an early CHoCH leaves it, a close beyond the protected swing turns it on that very candle', () => {
  const rows = [...quiet(10), [1000, 1030, 999, 1028], [1028, 1040, 1020, 1025], [1025, 1026, 1008, 1010], [1010, 1012, 990, 994], [994, 996, 970, 975], [975, 1000, 974, 998], [998, 1000, 960, 965]], c = columns(rows), X = c.X;
  const R = rangesOf(X, [brk(X, { side: 1, i: 10, extAt: 8, L: 1005, ext: 995 }), brk(X, { side: -1, type: 'choch', i: 12, extAt: 11, L: 1015, ext: 1040 }), brk(X, { side: -1, type: 'bos', i: 16, extAt: 15, L: 970, ext: 1000 })]), r = (i) => rangeAt(R, i);
  assert.equal(r(9), null, 'before the first break nothing is known'); assert.deepEqual([r(10).dir, r(10).sure, r(10).lo, r(10).hi], [1, 1, 995, 1030]); assert.equal(r(11).hi, 1040, 'its weak high goes on');
  assert.deepEqual([r(12).dir, r(12).sure, r(12).lo, r(12).hi], [1, 0.5, 995, 1040], 'EARLY: the same range, half as sure');
  assert.deepEqual([r(13).dir, r(13).sure, r(13).held, r(13).lo], [-1, 0.7, 1040, 990], 'FULL: the close at 994 is below 995'); assert.equal(r(14).lo, 970); assert.equal(r(15).dir, -1);
  assert.deepEqual([r(16).sure, r(16).held], [1, 1000], 'and a new BOS makes it sure again');
  assert.equal(placeIn({ lo: 900, hi: 1000 }, 940), 0.4); assert.ok(Number.isNaN(placeIn(null, 1)));
});

test('a zone\'s one life: FRESH, TAPPED (a wick beyond the middle is nothing), MITIGATED, INVALID at a close beyond, and an IFVG is born', () => {
  const rows = [...quiet(), ...GAP, [1018, 1019, 1010, 1012], [1012, 1013, 1005, 1007], [1007, 1009, 1003, 1005], [1005, 1008, 1000, 1003], [1003, 1007, 1001, 1002], [1002, 1010, 1001, 1009]];
  both(rows, (c, s) => {
    const Z = zones(c), z = Z.find((x) => x.kind === 'FVG'), v = Z.find((x) => x.kind === 'IFVG'); assert.equal(stateAt(z, at5(33) - 1), null, 'not before it is known');
    assert.deepEqual([33, 34, 35, 36, 37].map((i) => stateAt(z, at5(i))), ['FRESH', 'FRESH', 'TAPPED', 'MITIGATED', 'INVALID']); // (the wick of 34 went to 1005, beyond the middle 1006, and closed at 1007)
    assert.deepEqual([v.side, v.born, stateAt(v, at5(37))], [-s, at5(37), 'FRESH']); assert.equal(stateAt(v, at5(39)), 'INVALID', 'a close beyond its own far edge ends it');
  });
  both([...quiet(), ...GAP, [1018, 1019, 1002, 1017]], (c) => assert.equal(stateAt(zones(c)[0], at5(34)), 'TAPPED', 'a wick right through it is no close'));
  const old = columns([...quiet(), ...GAP, ...quiet(300, 1018)]), z = zones(old).find((x) => x.kind === 'FVG'); assert.equal(stateAt(z, z.born + SMC.life.M5), 'FRESH'); assert.equal(stateAt(z, z.born + SMC.life.M5 + 1), 'EXPIRED');
});
test('balanced price range: an opposite gap over this one, only while it stands', () => {
  const a = { kind: 'FVG', side: 1, lo: 10, hi: 20 }, b = { kind: 'FVG', side: -1, lo: 18, hi: 30, born: 5 }; assert.equal(balanced(a, [b], 5), true); assert.equal(balanced(a, [b], 4), false); assert.equal(balanced(a, [{ ...b, lo: 20 }], 5), false); assert.equal(balanced(a, [{ ...b, side: 1 }], 5), false);
});

const OB = [...quiet(), [1002, 1004, 994, 996], [996, 1018, 995, 1017], [1017, 1024, 1010, 1022]]; // the last bearish candle 994 … 1004, a displacement, a gap 1004 … 1010
test('order block: displacement, gap and broken structure, all three; known when the last of them is', () => {
  both(OB, (c, s) => {
    const z = zones(c, { breaks: [brk(c.X, { side: s, i: 31, from: 30, L: 1000, ext: 994 })] }).find((x) => x.kind === 'OB'); assert.deepEqual([z.side, s > 0 ? z.lo : 2000 - z.hi, s > 0 ? z.hi : 2000 - z.lo, z.born], [s, 994, 1004, at5(33)]); assert.ok(z.tags.includes('EXTREME'));
    assert.equal(zones(c).some((x) => x.kind === 'OB'), false, 'without a break it is only a candidate, and never told');
  });
  both([...quiet(), [1002, 1004, 994, 996], [996, 1012, 995, 1011], [1011, 1018, 1007, 1017]], (c, s) => assert.equal(zones(c, { breaks: [brk(c.X, { side: s, i: 31, from: 30, L: 1000, ext: 994 })] }).some((x) => x.kind === 'OB' && x.at === 30 && !c.disp[31] && !c.disp[32]), false, 'no displacement'));
});
test('breaker, reclaimed and mitigation block: what a failed one becomes', () => {
  const down = [[1022, 1023, 1000, 1001], [1001, 1002, 988, 990], [990, 998, 986, 996], [996, 1012, 995, 1008]];
  both([...OB, ...down], (c, s) => {
    const breaks = [brk(c.X, { side: s, i: 31, from: 30, L: 1000, ext: 994 })], Z = zones(c, { breaks }), ob = Z.find((x) => x.kind === 'OB' && x.at === 30 && x.side === s), b = Z.find((x) => x.kind === 'BRK');
    assert.equal(stateAt(ob, at5(35)), 'INVALID'); assert.deepEqual([b.side, b.born, b.lo, b.hi], [-s, at5(35), ob.lo, ob.hi]);
    const again = Z.find((x) => x.tags.includes('RECLAIMED')); assert.deepEqual([again.kind, again.side, again.born], ['OB', s, at5(37)], 'a close beyond the breaker\'s far edge gives it its old side back');
    const m = zones(c).find((x) => x.kind === 'MIT'); assert.deepEqual([m.side, m.born, m.lo, m.hi], [-s, at5(35), ob.lo, ob.hi]); assert.equal(zones(c).some((x) => x.kind === 'BRK'), false, 'of a candidate a mitigation block, never a breaker');
  });
});
test('propulsion and decisional: names of blocks, never blocks of their own', () => {
  const rows = [...OB, [1022, 1023, 1001, 1003], [1003, 1025, 1002, 1024], [1024, 1040, 1030, 1038]], c = columns(rows), b = brk(c.X, { side: 1, i: 34, from: 30, L: 1022, ext: 994 }), Z = zones(c, { breaks: [b] }).filter((z) => z.kind === 'OB');
  assert.equal(Z.length, 2); assert.deepEqual(Z.map((z) => z.tags).sort((x, y) => x[0] < y[0] ? 1 : -1).map((t) => t[0]), ['EXTREME', 'DECISIONAL']);
  const two = [...quiet(), [1006, 1012, 990, 996], [996, 1018, 995, 1017], [1017, 1024, 1016, 1022], [1010, 1011, 1001, 1003], [1003, 1025, 1002, 1024], [1024, 1032, 1016, 1030]], d = columns(two), P = zones(d, { breaks: [brk(d.X, { side: 1, i: 31, from: 30, L: 1000, ext: 990 }), brk(d.X, { side: 1, i: 34, extAt: 33, L: 1022, ext: 1001 })] }).filter((z) => z.kind === 'OB'); assert.ok(P.at(-1).tags.includes('PROPULSION')); assert.ok(!P[0].tags.includes('PROPULSION'));
});
test('rejection block: a sweep\'s wick of half its candle and half an ATR', () => {
  const w = (X, i, side = 1) => [{ i, at: i, t: X.t[i] + X.ms, side }];
  both([...quiet(), [1000, 1002, 988, 1001]], (c, s) => { const z = zones(c, { sweeps: w(c.X, 30, s) }).find((x) => x.kind === 'REJ'); assert.deepEqual(s > 0 ? [z.lo, z.hi] : [2000 - z.hi, 2000 - z.lo], [988, 1000]); });
  both([...quiet(), [1000, 1008, 994, 1006]], (c, s) => assert.equal(zones(c, { sweeps: w(c.X, 30, s) }).length, 0, 'a wick of 6 of 14')); both([...quiet(), [1000, 1002, 996, 1001]], (c, s) => assert.equal(zones(c, { sweeps: w(c.X, 30, s) }).length, 0, 'a wick of 0.4 ATR'));
});
test('demand and supply: a base of small candles and a displacement; its strength 1 – 3', () => {
  const rows = [...quiet(20), [1000, 1012, 998, 1011], [1011, 1022, 1010, 1021], [1021, 1032, 1020, 1031], [1031, 1034, 1027, 1032], [1032, 1035, 1028, 1030], [1030, 1062, 1029, 1060], [1060, 1064, 1050, 1062]];
  both(rows, (c, s) => { const z = zones(c).find((x) => x.kind === (s > 0 ? 'DEM' : 'SUP') && x.born === at5(26)); assert.deepEqual(s > 0 ? [z.lo, z.hi] : [2000 - z.hi, 2000 - z.lo], [1027, 1032]); assert.equal(z.type, s > 0 ? 'RBR' : 'DBD'); assert.equal(z.small, true); assert.equal(strengthAt(z, c.X, at5(27)), 2, 'a short base and a hard move, no break');
    const b = zones(c, { breaks: [brk(c.X, { side: s, i: 25, from: 23, L: 1035, ext: 1027 })] }).find((x) => x.born === at5(26) && /DEM|SUP/.test(x.kind)); assert.equal(strengthAt(b, c.X, at5(27)), 3); });
  const big = columns([...rows.slice(0, 23), [1031, 1040, 1027, 1038], ...rows.slice(25)]); assert.equal(zones(big).some((z) => z.kind === 'DEM' && z.born === at5(25)), false, 'a base candle of 0.7 ATR is no base');
});

test('grab, sweep and break: decided when the candle closes, one event for all pools of a candle, a pool only once', () => {
  const pool = (more) => ({ side: 1, price: 1010, born: T0, life: MS.D1, kind: 'BSL', w: 0.8, external: true, ...more }), run = (tail, pools = [pool()], breaks = []) => { const c = columns([...quiet(), ...tail]); return sweepsOf(c.X, pools, breaks); };
  const grab = run([[1005, 1011.2, 1002, 1006]]); assert.deepEqual([grab.sweeps[0].kind, grab.sweeps[0].side, grab.sweeps[0].price, grab.sweeps[0].t], ['GRAB', -1, 1011.2, at5(31)], 'a taken high speaks for the sellers');
  assert.equal(run([[1005, 1010.9, 1002, 1006]]).sweeps.length, 0, 'a wick of 0.09 ATR'); assert.equal(run([[1005, 1010.9, 1002, 1006], [1006, 1012, 1003, 1007]]).sweeps.length, 1, '(and the pool still stands)');
  assert.deepEqual(run([[1005, 1013, 1002, 1012], [1012, 1014, 1008, 1013], [1013, 1013, 1004, 1006]]).sweeps.map((w) => [w.kind, w.i0, w.i, w.price]), [['SWEEP', 30, 32, 1014]], 'two closes beyond, then back');
  const three = run([[1005, 1013, 1002, 1012], [1012, 1014, 1008, 1013], [1013, 1013, 1009, 1012], [1012, 1013, 1000, 1002]]); assert.equal(three.sweeps.length, 0); assert.equal(three.broken[0].i, 32, 'a third close beyond is a break, and it stays one');
  assert.equal(run([[1005, 1017, 1002, 1016], [1016, 1016, 1000, 1002]]).broken.length, 1, 'one close of half an ATR beyond');
  const many = run([[1005, 1016, 1002, 1006]], [pool(), pool({ kind: 'PDH', price: 1012, w: 1 }), pool({ kind: 'iBSL', price: 1008, external: false })]); assert.equal(many.sweeps.length, 1); assert.deepEqual([many.sweeps[0].names[0], many.sweeps[0].w, many.sweeps[0].external], ['PDH', 1, true]); assert.equal(many.sweeps[0].names.length, 3);
  assert.equal(run([[1005, 1012, 1002, 1006], [1006, 1013, 1002, 1005]]).sweeps.length, 1, 'taken once');
  const c = columns([...quiet(), [1005, 1017, 1002, 1016], [1016, 1016, 1000, 1002]]), failed = { ...brk(c.X, { side: 1, i: 30, from: 28, L: 1010, ext: 995, shift: false }), failAt: at5(32) }, f = sweepsOf(c.X, [pool()], [failed]); assert.equal(f.broken.length, 1); assert.deepEqual(f.sweeps.map((w) => [w.kind, w.side, w.i]), [['SWEEP', -1, 31]], 'a break that fails gives a new sweep; its own label stays');
});
test('inducement: the first small pullback after the shift, before the zone', () => {
  const X = columns([...quiet(), [1000, 1020, 999, 1019], [1019, 1024, 1015, 1022], [1022, 1026, 1018, 1024], [1022, 1023, 1012, 1016], [1016, 1025, 1014, 1024], [1024, 1030, 1020, 1028], [1028, 1029, 1016, 1018], [1018, 1019, 1010, 1011]]).X, ask = (i, near = 1004) => inducementAt(X, 1, 30, near, at5(i));
  assert.equal(ask(35).state, 'NONE', 'the swing is not known yet'); assert.deepEqual([ask(36).state, ask(36).price], ['WAITING', 1012]); assert.equal(ask(37).state, 'WAITING'); assert.deepEqual([ask(38).state, ask(38).at, ask(38).low], ['TAKEN', at5(38), 1010]); assert.equal(ask(38, 1013).state, 'NONE', 'a low within the zone is no inducement');
});
test('the big pools: whole weeks and months only, each from its end', () => {
  const days = Array.from({ length: 70 }, (_, i) => ({ t: Date.UTC(2026, 0, 1) + i * MS.D1, h: 100 + i, l: 50 + i })), P = longPools(days), w = P.filter((p) => p.kind === 'PWH'), m = P.filter((p) => p.kind === 'PMH');
  assert.equal(w[0].born, Date.UTC(2026, 0, 12), 'the week of Monday 5 January'); assert.equal(w[0].price, 110); assert.deepEqual(m.map((p) => [p.born, p.price]), [[Date.UTC(2026, 1, 1), 130], [Date.UTC(2026, 2, 1), 158]]); assert.equal(longPools(null).length, 0);
});
test('pools of days, sessions, swings, equal highs and the range: each known from its own close; one already traded through does not come back', () => {
  const n = 2 * 96, rows = Array.from({ length: n }, (_, i) => { const p = 1000 + 20 * Math.sin(i / 5); return [p, p + 4, p - 4, p + 1]; }), m15 = list(rows, 'M15'), c15 = columns(rows, 'M15'), m5 = m15.slice(-48).flatMap((b) => [0, 1, 2].map((k) => ({ ...b, t: b.t + k * MS.M5 }))), X5 = { n: m5.length, ms: MS.M5, t: m5.map((b) => b.t), atr: m5.map(() => 10) }, R = { dir: new Int8Array(n).fill(1), held: new Float64Array(n).fill(900) }; R.held[50] = 890; for (let i = 51; i < n; i++) R.held[i] = 890;
  const P = poolsKnown({ m5, m15, X5, X15: c15.X, range15: R, sessions: sessionsOf(m15), days: null }), one = (k) => P.find((p) => p.kind === k);
  assert.equal(one('PDL').born % MS.D1, 0); for (const k of ['iBSL', 'iSSL']) assert.ok(one(k) && !one(k).external); assert.ok(P.filter((p) => p.external).every((p) => p.side < 0 || p.born >= X5.t[0] || p.born + p.life <= X5.t[0] || m15.every((b) => b.t < p.born || b.t >= X5.t[0] || b.h <= p.price)), 'none that M15 has traded beyond since');
  const S = sessionsOf(m15); assert.ok(S.some((s) => s.id === 'asia') && S.some((s) => s.id === 'london') && S.some((s) => s.id === 'ny')); assert.ok(S.every((s) => s.end <= m15.at(-1).t + MS.M15), 'only sessions that are over');
});

test('hours: H1 and H4 of whole hours only; too few of them say nothing', () => {
  const up = Array.from({ length: 1000 }, (_, i) => { const p = 1000 + i * 0.5 + 30 * Math.sin(i / 9); return [p, p + 3, p - 3, p + 0.5]; }), m15 = list(up, 'M15'), H = hoursOf(m15, 'H1'), T = m15.at(-1).t + MS.M15;
  assert.equal(H.list[0].t % MS.H1, 0); assert.ok(biasAt(H, T).n === SMC.htf.H1); assert.ok([1, -1].includes(biasAt(H, T).side)); assert.equal(biasAt(H, T0 + 30 * MS.M1).n, 0, 'no hour has closed yet'); assert.equal(biasAt(H, T0 + 90 * MS.M1).n, 1, 'the running one is not there');
  assert.equal(hoursOf(m15.slice(1), 'H4').list[0].t, T0 + MS.H4, 'a group without its first candle is none');
});
test('CRT: the last whole candle took one end of the one before and closed inside, for one candle', () => {
  const mk = (c) => ({ ms: MS.H1, list: [{ t: 0, o: 100, h: 110, l: 90, c: 105 }, { t: MS.H1, ...c }] }), T = 2 * MS.H1;
  assert.deepEqual((({ side, target }) => ({ side, target }))(crtAt(mk({ o: 105, h: 108, l: 85, c: 95 }), T)), { side: 1, target: 110 }); assert.equal(crtAt(mk({ o: 105, h: 115, l: 92, c: 100 }), T).side, -1);
  assert.equal(crtAt(mk({ o: 105, h: 108, l: 85, c: 89 }), T), null, 'closed outside'); assert.equal(crtAt(mk({ o: 105, h: 115, l: 85, c: 95 }), T), null, 'both ends'); assert.equal(crtAt(mk({ o: 105, h: 108, l: 85, c: 95 }), T + MS.H1), null, 'an hour later it is over');
});
test('the clock is New York\'s own, summer and winter; it has no weekend', () => {
  const z = (...a) => clockAt(Date.UTC(...a)).zone; assert.equal(z(2026, 0, 14, 7, 0), 'LONDON', '02:00 in winter'); assert.equal(z(2026, 0, 14, 6, 59), null); assert.equal(z(2026, 6, 8, 6, 0), 'LONDON', '02:00 in summer'); assert.equal(z(2026, 6, 8, 9, 0), null, '05:00 is over');
  assert.equal(z(2026, 6, 8, 11, 0), 'NEW YORK'); assert.equal(z(2026, 6, 8, 14, 30), 'SILVER BULLET'); assert.equal(z(2026, 6, 8, 18, 30), 'SILVER BULLET', 'the afternoon one'); assert.equal(z(2026, 6, 8, 15, 0), null); assert.equal(z(2026, 6, 11, 14, 30), null, 'a Saturday'); assert.equal(clockAt(Date.UTC(2026, 6, 11, 14)).weekend, true);
  assert.equal(earlyIn(Date.UTC(2026, 2, 3, 2)), false, 'Asia is not one of the two');
});
test('power of three: Asia\'s range, one side swept in London or New York, then a close beyond the midnight open', () => {
  const day = Date.UTC(2026, 0, 14, 5), at = day + 3.5 * MS.H1, X = columns(Array.from({ length: 80 }, (_, i) => [1000, 1003, 990, i === 60 ? 1006 : 995]), 'M5', day).X, i = Math.round((at - day) / MS.M5), asia = { id: 'asia', start: day - 5 * MS.H1, end: day + MS.H1 }, w = { i, t: at, side: 1, sessions: [asia] }, ask = (T, sweeps = [w]) => threeAt(T, { X5: X, sweeps, m15At: (t) => (t === day ? { o: 1000 } : null) });
  assert.equal(ask(at - 1).state, 'NONE'); assert.deepEqual([ask(at).state, ask(at).side], ['MANIPULATION', 0], 'no side yet'); assert.deepEqual([ask(day + 61 * MS.M5).state, ask(day + 61 * MS.M5).side], ['DISTRIBUTION', 1]); assert.equal(ask(at, [{ ...w, sessions: [{ ...asia, id: 'ny' }] }]).state, 'NONE');
  assert.equal(ask(day + 20 * MS.H1).side, 1); assert.equal(threeAt(day + 25 * MS.H1, { X5: X, sweeps: [w], m15At: () => ({ o: 1000 }) }).state, 'NONE', 'a new day begins again');
});
test('SMT: one of the two made a lower low, the other did not; without ETH nothing is known', () => {
  const low = (a, b) => { const r = quiet(60); r[40] = [1000, 1005, a, 1001]; r[50] = [1000, 1005, b, 1001]; return columns(r).X; }, B = low(980, 975), E = low(980, 984), same = low(980, 975); E.atr = B.atr;
  assert.equal(smtOf(B, E, 50, 1), 1); assert.equal(smtOf(E, B, 50, 1), 1, 'and the other way about'); assert.equal(smtOf(B, same, 50, 1), 0); assert.equal(smtOf(B, null, 50, 1), null); assert.equal(smtOf(low(980, 979.5), E, 50, 1), 0, 'only 0.05 ATR lower');
  const flipX = (X) => ({ ...X, h: X.l.map((x) => 2000 - x), l: X.h.map((x) => 2000 - x) }); assert.equal(smtOf(flipX(B), flipX(E), 50, -1), -1);
});
test('delta: the takers\' share since the zone was reached against the hundred candles before', () => {
  const X = (share, v) => columns([...quiet(120), [1000, 1005, 995, 1001, share, v]]).X; assert.equal(deltaAt(X(0.54), 120, 120).side, 1); assert.equal(deltaAt(X(0.46), 120, 120).side, -1); assert.equal(deltaAt(X(0.52), 120, 120).side, 0, '0.02 is nothing'); assert.equal(deltaAt(X(0.54, 0), 120, 120), null); assert.equal(deltaAt(X(0.54), 50, 60), null, 'no hundred candles before');
});
test('M1 in the zone: the shift and CISD, within thirty minutes of the touch', () => {
  const rows = [...quiet(20), [1000, 1001, 994, 995], [995, 996, 989, 990], [990, 996, 989, 995], [995, 1003, 994, 1002]], X = columns(rows, 'M1').X, touch = T0 + 22 * MS.M1, b = (m, type = 'choch', side = 1, shiftAt = Infinity) => ({ side, type, close: T0 + m * MS.M1, shiftAt, leg: {} }), ask = (list, T = T0 + 24 * MS.M1) => minuteAt(X, list, { side: 1, touch, edge: 991, T });
  assert.equal(ask([], T0 + 23 * MS.M1).cisd, null, 'a close at 995 is not beyond 1000'); assert.equal(ask([]).cisd.at, T0 + 24 * MS.M1, 'beyond the open of the last two bearish candles'); assert.equal(minuteAt(X, [], { side: 1, touch, edge: 980, T: T0 + 24 * MS.M1 }).cisd, null, 'they never reached the zone');
  assert.equal(ask([b(24)]).shift.mss, false); assert.equal(ask([b(24, 'choch', 1, T0 + 24 * MS.M1)]).shift.mss, true); assert.equal(ask([b(24, 'bos')]).shift, null); assert.equal(ask([b(24, 'choch', -1)]).shift, null); assert.equal(ask([b(21)]).shift, null, 'before the touch'); assert.equal(ask([b(53)], T0 + 60 * MS.M1).shift, null, 'the 31st minute');
});
test('age and legs', () => {
  assert.equal(fade(0), 1); assert.ok(Math.abs(fade(24) - 0.4) < 1e-12); assert.equal(fade(25), 0); assert.ok(sameLeg({ side: 1, t0: 0, t1: 10 }, { side: 1, t0: 5, t1: 40 })); assert.ok(!sameLeg({ side: 1, t0: 0, t1: 10 }, { side: 1, t0: 6, t1: 40 })); assert.ok(!sameLeg({ side: 1, t0: 0, t1: 10 }, { side: -1, t0: 0, t1: 10 }));
  const X = columns(quiet(5)).X; assert.equal(indexAt(X, T0), -1); assert.equal(indexAt(X, T0 + MS.M5), 0); assert.equal(indexAt(X, T0 + 2 * MS.M5 - 1), 0);
});
