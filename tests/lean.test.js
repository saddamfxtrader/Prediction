import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leanMeter, answer, breakOf, BOXES, BACK, TABLE, COUNTS, STEPS } from '../src/analyzers/lean.js';
import { trustOf } from '../src/analyzers/trust.js';
import { scene, MOMENTS } from './meterScene.js';

/* The meter's engine (src/analyzers/lean.js): which way each signal leans and how much, at eight real moments (what the app's feeds said there) and by hand. */
const NOW = Date.UTC(2026, 11, 19, 16, 0, 2), env = scene(NOW); await env.ask(); const TIMES = env.whole();
const ALL = Object.values(MOMENTS), at = (id, more = {}) => leanMeter({ ...MOMENTS[id].pip, ...more }, TIMES, MOMENTS[id].raw), IDS = BOXES.flatMap((b) => b.of), one = (o, raw) => leanMeter({ live: true, ...o }, {}, raw).boxes;

test('not live, or nothing there: nothing is known, no side, and nothing breaks', () => {
  for (const m of [leanMeter({ live: false }), leanMeter({ ...MOMENTS.down.pip, live: false }, TIMES, MOMENTS.down.raw), leanMeter(null), leanMeter({})]) {
    assert.equal(m.live, false); assert.deepEqual([m.now, m.back], [{ v: null, side: 0, strong: false, up: 0, down: 0, still: 0 }, { v: null, side: 0, strong: false, up: 0, down: 0, still: 0 }]);
    assert.ok(IDS.every((id) => m.boxes[id].v === null)); assert.ok(TABLE.every((k) => m.table[k] === null)); assert.equal(m.times.length, 8); assert.ok(m.times.every((t) => t.v === null && !t.I && !t.E && t.line === null && t.range === null && !t.pattern && !t.foot && Object.values(t.trend).every((x) => x === null)));
    assert.deepEqual([m.key, m.patterns, m.vol, m.move, m.event], [null, null, null, null, null]); assert.ok(m.times.every((t) => t.detail === null));
  }
  const bare = leanMeter({ live: true }); assert.equal(bare.live, true); for (const [, b] of Object.entries(bare.boxes)) assert.ok(b.v === null || b.v === 0);
});

test('two answers: NOW of the table\'s six and the eleven of MONEY, POWER and PLACE, RETURN of its four; each the plain mean of what is known, and none counts twice', () => {
  assert.equal(IDS.length, 15); assert.equal(TABLE.length, 6); assert.equal(new Set([...IDS, ...TABLE]).size, 21);
  for (const { pip, raw } of ALL) {
    const m = leanMeter(pip, TIMES, raw), now = [...Object.values(m.table), ...BOXES.filter((b) => b.id !== BACK).flatMap((b) => b.of.map((id) => m.boxes[id].v))], back = BOXES.find((b) => b.id === BACK).of.map((id) => m.boxes[id].v); assert.equal(now.length, 17); assert.equal(back.length, 4);
    for (const [q, list] of [[m.now, now], [m.back, back]]) { const has = list.filter((v) => v !== null); assert.ok(Math.abs(q.v - has.reduce((s, v) => s + v, 0) / has.length) <= 0.5); assert.equal(q.up + q.down + q.still, has.length); assert.equal(q.up, has.filter((v) => v >= COUNTS).length); assert.equal(q.down, has.filter((v) => v <= -COUNTS).length); }
    for (const v of [...now, ...back, ...m.times.map((t) => t.v)]) assert.ok(v === null || (Number.isInteger(v) && Math.abs(v) <= 100));
  }
  assert.deepEqual([11, 12, 34, 35, -12, -35].map((v) => { const a = answer([v]); return [a.side, a.strong]; }), [[0, false], [1, false], [1, false], [1, true], [-1, false], [-1, true]]); assert.deepEqual(STEPS, { lean: 12, strong: 35 });
  assert.deepEqual(answer([100, null, undefined, 0]), { v: 50, side: 1, strong: true, up: 1, down: 0, still: 1 }); assert.equal(answer([]).v, null);
});

test('SMC Confluence is not in it, and neither are the chart\'s own lines and boxes nor DIP: without them, or with others, the meter is the same', () => {
  for (const id of Object.keys(MOMENTS)) { const was = at(id); for (const more of [{ smcSignal: undefined }, { smcSignal: { signal: 'STRONG SELL', side: -1 } }, { trendlines: [] }, { chart: null }, { dip: { side: 1, kind: 'dip', strong: true } }, { smc: null, score: null, adx: null, trend: null, trendlineRows: null, rangeRows: null, rowLean: null }]) assert.deepEqual(at(id, more), was, `${id} ${Object.keys(more)}`); }
});

