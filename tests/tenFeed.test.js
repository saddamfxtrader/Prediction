import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEN, TEN_KEYS, TEN_NEEDS, secondsOf, tenMeasures, tenOf } from '../src/analyzers/ten.js';
import { TenFeed, bookLean, browserStore, ASK_AFTER_MS, WAIT_MS, LATE_MS, NOW_MS, RETRY_MOST_MS } from '../src/data/tenFeed.js';

/*
 * The data of the ten snap-back engines (src/data/tenFeed.js): when it reads and asks, what it keeps, and what it says when something does not come.
 */
const S = 1000, M1 = 60 * S, M5 = 5 * M1, M15 = 15 * M1, T = Date.UTC(2026, 8, 15, 14, 30), FAPI = 'https://futures.test';
let q = 11; const rnd = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 2 ** 32; };
const END = T + 12 * M5, ALL = []; { let p = 60_000; for (let t = T - 11_000 * M1; t < END; t += M1) { const o = p, c = 60_000 + 200 * Math.sin(t / 9e6) + 60 * Math.sin(t / 7e5) + 20 * (rnd() - 0.5); ALL.push({ t, o, h: Math.max(o, c) + 4, l: Math.min(o, c) - 4, c, v: 5 + 5 * rnd(), bv: 4 }); p = c; } }
const group = (ms) => { const out = []; for (const b of ALL) { const t = Math.floor(b.t / ms) * ms, g = out.at(-1); if (g?.t === t) { g.h = Math.max(g.h, b.h); g.l = Math.min(g.l, b.l); g.c = b.c; g.v += b.v; } else out.push({ ...b, t }); } return out; };
const FIVES = group(M5), QUARTERS = group(M15), upTo = (L, ms, now) => L.filter((b) => b.t + ms <= now).slice(-999);
const second = (t) => { const v = 0.1 + ((t / S) % 7) / 10, up = ((t / S) * 7919) % 10 < 6; return { t, o: 60_000, h: 60_000, l: 60_000, c: 60_000, v, bv: up ? v * 0.9 : v * 0.2 }; }, tape = (a, b) => { const out = []; for (let t = a; t < b; t += S) out.push(second(t)); return out; };
const interestAt = (t) => 80_000 * (1 + 0.001 * Math.sin(t / 3e5)), depth = (lean = 0.1, wide = 0.004) => { const side = (d) => Array.from({ length: 1000 }, (_, i) => { const p = 60_000 * (1 + (d * (i + 0.5) * wide) / 1000); return [p.toFixed(1), String((1 - d * lean) / p)]; }); return { bids: side(-1), asks: side(1) }; };
/** A page that was opened at `from`: the seconds before are not in its store; `down`: which futures addresses do not answer. */
function page(from, { store = { x: null, get() { return this.x && JSON.parse(this.x); }, set(v) { this.x = JSON.stringify(v); } }, down = () => false, ask = null, futures = FAPI, book = () => depth(), hist = (now) => now } = {}) {
  const clock = { now: from }, asked = [], got = []; let changes = 0;
  const seconds = { run(a, to) { const bars = []; let t = a; for (; t < to && t >= from && t < clock.now - S; t += S) bars.push(second(t)); return { bars, end: t }; } };
  const structures = { state: { get M1() { return { candles: upTo(ALL, M1, clock.now - 2 * S) }; }, get M15() { return { candles: upTo(QUARTERS, M15, clock.now - 2 * S) }; } } };
  const get = async ([url], ms) => { asked.push(url); assert.ok(ms > 0 && ms <= 5000); if (down(url)) throw new Error('HTTP 451'); const last = Math.floor(clock.now / M5) * M5; if (url.includes('Hist')) return Array.from({ length: Number(/limit=(\d+)/.exec(url)[1]) }, (_, i, n = Number(/limit=(\d+)/.exec(url)[1])) => { const t = Math.floor(hist(clock.now) / M5) * M5 - (n - 1 - i) * M5; return { symbol: 'BTCUSDT', sumOpenInterest: String(interestAt(t)), timestamp: t }; }); if (url.includes('openInterest?')) return { openInterest: String(interestAt(last)), time: clock.now }; return book(last); };
  const feed = new TenFeed({ structures, seconds, ask: ask ?? (async (a, b) => { got.push([a, b]); return tape(a, b); }), futures, get, now: () => clock.now, store, onChange: () => { changes++; } });
  const ctx = (now) => ({ openTime: Math.floor(now / M5) * M5, closed: upTo(FIVES, M5, now) });
  return { feed, clock, asked, got, store, changes: () => changes, async at(now, live = true) { clock.now = now; const first = feed.value({ live, ctx: ctx(now) }); for (let i = 0; i < 30; i++) await null; return { first, then: feed.value({ live, ctx: ctx(now) }) }; } };
}
/** What it must say at the close t, from everything there is. */
const should = (t, { book = null, interest = true } = {}) => tenOf(tenMeasures({ T: t, m5: upTo(FIVES, M5, t), m1: upTo(ALL, M1, t), m15: upTo(QUARTERS, M15, t), seconds: secondsOf(tape(t - TEN_NEEDS.seconds * S, t)), interest: interest ? Array.from({ length: TEN_NEEDS.interest }, (_, i) => interestAt(t - (TEN_NEEDS.interest - 1 - i) * M5)) : null, book }));
const same = (x, y) => { assert.equal(x.net, y.net); for (const k of TEN_KEYS) { assert.equal(x.engines[k] === null, y.engines[k] === null, k); if (y.engines[k]) { assert.equal(x.engines[k].on, y.engines[k].on, k); assert.ok(Math.abs(x.engines[k].lean - y.engines[k].lean) <= 0.00501, `${k} ${x.engines[k].lean} ${y.engines[k].lean}`); } } };

