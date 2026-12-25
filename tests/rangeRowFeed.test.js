import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RangeRowFeed, rangeNews, RANGE_ROW_HOLD } from '../src/data/rangeRowFeed.js';
import { TL_ROW_LAG_MS } from '../src/data/trendlineRowFeed.js';
import { buildContext } from '../src/session/context.js';
import { atrSeries } from '../src/analyzers/range.js';

/*
 * The ranges of M1 and M15 for the rows under the trendlines' (src/data/rangeRowFeed.js), on real BTC/USDT candles (mockups/trendlines/data:
 * the app never downloads them) and 1-second bars made to fit them: what the M5 chart's own way of reading ranges (src/session/context.js)
 * says of the same candles and nothing else, from closed candles only what is final, no guess for a second not known.
 */
const DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
const MS = { M1: 60_000, M15: 900_000 }, IDS = ['M1', 'M15'];
const C = Object.fromEntries(IDS.map((id) => [id, DATA[id].map(([t, o, h, l, c]) => ({ t, o, h, l, c }))]));
const at1 = new Map(C.M1.map((b) => [b.t, b]));
/** Second k (0 .. 59) of an M1 candle: from its open to its low, its high, its close; every 7th without a trade. */
function second(t) {
  const m = at1.get(t - (t % 60_000)), k = (t % 60_000) / 1000;
  if (!m) return undefined;
  const p = k < 20 ? m.o + ((m.l - m.o) * k) / 20 : k < 41 ? m.l + ((m.h - m.l) * (k - 20)) / 21 : m.h + ((m.c - m.h) * (k - 41)) / 18;
  return { t, o: p, h: p, l: p, c: k % 7 === 5 ? 1 : p, n: k % 7 === 5 ? 0 : 3 }; // (a price far off where nobody traded)
}
const lists = new Map();
function finished(id, now) {
  const end = Math.floor((now - C[id][0].t) / MS[id]), key = `${id}${end}`;
  if (!lists.has(key)) lists.set(key, C[id].slice(Math.max(0, end - 999), end));
  return lists.get(key);
}
const world = (now, { late = 0, skip = () => false } = {}) => ({
  structures: { state: Object.fromEntries(IDS.map((id) => [id, { candles: finished(id, now - late) }])) },
  seconds: { bars: { get: (t) => (t + 1000 <= now && t >= now - 600_000 && !skip(t) ? second(t) : undefined) } },
});
const read = (now, o) => new RangeRowFeed(world(now, o)).value({ now });
const END = C.M15.at(-1).t;
/** Moments spread over the data, off the minute. */
const TIMES = Array.from({ length: 160 }, (_, i) => END - 40_000 - i * 61 * 60_000 - (i % 9) * 6000);

/** The same said by the M5 chart's own reading of these candles (`closed`), the candle made so far (`run`) closed on top. */
function engine(closed, ms, run = null) {
  const R = buildContext({ openTime: Infinity, candles: closed }).range, r = R.ranges.at(-1), last = closed.at(-1).t, active = r && !r.out ? r : null, o = R.breakout;
  // (its box and the ATR before it, by hand: 0.5 ATR beyond an edge, or the third close in a row beyond the same one)
  let live = 0;
  if (active && run) {
    const side = (b) => (b.c > active.hi ? 1 : b.c < active.lo ? -1 : 0), d = side(run), since = closed.filter((b) => b.t > active.end);
    const beyond = d > 0 ? run.c - active.hi : active.lo - run.c, back = active.failed.at(-1)?.back ?? -Infinity;
    if (d && (beyond >= 0.5 * atrSeries(closed).at(-1) || (since.length >= 2 && since.slice(-2).every((b) => side(b) === d && b.t >= back)))) live = d;
  }
  return { run: active && { n: (last - active.start) / ms + 1 }, out: o && { d: o.dir, k: (last - o.t) / ms }, live };
}
const made = (t0, end) => { let c = null; for (let t = t0; t < end; t += 1000) if (second(t).n) c = second(t).c; return c === null ? null : { t: t0, c }; };

