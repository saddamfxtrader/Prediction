import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  rsiSeries, rsiHistory, rsiReading, pullbackHistory, pullbackAhead, shownAt, rsiModel,
  RSI_PERIODS, RSI_MIN_CANDLES, RSI_ATR, RSI_PIVOT, RSI_DIV, RSI_FRESH, SETUP, SCORE, ENTRY_STAYS, SETUP_STAYS, CANCEL_STAYS,
} from '../src/analyzers/rsi.js';
import { atrSeries } from '../src/analyzers/range.js';
import { trendHistory } from '../src/analyzers/trend.js';
import { trendBias } from '../src/analyzers/trendBias.js';
import { fractalStructure, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { RsiFeed, joinBars, structureBias } from '../src/data/rsiFeed.js';
import { pullbackHistory as prototype } from '../mockups/rsi-pullback/lib/engine.js';
import { planRows } from '../mockups/pullback-helper/lib/engine.js';

/*
 * The RSI engine (src/analyzers/rsi.js): Wilder's RSI 3 / 7 / 14, the pullback inside an agreed direction, its three gates
 * and its score; no repaint, no look ahead, the same after a reload; and its data (src/data/rsiFeed.js). On made-up markets:
 * seeded random walks with trends in them. On real candles: mockups/rsi-pullback/tools/check-app.mjs.
 */

const M5 = 300_000, M15 = 900_000;

/** A seeded market of n M5 candles (a trend and a pace that change every five hours) and its M15 candles. mirrored: upside down. */
function market(seed, n = 3000, { vol = 40, start = 90_000, t0 = Date.UTC(2026, 10, 1), mirrored = false } = {}) {
  let s = seed, p = start, drift = 0, pace = 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, m5 = [], up = (x) => (mirrored ? 2 * start - x : x);
  for (let i = 0; i < n; i++) {
    if (i % 60 === 0) { drift = (rnd() - 0.5) * 0.5 * vol; pace = 0.6 + 1.6 * rnd(); }
    const o = p, c = o + drift * pace + (rnd() - 0.5) * 2 * vol * pace, h = Math.max(o, c) + rnd() * 0.6 * vol * pace, l = Math.min(o, c) - rnd() * 0.6 * vol * pace;
    m5.push({ t: t0 + i * M5, o: up(o), h: mirrored ? up(l) : h, l: mirrored ? up(h) : l, c: up(c) });
    p = c;
  }
  const m15 = [];
  for (let i = 0; i + 3 <= n; i += 3) m15.push(joinBars(m5.slice(i, i + 3), m5[i].t));
  return { m5, m15 };
}
/** The M15 candles finished when the M5 candle opening at t closes. */
const finished = (m15, t) => m15.filter((b) => b.t + M15 <= t + M5);
const read = ({ m5, m15 }) => pullbackHistory(rsiHistory(m5, M5), m15);
const MARKETS = [1, 2, 3, 4, 5, 7, 8, 11].map((seed) => { const m = market(seed); return { seed, ...m, P: read(m) }; });
const counts = (key) => MARKETS.flatMap(({ P }) => P.rows).reduce((n, r) => { const k = key(r); n[k] = (n[k] ?? 0) + 1; return n; }, {});

/** Wilder's RSI written out plainly: the simple mean of the first n changes, then Wilder's average. */
function referenceRsi(closes, n) {
  const out = closes.map(() => NaN);
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
  g /= n; l /= n;
  out[n] = g + l > 0 ? 100 - 100 / (1 + g / l) : 50;
  if (l === 0 && g > 0) out[n] = 100;
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = l === 0 ? (g > 0 ? 100 : 50) : 100 - 100 / (1 + g / l);
  }
  return out;
}
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

// ---------- RSI and ATR ----------

