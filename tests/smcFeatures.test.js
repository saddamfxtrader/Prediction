import test from 'node:test';
import assert from 'node:assert/strict';
import { CONDITIONS, LAYERS, FEATURES, featuresOf, smcAt } from '../src/analyzers/smcConfluence.js';
import { MS } from '../src/analyzers/smcContext.js';
import { market, windowOf, worldOf, mirrored, WAY_A, REVERSAL } from './smcMoves.js';

/* Every feature by itself, for the touch list (smcConfluence.js FEATURES): nothing of the instructions' section 5 is left out, each says something in every state, and only of candles that have closed. */
const S = market(3), ends = [40, 95, 170, 260].map((k) => S.m5.at(-k).t), at = (L, T) => { const W = worldOf(L.eth ? windowOf(L, T) : L); return { W, a: smcAt(W, T) }; }, plain = (x) => JSON.parse(JSON.stringify(x));

test('all five groups are whole: every name of section 5 has its line', () => {
  const want = {
    'MARKET STRUCTURE': ['HTF Bias', 'HH', 'HL', 'LH', 'LL', 'Internal Structure', 'External Structure', 'BOS', 'CHoCH', 'MSS', 'Swing High', 'Low', 'Protected High', 'Strong', 'Weak High', 'Failure Swing'],
    LIQUIDITY: ['BSL', 'SSL', 'EQH', 'EQL', 'PDH', 'PDL', 'PDH / PDL Sweep', 'Session High', 'Asian', 'London', 'New York Liquidity', 'Sweep', 'Grab', 'Inducement', 'Internal', 'External Liquidity', 'CRT', 'Power of Three', 'Judas Swing', 'Killzone', 'Silver Bullet', 'PWH', 'PWL', 'PMH', 'PML', 'Trendline Liquidity', 'SMT Divergence', 'Draw on Liquidity'],
    'INSTITUTIONAL ORDER FLOW': ['Bullish Order Block', 'Bearish Order Block', 'Breaker Block', 'Mitigation Block', 'Rejection Block', 'Reclaimed', 'Propulsion', 'Extreme', 'Decisional', 'Delta', 'CISD'],
    'FAIR VALUE, IMBALANCE': ['FVG', 'Inverse FVG', 'Consequent Encroachment', 'Imbalance', 'Volume Imbalance', 'Implied FVG', 'Balanced Price Range', 'Liquidity Void', 'Displacement'],
    'LOCATION, SUPPLY–DEMAND, S/R': ['Premium', 'Discount', 'Equilibrium', 'OTE', 'Fibonacci', 'Supply', 'Demand', 'Strength', 'Zone Mitigation', 'Invalidation', 'Major S/R', 'Swing S/R', 'Role Reversal', 'Dynamic Support', 'Midnight Open', 'Standard Deviation Projection'],
  };
  for (const [group, names] of Object.entries(want)) { const all = FEATURES.filter((f) => f.group === group).map((f) => f.name).join(' | '); for (const n of names) assert.ok(all.includes(n), `${group}: ${n}`); }
  assert.deepEqual([...new Set(FEATURES.map((f) => f.group))].sort(), Object.keys(want).sort()); assert.equal(new Set(FEATURES.map((f) => f.name)).size, FEATURES.length); assert.ok(Object.isFrozen(FEATURES) && FEATURES.every(Object.isFrozen));
});

test('each goes into conditions that are there, and every condition stands under a layer that is there', () => {
  const ids = CONDITIONS.map((c) => c.id), names = LAYERS.map((l) => l.name); for (const f of FEATURES) for (const id of f.into) assert.ok(ids.includes(id), f.name);
  assert.deepEqual([...new Set(FEATURES.flatMap((f) => f.into))].sort((a, b) => a - b), [...ids].sort((a, b) => a - b).filter((id) => FEATURES.some((f) => f.into.includes(id)))); for (const id of ids) assert.ok(FEATURES.some((f) => f.into.includes(id)) || id === 8, `condition ${id} is told by a feature`);
  for (const c of CONDITIONS) assert.ok(names.includes(c.layer), c.name); for (const n of names) assert.ok(CONDITIONS.some((c) => c.layer === n), n);
});

test('at every moment each has a state and says why; a way of its own only up, down or none', () => {
  for (const [L, Ts] of [[S, ends], [WAY_A(), null], [REVERSAL(), null]]) for (const T of Ts ?? [L.m5.at(-1).t + MS.M5, L.m5.at(-9).t]) {
    const { W, a } = at(L, T), list = featuresOf(W, a.t - (a.t % MS.M5), a); assert.equal(list.length, FEATURES.length);
    for (const f of list) { assert.ok(['SAYS', 'NONE', 'MISSING'].includes(f.state), f.name); assert.ok([1, 0, -1].includes(f.d), f.name); assert.ok(typeof f.why === 'string' && f.why && !/NaN|undefined|null|Infinity/.test(f.why), `${f.name}: ${f.why}`); if (f.state !== 'SAYS') assert.equal(f.d, 0, f.name); }
  }
});

test('asking for them changes nothing of the answer, and they are the same whenever they are asked', () => {
  for (const T of ends) { const { W, a } = at(S, T), was = plain(a), f = featuresOf(W, T, a); assert.deepEqual(plain(a), was); assert.deepEqual(plain(smcAt(W, T)), was); assert.deepEqual(plain(featuresOf(W, T, a)), plain(f)); const again = at(S, T); assert.deepEqual(plain(featuresOf(again.W, T, again.a)), plain(f)); }
});

test('nothing of a candle after T is in them', () => {
  for (const T of ends) { const { W, a } = at(S, T), cut = Object.fromEntries(Object.entries(S).map(([k, l]) => [k, Array.isArray(l) ? l.map((b) => (b.t >= T ? { ...b, o: 1, h: 9e7, l: 1, c: 9e7, v: 9e9, bv: 0 } : b)) : l])), wild = at(cut, T); assert.deepEqual(plain(featuresOf(wild.W, T, wild.a)), plain(featuresOf(W, T, a))); }
});

test('upside down every way is the other one', () => {
  const F = REVERSAL(), T = F.m5.at(-1).t + MS.M5, up = at(F, T), dn = at(mirrored(F), T), f = featuresOf(up.W, T, up.a), g = featuresOf(dn.W, T, dn.a), pairs = { 'Bullish Order Block': 'Bearish Order Block', 'Bearish Order Block': 'Bullish Order Block' };
  for (const x of f) { const y = g.find((q) => q.name === (pairs[x.name] ?? x.name)); assert.equal(y.d, x.d ? -x.d : 0, x.name); assert.equal(y.state, x.state, x.name); }
});