test('the rows say what the M5 chart\'s own reading of ranges says of the same candles: a range that runs and its candles, the latest breakout, and a break the running candle would make', () => {
  const seen = { run: 0, out: 0, live: 0 };
  for (const now of TIMES) {
    const v = read(now), at = Math.floor(now / 1000) * 1000;
    assert.deepEqual(Object.keys(v), IDS);
    for (const id of IDS) {
      const list = finished(id, now), t0 = list.at(-1).t + MS[id], e = engine(list, MS[id], made(t0, at)), { failed, ...out } = v[id].out;
      assert.deepEqual({ ...v[id], out }, e, `${id} ${new Date(now).toISOString()}`); assert.equal(typeof failed, 'boolean');
      seen.run += Boolean(e.run); seen.out += !e.run; seen.live += Boolean(e.live);
    }
  }
  assert.ok(seen.run > 50 && seen.out > 50 && seen.live > 3, JSON.stringify(seen));
});

test('a breakout that failed is told as one, one that held is not', () => {
  let kept = 0, held = 0;
  for (const [id, step] of [['M1', 23], ['M15', 5]]) for (let i = C[id].length; i > 1000; i -= step) {
    const list = C[id].slice(i - 999, i), N = rangeNews(list, MS[id]), R = buildContext({ openTime: Infinity, candles: list }).range, t = R.breakout.t;
    const back = R.ranges.some((r) => r.failed.some((f) => f.t === t)); if (!back && !R.ranges.some((r) => r.out?.t === t)) continue;
    assert.equal(N.out.failed, back); if (back) kept++; else held++;
  }
  assert.ok(kept > 20 && held > 100, `${kept} failed, ${held} held`);
});

/** 80 M1 candles of 8 June 2026, from 1780930740000 on: open, high, low, close, in cents over 60,000. */
const DROPPED = [
  [398103,400055,394800,396408], [396407,400600,394000,396482], [396544,404600,396544,403628], [403627,409636,403000,407718], [407718,410000,397423,400520], [400520,401399,393362,393529],
  [393528,399600,388401,399134], [399106,404600,399105,403329], [403329,403915,400857,402200], [402200,404978,400583,404977], [404978,407482,403400,406001], [406001,410000,402801,409999],
  [409999,410000,408011,409202], [409202,418398,409201,418398], [418397,419800,416400,419200], [419200,419800,416862,418400], [418399,420000,404000,404000], [403956,408000,402401,403175],
  [403176,403176,394362,394362], [394363,409200,393753,405601], [405600,419998,405600,418872], [418871,420000,408160,410106], [410106,411719,406800,407737], [407717,412600,405671,408450],
  [408451,409401,405119,408620], [408620,415950,408619,413495], [413494,414200,406400,409601], [409601,410582,402200,402201], [402201,408794,401166,408200], [408201,410800,404063,404063],
  [404002,404002,400000,400001], [400001,400600,386688,387801], [387801,397793,387800,390587], [390587,396587,390586,395000], [395000,396198,391200,393128], [393128,393593,386122,386401],
  [386401,387800,381685,382801], [382800,386819,381400,386819], [386818,388712,383799,388537], [388536,396348,384800,386088], [386089,386090,382000,384800], [384800,389460,384200,385001],
  [385001,385840,382017,382799], [382800,386400,380075,383001], [383001,386315,383000,386313], [386313,387726,383800,386600], [386599,387250,382661,382662], [382661,387016,382661,386457],
  [386458,387520,382809,384200], [384199,384901,380668,380669], [380669,382342,379561,381824], [381824,385868,381200,384302], [384301,388159,382400,387999], [387999,402079,387202,401059],
  [401059,402800,392400,392400], [392400,392600,385000,388800], [388800,388800,383800,384599], [384599,386200,379999,380912], [380912,380912,371100,377241], [377241,379600,374600,375002],
  [375002,377448,372849,377448], [377448,378600,370000,370001], [370001,374199,366851,372952], [372952,383000,371792,383000], [383000,385600,380200,380201], [380201,385400,380201,385400],
  [385400,389869,385000,389047], [389047,393800,389047,392846], [392846,392846,381000,386605], [386604,386605,380000,381199], [381200,382740,379643,382740], [382739,382740,379200,380219],
  [380219,387600,380218,387199], [387200,389399,384008,389399], [389399,389400,387200,387401], [387401,387401,380000,380001], [380001,386760,380000,385201], [385200,388000,381600,386401],
  [386400,391190,385600,390770], [390770,398556,390769,394030],
].map(([o, h, l, c], i) => ({ t: 1780930740000 + i * 60_000, o: 60_000 + o / 100, h: 60_000 + h / 100, l: 60_000 + l / 100, c: 60_000 + c / 100 }));