test('RSI: Wilder\'s RSI 3, 7 and 14, the same as written out plainly; 100 only rising, 0 only falling, 50 flat', () => {
  for (const seed of [1, 5, 9]) {
    const closes = market(seed, 600).m5.map((b) => b.c);
    for (const n of RSI_PERIODS) {
      const { values } = rsiSeries(closes, n), ref = referenceRsi(closes, n);
      assert.ok(values.slice(0, n).every(Number.isNaN), 'nothing before n changes');
      for (let i = n; i < closes.length; i++) assert.ok(close(values[i], ref[i]), `RSI ${n} at ${i}: ${values[i]} vs ${ref[i]}`);
    }
  }
  const up = Array.from({ length: 40 }, (_, i) => 100 + i), flat = up.map(() => 100);
  for (const n of RSI_PERIODS) {
    assert.equal(rsiSeries(up, n).values.at(-1), 100);
    assert.equal(rsiSeries(up.map((x) => -x), n).values.at(-1), 0);
    assert.equal(rsiSeries(flat, n).values.at(-1), 50);
  }
  assert.deepEqual(RSI_PERIODS, [3, 7, 14]);
});

test('history: needs RSI_MIN_CANDLES finished candles in time order; the same candles give the same history, and are not changed', () => {
  const bars = market(3, 700).m5;
  assert.equal(rsiHistory(bars.slice(0, RSI_MIN_CANDLES - 1), M5), null);
  assert.ok(rsiHistory(bars.slice(0, RSI_MIN_CANDLES), M5));
  assert.equal(rsiHistory([...bars.slice(0, 300), bars[100]], M5), null, 'out of order');
  assert.equal(rsiHistory(bars, 0), null);
  assert.equal(rsiHistory(null, M5), null);
  const copy = JSON.parse(JSON.stringify(bars)), H = rsiHistory(bars, M5);
  assert.deepEqual(H, rsiHistory(copy, M5));
  assert.deepEqual(bars, copy);
  assert.equal(H.t, bars.at(-1).t);
  assert.deepEqual(H.atr, atrSeries(bars, RSI_ATR));
});

test('one step for the running candle is exactly a full recount; a candle that does not follow is not read; the history stays as it was', () => {
  for (const seed of [2, 4, 6]) {
    const bars = market(seed, 500).m5, H = rsiHistory(bars.slice(0, -1), M5), was = structuredClone(H), R = rsiReading(H, bars.at(-1)), all = rsiHistory(bars, M5);
    assert.equal(R.t, bars.at(-1).t);
    for (const n of RSI_PERIODS) assert.ok(close(R.r[n].at(-1), all.r[n].at(-1)) && close(R.ends[n].g, all.ends[n].g), `RSI ${n}`);
    assert.ok(close(R.atr.at(-1), all.atr.at(-1)), 'ATR');
    assert.deepEqual(H, was);
    assert.equal(rsiReading(H, { ...bars.at(-1), t: bars.at(-1).t + M5 }), null, 'a gap');
    assert.equal(rsiReading(H, { ...bars.at(-1), c: NaN }), null);
    assert.equal(rsiReading(null, bars.at(-1)), null);
  }
});

test('the volume engine\'s swing rules, kept here for it, are what they were', () => {
  assert.deepEqual([RSI_PIVOT, RSI_FRESH, RSI_DIV], [2, 6, { minSep: 4, maxSep: 40, swing: 0.8, eps: 0.1, delta: { 3: 5, 7: 3, 14: 2 } }]);
});

// ---------- the setups ----------

test('the made-up markets show every state, both sides and every reason of a cancelled setup', () => {
  const by = counts((r) => `${r.state}${r.dir ? (r.dir > 0 ? ' buy' : ' sell') : ''}`), why = counts((r) => r.reason);
  for (const s of ['waiting', 'pullback', 'setup', 'entry', 'running', 'weak', 'cancelled']) for (const d of ['buy', 'sell']) assert.ok(by[`${s} ${d}`] > 0, `${s} ${d}`);
  for (const r of ['deep', 'long', 'structure', 'trend']) assert.ok(why[r] > 0, r);
  assert.ok(by.none > 0);
});

