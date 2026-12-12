import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * Rule 3 of the M5 signal: every directional component of the app (src/engine/agreement.js).
 * The user's rule: a signal only when every component points the same way; one against,
 * Balanced or N/A and there is none; no card or strategy left out; the Futures cards only
 * while their switch is on; the order of importance M15 E/I, M5 E/I, M1 E/I, the cards, the rest.
 */
const {
  componentsOf, agreementOf, componentIds, gateIds, CARD_KINDS, FUTURES_KINDS, GROUP_SHARE, groupWeights, CODE,
} = await import('../src/engine/agreement.js');
const { sectionsFor, futuresRows, windowText } = await import('../src/ui/cards.js');
const { CandleSession } = await import('../src/session/candleSession.js');
const { SECTION_ORDER, sectionBias } = await import('../src/engine/sectionBias.js');
const { TIMEFRAME_ORDER } = await import('../src/config.js');

const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2, n = 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n });

test('every card of every section is read: a pair (Bullish left, Bearish right), its own colour, or listed as not a direction', () => {
  for (const tf of TIMEFRAME_ORDER) {
    for (const sec of sectionsFor(tf)) {
      const kinds = CARD_KINDS[sec.id];
      assert.equal(kinds.length, sec.rows.length, `${tf} ${sec.id}: one entry per row`);
      sec.rows.forEach((row, i) => {
        const k = kinds[i];
        assert.equal(k === 'pair' ? 2 : k.length, row.length, `${tf} ${sec.id} row ${i}`);
        if (k === 'pair') {
          // a pair: both cards have a bar to compare; the left one is the Bullish side
          assert.ok(row[0].bar && row[1].bar, `${sec.id} ${row[0].label}`);
        }
      });
    }
    assert.equal(futuresRows(windowText(tf)).length, FUTURES_KINDS.length);
  }
  // the pairs follow the cards' own colours: green left, red right (constant colours)
  const snap = new CandleSession(0, 100_000, ctx).snapshot();
  for (const sec of sectionsFor('M5')) {
    sec.rows.forEach((row, i) => {
      if (CARD_KINDS[sec.id][i] !== 'pair') return;
      const [l, r] = row.map((c) => c.get(snap)[1]);
      assert.ok(['bull', 'info'].includes(l) && ['bear', 'info'].includes(r), `${sec.id} ${row[0].label}: ${l} / ${r}`);
    });
  }
});

test('the full list: E/I of three timeframes first, then the cards and section totals, then the meters; ids unique and fixed', () => {
  const ids = componentIds();
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.slice(0, 6), ['M15 E structure', 'M15 I structure', 'M5 E structure', 'M5 I structure', 'M1 E structure', 'M1 I structure']);
  const { components, gates } = componentsOf({ futures: { on: true } });
  assert.deepEqual(components.map((c) => c.id), ids);
  // per timeframe: 2 E/I + 83 cards + 10 section totals + 3 Futures + 20 meter parts
  for (const tf of TIMEFRAME_ORDER) {
    const own = components.filter((c) => c.tf === tf);
    assert.equal(own.filter((c) => c.group <= 3).length, 2, tf);
    assert.equal(own.filter((c) => c.group === 4 && c.section !== 'futures').length, 93, tf);
    assert.equal(own.filter((c) => c.section === 'futures').length, 3, tf);
    assert.equal(own.filter((c) => c.group === 5).length, 20, tf);
    for (const id of SECTION_ORDER) assert.ok(own.some((c) => c.id === `${tf} ${id} square`), `${tf} ${id} square`);
  }
  assert.equal(ids.length, 3 * (2 + 93 + 3 + 20));
  assert.deepEqual(components.filter((c) => c.group <= 3).map((c) => c.group), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual(gateIds(), gates.map((g) => g.id));
  assert.deepEqual(gates.map((g) => g.id.split(' ')[1]).slice(0, 5), ['WAIT', 'TURN?', 'CONFLICT', 'VOL↑', 'EARLY']);
  assert.deepEqual(GROUP_SHARE, { 1: 5, 2: 4, 3: 3, 4: 2, 5: 1 });
  // the same list without the data: every component N/A, no signal
  const empty = agreementOf(componentsOf({}));
  assert.deepEqual([empty.side, empty.all, empty.pct, empty.counts.na], [null, false, 0, empty.counts.total]);
  assert.equal(empty.code.length, ids.length);
  assert.equal(empty.code.replace(/N/g, '').replace(/x/g, ''), '', 'all N/A, the Futures not counted');
});

