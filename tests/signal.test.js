import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The M5 signal (README "M5 সিগনাল"): the rule (src/engine/m5Signal.js, every number in
 * SIGNAL of src/config.js) and its run time (src/signal/signalFeed.js): at most one signal per
 * M5 candle, none when the data is not Live, a sound once over the page, the floating window
 * and every other tab, the result of each signal, the records of candles without one, the
 * uptime log, a reload, and what the dashboard shows (src/ui/signalPanel.js).
 */
const { SIGNAL } = await import('../src/config.js');
const { evaluateSignal, featuresOf, fairUp, zOf, modelRow, sigmaOf, SignalState, FEATURES, SIGNAL_SECTIONS } = await import('../src/engine/m5Signal.js');
const { SignalFeed, SOUND_MAX_AGE_MS, PAUSE_GAP_MS, SHOW_MS, FILL_RETRY_MS } = await import('../src/signal/signalFeed.js');
const { RecordStore, MemoryRecords } = await import('../src/records/recordStore.js');
const { signalLine, sinceText, soundState } = await import('../src/ui/signalPanel.js');
const { candleLabel } = await import('../src/records/recordOf.js');

const M5 = 300_000;
const T0 = Date.UTC(2026, 11, 10, 14, 35);
const meter = (bull = 100, close = 0.5) => ({ ready: true, net: 50, side: 'Bullish', rows: SIGNAL_SECTIONS.map((id) => ({ id, bull })), bull: { close }, pointer: { net: 40 } });
/** Inputs that fire: the price $100 above the open, every section fully Bullish. */
const strong = (off, extra = {}) => ({ off, price: 100_100, open: 100_000, sigma: 0.0005, live: true, m5: meter(), m15: meter(), m1: meter(), atr: 100, prevHigh: 100_050, prevLow: 99_950, m15Open: 100_000, m15Off: 400, ...extra });

// ---------- the rule ----------
test('the rule: every condition with its value, threshold and margin; it fires only when all pass', () => {
  const r = evaluateSignal(strong(30));
  assert.equal(r.fire, true);
  assert.equal(r.side, 'Up');
  assert.deepEqual(r.conditions.map((c) => c.name), ['live', 'fromSec', 'toSec', 'grid', 'sigma', 'minProb', 'minEdge']);
  for (const c of r.conditions) assert.equal(c.ok, true, c.name);
  const minProb = r.conditions.find((c) => c.name === 'minProb'), minEdge = r.conditions.find((c) => c.name === 'minEdge');
  assert.equal(minProb.threshold, SIGNAL.minProb);
  assert.ok(Math.abs(minProb.margin - (r.prob - SIGNAL.minProb)) < 1e-12);
  assert.ok(Math.abs(minEdge.value - (r.prob - r.fairSide)) < 1e-12);
  assert.equal(r.ruleVersion, SIGNAL.ruleVersion);
  // each condition alone stops it
  const no = (x, name) => {
    const e = evaluateSignal(x);
    assert.equal(e.fire, false, name);
    assert.equal(e.conditions.find((c) => c.name === name).ok, false, name);
  };
  no(strong(30, { live: false }), 'live');                       // data not Live
  no(strong(SIGNAL.window.fromSec - 5), 'fromSec');              // too early: no reading yet
  no(strong(SIGNAL.window.toSec + 5), 'toSec');                  // too late to trade
  no(strong(31), 'grid');                                        // between two looks
  no(strong(30, { sigma: null }), 'sigma');                      // no volatility
  no(strong(30, { m5: meter(50), m15: meter(50), m1: meter(50) }), 'minProb'); // the strategies not sure enough
  // the window and the grid as configured
  assert.deepEqual([SIGNAL.window.fromSec, SIGNAL.window.toSec, SIGNAL.gridSec], [20, 240, 5]);
  // a mirror image: the same strength downward gives a Down signal
  const down = evaluateSignal(strong(30, { price: 99_900, prevHigh: 100_050, prevLow: 99_950, m5: meter(0), m15: meter(0), m1: meter(0) }));
  assert.equal(down.side, 'Down');
  assert.equal(down.fire, true);
});