test('rules: the same rows as the rules written a second time, on their own (mockups/pullback-helper/lib/engine.js), row by row; and those, with the old yardstick and a setup read as a pullback, as the engine of the research', () => {
  const name = { 'NO DATA': null, NONE: 'none', WAITING: 'waiting', PULLBACK: 'pullback', ENTRY: 'entry', RUNNING: 'running', WEAK: 'weak', CANCELLED: 'cancelled' };
  let held = 0;
  for (const { m5, m15, P } of MARKETS) {
    const warm = P.rows.length - trendHistory(m5, 'M5').rows.length; // before this one the trend card is not known
    const old = planRows(m5, m15, { yardstick: 'now' });
    planRows(m5, m15).forEach((r, i) => {
      const a = P.rows[i];
      assert.deepEqual([a.state, a.dir, a.reason, a.score, a.side, a.E, a.candle === true, a.held ?? 0], [r.state, r.dir, r.reason, r.score, r.side, i < warm ? 0 : r.E, r.candle, r.held], `${i}`);
      if (r.state !== 'none' && r.state !== 'waiting' && r.state !== 'cancelled' && r.state) assert.ok(close(a.depth, r.depth), `${i}: ${a.depth} ${r.depth}`);
      if (r.held) held++;
    });
    prototype(m5, m15).forEach((r, i) => {
      const a = old[i], state = a.state === 'setup' ? 'pullback' : a.state;
      // one word is better here: a direction that agrees and whose memory just ended with no dip open waits; the prototype said for one close that no side agreed
      if (r.state === 'NONE' && state === 'waiting') assert.ok(a.side && a.side === a.E);
      else assert.equal(state, name[r.state], `${i}`);
      assert.deepEqual([a.score, a.side, a.E], [r.score, r.side, r.E]);
    });
  }
  assert.ok(held > 50, `${held}`);
});

test('gates: an entry, and a setup, only where the trend card and E agree at that very close, after a dip of 1 – 4 ATR, on a candle of its side with a body, not beyond the best price, with enough score; a setup is all of it with fewer points', () => {
  const seen = { entry: 0, setup: 0 };
  for (const { m5, m15, P } of MARKETS) {
    const T5 = trendHistory(m5, 'M5'), A = atrSeries(m5, RSI_ATR);
    P.rows.forEach((r, i) => {
      if (r.state !== 'entry' && r.state !== 'setup') return;
      seen[r.state]++;
      assert.equal(r.candle, true);
      // both direction engines worked out again, from what was finished at that close and nothing more
      const T15 = trendHistory(finished(m15, r.t), 'M15');
      const card = trendBias({ M5: T5.rows.find((x) => x.t === r.t), M15: T15.rows.at(-1) }), E = fractalStructure(m5.slice(0, i + 1), { strength: EXTERNAL_PIVOT });
      assert.deepEqual([card.side, E.choch || E.bos], [r.dir, r.dir]);
      const b = m5[i], d = r.dir, x = m5.slice(i - SETUP.long, i).map((q) => (d > 0 ? q.h : -q.l));
      assert.ok(d * (b.c - b.o) >= SETUP.body * A[i], 'a candle of its side');
      assert.ok(d * b.c <= Math.max(...x), 'not beyond the best price');
      assert.ok(r.depth >= SETUP.dip && r.depth <= SETUP.deep, `${r.depth}`);
      if (r.state === 'entry') assert.ok(r.score >= SCORE.least && r.score <= SCORE.most, `${r.score}`);
      else assert.ok(r.score >= SCORE.setup && r.score < SCORE.least, `${r.score}`);
    });
  }
  assert.ok(seen.entry >= 25 && seen.setup >= 100, JSON.stringify(seen));
});

test('all four cards ready is always said: a dip with both sides, a good candle and half of the points is a setup or an entry, unless its best price has had its entry', () => {
  let ready = 0;
  for (const { P } of MARKETS) for (const r of P.rows) {
    const all = Boolean(r.side) && r.side === r.E && r.side === r.dir && r.candle === true && r.score >= SCORE.setup;
    if (all) { ready++; assert.ok(['setup', 'entry', 'running', 'weak'].includes(r.state), r.state); } else assert.ok(r.state !== 'setup' && r.state !== 'entry', r.state);
  }
  assert.ok(ready > 100, `${ready}`);
});

