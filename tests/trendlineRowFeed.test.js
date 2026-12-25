import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TrendlineRowFeed, TL_ROWS, TL_ROW_HOLD, TL_ROW_LAG_MS } from '../src/data/trendlineRowFeed.js';
import { trendlineHistory, trendlineReading } from '../src/analyzers/trendlines.js';

/*
 * The micro trendlines of M1 and M15 for the rows under the volatility's row (src/data/trendlineRowFeed.js), on real BTC/USDT candles
 * (mockups/trendlines/data: the app never downloads them) and 1-second bars made to fit them: the engine's own words and nothing
 * else, from closed candles only what is final, never an old history with a candle two further on, no guess for a second not known.
 */
const DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
const MS = { M1: 60_000, M15: 900_000 };
const C = Object.fromEntries(['M1', 'M15'].map((id) => [id, DATA[id].map(([t, o, h, l, c]) => ({ t, o, h, l, c }))]));
const at1 = new Map(C.M1.map((b) => [b.t, b]));
/** Second k (0 .. 59) of an M1 candle: o, then its low, its high, then c; between them on the way; every 7th without a trade (the price before it). */
function second(t) {
  const m = at1.get(t - (t % 60_000)), k = (t % 60_000) / 1000;
  if (!m) return undefined;
  const way = (i) => (i < 20 ? m.o + ((m.l - m.o) * i) / 20 : i < 41 ? m.l + ((m.h - m.l) * (i - 20)) / 21 : m.h + ((m.c - m.h) * (i - 41)) / 18), p = way(k % 7 === 5 ? k - 1 : k);
  return { t, o: p, h: p, l: p, c: p, v: 1, bv: 0, n: k % 7 === 5 ? 0 : 3 };
}
/** The page's kept data at `now`: finished candles come `late` ms after a close; skip: seconds not known. */
const lists = new Map();
function finished(id, now) {
  const end = Math.floor((now - C[id][0].t) / MS[id]), key = `${id}${end}`;
  if (!lists.has(key)) lists.set(key, C[id].slice(Math.max(0, end - 999), end));
  return lists.get(key);
}
const world = (now, { late = 1800, skip = () => false } = {}) => ({
  structures: { state: { M1: { candles: finished('M1', now - late) }, M15: { candles: finished('M15', now - late) } } },
  seconds: { bars: { get: (t) => (t + 1000 <= now && t >= now - 600_000 && !skip(t) ? second(t) : undefined) } },
});
const read = (feed, now, o) => { Object.assign(feed, world(now, o)); return feed.value({ now }); };
/** The candle over [t0, end), of the seconds with trades. */
function made(t0, end) {
  let h = -Infinity, l = Infinity, c = null;
  for (let t = t0; t < end; t += 1000) { const b = second(t); if (b.n) { h = Math.max(h, b.h); l = Math.min(l, b.l); c = b.c; } }
  return c === null ? null : { h, l, c };
}
const words = (r) => (r === null ? null : r.lines.map((L) => [L.d, L.st, L.n, L.sure, L.live, L.fails]));
const engine = (R) => R.lines.map((L) => [L.d, L.st, L.touches.length, L.sure, L.live, L.fails.length]);
const closed = (r) => r.lines.map((L) => [L.d, L.st, L.n, L.sure, L.fails]);
const END = C.M15.at(-1).t - 900_000;

test('the rows say what the untouched engine says of the same candles, with the running candle and without: every word, and the distance within its rounding and its hold', () => {
  const seen = new Set(); let lines = 0;
  for (let k = 0; k < 160; k++) {
    const feed = new TrendlineRowFeed(), prev = {}, from = END - (k + 1) * 7 * 900_000 - (k % 15) * 60_000;
    for (const s of [4, 21, 33, 47, 59]) {
      const now = from + s * 1000 + 400, rows = read(feed, now);
      for (const id of ['M1', 'M15']) {
        const H = trendlineHistory(finished(id, now - 1800)), open = H.t + MS[id], run = made(open, Math.min(open + MS[id], now - (now % 1000)));
        const R = trendlineReading(H, run, prev[id]?.t === H.t ? prev[id] : null); prev[id] = R;
        assert.deepEqual(words(rows[id]), engine(R), `${id} ${new Date(now).toISOString()}`);
        R.lines.forEach((L, i) => {
          const x = (run.c - (L.p0 + L.s * (L.b0 + 1))) / R.a, said = rows[id].lines[i].x;
          assert.equal(said, Math.round(said * 10) / 10, 'one decimal'); lines++; seen.add(`${id} ${L.st}${L.sure ? '+' : ''} ${L.live}`);
          if (L.live === 'pierce' || L.live === 'break') assert.ok(L.d * said <= 0 && L.d * said >= L.d * x - 0.051 - TL_ROW_HOLD, 'beyond the line: never told as on its own side');
          else assert.ok(Math.abs(said - x) < TL_ROW_HOLD + 1e-9, `${said} for ${x}`);
        });
      }
    }
  }
  assert.ok(lines > 1000 && seen.size > 15, `${lines} lines, ${seen.size} kinds`);
});