test('the rule\'s parts: z, the fair price, the model rows and the features (0 without data, clipped)', () => {
  assert.equal(zOf(100, 100, 0.001, 60), 0);
  assert.ok(Math.abs(zOf(100 * Math.exp(0.002), 100, 0.001, 60) - 2 / Math.sqrt(4)) < 1e-12);
  assert.equal(zOf(100, 100, 0, 60), null);
  assert.equal(fairUp(0, 60) > 0.49 && fairUp(0, 60) < 0.52, true);
  assert.ok(fairUp(1, 60) > fairUp(0.5, 60) && fairUp(-1, 60) < 0.5);
  // between two rows of the table, linear in its two numbers
  const [x0, a0, b0] = SIGNAL.fair[1], [x1, a1, b1] = SIGNAL.fair[2];
  const mid = (x0 + x1) / 2, sig = (v) => 1 / (1 + Math.exp(-v));
  assert.ok(Math.abs(fairUp(1, mid) - sig((a0 + a1) / 2 + (b0 + b1) / 2)) < 1e-12);
  assert.equal(modelRow(20).toSec, SIGNAL.model[0].toSec);
  assert.equal(modelRow(240).toSec, SIGNAL.model.at(-1).toSec);
  for (const row of SIGNAL.model) assert.deepEqual(Object.keys(row.weights).sort(), [...FEATURES].sort());
  const f = featuresOf(strong(30));
  assert.equal(f.price, 1);
  assert.equal(f.m5Up, 0);
  const none = featuresOf({ off: 30 });
  for (const k of FEATURES) assert.equal(none[k], 0, k);
  assert.equal(featuresOf(strong(30, { price: 1e6 })).prevPos, SIGNAL.clip.prevPos);
  assert.ok(!SIGNAL_SECTIONS.includes('liquidity'), 'the order book is left out: it has no history to check it on');
  assert.equal(sigmaOf(Array.from({ length: 10 }, () => ({ c: 1 }))), null);
});

test('at most one signal per M5 candle (SignalState)', () => {
  const st = new SignalState();
  const fire = evaluateSignal(strong(30));
  assert.equal(st.step(T0, fire), fire);
  assert.equal(st.step(T0, evaluateSignal(strong(35))), null);
  assert.equal(st.step(T0, evaluateSignal(strong(40))), null);
  assert.ok(st.step(T0 + M5, evaluateSignal(strong(30))), 'the next candle may fire again');
  st.markFired(T0 + 2 * M5);
  assert.equal(st.step(T0 + 2 * M5, evaluateSignal(strong(30))), null, 'another tab already signalled it');
});

// ---------- the run time ----------
/** Tabs of one browser: the same records database, BroadcastChannel messages between them. */
function browser() {
  const backend = new MemoryRecords();
  const members = [];
  const channel = () => {
    const ch = {
      listeners: [],
      addEventListener(type, fn) { if (type === 'message') this.listeners.push(fn); },
      postMessage(data) {
        const copy = structuredClone(data);
        for (const m of members) if (m !== ch) for (const fn of m.listeners) queueMicrotask(() => fn({ data: copy }));
      },
    };
    members.push(ch);
    return ch;
  };
  return { backend, channel };
}
const chimeOf = (ready = true) => ({ played: [], muted: !ready, get ready() { return !this.muted; }, play(d) { this.played.push(d); return true; } });
const settle = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

/** A market the feed looks at: M5 candles opening every 5 minutes from T0, the price set by the test. */
function market(over = {}) {
  const mk = {
    t: T0, price: 100_000, live: true, state: 'live',
    look() {
      const openTime = Math.floor(mk.t / M5) * M5;
      return {
        state: mk.state, live: mk.live, openTime, open: 100_000, price: mk.price, sigma: 0.0005,
        snap: { openTime, high: Math.max(100_000, mk.price), low: Math.min(100_000, mk.price), structure: {}, volatility: { regime: 'Normal' } },
        atr: 100, prevHigh: 100_050, prevLow: 99_950, m5: mk.model, m15: mk.model, m1: mk.model,
        m15Open: 100_000, m15OpenTime: Math.floor(mk.t / 900_000) * 900_000, sr: null, level: null, missingSeconds: 0, ...over,
      };
    },
    model: meter(),
  };
  return mk;
}
function feedOf(mk, b, { chime = chimeOf(), rest = null, tab = 'a' } = {}) {
  const store = new RecordStore(b.backend, { storage: null });
  const f = new SignalFeed({ look: () => mk.look(), store, chime, rest, now: () => mk.t, channel: b.channel(), tab });
  return { f, store, chime };
}
/** Runs the clock from `from` to `to` (ms) in steps, ticking every feed. */
async function run(mk, feeds, from, to, step = 500) {
  for (mk.t = from; mk.t <= to; mk.t += step) {
    for (const f of feeds) f.tick();
    await settle(2);
  }
  mk.t = to;
}

