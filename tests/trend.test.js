import test from 'node:test';
import assert from 'node:assert/strict';
import { trendStrength, trendTools, windowStrength, TREND_MIN_CANDLES, TREND_BANDS } from '../src/analyzers/trend.js';
import { TrendFeed, TREND_TIMEFRAMES, TREND_RETRY_MS } from '../src/data/trendFeed.js';
import { drawPip, pipLayout, trendOf, chartOf, smcOf, TREND_LEAN } from '../src/ui/pipDraw.js';

/*
 * The trend-strength engine (src/analyzers/trend.js), its candles (src/data/trendFeed.js) and its
 * row in the floating window (src/ui/pipDraw.js), on made-up markets: a quiet random walk, then
 * a last stretch that trends up, down, sideways or jumps once.
 */

/** A seeded random walk of n one-minute candles: each close drift + noise of about ±vol. */
function walk(n, { drift = 0, vol = 50, start = 100_000, t0 = 0, seed = 1 } = {}) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  let p = start;
  for (let i = 0; i < n; i++) {
    const o = p, c = o + drift + (rnd() - 0.5) * 2 * vol;
    out.push({ t: t0 + i * 60_000, o, c, h: Math.max(o, c) + rnd() * 0.6 * vol, l: Math.min(o, c) - rnd() * 0.6 * vol });
    p = c;
  }
  return out;
}
const BASE = walk(560);
/** The base walk and then n candles of drift (per candle) and noise vol. */
const tail = (drift, n = 14, vol = 50, seed = 7) => [...BASE, ...walk(n, { drift, vol, start: BASE.at(-1).c, t0: BASE.at(-1).t + 60_000, seed })];
const DEPTHS = ['micro', 'middle', 'main'];
const scale = (list, k) => list.map((b) => ({ ...b, o: b.o * k, h: b.h * k, l: b.l * k, c: b.c * k }));

test('trend: every value two digits at most, bullish + bearish never over 99, a length inside its depth', () => {
  for (const drift of [-90, -40, -10, 0, 10, 40, 90]) {
    for (const seed of [3, 7, 11]) {
      const r = trendStrength(tail(drift, 14, 50, seed));
      for (const d of DEPTHS) {
        const x = r[d];
        assert.ok(x, `${d} measured`);
        assert.ok(Number.isInteger(x.bull) && Number.isInteger(x.bear) && x.bull >= 0 && x.bear >= 0, `${d} whole`);
        assert.ok(x.bull + x.bear <= 99, `${d} ${x.bull}+${x.bear} ≤ 99`);
        const [lo, hi] = TREND_BANDS[d];
        assert.ok(x.len >= lo && x.len <= hi, `${d} length ${x.len} in ${lo}–${hi}`);
      }
    }
  }
});

test('trend: a steady rise is bullish at every depth, a steady fall bearish (mirror)', () => {
  const up = trendStrength(tail(40)), down = trendStrength(tail(-40));
  for (const d of DEPTHS) {
    assert.ok(up[d].bull >= 60 && up[d].bear <= 10, `up ${d}: ${up[d].bull}/${up[d].bear}`);
    assert.ok(down[d].bear >= 60 && down[d].bull <= 10, `down ${d}: ${down[d].bull}/${down[d].bear}`);
  }
});

test('trend: sideways is weak on both sides; a stronger rise is stronger', () => {
  const flat = trendStrength(tail(0, 14, 50, 3)), up = trendStrength(tail(40, 14, 50, 3));
  for (const d of DEPTHS) {
    assert.ok(flat[d].bull + flat[d].bear < up[d].bull + up[d].bear, `${d}: chop has less trend`);
    assert.ok(Math.max(flat[d].bull, flat[d].bear) < 60, `${d} chop ${flat[d].bull}/${flat[d].bear}`);
  }
  const weak = trendStrength(tail(15, 14, 50, 3)).main, strong = trendStrength(tail(60, 14, 50, 3)).main;
  assert.ok(strong.bull > weak.bull, `main ${weak.bull} < ${strong.bull}`);
});

test('trend: the same at any price and any volatility (all measured in ATR)', () => {
  for (const drift of [-40, 0, 40]) {
    const list = tail(drift);
    assert.deepEqual(trendStrength(scale(list, 10)), trendStrength(list), `×10, drift ${drift}`);
    assert.deepEqual(trendStrength(scale(list, 0.01)), trendStrength(list), `×0.01, drift ${drift}`);
  }
});