test('a failed breakout is still told as one when an external CHoCH has dropped its range since', () => {
  const read = (n) => buildContext({ openTime: Infinity, candles: DROPPED.slice(0, n) }).range, all = read(80), N = rangeNews(DROPPED, 60_000), t = all.breakout.t, i = DROPPED.findIndex((b) => b.t === t);
  assert.ok(!all.ranges.some((r) => r.out?.t === t || r.failed.some((f) => f.t === t)), 'the range is gone');
  const box = read(i + 1).ranges.find((r) => r.out?.t === t); // (as it was when it broke)
  assert.ok(DROPPED.slice(i + 1, i + 4).some((b) => (N.out.d > 0 ? b.c <= box.hi : b.c >= box.lo)), 'the price came back at once');
  assert.deepEqual(N.out, { d: all.breakout.dir, k: 79 - i, failed: true });
  for (let n = i + 1; n <= 80; n++) { const o = rangeNews(DROPPED.slice(0, n), 60_000).out; assert.equal(o.k, n - 1 - i); }
});

test('no repaint: within a candle only the "?" changes, and a page loaded in the middle of it says the same', () => {
  for (const T of TIMES.slice(0, 40).map((t) => Math.floor(t / 900_000) * 900_000)) {
    const feed = new RangeRowFeed(), first = read(T + 2000), closed = (r) => [r.run, r.out];
    for (const s of [2, 17, 59]) { Object.assign(feed, world(T + s * 1000)); const v = feed.value({ now: T + s * 1000 }); for (const id of IDS) assert.deepEqual(closed(v[id]), closed(first[id])); }
    const late = read(T + 14 * 60_000 + 30_000); assert.deepEqual(closed(late.M15), closed(first.M15));
  }
});

test('a finished candle that has not come yet: the row keeps what it said, the candle that closed whole as its "?"; then it is told as closed', () => {
  let turned = 0;
  for (const id of IDS) for (let k = 1; k < 420; k++) {
    const T = Math.floor(END / MS[id]) * MS[id] - k * MS[id], before = engine(finished(id, T - 1), MS[id]), after = engine(finished(id, T), MS[id]);
    if (!before.run || after.out.k !== 0) continue; // the candles that broke a range
    const gap = read(T + 1000, { late: 1800 })[id], then = read(T + 1000)[id]; turned++;
    assert.deepEqual(gap.run, before.run); assert.equal(gap.live, after.out.d, 'BREAK?'); assert.deepEqual([then.run, then.out.k, then.out.d, then.live], [null, 0, after.out.d, 0], 'NOW');
  }
  assert.ok(turned > 20, `${turned}`);
});

test('a second not known, or none kept: no "?", the rest stays; the newest seconds may be a little late', () => {
  let lost = 0;
  for (const now of TIMES) {
    const whole = read(now), none = new RangeRowFeed({ ...world(now), seconds: null }).value({ now }), start = Math.floor(now / 60_000) * 60_000;
    for (const id of IDS) { assert.equal(none[id].live, 0); assert.deepEqual([none[id].run, none[id].out], [whole[id].run, whole[id].out]); }
    if (now - start < 20_000) continue;
    assert.deepEqual(read(now, { skip: (t) => t === start + 3000 }), none); assert.deepEqual(read(now, { skip: (t) => t >= now - TL_ROW_LAG_MS - 1500 }), none);
    lost += Boolean(whole.M1.live || whole.M15.live);
    const late = read(now, { skip: (t) => t >= now - 3000 }); for (const id of IDS) assert.deepEqual(late[id].run, whole[id].run);
  }
  assert.ok(lost > 3, `${lost} to lose`);
});

test('no lookahead: candles and seconds after now change nothing', () => {
  for (const now of TIMES.slice(0, 40)) {
    const w = world(now), all = new RangeRowFeed({ structures: w.structures, seconds: { bars: { get: second } } }).value({ now });
    assert.deepEqual(all, read(now));
  }
});