test('feed: one signal per candle on the 5 s grid inside its window, with its sound; none while the data is not Live', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100;
  const { f, store, chime } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 299_000);
  const sigs = await store.signals();
  assert.equal(sigs.length, 1);
  assert.equal(sigs[0].id, T0);
  assert.ok(sigs[0].second >= SIGNAL.window.fromSec && sigs[0].second % SIGNAL.gridSec === 0);
  assert.equal(sigs[0].direction, 'Up');
  assert.deepEqual(chime.played, ['Up'], 'one sound, rising for Up');
  // shown: its direction, its candle, the seconds since it sounded
  const shown = f.shown(T0 + sigs[0].second * 1000 + 12_000);
  assert.deepEqual([shown.direction, shown.candle, shown.ageSec, shown.running], ['Up', candleLabel(T0), 12, true]);
  // the next candle, data stale: no signal, no sound
  mk.live = false; mk.state = 'stale';
  await run(mk, [f], T0 + M5, T0 + 2 * M5 - 1000);
  assert.equal((await store.signals()).length, 1);
  assert.deepEqual(chime.played, ['Up']);
  // Live again: a Down signal sounds the falling tones
  mk.live = true; mk.state = 'live'; mk.price = 99_900; mk.model = meter(0);
  await run(mk, [f], T0 + 2 * M5, T0 + 3 * M5 - 1000);
  assert.deepEqual((await store.signals()).map((s) => s.direction), ['Up', 'Down']);
  assert.deepEqual(chime.played, ['Up', 'Down']);
});

test('feed: several tabs (and the floating window, part of its tab) record a signal once and sound it once', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100;
  const tabs = ['a', 'b', 'c'].map((tab) => feedOf(mk, b, { tab }));
  await run(mk, tabs.map((x) => x.f), T0, T0 + 120_000);
  assert.equal((await tabs[0].store.signals()).length, 1, 'one record');
  assert.equal(tabs.reduce((n, x) => n + x.chime.played.length, 0), 1, 'one sound over every tab');
  // every tab shows the same signal
  const ids = tabs.map((x) => x.f.shown()?.id);
  assert.deepEqual(ids, [T0, T0, T0]);
  // a tab whose sound is off does not take the sound: a tab with sound on plays it
  const b2 = browser(), mk2 = market();
  mk2.price = 100_100;
  const quiet = feedOf(mk2, b2, { tab: 'q', chime: chimeOf(false) });
  const loud = feedOf(mk2, b2, { tab: 'l' });
  await run(mk2, [quiet.f], T0, T0 + 60_000); // only the quiet tab sees the moment
  await settle(10);
  assert.deepEqual([quiet.chime.played, loud.chime.played], [[], ['Up']], 'heard from the other tab, played there');
  // a signal heard long after it sounded does not sound
  const late = feedOf(mk2, b2, { tab: 'z' });
  mk2.t = T0 + 60_000 + SOUND_MAX_AGE_MS + 5000;
  quiet.f.channel.postMessage({ type: 'signal', rec: (await quiet.store.signals())[0] });
  await settle(10);
  assert.deepEqual(late.chime.played, []);
});

