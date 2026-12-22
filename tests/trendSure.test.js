import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trendHistory, trendAhead, TREND_DEPTHS, TREND_WARM, TREND_USUAL, TREND_ATR } from '../src/analyzers/trend.js';
import { nextSwing, firmAt, trendConfirm, SURE_TURN, SURE_BACK, SURE_FRESH } from '../src/analyzers/trendSure.js';
import { trendBias, trendOutput } from '../src/analyzers/trendBias.js';
import { atrSeries } from '../src/analyzers/range.js';
import { TrendFeed } from '../src/data/trendFeed.js';
import { drawPip, trendOf, chartOf, smcOf, TREND_COLORS } from '../src/ui/pipDraw.js';
import { confirm, grade } from '../mockups/adx-v2/lib/confirmed.js';

/*
 * CONFIRMED, the second grade of a side (src/analyzers/trendSure.js): the rule itself, held against the one that was measured
 * (mockups/adx-v2/CONFIRMED.md), and what the card says of it (src/ui/adxCard.js). On the chart's lines: tests/m5CardsOnChart.test.js.
 *
 * What must hold: it is the measured rule and no other; nothing repaints, nothing looks ahead; never on WAIT, on a side that is
 * weakening or ending, or on the running candle; unknown is never confirmed; and a card without it is drawn as it was before.
 */
const DATA = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8'));
const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, IDS = ['M1', 'M5', 'M15'], NEXT = { M1: 'M5', M5: 'M15' };
/** Real BTC/USDT candles, December 2026. */
const REAL = Object.fromEntries(IDS.map((id) => [id, DATA[id].map(([t, o, h, l, c]) => ({ t, o, h, l, c }))]));
const newest = (H) => H.rows.at(-1), sures = (r) => TREND_DEPTHS.map((d) => r[d].confirmed);
const done = (id, now, keep = 999) => REAL[id].filter((b) => b.t + MS[id] <= now).slice(-keep);
/** The three histories as the feed has them at a time. */
function at(now) {
  const M15 = trendConfirm(trendHistory(done('M15', now), 'M15')), M5 = trendConfirm(trendHistory(done('M5', now), 'M5'), M15);
  return { M1: trendConfirm(trendHistory(done('M1', now), 'M1'), M5), M5, M15 };
}
const NOW = Date.parse('2026-12-18T00:00:00Z');
/** Main's side of the newest candle of a history that had closed when a candle of `ms` opened at t did. */
const mainAt = (H, ms) => (t) => H.rows.findLast((r) => r.t + MS[H.id] <= t + ms)?.main.side ?? 0;

// ---------- the rule ----------

test('the rule is the measured one: on real candles every depth of every timeframe, and the answer, are confirmed exactly where the research says so', () => {
  let n = 0, yes = 0;
  for (const now of [NOW, NOW - 3 * 86_400_000]) {
    const H = at(now);
    for (const id of IDS) {
      const rows = confirm(done(id, now), H[id].rows, id, NEXT[id] ? mainAt(H[NEXT[id]], MS[id]) : undefined);
      H[id].rows.forEach((r, i) => TREND_DEPTHS.forEach((d) => { n++; if (r[d].confirmed) yes++; assert.equal(r[d].confirmed, rows[i][d].sure, `${id} ${d} ${new Date(r.t).toISOString()}`); }));
      if (id === 'M5') H.M5.rows.forEach((r, i) => { const M15 = H.M15.rows.findLast((q) => q.t + MS.M15 <= r.t + MS.M5); if (M15) assert.equal(trendBias({ M5: r, M15 }).confirmed, grade({ M5: rows[i], M15 }).sure); });
    }
  }
  assert.ok(n > 8000 && yes > 500, `${yes} of ${n}`);
});