test('a setup uses up nothing: the same best price can still have its entry, and be a setup again', () => {
  let entered = 0, again = 0;
  for (const { m5, P } of MARKETS) P.rows.forEach((r, i) => {
    if (r.state !== 'setup') return;
    const best = (q) => (r.dir > 0 ? q.h : -q.l);
    for (let j = i + 1; P.rows[j] && ['pullback', 'waiting', 'setup', 'entry'].includes(P.rows[j].state) && P.rows[j].dir === r.dir; j++) {
      if (Math.max(...m5.slice(i, j).map(best)) >= Math.max(...m5.slice(Math.max(0, i - SETUP.long), i).map(best))) return; // a new best price since
      if (P.rows[j].state === 'entry') { entered++; return; }
      if (P.rows[j].state === 'setup') again++;
    }
  });
  assert.ok(entered > 0 && again > 0, `${entered} ${again}`);
});

test('a market gone quiet alone never makes a dip too deep: a setup is cancelled for its depth only when that is over SETUP.deep in the ATR at its best price too, so less often than with the ATR of now alone', () => {
  const deep = { now: 0, then: 0 };
  for (const { m5, m15, P } of MARKETS) {
    const A = atrSeries(m5, RSI_ATR), plan = planRows(m5, m15);
    deep.then += planRows(m5, m15, { yardstick: 'now' }).filter((r) => r.reason === 'deep').length;
    P.rows.forEach((r, i) => {
      if (r.reason !== 'deep') return;
      deep.now++;
      const { x } = plan[i], d = r.dir, far = (d > 0 ? m5[x].h : -m5[x].l) - Math.min(...m5.slice(x + 1, i + 1).map((q) => (d > 0 ? q.l : -q.h)));
      assert.ok(far > SETUP.deep * A[x] && far > SETUP.deep * A[i], `${i}`);
    });
  }
  assert.ok(deep.now > 0 && deep.then > deep.now, JSON.stringify(deep));
});

test('one entry for one best price: a second one only after a new high (BUY) or low (SELL) since, or a new direction', () => {
  for (const { m5, P } of MARKETS) {
    let last = null;
    P.rows.forEach((r, i) => {
      if (r.state !== 'entry') return;
      const between = last !== null && P.rows.slice(last + 1, i);
      if (between && P.rows[last].dir === r.dir && between.every((x) => x.state === 'running' || x.state === 'weak' || x.state === 'pullback')) {
        const best = (a, b) => Math.max(...m5.slice(a, b).map((q) => (r.dir > 0 ? q.h : -q.l)));
        assert.ok(best(last, i) >= best(last - SETUP.long, last), `${i}`);
      }
      last = i;
    });
  }
});

test('score: at most its parts together; no part alone can make an entry, and none is needed', () => {
  const { push, m15, m5, reset, back, room } = SCORE;
  const parts = [push.points * push.at.length, m15.points * m15.at.length, m5.points * m5.at.length, reset.points * reset.at.length, back.points, room.points];
  assert.equal(parts.reduce((a, b) => a + b), SCORE.most);
  assert.deepEqual([SCORE.setup, SCORE.least], [4, 8]);
  for (const p of parts) { assert.ok(p < SCORE.least, 'not enough alone'); assert.ok(SCORE.most - p >= SCORE.least, 'enough without it'); }
  assert.ok(m15.points * m15.at.length + m5.points * m5.at.length + reset.points * reset.at.length > SCORE.most / 2, 'most of it is RSI\'s');
});

test('SELL is BUY upside down: the mirrored market gives the mirrored rows', () => {
  for (const seed of [1, 4]) {
    const a = read(market(seed)).rows, b = read(market(seed, 3000, { mirrored: true })).rows;
    a.forEach((r, i) => assert.deepEqual([b[i].state, b[i].dir + 0, b[i].reason, b[i].score, b[i].candle, b[i].held], [r.state, -r.dir + 0, r.reason, r.score, r.candle, r.held], `${i}`));
  }
});

// ---------- no repaint, no look ahead, reload ----------

