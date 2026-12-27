/* §16, test 14: the three perfect sequences give STRONG BUY 10/10, upside down STRONG SELL 10/10, and that without ETH and without daily candles. Were one of them not to, the rules would block each other. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { worldOf } from '../lib/data.mjs';
import { smcAt, simulate, explain } from '../lib/smcConfluence.mjs';
import { MS } from '../lib/smcContext.mjs';
import { REVERSAL, WAY_A, WAY_B, daily, mirrored } from './ideal.mjs';

const run = (S) => { const W = worldOf(S), T = S.m1.at(-1).t + MS.M1; let full = null, first = null; for (let t = T - 100 * MS.M1; t <= T; t += MS.M1) { const a = smcAt(W, t); if (a.signal !== 'NO TRADE') first ??= a; if (a.full) { full = a; break; } } return { W, T, full, first }; };
for (const [name, make, model, path] of [['REVERSAL', REVERSAL, 'REVERSAL', 'A'], ['CONTINUATION, way A', WAY_A, 'CONTINUATION', 'A'], ['CONTINUATION, way B', WAY_B, 'CONTINUATION', 'B']]) for (const [how, of] of [['alone', (S) => S], ['with daily candles', daily]]) for (const [word, turn, s] of [['STRONG BUY', (S) => S, 1], ['STRONG SELL', mirrored, -1]]) {
  test(`${name} (${how}): ${word} 10/10`, () => {
    const { W, full } = run(turn(of(make()))); assert.ok(full, 'it never came'); assert.equal(full.signal, word); assert.equal(full.passed, 10); assert.equal(full.model, model); assert.equal(full.side, s); assert.ok(full.layers.every((l) => l.state === 'PASS'));
    assert.ok((s > 0 ? full.bull : full.bear) >= 55); assert.ok(s * (full.price - full.invalid) > 0 && s * (full.target - full.price) >= 2 * Math.abs(full.price - full.invalid)); assert.equal(full.t2.length, 2); assert.equal(full.conditions.find((c) => c.id === 25).state, 'MISSING', 'no ETH');
    // the numbers of explain() are the percent
    const E = explain(full), B = E.filter((x) => x.part > 0).reduce((a, x) => a + x.part, 0), R = -E.filter((x) => x.part < 0).reduce((a, x) => a + x.part, 0); assert.equal(Math.round((100 * (B + 15)) / (B + R + 30)), full.bull);
    assert.equal(full.bullish + full.bearish + full.neutral, full.total); assert.equal(full.bull + full.bear, 100); assert.ok(full.events <= full.matched);
    // the order of events: sweep (or inducement) and shift before the touch, the touch before M1's turn
    const q = W.X.M5.n - 1, g = simulate(W, q - 60, q).signals.at(-1), S = g.S; assert.equal(S.path, path); assert.ok(S.shift.shiftAt < S.touch); if (path === 'A') assert.ok(S.sweep.t <= S.shift.shiftAt); else assert.ok(S.idm.at > S.shift.shiftAt && S.idm.at <= Math.ceil(S.touch / MS.M5) * MS.M5);
  });
}
test('test 4 besides: the same moves in another order give nothing', () => {
  const S = REVERSAL(), from = S.m1.at(-1).t + MS.M1 - 80 * MS.M1, cutAt = S.m1.findIndex((b) => b.t === from), tail = S.m1.slice(cutAt), D = tail.map((b) => b.c - b.o), back = []; let c = S.m1[cutAt - 1].c;
  [...tail].reverse().forEach((b, i) => { const d = b.c - b.o, o = c; c = o + d; back.push({ t: from + i * MS.M1, o, h: Math.max(o, c) + (b.h - Math.max(b.o, b.c)), l: Math.min(o, c) - (Math.min(b.o, b.c) - b.l), c, v: b.v, bv: b.bv }); }); assert.ok(D.length === back.length);
  const list = [...S.m1.slice(0, cutAt), ...back], grp = (src, n, ms) => { const o = []; for (let i = 0; i + n <= src.length; i += n) { const g = src.slice(i, i + n); o.push({ t: g[0].t, o: g[0].o, h: Math.max(...g.map((x) => x.h)), l: Math.min(...g.map((x) => x.l)), c: g.at(-1).c, v: g.reduce((a, x) => a + x.v, 0), bv: g.reduce((a, x) => a + x.bv, 0) }); } return o; }, m5 = grp(list, 5), m15 = grp(m5, 3);
  const { first } = run({ ...S, m1: list, m5, m15 }); assert.equal(first, null);
});