test('not known (null): no candles, or the newest more than two candles old; each timeframe for itself', () => {
  const now = END - 30_000, w = world(now), rows = (M1, M15) => new RangeRowFeed({ ...w, structures: { state: { M1: { candles: M1 }, M15: { candles: M15 } } } }).value({ now }), m1 = finished('M1', now), m15 = finished('M15', now);
  assert.deepEqual(rows([], undefined), { M1: null, M15: null }); assert.equal(rows(m1, []).M15, null); assert.ok(rows(m1, []).M1); assert.ok(rows([], m15).M15);
  assert.ok(rows(m1.slice(0, -1), m15.slice(0, -1)).M1, 'one candle behind: still told'); assert.deepEqual(rows(m1.slice(0, -2), m15.slice(0, -2)), { M1: null, M15: null });
  for (const bad of [undefined, NaN, null]) assert.deepEqual(new RangeRowFeed(w).value({ now: bad }), { M1: null, M15: null });
  assert.deepEqual(new RangeRowFeed().value({ now }), { M1: null, M15: null }); assert.deepEqual(new RangeRowFeed().value(), { M1: null, M15: null });
  const flat = Array.from({ length: 40 }, (_, i) => ({ t: m1.at(-1).t - (39 - i) * 60_000, o: 100 + i, h: 101.5 + i, l: 99.5 + i, c: 101 + i }));
  assert.deepEqual(rows(flat, []).M1, { run: null, out: null, live: 0 }, 'known, and there never was one');
});

test('no blinking: at the price where it would break, the "?" stays until the price is a clear step back', () => {
  let T = null, list = null, r = null;
  for (let k = 1; !r; k++) { T = Math.floor(END / 60_000) * 60_000 - k * 60_000; list = finished('M1', T); const q = buildContext({ openTime: Infinity, candles: list }).range.ranges.at(-1), side = (b) => b.c > q.hi || b.c < q.lo; if (q && !q.out && !side(list.at(-1))) r = q; }
  const a = atrSeries(list).at(-1), w = world(T), edge = r.hi + 0.5 * a, feed = new RangeRowFeed(), kept = { structures: w.structures };
  const say = (p, s) => { Object.assign(feed, kept, { seconds: { bars: { get: (t) => (t >= T && t < T + 1000 * s ? { t, o: p, h: p, l: p, c: p, n: 1 } : undefined) } } }); return feed.value({ now: T + 1000 * s }).M1.live; };
  assert.equal(say(edge - 0.01 * a, 1), 0, 'short of it'); assert.equal(say(edge + 0.01 * a, 2), 1);
  for (let s = 3; s < 20; s++) assert.equal(say(edge + (s % 2 ? -0.05 : 0.05) * a, s), 1, 'on the edge');
  assert.equal(say(edge - (RANGE_ROW_HOLD + 0.02) * a, 21), 0, 'a clear step back'); assert.equal(say(edge - 0.05 * a, 22), 0, 'and it has to be beyond again'); assert.equal(say(r.lo - 0.6 * a, 23), -1, 'the other way');
});

test('worked out once per list of candles; nothing read is changed; only whole numbers go out', () => {
  const now = END - 27_000, w = world(now), feed = new RangeRowFeed(w); for (const s of Object.values(w.structures.state)) { Object.freeze(s.candles); s.candles.forEach(Object.freeze); }
  const v = feed.value({ now }), { news } = feed.rows.M1; feed.value({ now }); assert.equal(feed.rows.M1.news, news);
  assert.deepEqual(JSON.parse(JSON.stringify(v)), v);
  for (const r of Object.values(v)) { assert.deepEqual(Object.keys(r), ['run', 'out', 'live']); assert.deepEqual(Object.keys(r.out), ['d', 'k', 'failed']); if (r.run) assert.deepEqual(Object.keys(r.run), ['n']); for (const x of [r.run?.n ?? 0, r.out.d, r.out.k, r.live]) assert.ok(Number.isInteger(x)); }
  v.M1.out.k = 1e9; assert.notEqual(feed.value({ now }).M1.out.k, 1e9);
});

test('src/main.js: from data the page has, M5\'s own ranges as ever; the file asks for nothing; both files work offline too', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), main = file('src/main.js'), sw = file('sw.js');
  assert.match(main, /const rangeRowFeed = new RangeRowFeed\(\{ structures, seconds: market\.seconds \}\);/); assert.match(main, /rangeRows: rangeRowFeed\.value\(\{ now: market\.now\(\) \}\),/);
  assert.match(main, /chartOf\(recent, running, 'M5', ses\.ranges, left, ses\.smc\)/); assert.match(main, /breakoutSound/);
  for (const f of ['src/data/rangeRowFeed.js', 'src/ui/rangeRow.js']) { assert.doesNotMatch(file(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''), /fetch|WebSocket|Date\.now|setTimeout|setInterval|XMLHttp|localStorage|Sound/); assert.ok(sw.includes(`'./${f}'`)); }
});