test('each signal\'s side and size, up and down alike', () => {
  for (const s of [1, -1]) {
    const v = (o, id, raw) => s * one(o, raw)[id].v || 0; // + is always the side meant
    assert.equal(v({ whale: { side: s, share: 60 } }, 'WHAL'), 40); assert.equal(v({ whale: { side: s, share: 90 } }, 'WHAL'), 100);
    assert.equal(v({ flow: { kind: 'push', word: 'heavy', dir: s } }, 'VOL'), 100); assert.equal(v({ flow: { kind: 'dip', word: 'strong', dir: s } }, 'VOL'), -60, 'the other side is strong in the pullback');
    assert.equal(v({ odds: { side: s, pct: 78 } }, 'CLOS'), 56); assert.equal(v({ liquidity: { side: s, pct: 93 } }, 'LIQ'), 86); assert.equal(v({ ten: { net: 2 * s } }, 'TEN'), 50); assert.equal(v({ ten: { net: 7 * s } }, 'TEN'), 100);
    assert.equal(v({ midline: s > 0 ? { buy: 12, sell: 4 } : { buy: 4, sell: 12 } }, 'VOTE'), 50); assert.equal(v({ rsi: { state: 'none', r: [50 + 20 * s, 50 + 20 * s, 50 + 20 * s] } }, 'RSI'), 40);
    assert.equal(v({ rsi: { state: 'entry', dir: s, r: [50, 50, 50] } }, 'SETP'), 100); assert.equal(v({ rsi: { state: 'cancelled', dir: s, r: [50, 50, 50] } }, 'SETP'), 0); assert.equal(v({ rsi: { state: 'pullback', dir: s, side: s, E: s, r: [50, 50, 50] } }, 'SETP'), 50);
    assert.equal(v({ engulfing: { pat: { s, st: 'done', at: 0 } } }, 'CNDL'), 100); assert.equal(v({ engulfing: { pat: { s, st: 'done', at: 6 } } }, 'CNDL'), 50); assert.equal(v({ engulfing: { pat: { s, st: 'failed', at: 0 } } }, 'CNDL'), 0);
    assert.equal(v({ breaks: [{ side: s, word: 'HELD', n: 3 }] }, 'BRK'), 100); assert.equal(v({ breaks: [{ side: s, word: 'FAKE', n: 3 }] }, 'BRK'), -100, 'a false break goes the other way');
    assert.equal(v({ level: { d: -s, st: 'REJECT', str: 3, price: 1 } }, 'LEVL'), 80, 'a level under price holds it up'); assert.ok(v({ level: { d: -s, st: 'FRESH', str: 1, price: 1 } }, 'LEVL') < 20);
    assert.deepEqual(one({ absorb: { M1: { side: s, word: 'HELD', force: 1 }, M5: { side: s, word: 'THROUGH', force: 1 }, M15: null } }).HITS.p.map((x) => s * x || 0), [50, -50, 0]);
    assert.deepEqual(one({ divRows: { M1: { d: s, pct: 60, sure: true }, M5: { d: s, pct: 60, sure: false }, M15: null } }).DIV.p.map((x) => (x === null ? null : s * x)), [60, 30, null]);
    assert.equal(v({}, 'HEAT', { heat: 0.4 * s }), -40, 'against the run'); assert.equal(v({}, 'HEAT', { heat: 3 * s }), -100); assert.ok(v({}, '5MIN', { five: 0.1 * s }) > 0); assert.equal(v({}, '5MIN', { five: 9 * s }), 100);
  }
});