test('no repaint: candle after candle, what a close was said to be never changes; at a quarter hour nothing is confirmed until its M15 candle is there', () => {
  const { m5, m15, P } = MARKETS[0], said = new Map();
  let quarters = 0, waited = 0;
  for (let e = 2200; e < 2350; e++) {
    const done = finished(m15, m5[e].t).slice(-999), H = rsiHistory(m5.slice(e - 998, e + 1), M5);
    if (done.at(-1).t + M15 === m5[e].t + M5) { // the quarter's M15 candle comes after its M5 candle
      quarters++;
      const early = pullbackHistory(H, done.slice(0, -1)), model = rsiModel(early);
      assert.equal(early.waiting, 1);
      const before = shownAt(early.rows, early.rows.length - 2);
      if (model.wait) { waited++; assert.equal(model.dev, true); } else assert.deepEqual([model.state, model.dir], [before.state, before.dir], 'as at the close before');
    }
    const now = pullbackHistory(H, done);
    assert.equal(now.waiting, 0);
    for (const r of now.rows.slice(-300)) {
      const s = `${r.state} ${r.dir} ${r.candle} ${r.held}`;
      assert.equal(said.get(r.t) ?? s, s, `${r.t}`);
      said.set(r.t, s);
    }
  }
  assert.ok(quarters >= 50 && waited > 0, `${quarters}, ${waited}`);
  // and the whole market read at once, with candles that came long after, says the same
  P.rows.slice(2200, 2350).forEach((r) => assert.equal(`${r.state} ${r.dir} ${r.candle} ${r.held}`, said.get(r.t)));
});

test('reload: another first candle, the same confirmed rows and the same picture', () => {
  for (const { m5, m15 } of MARKETS.slice(0, 4)) {
    const running = m5.at(-1), at = (cut) => pullbackHistory(rsiHistory(m5.slice(-1000 + cut, -1), M5), finished(m15, m5.at(-2).t).slice(-900 + cut));
    const a = at(0);
    for (const cut of [1, 3, 50, 90]) {
      const b = at(cut);
      a.rows.slice(-200).forEach((r, i) => { const q = b.rows.at(i - 200); assert.deepEqual([r.state, r.dir, r.reason, r.candle, r.held], [q.state, q.dir, q.reason, q.candle, q.held]); });
      assert.deepEqual(rsiModel(a, running), rsiModel(b, running));
    }
  }
});

test('running candle: read on without changing the rows; it may only announce an entry, a setup, a cancel or a weak momentum, marked dev', () => {
  const NEWS = ['entry', 'setup', 'cancelled', 'weak'];
  let dev = 0, same = 0, all = 0;
  for (const { m5, m15, P } of MARKETS.slice(0, 4)) for (let e = 2000; e < m5.length - 1; e++) {
    const coming = P.rows[e + 1].state !== P.rows[e].state && NEWS.includes(P.rows[e + 1].state);
    if (!coming && e % 100) continue; // the closes right before something happens, and some where nothing does
    const H = rsiHistory(m5.slice(e - 998, e + 1), M5), Q = pullbackHistory(H, finished(m15, m5[e].t)), was = JSON.stringify(Q.rows), next = m5[e + 1], ahead = pullbackAhead(Q, next), done = shownAt(Q.rows), m = rsiModel(Q, next);
    assert.equal(JSON.stringify(Q.rows), was);
    assert.deepEqual(pullbackAhead(Q, next), ahead, 'the same again: nothing is kept from a look ahead');
    if (m.dev) { dev++; assert.ok(NEWS.includes(m.state)); assert.equal(m.state, ahead.state); assert.equal(m.ago, 0); } else assert.deepEqual([m.state, m.dir, m.ago], [done.state, done.dir, done.ago]);
    all++;
    if (ahead.state === P.rows[e + 1].state) same++;
  }
  assert.ok(dev >= 20, `${dev}`);
  assert.ok(same / all > 0.97, `at its last price the running candle says what its close will: ${same} of ${all}`);
});