test('trend: one jump is an impulse, weaker than a steady trend of the same move', () => {
  const list = tail(0, 14, 50, 5);
  const e = list.length - 1;
  // a 5-candle window: the same net move, once as four flat candles and one jump, once steady
  const jump = list.slice(0, -5), steady = list.slice(0, -5);
  let p = jump.at(-1).c, q = p;
  for (let i = 0; i < 5; i++) {
    const t = jump.at(-1).t + 60_000;
    const d = i === 2 ? 400 : 0;
    jump.push({ t, o: p, c: p + d, h: p + d + 10, l: p - 10 }); p += d;
    steady.push({ t, o: q, c: q + 80, h: q + 90, l: q - 10 }); q += 80;
  }
  const P = (l) => windowStrength(trendTools(l), e, 5);
  assert.ok(P(jump).k < P(steady).k, `jump ${P(jump).k.toFixed(2)} < steady ${P(steady).k.toFixed(2)}`);
});

test('trend: a dead market (ATR far under its usual) cannot show a full trend', () => {
  const quiet = [...BASE, ...walk(14, { drift: 4, vol: 5, start: BASE.at(-1).c, t0: BASE.at(-1).t + 60_000, seed: 9 })];
  const loud = tail(40, 14, 50, 9);
  assert.ok(trendStrength(quiet).main.bull < trendStrength(loud).main.bull);
  assert.ok(trendStrength(quiet).main.bull + trendStrength(quiet).main.bear <= 60, 'capped');
});

test('trend: too few candles, or no movement to measure by: every depth unknown', () => {
  const none = { micro: null, middle: null, main: null };
  assert.deepEqual(trendStrength([]), none);
  assert.deepEqual(trendStrength(null), none);
  assert.deepEqual(trendStrength(BASE.slice(0, TREND_MIN_CANDLES - 1)), none);
  assert.ok(trendStrength(BASE.slice(0, TREND_MIN_CANDLES)).main, 'enough with the least');
  const flat = Array.from({ length: 80 }, (_, i) => ({ t: i * 60_000, o: 100, h: 100, l: 100, c: 100 }));
  assert.deepEqual(trendStrength(flat), none, 'no range at all: no yardstick');
  const bad = tail(40).map((b, i) => (i % 7 ? b : { ...b, c: NaN }));
  for (const d of DEPTHS) assert.ok(trendStrength(bad)[d], 'broken candles are skipped');
});

test('trend: only the candles given count (a running candle is not passed in)', () => {
  const list = tail(40);
  assert.deepEqual(trendStrength(list.slice(0, -1)), trendStrength(list.slice(0, -1)), 'pure');
  assert.notDeepEqual(trendStrength(list), trendStrength(list.slice(0, -1)), 'each close moves it');
});

// ---------- the feed ----------

test('feed: asks each timeframe once per close, measures only finished candles, retries a failure', async () => {
  let now = 15 * 60_000 * 1000 + 2_000; // 2 s after a close of all three
  const asked = [];
  let fail = false;
  const exchange = {
    async klines(interval, { limit }) {
      asked.push(interval);
      if (fail) throw new Error('down');
      const tf = TREND_TIMEFRAMES.find((x) => x.interval === interval);
      const open = Math.floor(now / tf.ms) * tf.ms;
      // the newest `limit`, the running one too (as Binance gives them)
      return walk(limit, { drift: 30, t0: open - (limit - 1) * tf.ms }).map((b, i, a) => ({ ...b, t: open - (a.length - 1 - i) * tf.ms }));
    },
  };
  const feed = new TrendFeed({ now: () => now, exchange });
  feed.tick();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked.sort(), ['15m', '1m', '5m']);
  const v = feed.value();
  for (const id of ['M1', 'M5', 'M15']) assert.ok(v[id]?.main?.bull > v[id].main.bear, `${id} measured`);
  asked.length = 0;
  now += 30_000; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, [], 'nothing closed: nothing asked');
  now += 30_000; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m'], 'the next minute: M1 only');
  // a failure: asked again after the retry time, the old numbers kept meanwhile
  asked.length = 0; fail = true;
  now += 60_000; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m']);
  feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m'], 'not at once');
  assert.ok(feed.value().M1, 'one candle old: still shown');
  now += TREND_RETRY_MS; fail = false; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m', '1m'], 'asked again');
  // two candles old: not shown
  fail = true; now += 3 * 60_000;
  assert.equal(feed.value().M1, null);
});