test('the newest break: a CHoCH until a BOS confirms it, how long ago, and the turn right after a turn', () => {
  assert.equal(breakOf(null), null); assert.equal(breakOf({}), null); assert.deepEqual(breakOf({ bos: 1, bosAge: 3 }), { dir: 1, kind: 'BOS', age: 3, whip: false });
  assert.deepEqual(breakOf({ choch: -1, chochAge: 4, chochT: 9 }), { dir: -1, kind: 'CHoCH', age: 4, whip: false }); assert.deepEqual(breakOf({ choch: -1, chochAge: 4, chochT: 9, run: 2 }), { dir: -1, kind: 'CHoCH', age: 4, whip: true });
  assert.deepEqual(breakOf({ choch: -1, chochAge: 8, chochT: 5, bos: -1, bosAge: 2, bosT: 11, run: 2 }), { dir: -1, kind: 'BOS', age: 2, whip: false }, 'confirmed'); assert.equal(breakOf({ choch: 1, chochAge: 1, chochT: 20, bos: 1, bosAge: 9, bosT: 11 }).kind, 'CHoCH', 'a BOS from before the turn does not confirm it');
  assert.equal(breakOf({ choch: 1, chochAge: 1, bos: -1, bosAge: 2 }).kind, 'CHoCH'); assert.equal(breakOf({ bos: 1, bosAge: 250 }).age, 99); assert.equal(breakOf({ bos: 1 }).age, null);
});