test('no repaint: what the closed candles say never changes within a candle, and a reload in the middle of it says the same', () => {
  let n = 0;
  for (let k = 0; k < 40; k++) {
    const T = END - (k + 1) * 11 * 900_000, feed = new TrendlineRowFeed(); let first = null;
    for (let now = T + 2000; now < T + 60_000; now += 3000) {
      const rows = read(feed, now), again = read(new TrendlineRowFeed(), now);
      for (const id of ['M1', 'M15']) { assert.deepEqual(closed(rows[id]), closed(again[id])); if (first) assert.deepEqual(closed(rows[id]), closed(first[id])); n++; }
      first ??= rows;
    }
  }
  assert.ok(n > 1000);
});

test('no lookahead: the candles and seconds after now change nothing', () => {
  for (let k = 1; k <= 20; k++) {
    const now = END - k * 13 * 900_000 + 31_000, w = world(now), one = new TrendlineRowFeed(w).value({ now });
    const more = { ...w, seconds: { bars: { get: (t) => (t + 1000 > now ? { t, o: 1, h: 1e9, l: 1, c: 1, v: 1, n: 9 } : w.seconds.bars.get(t)) } } };
    assert.deepEqual(new TrendlineRowFeed(more).value({ now }), one);
  }
});

test('the gap after a close: until the finished candle arrives the row keeps its last word (the closed candle, whole), then it goes on from the new one', () => {
  let changed = 0;
  for (let k = 0; k < 60; k++) {
    const T = END - (k + 1) * 5 * 900_000, feed = new TrendlineRowFeed(), late = 5000; // (T: a close of both)
    for (let now = T - 5000; now < T; now += 1000) read(feed, now, { late });
    const last = read(feed, T, { late });
    for (let now = T + 1000; now < T + late; now += 500) assert.deepEqual(read(feed, now, { late }), last, `${now - T} ms after the close`);
    for (const id of ['M1', 'M15']) assert.equal(feed.rows[id].history.t, T - 2 * MS[id], 'still the history before the close');
    const next = read(feed, T + late, { late });
    for (const id of ['M1', 'M15']) assert.equal(feed.rows[id].history.t, T - MS[id]);
    if (JSON.stringify(next) !== JSON.stringify(last)) changed++;
  }
  assert.ok(changed > 20, 'the new candle does say something new');
});

test('a second not known: no guess, no live mark, the distance of the last close; the newest seconds may be a little late; a second without a trade counts for nothing', () => {
  let live = 0;
  for (let k = 1; k <= 60; k++) {
    const T = END - k * 9 * 900_000 + 7 * 60_000, now = T + 40_000, whole = new TrendlineRowFeed(world(now)).value({ now });
    live += whole.M1.lines.concat(whole.M15.lines).filter((L) => L.live).length;
    const holed = new TrendlineRowFeed(world(now, { skip: (t) => t === T + 12_000 })).value({ now }), none = new TrendlineRowFeed({ ...world(now), seconds: null }).value({ now });
    assert.deepEqual(holed, none);
    for (const id of ['M1', 'M15']) {
      const R = trendlineReading(trendlineHistory(finished(id, now - 1800)));
      assert.deepEqual(words(holed[id]), engine(R)); assert.ok(holed[id].lines.every((L) => L.live === null));
      R.lines.forEach((L, i) => assert.ok(Math.abs(holed[id].lines[i].x - (finished(id, now - 1800).at(-1).c - (L.p0 + L.s * L.b0)) / R.a) <= 0.0501));
    }
    // the newest 3 seconds not kept yet: read up to there; more than the limit: not known
    const lag = (ms) => new TrendlineRowFeed(world(now, { skip: (t) => t >= now - ms })).value({ now });
    assert.deepEqual(lag(3000).M1, new TrendlineRowFeed({ ...world(now), seconds: { bars: { get: (t) => (t < now - 3000 ? second(t) : undefined) } } }).value({ now }).M1);
    assert.deepEqual(lag(TL_ROW_LAG_MS + 1000), none);
  }
  assert.ok(live > 5, `${live} live marks to lose`);
  // a second without a trade, or one known to be empty, carries a price far off: left out
  const now = END + 40_000, w = world(now), wild = (extra) => ({ ...w, seconds: { bars: { get: (t) => { const b = w.seconds.bars.get(t); return b && b.n === 0 ? { ...b, h: 1e9, l: 1, c: 1, ...extra } : b; } } } });
  for (const extra of [{}, { empty: true, n: undefined }]) assert.deepEqual(new TrendlineRowFeed(wild(extra)).value({ now }), new TrendlineRowFeed(w).value({ now }));
});