test('the Futures cards count only while their switch is on', () => {
  const off = componentsOf({ futures: { on: false } }).components.filter((c) => c.section === 'futures');
  assert.ok(off.length === 9 && off.every((c) => c.counted === false));
  const s = new CandleSession(0, 100_000, ctx).snapshot();
  const w = { on: true, connected: true, hasData: true, delta: 3, recentDelta: 1, buyShare: 60, liqLong: 0, liqShort: 50_000, burst: false };
  const on = componentsOf({ frames: { M5: { snap: s } }, futures: { on: true, M5: w } }).components.filter((c) => c.section === 'futures' && c.tf === 'M5');
  assert.deepEqual(on.map((c) => [c.id, c.dir, c.counted]), [['M5 Perp Delta', 1, true], ['M5 Perp Taker Buy', 1, true], ['M5 Shorts Liquidated / Longs Liquidated', 1, true]]);
  const a = agreementOf(componentsOf({ futures: { on: false } }));
  assert.equal(a.code.split('').filter((k) => k === CODE.off).length, 9);
});

test('cards on a real snapshot: a pair by its larger bar, a card by its colour, a section total by Bull − Bear; equal = Balanced', () => {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  for (let i = 0; i < 200; i++) { const c = 100_000 + i * 2; s.addBar(bar(i, o, c, 0.1, 0.08)); o = c; } // a steady rise, buyers leading
  const snap = s.snapshot();
  const list = componentsOf({ frames: { M5: { snap } } }).components.filter((c) => c.tf === 'M5');
  const get = (id) => list.find((c) => c.id === `M5 ${id}`);
  assert.equal(get('Time Above / Time Below').dir, 1);
  assert.equal(get('Taker Buy / Taker Sell').dir, 1);
  assert.equal(get('Volume Delta').dir, 1);
  assert.equal(get('Sells Absorbed / Buys Absorbed').dir, 0, 'none either way: Balanced');
  assert.equal(get('Late Low Rejections / Late High Rejections').dir, null, 'counted only in the last 20% of the candle: N/A');
  const total = sectionBias('price', snap);
  assert.equal(get('Price Behavior total').dir, Math.sign(total.bull - total.bear));
  assert.ok(Math.abs(get('Price Behavior total').conv - Math.abs(total.bull - total.bear) / 100) < 1e-12);
  // a pair's strength: the difference of the two bars over their sum
  const pair = get('Taker Buy / Taker Sell');
  assert.ok(pair.conv > 0 && pair.conv <= 1);
  // without the order book the Liquidity cards are N/A
  assert.equal(get('Near Bid Depth / Near Ask Depth').dir, null);
});

test('E/I: the latest break (trend) of each; both arrows that way = full strength, the grey older BOS not counted', () => {
  const st = (internal, external) => ({ snap: { structure: { internal, external } } });
  const c = componentsOf({ frames: { M15: st({ trend: 1, bos: 1, choch: 1 }, { trend: -1, bos: 1, choch: -1 }), M5: st({ trend: 0, bos: 0, choch: 0 }, null) } }).components;
  const get = (id) => c.find((x) => x.id === id);
  assert.deepEqual([get('M15 I structure').dir, get('M15 I structure').conv, get('M15 I structure').group], [1, 1, 1]);
  assert.deepEqual([get('M15 E structure').dir, get('M15 E structure').conv], [-1, 0.5], 'CHoCH down after a BOS up: down, half');
  assert.equal(get('M5 I structure').dir, null, 'no break yet: N/A');
  assert.equal(get('M5 E structure').dir, null);
  assert.equal(get('M5 E structure').group, 2);
});

test('the meters, S/R badges and level triangle as the floating window shows them; the cautions each stop the signal', () => {
  const rows = SECTION_ORDER.map((id) => ({ id, lean: 'bull' }));
  const model = {
    ready: true, side: 'Bullish', net: 40, rows, velocity: { delta: 8, windowSec: 60 }, pointer: { net: 30, side: 'Bullish' },
    bull: { close: 0.62 }, bear: { close: 0.38 }, closeN: 300, groups: { position: { net: 30, side: 'Bullish' }, participation: { net: 20, side: 'Bullish' } },
  };
  const frame = { snap: { open: 100_000, current: 100_050, openTime: 0, volatility: { regime: 'Normal' } }, model,
    sr: { support: { price: 99_900, score: 70 }, resistance: { price: 100_300, score: 50 } }, level: { net: 40 } };
  const { components, gates } = componentsOf({ frames: { M5: frame } });
  const m5 = components.filter((c) => c.tf === 'M5' && c.group === 5);
  assert.ok(m5.every((c) => c.dir === 1), JSON.stringify(m5.filter((c) => c.dir !== 1)));
  assert.equal(gates.filter((g) => g.tf === 'M5' && g.on).length, 0);
  // one side without a level: N/A; a balanced bias: Balanced
  const one = componentsOf({ frames: { M5: { ...frame, sr: { support: { price: 99_900, score: 70 }, resistance: null }, level: null, model: { ...model, side: 'Balanced' } } } }).components;
  assert.equal(one.find((c) => c.id === 'M5 S/R badges').dir, null);
  assert.equal(one.find((c) => c.id === 'M5 Level triangle').dir, null);
  assert.equal(one.find((c) => c.id === 'M5 Bias').dir, 0);
  // each caution on its own
  for (const [k, id] of [['turning', 'TURN?'], ['conflict', 'CONFLICT'], ['volUp', 'VOL↑'], ['early', 'EARLY']]) {
    const g = componentsOf({ frames: { M5: { ...frame, model: { ...model, [k]: true } } } }).gates;
    assert.deepEqual(g.filter((x) => x.on && x.tf === 'M5').map((x) => x.id), [`M5 ${id}`], k);
  }
  assert.ok(componentsOf({ frames: { M5: { ...frame, model: { ready: false } } } }).gates.find((x) => x.id === 'M5 WAIT').on);
});