test('shown: an entry stays ENTRY_STAYS closes after its own, with its age, but not once the momentum is weak; a cancelled setup CANCEL_STAYS closes', () => {
  const rows = (...states) => states.map((state, t) => ({ t, state, dir: 1, side: 1, E: 1 })), say = (list) => { const s = shownAt(list); return [s.state, s.ago]; };
  assert.deepEqual([ENTRY_STAYS, CANCEL_STAYS], [3, 2]);
  assert.deepEqual(say(rows('pullback', 'entry')), ['entry', 0]);
  assert.deepEqual(say(rows('entry', 'running', 'running', 'running')), ['entry', 3]);
  assert.deepEqual(say(rows('entry', 'running', 'running', 'running', 'running')), ['running', 0]);
  assert.deepEqual(say(rows('entry', 'weak')), ['weak', 0]);
  assert.deepEqual(say(rows('entry', 'weak', 'running')), ['running', 0], 'back from weak: running, not a new entry');
  assert.deepEqual(say(rows('cancelled', 'none')), ['cancelled', 1]);
  assert.deepEqual(say(rows('cancelled', 'waiting', 'waiting')), ['waiting', 0]);
  assert.deepEqual(say(rows('cancelled', 'pullback')), ['pullback', 0]);
  assert.equal(shownAt([]), null);
});

test('shown: a setup stays as long as its row says it is held, with its age and what it was made on, the sides of now; never longer than SETUP_STAYS closes, nor past a new low of the dip or a side that left', () => {
  const made = { t: 0, state: 'setup', dir: 1, side: 1, E: 1, depth: 2, score: 5, candle: true }, later = (o) => ({ t: 1, state: 'pullback', dir: 1, side: 1, E: 1, depth: 2.4, score: 3, candle: false, ...o });
  assert.equal(SETUP_STAYS, 3);
  assert.deepEqual(shownAt([made]), { ...made, ago: 0 });
  assert.deepEqual(shownAt([made, later({ held: 1 })]), { ...made, t: 1, ago: 1 });
  assert.deepEqual(shownAt([made, later({})]), { ...later({}), ago: 0 }, 'not held: the pullback itself');
  let shown = 0;
  for (const { P } of MARKETS) P.rows.forEach((r, i) => {
    if (!r.held) return;
    shown++;
    const back = P.rows.slice(i - r.held, i + 1), low = (k) => (r.dir > 0 ? P.H.bars[k].l : -P.H.bars[k].h);
    assert.ok(r.held <= SETUP_STAYS && r.state === 'pullback' && back[0].state === 'setup' && back.slice(1).every((x) => x.side === r.dir && x.E === r.dir), `${i}`);
    for (let k = i - r.held + 1; k <= i; k++) assert.ok(low(k) >= low(i - r.held) || low(k) >= Math.min(...Array.from({ length: SETUP.long }, (_, j) => low(i - r.held - j))), 'no new low');
    const s = shownAt(P.rows, i);
    assert.deepEqual([s.state, s.ago, s.depth, s.score, s.t], ['setup', r.held, back[0].depth, back[0].score, r.t]);
  });
  assert.ok(shown > 50, `${shown}`);
});

/** Every value of a model: whole numbers 0 – 99 (−1 … 1 a side), the engine's words, true / false / null. */
function discrete(m) {
  assert.deepEqual(Object.keys(m).sort(), ['E', 'ago', 'candle', 'depth', 'dev', 'dir', 'power', 'r', 'reason', 'side', 'state', 'wait']);
  for (const k of ['dir', 'side', 'E']) assert.ok([-1, 0, 1].includes(m[k]), k);
  for (const v of [m.ago, m.depth, ...m.r]) assert.ok(Number.isInteger(v) && v >= 0 && v <= 99, `${v}`);
  for (const k of ['dev', 'wait', 'candle']) assert.equal(typeof m[k], 'boolean');
  assert.ok([0, 1, 2, null].includes(m.power), 'the score in three steps: itself it is not in it');
  assert.match(m.state, /^[a-z]+$/);
  assert.ok(m.reason === null || /^[a-z]+$/.test(m.reason));
}