test('the table: M1 to H4, the trend\'s % and whether it is sure as the trend card says it, the pattern as the Pattern Engine, the Footprint\'s share; only M5 has the next 30 minutes', () => {
  for (const id of Object.keys(MOMENTS)) {
    const m = at(id), { patternScore: P, foot: F } = MOMENTS[id].pip; assert.deepEqual(m.times.map((t) => t.id), ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4']);
    for (const t of m.times) {
      const cell = P.cells.find((c) => c.tf === t.id), f = F.cells.find((c) => c.id === t.id); if (cell && cell.st !== 'wait') assert.deepEqual(t.pattern, { code: cell.code, dir: cell.dir, st: cell.st }); if (F.word !== 'WAIT') assert.deepEqual(t.foot, { share: f.share, side: f.side, stuck: f.stuck });
      for (const d of ['micro', 'middle', 'main']) assert.deepEqual(t.trend[d], TIMES[t.id].trend ? trustOf(TIMES[t.id].trend[d]) : null); if (t.id !== 'M5') assert.equal(t.soon, null);
      assert.deepEqual([t.line, t.range, t.score], [TIMES[t.id].line, TIMES[t.id].range, TIMES[t.id].score]);
    }
    if (P.kind === 'side') assert.equal(m.table.PATTERN, P.dir * P.score, 'the Pattern Engine\'s own score');
  }
});

test('the patterns of M1 to H4 as the Pattern Engine has them: the whole name, the two prices, a second one; how many go up and down', () => {
  const cell = (more) => ({ tf: 'H1', code: 'FLAG', dir: -1, st: 'done', q: 0.6, name: 'BEAR FLAG', trig: 72000.4, out: 73000.6, edges: null, also: { code: 'DBL', name: 'DOUBLE TOP', dir: -1, st: 'ready' }, ...more }), base = MOMENTS.down.pip.patternScore;
  const of = (more, said = {}, id = 'H1') => at('down', { doubles: null, patterns: null, engulfing: null, inside: null, patternScore: { ...base, focus: { ...base.focus, now: 72500 }, cells: base.cells.map((c) => (c.tf === id ? cell({ tf: id, ...more }) : { tf: c.tf, code: 'FLAT', dir: 0, st: 'none', q: 0, name: 'SIDEWAYS', trig: null, out: null, edges: [1, 0], also: null })) }, ...said }), h1 = (...a) => of(...a).times.find((t) => t.id === 'H1').detail;
  assert.deepEqual(h1({}), { name: 'BEAR FLAG', yes: 72000, no: 73001, over: false, edges: null, also: { code: 'DBL', dir: -1, st: 'ready' } }); assert.equal(h1({ trig: 72600 }).over, true, 'price is under it'); assert.equal(h1({ dir: 1 }).over, true); assert.equal(h1({ dir: 1, trig: 72600 }).over, false);
  assert.deepEqual(h1({ code: 'SQZ', name: 'SQUEEZE', dir: 0, st: 'ready', trig: null, out: null, edges: [72900.2, 72100.7], also: null }), { name: 'SQUEEZE', yes: null, no: null, over: false, edges: [72900, 72101], also: null }, 'without a side: the two prices it waits for');
  for (const st of ['none', 'fail', 'wait']) assert.equal(h1({ st }), null, st);
  const many = (m) => m.times.filter((t) => ['form', 'ready', 'done'].includes(t.pattern?.st) && t.pattern.dir).length, one = of({}); assert.equal(one.patterns.up + one.patterns.down, many(one)); assert.equal(of({ dir: 1 }).patterns.up, one.patterns.up + 1); assert.equal(of({ dir: 1 }).patterns.down, one.patterns.down - 1);
  for (const id of Object.keys(MOMENTS)) for (const t of at(id).times) assert.equal(t.detail === null && t.id !== 'M5', !['form', 'ready', 'done'].includes(t.pattern?.st) && t.id !== 'M5', `${id} ${t.id}`);
});

test('M5\'s second pattern is its own engines\' (the ones the chart had), never the first again, never one that failed', () => {
  const base = MOMENTS.down.pip.patternScore, m5 = (said, more = {}) => at('down', { doubles: null, patterns: null, engulfing: null, inside: null, patternScore: { ...base, cells: base.cells.map((c) => (c.tf === 'M5' ? { ...c, code: 'FLAG', name: 'BULL FLAG', dir: 1, st: 'done', trig: 1, out: 2, edges: null, also: { code: 'PIN', dir: -1, st: 'ready' }, ...more } : c)) }, ...said }).times[2].detail, code = (d) => [d.also.code, d.also.dir];
  assert.deepEqual(code(m5({})), ['PIN', -1], 'none of its own: the engine\'s second'); assert.deepEqual(code(m5({ doubles: { pat: { s: 1, st: 'done' } } })), ['DBL', -1], 'a double top goes down'); assert.deepEqual(code(m5({ engulfing: { pat: { kind: 'eng', s: 1, st: 'done', at: 0 } } })), ['ENG', 1]);
  assert.deepEqual(code(m5({ patterns: { pat: { kind: 'flag', s: 1, st: 'done' } } })), ['PIN', -1], 'the same flag'); assert.deepEqual(code(m5({ patterns: { pat: { kind: 'flag', s: -1, st: 'done' } } })), ['FLAG', -1], 'one the other way'); assert.deepEqual(code(m5({ doubles: { pat: { s: 1, st: 'failed' } } })), ['PIN', -1]);
  for (const [pat, want] of [[{ kind: 'tri', form: 'asc', s: 1 }, ['TRI', 0]], [{ kind: 'tri', form: 'rise', s: 1 }, ['WDG', 0]], [{ kind: 'hs', s: -1 }, ['H&S', 1]], [{ kind: 'tpl', s: 1 }, ['TPL', -1]], [{ kind: 'pen', s: -1 }, ['PENN', -1]]]) assert.deepEqual(code(m5({ patterns: { pat: { ...pat, st: 'done' } } })), want);
  const alone = m5({ doubles: { pat: { s: -1, st: 'done' } } }, { st: 'none', code: 'FLAT', dir: 0 }); assert.deepEqual([alone.name, alone.yes, alone.no, alone.edges], [null, null, null, null]); assert.deepEqual(code(alone), ['DBL', 1]); assert.equal(m5({}, { st: 'none' }), null);
});

test('the key level; what has no side', () => {
  const m = at('down'), P = MOMENTS.down.pip;
  assert.equal(m.key.price, Math.round(P.level.price)); assert.equal(m.key.st, P.level.st); assert.equal(m.key.touch, P.touch); assert.equal(at('down', { level: null }).key, null); assert.equal(at('down', { touch: null }).key.touch, null);
  assert.deepEqual(m.vol, P.vol); assert.ok(m.move > 0 && m.move < 10); assert.deepEqual(at('down', { event: { name: 'CPI', m: 12, hot: true, left: 0.4 } }).event, { name: 'CPI', m: 12 });
});

test('pure: no clock, no request, no chance; and the app gives it everything it reads', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = file('src/analyzers/lean.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''), main = file('src/main.js'); assert.doesNotMatch(bare, /fetch|Date|Math\.random|setTimeout|setInterval|localStorage|WebSocket/);
  const said = main.slice(main.indexOf('const said = {'), main.indexOf('const times = ')); for (const [, key] of bare.matchAll(/\bm\??\.([a-zA-Z]+)/g)) assert.ok(new RegExp(`\\b${key}\\b`).test(said) || ['doubles', 'patterns'].includes(key), key); assert.match(said, /\.\.\.patternsNow\(ctx, running\)/); assert.doesNotMatch(said, /smcSignal|dip\b/i);
  for (const f of ['src/analyzers/lean.js', 'src/analyzers/trust.js', 'src/ui/meterDraw.js']) assert.ok(file('sw.js').includes(`'./${f}'`), f);
});