test('feed: the result at the close: from continuous live trades (best and worst move), else filled later from one 5m request', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100;
  let asked = 0;
  const rest = { klines: async (interval, { startTime }) => { asked++; assert.equal(interval, '5m'); return [{ t: startTime, o: 100_000, h: 100_300, l: 99_800, c: 99_950 }, { t: startTime + M5, o: 1, h: 1, l: 1, c: 1 }]; } };
  const { f, store } = feedOf(mk, b, { rest });
  let id = 1;
  const trade = (price, at, jump = 0) => { id += 1 + jump; f.trade({ price, time: at }, id); };
  for (let s = 0; s < 300; s += 10) {
    mk.t = T0 + s * 1000;
    f.tick();
    trade(s < 150 ? 100_100 + s : 100_050, mk.t);
    await settle(2);
  }
  trade(100_400, T0 + 200_000); // best after the signal: +$300
  trade(99_980, T0 + 299_500);  // the last trade of the candle: the close, $120 under the signal's price
  trade(100_010, T0 + M5 + 100); // the next one, no trade missed between them: the close is exact
  mk.t = T0 + M5 + 500; f.tick(); await settle(10);
  const rec = (await store.signals())[0];
  assert.equal(rec.result.source, 'live');
  assert.equal(rec.result.close, 99_980);
  assert.equal(rec.result.outcome, 'against');
  assert.equal(rec.result.maxFavorableUsd, 400 - (rec.price - 100_000));
  assert.ok(rec.result.maxAdverseUsd >= rec.price - 99_980 - 1e-9);
  assert.equal(rec.atClose.score, 50, 'a failed signal keeps the strategies at the close');
  assert.equal(asked, 0, 'no request needed');
  // the next candle: a trade missed at the close (the ids jump) = not exact: one 5m request fills it
  mk.price = 100_100;
  for (let s = 0; s < 300; s += 10) { mk.t = T0 + M5 + s * 1000; f.tick(); trade(100_100, mk.t); await settle(2); }
  trade(100_200, T0 + 2 * M5 + 50, 5);
  mk.t = T0 + 2 * M5 + 3000; f.tick(); await settle(10);
  const second = (await store.signals())[1];
  assert.equal(asked, 1);
  assert.deepEqual([second.result.source, second.result.close, second.result.maxFavorableUsd, second.atClose.score], ['filledLater', 99_950, null, null]);
});

test('feed: a reload finds the candle\'s signal (no second one, no second sound) and fills what closed while it was away', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100;
  const first = feedOf(mk, b, { tab: 'a' });
  await run(mk, [first.f], T0, T0 + 40_000);
  assert.equal(first.chime.played.length, 1);
  // the page is closed before the candle ends, and opened again two candles later
  mk.t = T0 + 2 * M5 + 30_000;
  let asked = 0;
  const rest = { klines: async (_, { startTime }) => { asked++; return [{ t: startTime, o: 100_000, h: 100_200, l: 99_990, c: 100_150 }]; } };
  const again = feedOf(mk, b, { tab: 'b', rest });
  await again.f.start();
  const rec = (await again.store.signals())[0];
  assert.deepEqual([rec.result.source, rec.result.outcome, rec.result.maxFavorableUsd], ['filledLater', 'for', null]);
  assert.equal(asked, 1);
  // the same candle after a reload: the signal is known, nothing new fires or sounds
  const c = browser(), mk3 = market();
  mk3.price = 100_100;
  const one = feedOf(mk3, c, { tab: 'a' });
  await run(mk3, [one.f], T0, T0 + 60_000);
  const two = feedOf(mk3, c, { tab: 'b' });
  await two.f.start();
  assert.equal(two.f.shown().id, T0, 'shown again after the reload');
  await run(mk3, [two.f], T0 + 60_000, T0 + 200_000);
  assert.equal((await two.store.signals()).length, 1);
  assert.deepEqual(two.chime.played, []);
});