test('the picture\'s values: whole numbers and words only, never the score, a price or a chance; unknown without both direction engines', () => {
  for (const { m5, m15 } of MARKETS) for (let e = 2000; e < 2900; e += 180) {
    const P = pullbackHistory(rsiHistory(m5.slice(e - 998, e + 1), M5), finished(m15, m5[e].t));
    discrete(rsiModel(P));
    discrete(rsiModel(P, m5[e + 1]));
  }
  const { m5, m15 } = MARKETS[0], H = rsiHistory(m5, M5);
  assert.equal(pullbackHistory(null, m15), null);
  assert.equal(pullbackHistory(H, []), null);
  assert.equal(pullbackHistory(H, m15.slice(0, 300)), null, 'the trend engine needs more M15 candles');
  assert.equal(rsiModel(null), null);
  assert.equal(rsiModel({ M1: null, M5: null }), null, 'what an older picture asked for');
  assert.equal(rsiModel(pullbackHistory(rsiHistory(m5.slice(0, 2702), M5), m15.slice(0, 898))), null, 'M15 more than one close late');
});

// ---------- its data (src/data/rsiFeed.js) ----------

test('feed: the M5 engine\'s history and the structure feed\'s M15 candles, judged once per new candle; unknown without them or when they are old', () => {
  const { m5, m15 } = MARKETS[1], e = 2500, history = rsiHistory(m5.slice(e - 998, e + 1), M5), running = m5[e + 1], now = running.t + 60_000, list = finished(m15, m5[e].t);
  const structures = { state: { M15: { candles: list } } }, feed = new RsiFeed({ structures }), P = pullbackHistory(history, list);
  assert.deepEqual(feed.value({ now, m5: { history, running } }), rsiModel(P, running));
  const { judged } = feed.last;
  feed.value({ now: now + 500, m5: { history, running: { ...running, c: running.c + 1, h: running.h + 1 } } });
  assert.equal(feed.last.judged, judged, 'not judged again every half second');
  structures.state.M15.candles = [...list];
  feed.value({ now, m5: { history, running } });
  assert.notEqual(feed.last.judged, judged, 'judged again with a new list of M15 candles');
  assert.equal(feed.value({ now, m5: null }), null);
  assert.equal(feed.value({ now: now + 3 * M5, m5: { history, running } }), null, 'M5 more than two candles old');
  structures.state.M15.candles = list.slice(0, -2);
  assert.equal(feed.value({ now, m5: { history, running } }), null, 'M15 too');
  structures.state.M15.candles = [];
  assert.equal(feed.value({ now, m5: { history, running } }), null);
  assert.equal(new RsiFeed().value({ now, m5: { history, running } }), null);
});

test('feed helpers: shorter candles joined into one; the structure\'s direction: its CHoCH, else its BOS', () => {
  assert.deepEqual(joinBars([{ o: 1, h: 3, l: 0.5, c: 2 }, { o: 2, h: 4, l: 1, c: 1.5 }], 60), { t: 60, o: 1, h: 4, l: 0.5, c: 1.5 });
  assert.equal(joinBars([], 0), null);
  assert.equal(structureBias({ bos: 1, choch: -1 }), -1);
  assert.equal(structureBias({ bos: -1, choch: 0 }), -1);
  assert.equal(structureBias({ bos: 0, choch: 0 }), 0);
  assert.equal(structureBias(null), 0);
});

test('boundaries: the RSI engine makes no request, reads the other engines only through their own functions, and no volume', () => {
  const src = ['../src/analyzers/rsi.js', '../src/data/rsiFeed.js'].map((p) => readFileSync(new URL(p, import.meta.url), 'utf8')).join('\n');
  const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const word of ['fetch(', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'http://', 'https://', 'localStorage', 'indexedDB', 'Date.now', 'Math.random']) assert.ok(!code.includes(word), `no ${word}`);
  assert.deepEqual([...src.matchAll(/import\s+\{([^}]*)\}\s+from\s+'([^']+)'/g)].map((m) => [m[2], m[1].trim()]), [
    ['./range.js', 'atrSeries'],
    ['./structure.js', 'addFractalCandle, fractalStructure, EXTERNAL_PIVOT'],
    ['./trend.js', 'trendHistory, trendAhead'],
    ['./trendBias.js', 'trendBias'],
    ['../analyzers/rsi.js', 'pullbackHistory, rsiModel'],
    ['../core/utils.js', 'candleStart'],
  ]);
  for (const word of ['volume', 'delta:.*taker', 'support', 'resistance', 'liquidity', 'fibonacci', 'poc', 'stop', 'target', 'probability']) assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(code), `no ${word} in the code`);
});