// ---------- the row in the floating window ----------

test('row: trendOf keeps whole 0–99 numbers, unknown as null, and counts the tiles that lean', () => {
  const t = trendOf({
    M1: { micro: { bull: 72, bear: 8 }, middle: { bull: 58, bear: 15 }, main: { bull: 41, bear: 22 } },
    M5: { micro: { bull: 18, bear: 64 }, middle: { bull: 35, bear: 40 }, main: null },
    M15: { micro: { bull: 120, bear: 1 }, middle: { bull: 5.5, bear: 2 }, main: { bull: 74, bear: 6 } },
  });
  assert.deepEqual(t.tfs.map((x) => x.id), ['M1', 'M5', 'M15']);
  assert.deepEqual(t.tfs[0].tiles[0], { bull: 72, bear: 8 });
  assert.equal(t.tfs[1].tiles[2], null);
  assert.equal(t.tfs[2].tiles[0], null, 'over 99');
  assert.equal(t.tfs[2].tiles[1], null, 'not whole');
  assert.equal(TREND_LEAN, 15);
  assert.deepEqual([t.up, t.down], [4, 1], '72/8 58/15 41/22 74/6 bullish; 18/64 bearish; 35/40 neither');
  assert.deepEqual(trendOf(null), { tfs: ['M1', 'M5', 'M15'].map((id) => ({ id, tiles: [null, null, null] })), up: 0, down: 0 });
});

/** A 2D context that records texts (width 0.6 × size per character). */
function recorder() {
  const texts = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, texts,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, color: this.fillStyle });
    },
  };
  for (const name of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'closePath', 'fill', 'stroke', 'rect', 'setTransform']) ctx[name] = () => {};
  return ctx;
}

test('row: drawn right above the E / I line, one line, inside the picture, no text over another, nothing else moved', () => {
  const value = {
    M1: { micro: { bull: 72, bear: 8 }, middle: { bull: 58, bear: 15 }, main: { bull: 41, bear: 22 } },
    M5: { micro: { bull: 18, bear: 64 }, middle: { bull: 35, bear: 40 }, main: null },
    M15: { micro: { bull: 55, bear: 20 }, middle: { bull: 61, bear: 14 }, main: { bull: 74, bear: 6 } },
  };
  for (const [width, height] of [[1280, 720], [960, 960], [1600, 576], [720, 1280]]) {
    const base = { live: true, chart: chartOf([], null), smc: smcOf(null) };
    const c = recorder();
    const L = drawPip(c, { ...base, trend: trendOf(value) }, { width, height, radius: 100 });
    assert.deepEqual(L, pipLayout(width, height, 100, 2), 'two lines');
    const row = L.rows[1];
    const mine = c.texts.filter((t) => t.y0 >= row.y - 1e-6 && t.y1 <= row.y + row.h + 1e-6);
    assert.equal(mine.filter((t) => /^\d\d$|^––$/.test(t.str)).length, 18, '18 numbers');
    for (const id of ['M1', 'M5', 'M15', '6▲', '1▼']) assert.ok(mine.some((t) => t.str === id), id);
    for (const t of mine) assert.ok(t.x0 >= row.x - 1e-6 && t.x1 <= row.x + row.w + 1e-6, `${t.str} inside @ ${width}×${height}`);
    for (let i = 0; i < mine.length; i++) {
      for (let j = i + 1; j < mine.length; j++) {
        const a = mine[i], b = mine[j];
        const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;
        assert.ok(!over, `"${a.str}" over "${b.str}"`);
      }
    }
    for (const t of c.texts) assert.ok(!/undefined|NaN|null|Infinity/.test(t.str), t.str);
    // the E / I line where it always is
    const plain = recorder();
    const L0 = drawPip(plain, base, { width, height, radius: 100 });
    assert.deepEqual(L.smc, L0.smc, 'the E / I line has not moved');
  }
});