test('feed: a candle without a signal leaves one small record (once over the tabs) with its values at 60 / 120 / 180 / 240 s', async () => {
  const b = browser(), mk = market();
  mk.price = 100_010; mk.model = meter(55); // nothing sure enough: no signal
  const tabs = ['a', 'b'].map((tab) => feedOf(mk, b, { tab }));
  let id = 1;
  for (let s = 0; s < 300; s += 5) {
    mk.t = T0 + s * 1000;
    for (const x of tabs) { x.f.trade({ price: 100_010, time: mk.t }, id); x.f.tick(); }
    id++;
    await settle(2);
  }
  for (const x of tabs) x.f.trade({ price: 100_020, time: T0 + M5 + 10 }, id);
  mk.t = T0 + M5 + 500;
  for (const x of tabs) x.f.tick();
  await settle(10);
  const cs = await tabs[0].store.candles();
  assert.equal(cs.length, 1);
  assert.equal((await tabs[0].store.signals()).length, 0);
  const c = cs[0];
  assert.deepEqual([c.id, c.result.direction, c.ohlc.close, c.result.source], [T0, 'Up', 100_010, 'live']);
  for (const s of [60, 120, 180, 240]) assert.equal(c.moments[`s${s}`].distanceUsd, 10, `${s}`);
  assert.ok(c.coveragePct > 95);
});

test('feed: the uptime log: one part per state, a pause when the page stood still; per tab', async () => {
  const b = browser(), mk = market();
  const { f, store } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 20_000, 1000);
  mk.state = 'offline'; mk.live = false;
  await run(mk, [f], T0 + 21_000, T0 + 30_000, 1000);
  // the page was frozen for a minute
  mk.state = 'live'; mk.live = true;
  mk.t = T0 + 30_000 + PAUSE_GAP_MS + 45_000;
  f.tick();
  f.flush();
  await settle(4);
  const segs = (await store.uptime()).sort((x, y) => x.start - y.start);
  assert.deepEqual(segs.map((s) => s.state), ['live', 'offline', 'paused', 'live']);
  assert.ok(segs.every((s) => s.tab === 'a' && s.end >= s.start));
  assert.equal(segs[2].start, T0 + 30_000);
  assert.equal(segs[2].end, mk.t);
});

test('feed: a result that is not over yet is asked for again later, at most every FILL_RETRY_MS; a bar the exchange lacks is not asked again', async () => {
  const b = browser(), mk = market();
  mk.t = T0 + 10 * M5;
  const asked = [];
  const rest = { klines: async (_, { startTime }) => { asked.push(startTime); return []; } };
  const { f, store } = feedOf(mk, b, { rest });
  const rec = (await import('../src/records/recordOf.js')).signalRecord(T0, { t: T0 + 60_000, off: 60, price: 100_100, open: 100_000, sigma: 0.0005, rule: evaluateSignal(strong(60)) });
  await store.addSignal(rec);
  const r = await f.fillLater();
  assert.deepEqual(r, { filled: 0, left: 0 }, 'the exchange has no bar for it: left alone');
  assert.equal(asked.length, 1);
  for (let k = 0; k < 10; k++) { mk.t += 5000; f.tick(); await settle(2); }
  assert.equal(asked.length, 1, 'not asked again');
  assert.ok(FILL_RETRY_MS >= 10_000);
});

// ---------- what the dashboard shows ----------
test('dashboard signal line: waiting, direction and candle, seconds since, the result after the close; the sound button', () => {
  assert.equal(signalLine(null).dir, 'waiting');
  assert.match(signalLine(null).meta, /20–240 s/);
  const up = signalLine({ direction: 'Up', candle: '14:35', ageSec: 12, outcome: null });
  assert.deepEqual([up.dir, up.tone, up.meta], ['▲ UP', 'bull', '14:35 candle · 12 s ago']);
  const done = signalLine({ direction: 'Down', candle: '14:40', ageSec: 200, outcome: 'tie', won: true });
  assert.equal(done.meta, '14:40 candle · 3 min 20 s ago · = tie (won)');
  assert.equal(signalLine({ direction: 'Up', candle: '1', ageSec: 1, outcome: 'against' }).meta.endsWith('✗ against'), true);
  assert.equal(sinceText(59.9), '59 s');
  assert.equal(sinceText(-1), '');
  assert.equal(soundState({ muted: true, ready: false }), 'off');
  assert.equal(soundState({ muted: false, ready: false }), 'tap');
  assert.equal(soundState({ muted: false, ready: true }), 'on');
  assert.equal(SHOW_MS, 2 * M5);
});