test('the rule, the long way: a confirmed side is Strong, not running out, with its own swing, near that swing\'s fresh best, and nothing larger is against it', () => {
  const H = at(NOW), seen = { yes: 0, no: 0 };
  for (const id of IDS) {
    const list = done(id, NOW), atr = atrSeries(list, TREND_ATR), above = NEXT[id] ? mainAt(H[NEXT[id]], MS[id]) : () => 0;
    H[id].rows.forEach((r, j) => {
      const i = TREND_WARM + j, usual = atr.slice(i - TREND_USUAL + 1, i + 1).sort((p, q) => p - q)[TREND_USUAL / 2];
      const larger = { micro: r.middle.side, middle: r.main.side, main: above(r.t) };
      for (const d of TREND_DEPTHS) {
        const s = r[d];
        if (!s.confirmed) { seen.no++; continue; }
        seen.yes++;
        assert.equal(s.level, 3 * s.side);
        assert.ok(['start', 'rising', 'steady'].includes(s.phase), s.phase);
        assert.notEqual(larger[d], -s.side);
        // the best of the last few candles is the best for long: none of the candles since the swing's turn is beyond it
        const fresh = list.slice(i - SURE_FRESH[d], i + 1), best = s.side > 0 ? Math.max(...fresh.map((b) => b.h)) : Math.min(...fresh.map((b) => b.l));
        const back = s.side * (best - list[i].c);
        assert.ok(back < SURE_BACK * SURE_TURN[id][d] * usual + 1e-9, `${id} ${d}: ${back} back`);
      }
    });
  }
  assert.ok(seen.yes > 250 && seen.no > 10 * 250, JSON.stringify(seen));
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

test('a depth\'s own part: every one of its conditions is needed, up and down alike', () => {
  for (const side of [1, -1]) {
    const s = { side, level: 3 * side, phase: 'steady' }, w = { dir: side, hi: 100, lo: 100, hiAt: 50, loAt: 50 }, c = 100 - side * 2, ask = (o = {}, p = {}, q = {}) => firmAt({ ...s, ...o }, { ...w, ...p }, q.c ?? c, q.i ?? 52, 10, q.d ?? 'middle');
    assert.equal(ask(), true);
    for (const phase of ['start', 'rising']) assert.equal(ask({ phase }), true, phase);
    for (const o of [{ side: 0, level: 0 }, { level: 2 * side }, { level: side }, { phase: 'weakening' }, { phase: 'ending' }]) assert.equal(ask(o), false, JSON.stringify(o));
    for (const dir of [0, -side]) assert.equal(ask({}, { dir }), false, 'the swing goes another way, or none');
    assert.equal(ask({}, {}, { c: 100 - side * 3 }), false, 'too far back');
    for (const [d, n] of Object.entries(SURE_FRESH)) assert.deepEqual([ask({}, {}, { d, i: 50 + n }), ask({}, {}, { d, i: 51 + n })], [true, false], `${d}: an old best`);
  }
});

test('upside down candles give the mirror image', () => {
  const flip = (l) => l.map((b) => ({ t: b.t, o: 2e5 - b.o, c: 2e5 - b.c, h: 2e5 - b.l, l: 2e5 - b.h })), grades = (f) => {
    const M15 = trendConfirm(trendHistory(f(done('M15', NOW)), 'M15')), M5 = trendConfirm(trendHistory(f(done('M5', NOW)), 'M5'), M15);
    return [M15, M5].map((H) => H.rows.map((r) => TREND_DEPTHS.map((d) => (r[d].confirmed ? r[d].side : 0))));
  };
  const a = grades((l) => l), b = grades(flip);
  assert.deepEqual(b.map((H) => H.map((r) => r.map((x) => -x || 0))), a);
  assert.ok(a.flat(2).filter(Boolean).length > 100);
});

// ---------- the next larger timeframe ----------

/** A history of rows made by hand: Main's side at each, all three firm. */
const S = (side, o = {}) => ({ v: side, side, was: side, to: 0, level: 3 * side, phase: side ? 'steady' : 'flat', way: null, fast: 0, last: side, age: 4, more: false, strength: side ? 70 : 12, hit: false, firm: Boolean(side), confirmed: false, ...o });
const row = (t, micro, middle, main, o = {}) => ({ t, micro: S(micro, o.micro), middle: S(middle, o.middle), main: S(main, o.main) });
const hist = (id, rows) => ({ id, t: rows.at(-1).t, rows });

test('a depth is not confirmed against the next larger one; Main is held against Main of the next timeframe, by the candle that had closed by then', () => {
  const Q = MS.M15, five = [0, 1, 2, 3, 4, 5].map((i) => row(Q + i * MS.M5, 1, 1, 1)), ask = (mains) => trendConfirm(hist('M5', five), hist('M15', mains.map((s, i) => row(i * Q, 0, 0, s)))).rows.map((r) => r.main.confirmed);
  assert.deepEqual(ask([1, 1, 1]), Array(6).fill(true));
  assert.deepEqual(ask([0, 0, 0]), Array(6).fill(true), 'none there is not against it');
  // M15's candle opened at Q closes with the third M5 candle, the one opened at 2 Q with the sixth
  assert.deepEqual(ask([-1, 1, -1]), [false, false, true, true, true, false]);
  assert.deepEqual(sures(trendConfirm(hist('M15', [row(0, 1, -1, 1)])).rows[0]), [false, false, true]);
  assert.deepEqual(sures(trendConfirm(hist('M15', [row(0, 1, 0, -1)])).rows[0]), [true, false, true]);
  assert.deepEqual(sures(trendConfirm(hist('M15', [row(0, 1, 1, 1, { middle: { firm: false } })])).rows[0]), [true, false, true]);
});

test('a larger timeframe that is not known confirms nothing of Main; its newest candle a moment late: the one before it counts until it is there', () => {
  const five = hist('M5', [row(2 * MS.M15 - MS.M5, 1, 1, 1)]), ask = (H) => sures(newest(trendConfirm(five, H)));
  for (const H of [null, undefined, hist('M1', [row(0, 1, 1, 1)]), hist('M15', [row(-5 * MS.M15, 1, 1, 1)])]) assert.deepEqual(ask(H), [true, true, false]);
  assert.deepEqual(ask(hist('M15', [row(0, 1, 1, 1)])), [true, true, true], 'the candle opened at one quarter is not here yet');
  assert.deepEqual(ask(hist('M15', [row(0, 1, 1, -1)])), [true, true, false]);
  assert.deepEqual(ask(hist('M15', [row(0, 1, 1, 1), row(MS.M15, 1, 1, -1)])), [true, true, false]);
  assert.equal(trendConfirm(null), null);
});

test('no repaint, no lookahead: what was said when a candle closed is what every later history says of it; the history given is not changed', () => {
  const last = at(NOW), said = Object.fromEntries(IDS.map((id) => [id, new Map(last[id].rows.map((r) => [r.t, sures(r)]))]));
  let n = 0;
  for (let k = 1; k <= 60; k++) {
    const H = at(NOW - k * 35 * MS.M1);
    for (const id of IDS) for (const r of H[id].rows.slice(-40)) { const now = said[id].get(r.t); if (now) { assert.deepEqual(sures(r), now, `${id} ${new Date(r.t).toISOString()}`); n++; } }
  }
  assert.ok(n > 4000, `${n}`);
  const H = trendHistory(done('M5', NOW), 'M5'), was = JSON.stringify(H), G = trendConfirm(H, last.M15);
  assert.equal(JSON.stringify(H), was);
  assert.ok(H.rows.every((r) => sures(r).every((x) => x === false)) && G.rows.some((r) => r.main.confirmed));
  assert.deepEqual(sures(trendAhead(G, { t: G.t + MS.M5, c: done('M5', NOW).at(-1).c })), [false, false, false], 'the running candle is never confirmed');
});

// ---------- the answer, the output, the feed ----------

test('the answer is confirmed only with a side, and only by M5\'s Main; WAIT never is', () => {
  const sure = { main: { confirmed: true } }, up = row(1, 1, 1, 1, sure), ask = (M5, M15) => { const b = trendBias({ M5, M15 }); return [b.side, b.confirmed]; };
  assert.deepEqual(ask(up, row(1, 1, 1, 1)), [1, true]);
  assert.deepEqual(ask(row(1, -1, -1, -1, sure), row(1, 0, 0, 0)), [-1, true]);
  assert.deepEqual(ask(row(1, 1, 1, 1, { micro: { confirmed: true }, middle: { confirmed: true } }), row(1, 1, 1, 1, sure)), [1, false]);
  for (const [M5, M15] of [[up, null], [null, up], [up, row(1, 1, 1, -1)], [row(1, 1, -1, 1, sure), up], [row(1, 1, 1, 1, { main: { confirmed: true, phase: 'ending' } }), up]]) assert.deepEqual(ask(M5, M15), [0, false]);
  const out = trendOutput({ M1: null, M5: up, M15: up });
  assert.deepEqual([out.bias, out.confirmed, out.M5.main.confirmed, out.M5.micro.confirmed], ['BULL', true, true, false]);
  assert.throws(() => { out.confirmed = false; }, TypeError);
});

test('feed: the grades are in the card\'s rows and the chart\'s, worked out once; a new M15 candle that turns against M5 takes it back at once', () => {
  const src = readFileSync(new URL('../src/analyzers/trendSure.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /rest\.js|fetch\(|import /, 'no data of its own');
  const state = () => ({ M1: { candles: done('M1', NOW) }, M15: { candles: done('M15', NOW) } }), m5 = { history: done('M5', NOW), running: null };
  const structures = { state: state() }, feed = new TrendFeed({ structures }), a = feed.value({ now: NOW, m5 }), H = at(NOW);
  for (const id of IDS) assert.deepEqual(a.rows[id], newest(H[id]), id);
  assert.equal(a.rows.M5.main.confirmed, true, 'a moment with a confirmed M5 Main');
  assert.equal(feed.output().confirmed, true);
  assert.deepEqual(a.adx.rows, H.M5.rows);
  assert.equal(feed.value({ now: NOW + 500, m5 }).adx.rows, a.adx.rows, 'nothing new: the same rows');
  // the same M15 candles after a rise as steep as it takes
  const up = done('M15', NOW).map((b, i) => { const f = i < 900 ? 1 : 1 + (i - 899) * 0.01; return { t: b.t, o: b.o * f, h: b.h * f, l: b.l * f, c: b.c * f }; });
  structures.state = { ...state(), M15: { candles: up } };
  const b = feed.value({ now: NOW + 1000, m5 });
  assert.equal(b.rows.M15.main.side, 1);
  assert.deepEqual([b.rows.M5.main.side, b.rows.M5.main.confirmed, feed.output().bias, feed.output().confirmed], [-1, false, 'WAIT', false]);
  structures.state = { ...state(), M15: null };
  assert.equal(feed.value({ now: NOW + 2000, m5 }).rows.M5.main.confirmed, false, 'M15 unknown');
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
function card(rows, [width, height] = FRAMES[0]) {
  const c = recorder(), L = drawPip(c, { live: true, chart: chartOf([], null), smc: smcOf(null), trend: trendOf(rows) }, { width, height, radius: 60 }), r = L.rows[1];
  const inside = (q) => (q.k === 'fillText' ? q.a[2] >= r.y && q.a[2] <= r.y + r.h : q.path.length && q.path.every((p) => p[2] >= r.y - 1 && p[2] <= r.y + r.h + 1));
  return { r, line: L.line, calls: c.calls.filter(inside), all: c.calls };
}
const SURE = { main: { confirmed: true } }, T = TREND_COLORS;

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

test('the card: a confirmed depth has a white rim, in any timeframe and whatever the answer; the others keep theirs', () => {
  const rims = (rows) => card(rows).calls.filter((q) => q.k === 'stroke' && q.path.length === 3 && q.ink !== T.onSide).map((q) => q.ink);
  const flat = row(1, 0, 0, 0);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1, { micro: { confirmed: true }, main: { confirmed: true } }) }), [T.sure, T.sure]);
  assert.deepEqual(rims({ M1: row(1, 1, -1, 0, { middle: { confirmed: true } }), M5: flat, M15: flat }), [T.sure]);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1, { middle: { phase: 'weakening' } }) }), [T.warn]);
  assert.deepEqual(rims({ M1: flat, M5: flat, M15: row(1, 1, 1, 1) }), []);
});

test('the card: without a confirmed depth nothing in it is new, and what is confirmed changes only the card\'s own line', () => {
  const plain = card({ M1: row(1, 1, 0, -1), M5: row(1, 1, 1, 1), M15: row(1, 0, 1, 1) });
  assert.ok(!JSON.stringify(plain.calls).includes(T.onSide) && !plain.calls.some((q) => q.ink === T.sure), 'neither ink is used');
  assert.ok(plain.calls.some((q) => q.a[0] === 'M5 + M15'));
  const sure = card({ M1: row(1, 1, 0, -1), M5: row(1, 1, 1, 1, SURE), M15: row(1, 0, 1, 1) }), rest = (x) => x.all.filter((q) => !x.calls.includes(q));
  assert.deepEqual(rest(sure), rest(plain));
});