test('agreementOf: all on one side and no caution = agreement; one against, Balanced or N/A = none; the weights only make the % and the strength', () => {
  const list = (dirs) => ({ components: dirs.map(([group, dir, conv = 1], i) => ({ id: `c${i}`, group, dir, conv })), gates: [{ id: 'M5 TURN?', on: false }] });
  const base = [[1, 1], [1, 1], [2, 1], [3, 1], [4, 1], [4, 1], [5, 1]];
  const a = agreementOf(list(base));
  assert.deepEqual([a.side, a.all, a.pct, a.strength], ['Up', true, 100, 100]);
  assert.equal(a.code, 'UUUUUUU');
  const down = agreementOf(list(base.map(([g]) => [g, -1])));
  assert.deepEqual([down.side, down.all], ['Down', true]);
  for (const [k, v] of [['against', -1], ['balanced', 0], ['missing', null]]) {
    const x = agreementOf(list([...base.slice(0, 6), [5, v]]));
    assert.deepEqual([x.side, x.all, x[k]], ['Up', false, ['c6']], k);
    assert.ok(x.pct < 100 && x.pct >= 90, `${k}: a light component off: ${x.pct}`);
  }
  // a heavy component off weighs more: one M15 E/I against costs more than one of the rest
  const heavy = agreementOf(list([[1, -1], ...base.slice(1)]));
  const light = agreementOf(list([...base.slice(0, 6), [5, -1]]));
  assert.ok(heavy.pct < light.pct, `${heavy.pct} < ${light.pct}`);
  // shares 5:4:3:2:1 split over each group's components, each capped at 90% of one of the group above:
  // here one each of groups 2 and 3 (4 and 3 alone) would outweigh one of group 1 (2.5): 2.25 and 2.025; group 5: 0.9
  assert.equal(heavy.pct, Math.floor((1 - 2.5 / (5 + 2.25 + 2.025 + 2 + 0.9)) * 100));
  // the order holds for every component and for every group's total, with the app's real counts
  const n = {};
  for (const c of componentsOf({ frames: {} }).components.filter((x) => x.counted !== false)) n[c.group] = (n[c.group] ?? 0) + 1;
  assert.deepEqual(n, { 1: 2, 2: 2, 3: 2, 4: 279, 5: 60 });
  const u = groupWeights(n);
  for (let g = 2; g <= 5; g++) {
    assert.ok(u[g] < u[g - 1], `one of group ${g} lighter than one of group ${g - 1}`);
    assert.ok(u[g] * n[g] < u[g - 1] * n[g - 1], `group ${g} in all lighter than group ${g - 1}`);
  }
  assert.ok(Math.abs(Object.entries(u).reduce((t, [g, x]) => t + x * n[g], 0) - 1) < 1e-12);
  // a caution stops it
  const g = agreementOf({ ...list(base), gates: [{ id: 'M5 TURN?', on: true }] });
  assert.deepEqual([g.all, g.pct, g.gatesOn], [false, 100, ['M5 TURN?']]);
  // the strength: how clearly each leans, by the same weights
  const half = agreementOf(list(base.map(([gr, d]) => [gr, d, 0.5])));
  assert.equal(half.strength, 50);
  // skip: not counted (the replay), coded x
  const skip = agreementOf(list([...base.slice(0, 6), [5, null]]), { skip: new Set(['c6']) });
  assert.deepEqual([skip.all, skip.code.at(-1), skip.counts.total], [true, CODE.off, 6]);
  // nothing counted: no side
  assert.deepEqual([agreementOf({}).side, agreementOf({}).all], [null, false]);
});