test('the whole way on the page: opened in a candle all but the book is there at once; then once a candle, unchanged inside it, and the same as from everything there is', async () => {
  const p = page(T + 100 * S), a = await p.at(T + 104 * S); assert.ok(a.first && a.first.engines.HIDE === null && a.first.engines.TRAP, 'what is there already is not held back'); same(a.then, should(T)); assert.equal(a.then.T, T); assert.ok(p.changes() > 0, 'the picture is told'); assert.deepEqual(p.got, [[T - M15, T]], 'one request for the seconds from before');
  assert.equal(p.asked.length, 1, 'opened late in the candle: only the past, which cannot be asked for later'); assert.match(p.asked[0], /^https:\/\/futures\.test\/futures\/data\/openInterestHist\?symbol=BTCUSDT&period=5m&limit=300$/); for (const s of [110, 180, 299]) assert.equal((await p.at(T + s * S)).then, a.then, 'the very same object');
  const books = []; for (let k = 1; k <= 8; k++) { const t = T + k * M5; books.push(0.1); const quiet = await p.at(t + 500); assert.equal(quiet.then.T, t - M5, 'the last one stays for a moment'); const now = await p.at(t + 5 * S); assert.equal(now.then.T, t); const list = Array.from({ length: TEN.looks + 1 }, (_, i) => books.at(i - TEN.looks - 1) ?? NaN); same(now.then, should(t, { book: list })); assert.equal(now.then.engines.BOOK === null, k < 1 + TEN.least, `the book is known after ${TEN.least} earlier looks`); assert.equal((await p.at(t + 200 * S)).then, now.then); }
  assert.equal(p.got.length, 2, 'the seconds: once more, for what of the first candle was before the opening'); assert.equal(p.asked.length, 1 + 8 * 3, 'three small requests a candle'); assert.ok(p.asked.slice(1).every((u) => !/limit=300$/.test(u)), 'the past only once');
});

test('after a reload the same is there: the book\'s last looks are kept in the browser, and old or broken ones are not used', async () => {
  const p = page(T - 6 * M5); for (let k = -5; k <= 0; k++) await p.at(T + k * M5 + 4 * S); const was = (await p.at(T + 60 * S)).then; assert.ok(was.engines.BOOK); const again = page(T + 70 * S, { store: p.store }), now = (await again.at(T + 75 * S)).then; same(now, was);
  const late = page(T + 8 * M5 + 2 * S, { store: p.store }); assert.equal((await late.at(T + 8 * M5 + 3 * S)).then.engines.BOOK, null, 'forty minutes later'); assert.equal(late.store.get().book.length, 1);
  for (const x of [null, 5, {}, { form: 1 }, { form: 0, book: [[T, 0.1]] }, { form: 1, book: [[T - 1, 0.1], [T - M5, 7], ['a', 1]] }]) assert.equal(new TenFeed({ store: { get: () => x, set() {} } }).book.size, 0); assert.equal(browserStore.get(), null); browserStore.set({}); assert.ok(new TenFeed({ store: null }));
});

test('where the futures do not answer: EXIT and BOOK are not known, the other eight are, and it asks ever more seldom', async () => {
  const p = page(T - 10 * M5, { down: () => true }); let n = 0; const times = []; for (let k = -9; k <= 11; k++) for (const s of [2, 5, 100]) { const { then } = await p.at(T + k * M5 + s * S); if (p.asked.length > n) { n = p.asked.length; times.push(k); } if (s === 5) { const w = should(T + k * M5, { interest: false }); same(then, w); assert.equal(then.engines.EXIT, null); assert.equal(then.engines.BOOK, null); assert.equal(TEN_KEYS.filter((x) => then.engines[x]).length, 8); } }
  assert.deepEqual(times.slice(1).map((x, i) => x - times[i]), [1, 2, 4, 8]); assert.ok(RETRY_MOST_MS >= 60 * M1); const none = page(T, { futures: null }); assert.ok((await none.at(T + 5 * S)).then); assert.equal(none.asked.length, 0);
  const half = page(T - 5 * M5, { down: (u) => u.includes('depth') }); for (let k = -4; k <= 1; k++) await half.at(T + k * M5 + 4 * S); const x = (await half.at(T + M5 + 9 * S)).then; assert.ok(x.engines.EXIT); assert.equal(x.engines.BOOK, null); assert.equal(half.asked.length, 18, 'one of them alone does not stop the others');
});