test('not known (null) is not the same as no lines: no candles, or the newest more than two candles old; each timeframe for itself', () => {
  const now = END + 30_000, w = world(now), rows = (M1, M15) => new TrendlineRowFeed({ ...w, structures: { state: { M1: { candles: M1 }, M15: { candles: M15 } } } }).value({ now });
  const m1 = finished('M1', now), m15 = finished('M15', now);
  assert.deepEqual(rows([], []), { M1: null, M15: null }); assert.deepEqual(rows(undefined, null), { M1: null, M15: null });
  assert.equal(rows(m1, []).M15, null); assert.ok(rows(m1, []).M1); assert.equal(rows([], m15).M1, null); assert.ok(rows([], m15).M15);
  assert.ok(rows(m1.slice(0, -1), m15.slice(0, -1)).M1 && rows(m1.slice(0, -1), m15.slice(0, -1)).M15, 'one candle behind: still told');
  assert.deepEqual(rows(m1.slice(0, -2), m15.slice(0, -2)), { M1: null, M15: null });
  for (const bad of [undefined, NaN, null]) assert.deepEqual(new TrendlineRowFeed(w).value({ now: bad }), { M1: null, M15: null });
  assert.deepEqual(new TrendlineRowFeed().value({ now }), { M1: null, M15: null }); assert.deepEqual(new TrendlineRowFeed().value(), { M1: null, M15: null });
  const flat = Array.from({ length: 300 }, (_, i) => ({ t: m1.at(-1).t - (299 - i) * 60_000, o: 100, h: 101 + (i % 3) * 0.1, l: 99, c: 100 }));
  const none = rows(flat, m15).M1; assert.ok(none && Array.isArray(none.lines), 'known'); let empty = 0;
  for (let k = 0; k < 200 && !empty; k++) { const r = new TrendlineRowFeed(world(END - k * 900_000)).value({ now: END - k * 900_000 }); empty += r.M1?.lines.length === 0; }
  assert.ok(empty, 'and at a real moment there is none');
});

test('no flicker: a price on a rounding edge does not turn the number back and forth, and a clear step of the price does change it', () => {
  let T = null, L = null, R = null;
  for (let k = 0; !L; k++) { T = END - k * 60_000; R = trendlineReading(trendlineHistory(finished('M1', T))); L = R.lines.find((q) => !q.live && q.main); }
  const line = L.p0 + L.s * (L.b0 + 1), price = (x) => line + x * R.a, feed = new TrendlineRowFeed(), M15 = finished('M15', T);
  const say = (x, s) => { const bars = { get: (t) => (t >= T && t < T + 1000 * s ? { t, o: price(x), h: price(x), l: price(x), c: price(x), n: 1 } : undefined) }; Object.assign(feed, { structures: { state: { M1: { candles: finished('M1', T) }, M15: { candles: M15 } } }, seconds: { bars } }); return feed.value({ now: T + 1000 * s }).M1.lines.find((q) => q.d === L.d && q.st !== 'broken' && q.st !== 'retest').x; };
  const side = L.d * 0.849, first = say(side, 1); assert.equal(first, L.d * 0.8);
  for (let s = 2; s < 20; s++) assert.equal(say(L.d * (s % 2 ? 0.849 : 0.851), s), first, 'on the edge');
  assert.equal(say(L.d * 0.96, 21), L.d * 1, 'a clear step');
  assert.equal(say(L.d * 0.91, 22), L.d * 1, 'and held there');
});

test('each timeframe has a feed of its own, the history is worked out once per list of candles, nothing read is changed, and only words and rounded numbers go out', () => {
  const feed = new TrendlineRowFeed(), now = END + 33_000; assert.notEqual(feed.rows.M1.feed, feed.rows.M15.feed);
  read(feed, now); const { history } = feed.rows.M1; read(feed, now + 1000); assert.equal(feed.rows.M1.history, history, 'not worked out again');
  const w = world(now); for (const s of Object.values(w.structures.state)) { Object.freeze(s.candles); s.candles.forEach(Object.freeze); }
  const rows = new TrendlineRowFeed(w).value({ now });
  assert.deepEqual(Object.keys(rows), TL_ROWS.map((r) => r.id)); assert.deepEqual(JSON.parse(JSON.stringify(rows)), rows);
  for (const r of Object.values(rows)) for (const L of r.lines) assert.deepEqual(Object.keys(L), ['d', 'st', 'n', 'x', 'live', 'sure', 'fails']);
});

test('src/main.js: a feed of its own beside the M5 chart\'s (untouched), from data the page has; the file asks for nothing', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), src = readFileSync(new URL('../src/data/trendlineRowFeed.js', import.meta.url), 'utf8');
  assert.match(main, /const trendlineRowFeed = new TrendlineRowFeed\(\{ structures, seconds: market\.seconds \}\);/);
  assert.match(main, /trendlineRows: trendlineRowFeed\.value\(\{ now: market\.now\(\) \}\),/);
  assert.match(main, /trendlines: trendlineFeed\.value\(\{ history: fresh \? e\.ctx\.tl : null, running \}\),/);
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''), /fetch|WebSocket|Date\.now|setTimeout|setInterval|XMLHttp|localStorage/);
});