test('the open interest of the close itself: the history\'s when it has it, else the one now, and the one now only right after the close', async () => {
  const p = page(T - 2 * M5, { hist: (now) => now - M5 }); await p.at(T - M5 + 3 * S); assert.ok((await p.at(T + 3 * S)).then.engines.EXIT); const late = page(T + NOW_MS, { hist: (now) => now - M5 }); assert.equal((await late.at(T + NOW_MS + S)).then.engines.EXIT, null, 'a minute later it is another number');
});

test('it waits a little for a slow answer and for the candles, and not for long; not live: nothing', async () => {
  let free = null; const p = page(T - 2 * M5, { book: () => new Promise((r) => { free = () => r(depth()); }) }); await p.at(T - M5 + 2 * S); free(); await p.at(T - M5 + 9 * S); await p.at(T + 2 * S); assert.equal((await p.at(T + 5 * S)).then.T, T - M5); const { then } = await p.at(T + WAIT_MS); assert.equal(then.T, T); assert.equal(then.engines.BOOK, null); assert.equal(then.engines.EXIT, null); free(); assert.ok((await p.at(T + 8 * S)).then.engines.EXIT, 'filled in when it is there');
  assert.equal((await p.at(T + 9 * S, false)).then, null); assert.equal(p.feed.value({ live: true, ctx: null }), null); assert.equal(new TenFeed().value({ live: true, ctx: { openTime: T, closed: [] } }), null);
  const stuck = page(T - M5); assert.ok((await stuck.at(T - M5 + 30 * S)).then); const before = stuck.feed.structures; stuck.feed.structures = null; assert.ok((await stuck.at(T + LATE_MS - S)).then); assert.equal((await stuck.at(T + LATE_MS)).then, null, 'the candles did not come: the old one is too old'); stuck.feed.structures = before; assert.equal((await stuck.at(T + 25 * S)).then.T, T);
});

test('the seconds: a failed request is not repeated at once, and an answer that is too short is not used', async () => {
  let n = 0; const p = page(T + 50 * S, { ask: async () => { n++; throw new Error('no'); } }); for (let s = 51; s < 111; s++) await p.at(T + s * S); assert.equal(n, 1); assert.equal((await p.at(T + 112 * S)).then.engines.HIDE, null); assert.equal(n, 2);
  const short = page(T + 50 * S, { ask: async (a) => tape(a, a + M1) }); assert.equal((await short.at(T + 55 * S)).then.engines.HIDE, null); const early = page(T + S); await early.at(T + S + 500); assert.equal(early.got.length, 0, 'not before they are final at the exchange'); await early.at(T + 4 * S); assert.equal(early.got.length, 1);
});

test('the book\'s lean: dollars within 0.2 % of the price on each side; not known when the answer does not go that far', () => {
  assert.ok(Math.abs(bookLean(depth(0.25)) - 0.25) < 1e-9); assert.ok(Math.abs(bookLean(depth(-0.4, 0.1)) + 0.4) < 0.02); assert.equal(bookLean(depth(0.25, 0.0019)), null); const d = depth(0.25); assert.equal(bookLean({ ...d, asks: d.asks.slice(0, 400) }), null); assert.equal(bookLean({ bids: d.bids.slice(0, 400), asks: d.asks }), null);
  for (const x of [undefined, {}, { bids: [], asks: [] }, { bids: [['a', 'b']], asks: [['c', 'd']] }]) assert.equal(bookLean(x), null);
});

test('it is wired in the app, asks no one else, sends no key, and nothing of the three old cards is left', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'), own = ['src/analyzers/ten.js', 'src/data/tenFeed.js', 'src/ui/tenDraw.js'];
  assert.match(main, /new TenFeed\(\{ structures, seconds: market\.seconds, ask: \(from, to\) => market\.rest\.klineRange\('1s', 1000, from, to\), futures: FUTURES_REST, now: \(\) => market\.now\(\), onChange: \(\) => loop\.change\(\) \}\)/); assert.equal(main.match(/ten: tenNow\(e\)/g).length, 2, 'also before the first candle'); for (const f of own) assert.ok(sw.includes(`'./${f}'`), f);
  for (const f of own) assert.doesNotMatch(bare(f), /setInterval|setTimeout|WebSocket|Date\.now\(|apiKey|fetch\(|https?:/, f); for (const f of ['src/main.js', 'src/ui/pipDraw.js', 'sw.js', 'index.html', 'styles.css']) assert.doesNotMatch(file(f), /market ?score/i, f);
});
