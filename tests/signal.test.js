import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The M5 signal, rule 2 (README "M5 সিগনাল"): during the running M5 candle it tells how the
 * NEXT one will close. The rule (src/engine/m5Signal.js, every number in SIGNAL of
 * src/config.js) and its run time (src/signal/signalFeed.js): at most one signal per next
 * candle, strong at any look of the window and quota-filled at the last one (3–5 an hour),
 * none when the data is not Live, a sound once over the page, the floating window and every
 * other tab, the result on the next candle's close, the records of candles without one, the
 * uptime log, a reload, and what the dashboard shows (src/ui/signalPanel.js).
 */
const { SIGNAL } = await import('../src/config.js');
const {
  evaluateSignal, featuresOf, probUp, modelRow, sigmaOf, quotaOf, thresholdForShare, targetOf, hourOf, slotOf,
  SignalState, HourCount, FEATURES, SIGNAL_SECTIONS,
} = await import('../src/engine/m5Signal.js');
const { SignalFeed, SOUND_MAX_AGE_MS, PAUSE_GAP_MS, SHOW_MS, RESULT_MS, FILL_RETRY_MS } = await import('../src/signal/signalFeed.js');
const { RecordStore, MemoryRecords } = await import('../src/records/recordStore.js');
const { signalLine, sinceText, soundState } = await import('../src/ui/signalPanel.js');
const { candleLabel } = await import('../src/records/recordOf.js');
const { MOMENTS } = await import('../src/records/schema.js');
const { exportText, parseExport } = await import('../src/records/exportFile.js');

const M5 = 300_000;
const T0 = Date.UTC(2026, 11, 10, 14, 35);
const sig = (v) => 1 / (1 + Math.exp(-v));
/**
 * The rule's numbers for these tests: the real window, grid and clips, and a one-input model
 * (the next candle turns back against the running one: P(Up) = σ(−1.5 × pr)), so a test does
 * not depend on the fitted weights. No hourly minimum unless a test asks for one.
 */
const RULE = Object.freeze({
  ...SIGNAL, strong: 0.6,
  quota: Object.freeze({ minPerHour: 0, maxPerHour: 5, table: [[0.1, 0.7], [0.5, 0.55], [0.9, 0.51]] }),
  model: [{ toSec: 300, intercept: 0, weights: { pr: -1.5 } }],
});
const QUOTA = Object.freeze({ ...RULE, quota: Object.freeze({ ...RULE.quota, minPerHour: 3 }) });
const { fromSec, toSec } = SIGNAL.window;
const meter = (bull = 100, close = 0.5) => ({ ready: true, net: 50, side: 'Bullish', rows: SIGNAL_SECTIONS.map((id) => ({ id, bull })), bull: { close }, pointer: { net: 40 } });
/** The running candle $100 above its open (σ 0.05% a minute): the test model says the next one is Down. */
const up = (off, extra = {}) => ({ off, price: 100_100, open: 100_000, sigma: 0.0005, live: true, m5: meter(), m15: meter(), m1: meter(), atr: 100, prevHigh: 100_050, prevLow: 99_950, m15Open: 100_000, ...extra });

// ---------- the rule ----------
test('the rule: every condition with its value, threshold and margin; it fires only when all pass', () => {
  const r = evaluateSignal(up(fromSec), RULE);
  assert.equal(r.fire, true);
  assert.equal(r.side, 'Down', 'the next candle against the running one (the test model)');
  assert.equal(r.tier, 'strong');
  assert.deepEqual(r.conditions.map((c) => c.name), ['live', 'fromSec', 'toSec', 'grid', 'lead', 'sigma', 'cap', 'minProb']);
  for (const c of r.conditions) assert.equal(c.ok, true, c.name);
  const minProb = r.conditions.find((c) => c.name === 'minProb');
  assert.equal(minProb.threshold, RULE.strong);
  assert.ok(Math.abs(minProb.margin - (r.prob - RULE.strong)) < 1e-12);
  assert.equal(r.fairSide, 0.5, 'a candle that has not opened: a coin flip');
  assert.ok(Math.abs(r.edge - (r.prob - 0.5)) < 1e-12);
  assert.ok(Math.abs(r.p - sig(-1.5 * r.features.pr)) < 1e-12);
  assert.equal(r.ruleVersion, SIGNAL.ruleVersion);
  // each condition alone stops it
  const no = (x, name, cfg = RULE) => {
    const e = evaluateSignal(x, cfg);
    assert.equal(e.fire, false, name);
    assert.equal(e.conditions.find((c) => c.name === name).ok, false, name);
  };
  no(up(fromSec, { live: false }), 'live');                     // data not Live
  no(up(fromSec - SIGNAL.gridSec), 'fromSec');                  // too early: the running candle is not far enough
  no(up(toSec + SIGNAL.gridSec), 'toSec');                      // too late to trade the next candle
  no(up(fromSec + 1), 'grid');                                  // between two looks
  no(up(toSec, { leadSec: 29 }), 'lead');                       // the look came late: under 30 s left to trade
  assert.equal(evaluateSignal(up(toSec, { leadSec: 30 }), RULE).fire, true, 'on time: 30 s left');
  assert.equal(evaluateSignal(up(fromSec, { leadSec: 120 }), RULE).conditions.find((c) => c.name === 'lead').margin, 120 - SIGNAL.minLeadSec);
  assert.equal(evaluateSignal(up(fromSec), RULE).conditions.find((c) => c.name === 'lead').ok, true, 'a replay looks exactly on time (no leadSec)');
  no(up(fromSec, { sigma: null }), 'sigma');                    // no volatility
  no(up(fromSec, { quota: { count: 5, slot: 6, first: 0 } }), 'cap'); // the hour had its most signals
  no(up(fromSec, { price: 100_010 }), 'minProb');               // not sure enough
  // the window, the grid and the hour's quota as configured
  assert.deepEqual([SIGNAL.ruleVersion, SIGNAL.gridSec, SIGNAL.quota.minPerHour, SIGNAL.quota.maxPerHour, SIGNAL.minLeadSec], [2, 15, 3, 5, 30]);
  assert.ok(SIGNAL.quota.maxPerHour <= 7 && SIGNAL.minLeadSec >= 30, 'the user\'s limits: at most 7 an hour, at least 30 s to trade');
  assert.ok(fromSec >= 120 && toSec <= 270 && fromSec % SIGNAL.gridSec === 0 && toSec % SIGNAL.gridSec === 0, 'inside the running candle, 30 s left to trade');
  assert.ok(SIGNAL.strong > 0.5 && SIGNAL.strong < 1);
  // a mirror image: the running candle as far down gives an Up signal
  const down = evaluateSignal(up(fromSec, { price: 99_900 }), RULE);
  assert.deepEqual([down.side, down.fire], ['Up', true]);
  assert.ok(Math.abs(down.prob - r.prob) < 1e-3);
});

test('the hour\'s quota: 3 to 5 a clock hour; weaker signals only at the last look, when the hour needs them', () => {
  // the share of the remaining candles still needed sets the bar of the last look (the table)
  assert.equal(thresholdForShare(0.1, RULE.quota.table), 0.7);
  assert.ok(Math.abs(thresholdForShare(0.3, RULE.quota.table) - 0.625) < 1e-12);
  assert.equal(thresholdForShare(1, RULE.quota.table), 0.5, 'every remaining candle needed: any side');
  assert.equal(thresholdForShare(0.01, RULE.quota.table), 0.7);
  for (let s = 0.05; s < 1; s += 0.05) assert.ok(thresholdForShare(s) >= thresholdForShare(s + 0.05) - 1e-12, 'the more needed, the lower the bar');
  const q = quotaOf({ count: 0, slot: 0, first: 0 }, QUOTA);
  assert.deepEqual([q.min, q.need, q.left, q.capped, q.forced], [3, 3, 12, false, false]);
  assert.ok(Math.abs(q.threshold - Math.min(QUOTA.strong, thresholdForShare(3 / 12, QUOTA.quota.table))) < 1e-12, 'never above the strong bar');
  assert.deepEqual([quotaOf({ count: 1, slot: 10, first: 0 }, QUOTA).forced, quotaOf({ count: 1, slot: 10, first: 0 }, QUOTA).threshold], [true, 0.5]);
  assert.equal(quotaOf({ count: 3, slot: 5, first: 0 }, QUOTA).threshold, QUOTA.strong, 'the minimum is met: strong signals only');
  assert.equal(quotaOf({ count: 5, slot: 5, first: 0 }, QUOTA).capped, true);
  assert.equal(quotaOf({ count: 0, slot: 6, first: 6 }, QUOTA).min, 1, 'the app opened mid-hour: that much less');
  assert.equal(quotaOf({ count: 0, slot: 11, first: 11 }, QUOTA).min, 0);
  // a weak lean: no signal before the last look, a quota signal at it when the hour needs one
  const weak = (off, quota) => evaluateSignal(up(off, { price: 100_020, quota }), QUOTA);
  const need = { count: 1, slot: 10, first: 0 };
  assert.equal(weak(fromSec, need).fire, false);
  assert.equal(weak(toSec - SIGNAL.gridSec, need).fire, false);
  const last = weak(toSec, need);
  assert.deepEqual([last.fire, last.tier, last.lastLook, last.quota.forced, last.threshold], [true, 'quota', true, true, 0.5]);
  assert.equal(weak(toSec, { count: 3, slot: 10, first: 0 }).fire, false, 'not needed: no weak signal');
  // the progress toward a signal: 0 at a coin flip, 1 at the bar of the last look
  const flat = evaluateSignal(up(fromSec, { price: 100_000 }), RULE);
  assert.equal(flat.progress, 0);
  assert.equal(evaluateSignal(up(fromSec), RULE).progress, 1);
  const mid = evaluateSignal(up(fromSec, { price: 100_030 }), RULE);
  assert.ok(Math.abs(mid.progress - (mid.prob - 0.5) / (RULE.strong - 0.5)) < 1e-12);
  assert.equal(evaluateSignal(up(fromSec, { quota: { count: 5, slot: 6, first: 0 } }), RULE).progress, null, 'capped: no progress');
  // the target, its clock hour and its place in it
  assert.equal(targetOf(T0), T0 + M5);
  assert.equal(hourOf(T0 + M5), Date.UTC(2026, 11, 10, 14));
  assert.equal(slotOf(T0 + M5), 8);
  const hc = new HourCount();
  for (const k of [7, 8, 9]) hc.decided(Date.UTC(2026, 11, 10, 14, 5 * k));
  hc.add(Date.UTC(2026, 11, 10, 14, 35)); hc.add(Date.UTC(2026, 11, 10, 13, 55));
  assert.deepEqual(hc.quota(Date.UTC(2026, 11, 10, 14, 45)), { count: 1, slot: 9, first: 7 });
  assert.deepEqual(hc.quota(Date.UTC(2026, 11, 10, 15, 0)), { count: 0, slot: 0, first: 0 });
});

test('the rule\'s inputs: the running candle, the candles before it, the meters, structure and levels (0 without data, clipped)', () => {
  const s5 = 0.0005 * Math.sqrt(5);
  const candles = Array.from({ length: 12 }, (_, i) => ({ t: T0 - (12 - i) * M5, o: 100_000, h: 100_080, l: 99_900, c: i === 11 ? 100_050 : 100_000, v: 10, bv: i === 11 ? 7 : 5 }));
  const x = up(90, {
    high: 100_150, low: 99_980, volume: 6, buyVolume: 4.5, candles, h1Open: 99_950, m15Open: 100_020,
    levels: [{ price: 100_300 }, { price: 99_800 }, { price: 100_100 }], structure: { internal: { trend: 1, bos: 1, choch: 0 }, external: { trend: -1, bos: 0, choch: -1 } },
  });
  const f = featuresOf(x, RULE);
  const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
  near(f.pr, Math.log(100_100 / 100_000) / s5, 'pr');
  near(f.uw, (100_150 - 100_100) / (100_000 * s5), 'uw');
  near(f.lw, (100_000 - 99_980) / (100_000 * s5), 'lw');
  near(f.imb, (2 * 4.5 - 6) / 6, 'imb');
  near(f.vr, Math.log(6 / (90 / 300) / 10), 'vr: volume pace against the last 12 candles');
  near(f.r1, Math.log(100_050 / 100_000) / s5, 'r1');
  assert.equal(f.r2, 0);
  near(f.r12, Math.log(100_050 / 100_000) / (s5 * Math.sqrt(12)), 'r12');
  near(f.imb1, (2 * 7 - 10) / 10, 'imb1');
  near(f.range1, 180 / (100_000 * s5), 'range1');
  near(f.pos12, (100_100 - 99_900) / (100_150 - 99_900) - 0.5, 'pos12');
  near(f.m15pos, Math.log(100_100 / 100_020) / s5, 'm15pos');
  near(f.h1pos, Math.log(100_100 / 99_950) / s5, 'h1pos');
  near(f.m5_net, 0.5, 'm5_net'); near(f.m5_fast, 0.4, 'm5_fast'); assert.equal(f.m5_up, 0);
  for (const id of SIGNAL_SECTIONS) assert.equal(f[`s_${id}`], 1, id);
  assert.deepEqual([f.iTrend, f.iBos, f.iChoch, f.eTrend, f.eBos, f.eChoch], [1, 1, 0, -1, 0, -1]);
  near(f.lvl, ((100_100 - 99_800) - (100_300 - 100_100)) / 100, 'lvl: room below − room above, in ATR (a level at the price is neither)');
  near(f.prev, (2 * 100_100 - 100_050 - 99_950) / 100, 'prev');
  // no level on a side: as far as clip.levelAtr ATRs; every move within its clip
  near(featuresOf(up(90, { levels: [{ price: 100_200 }] }), RULE).lvl, (SIGNAL.clip.levelAtr * 100 - 100) / 100, 'one side');
  assert.equal(featuresOf(up(90, { price: 1e6 }), RULE).pr, SIGNAL.clip.move);
  assert.equal(featuresOf(up(90, { price: 1e6 }), RULE).prev, SIGNAL.clip.prev);
  const none = featuresOf({ off: 30 }, RULE);
  for (const k of FEATURES) assert.equal(none[k], 0, k);
  assert.deepEqual(Object.keys(f).sort(), [...FEATURES].sort());
  // the model: the row of the look, every weight an input of the rule
  assert.ok(Math.abs(probUp(f, 90, RULE) - sig(-1.5 * f.pr)) < 1e-12);
  assert.equal(modelRow(fromSec).toSec, SIGNAL.model.find((r) => fromSec <= r.toSec).toSec);
  assert.equal(modelRow(299).toSec, SIGNAL.model.at(-1).toSec);
  for (const row of SIGNAL.model) for (const k of Object.keys(row.weights)) assert.ok(FEATURES.includes(k), k);
  // the fitted model (SIGNAL): one row for every look of the window, and what it learned on the
  // training days: after a running candle far up the next one leans Down, and the other way
  const looks = [];
  for (let s = fromSec; s <= toSec; s += SIGNAL.gridSec) looks.push(s);
  assert.deepEqual(SIGNAL.model.map((r) => r.toSec), looks);
  for (const s of looks) {
    const far = (price) => probUp(featuresOf(up(s, { price }), SIGNAL), s, SIGNAL);
    assert.ok(far(100_300) < 0.5 && far(99_700) > 0.5 && far(100_300) < far(99_700), `look ${s}`);
  }
  const table = SIGNAL.quota.table;
  for (let i = 1; i < table.length; i++) assert.ok(table[i][0] > table[i - 1][0] && table[i][1] <= table[i - 1][1] && table[i][1] > 0.5);
  assert.ok(!SIGNAL_SECTIONS.includes('liquidity'), 'the order book is left out: it has no history to check it on');
  assert.equal(sigmaOf(Array.from({ length: 10 }, () => ({ c: 1 }))), null);
});

test('at most one signal for each next candle (SignalState)', () => {
  const st = new SignalState();
  const fire = evaluateSignal(up(fromSec), RULE);
  const target = targetOf(T0);
  assert.equal(st.step(target, fire), fire);
  assert.equal(st.step(target, evaluateSignal(up(fromSec + SIGNAL.gridSec), RULE)), null);
  assert.ok(st.step(target + M5, evaluateSignal(up(fromSec), RULE)), 'the candle after may get one again');
  st.markFired(target + 2 * M5);
  assert.equal(st.step(target + 2 * M5, evaluateSignal(up(fromSec), RULE)), null, 'another tab already signalled it');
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

/** A market the feed looks at: M5 candles opening every 5 minutes from T0, each at $100,000, the price set by the test. */
function market(over = {}) {
  const mk = {
    t: T0, price: 100_000, live: true, state: 'live',
    look() {
      const openTime = Math.floor(mk.t / M5) * M5;
      return {
        state: mk.state, live: mk.live, openTime, open: 100_000, price: mk.price, high: Math.max(100_000, mk.price), low: Math.min(100_000, mk.price), sigma: 0.0005,
        snap: { openTime, high: Math.max(100_000, mk.price), low: Math.min(100_000, mk.price), structure: {}, volatility: { regime: 'Normal' } },
        atr: 100, prevHigh: 100_050, prevLow: 99_950, m5: mk.model, m15: mk.model, m1: mk.model,
        m15Open: 100_000, m15OpenTime: Math.floor(mk.t / 900_000) * 900_000, sr: null, level: null, missingSeconds: 0, ...over,
      };
    },
    model: meter(),
  };
  return mk;
}
function feedOf(mk, b, { chime = chimeOf(), rest = null, tab = 'a', rule = RULE, ranIn = undefined, setTimer = null } = {}) {
  const store = new RecordStore(b.backend, { storage: null });
  const f = new SignalFeed({ look: () => mk.look(), store, chime, rest, now: () => mk.t, channel: b.channel(), tab, rule, ranIn, setTimer });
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

test('feed: during the running candle, one signal about the next one, inside its window, with its sound; none while the data is not Live', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100; // the running candle up: the test model says the next one closes Down
  const { f, store, chime } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 299_000);
  const sigs = await store.signals();
  assert.equal(sigs.length, 1);
  assert.equal(sigs[0].id, T0 + M5, 'the record is the next candle\'s');
  assert.deepEqual([sigs[0].second, sigs[0].leadSec, sigs[0].direction, sigs[0].tier], [fromSec, 300 - fromSec, 'Down', 'strong']);
  assert.equal(sigs[0].open, null, 'the next candle has not opened');
  assert.deepEqual([sigs[0].running.open, sigs[0].running.moveUsd], [100_000, 100]);
  assert.deepEqual(chime.played, ['Down'], 'one sound, falling for Down');
  // shown from the moment it sounds: its candle, the seconds until it opens, then while it runs
  const at = T0 + fromSec * 1000;
  const ahead = f.shown(at + 12_000);
  assert.deepEqual([ahead.direction, ahead.candle, ahead.ageSec, ahead.ahead, ahead.running, ahead.startsInSec], ['Down', candleLabel(T0 + M5), 12, true, false, 300 - fromSec - 12]);
  const running = f.shown(T0 + M5 + 40_000);
  assert.deepEqual([running.ahead, running.running, running.startsInSec], [false, true, null]);
  assert.equal(f.shown(T0 + M5 + SHOW_MS), null, 'gone RESULT_MS after its candle closed');
  assert.equal(SHOW_MS, M5 + RESULT_MS);
  // the next decision, data stale: no signal, no sound
  mk.live = false; mk.state = 'stale';
  await run(mk, [f], T0 + M5, T0 + 2 * M5 - 1000);
  assert.equal((await store.signals()).length, 1);
  assert.deepEqual(chime.played, ['Down']);
  // Live again, the running candle down: an Up signal for the candle after it
  mk.live = true; mk.state = 'live'; mk.price = 99_900;
  await run(mk, [f], T0 + 2 * M5, T0 + 3 * M5 - 1000);
  assert.deepEqual((await store.signals()).map((s) => [s.id, s.direction]), [[T0 + M5, 'Down'], [T0 + 3 * M5, 'Up']]);
  assert.deepEqual(chime.played, ['Down', 'Up']);
});

test('feed: a moment the data was not Live before the signal is counted in seconds (tech.notLiveSec), not called a data gap; a missing second is', async () => {
  // all live: 0 seconds not live, no gap
  const b0 = browser(), mk0 = market();
  mk0.price = 100_100;
  const all = feedOf(mk0, b0);
  await run(mk0, [all.f], T0, T0 + 299_000);
  const [s0] = await all.store.signals();
  assert.deepEqual([s0.tech.dataGap, s0.tech.missingSeconds, s0.tech.notLiveSec], [false, 0, 0]);
  // stale for a few seconds in the running candle (no trade message for a moment), then live again: the bars are whole
  const b = browser(), mk = market();
  mk.price = 100_100;
  const { f, store } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 100_000);
  mk.live = false; mk.state = 'stale';
  await run(mk, [f], T0 + 100_500, T0 + 103_500);
  mk.live = true; mk.state = 'live';
  await run(mk, [f], T0 + 104_000, T0 + 299_000);
  const [s] = await store.signals();
  assert.equal(s.second, fromSec);
  assert.deepEqual([s.tech.dataGap, s.tech.missingSeconds, s.tech.notLiveSec, s.tech.live], [false, 0, 4, true]);
  // seconds really missing from the candle's bars: a gap
  const b2 = browser(), mk2 = market({ missingSeconds: 2 });
  mk2.price = 100_100;
  const g = feedOf(mk2, b2);
  await run(mk2, [g.f], T0, T0 + 299_000);
  const [s2] = await g.store.signals();
  assert.deepEqual([s2.tech.dataGap, s2.tech.missingSeconds, s2.tech.notLiveSec], [true, 2, 0]);
});

test('feed: several tabs (and the floating window, part of its tab) record a signal once and sound it once', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100;
  const tabs = ['a', 'b', 'c'].map((tab) => feedOf(mk, b, { tab }));
  await run(mk, tabs.map((x) => x.f), T0, T0 + fromSec * 1000 + 20_000);
  assert.equal((await tabs[0].store.signals()).length, 1, 'one record');
  assert.equal(tabs.reduce((n, x) => n + x.chime.played.length, 0), 1, 'one sound over every tab');
  assert.deepEqual(tabs.map((x) => x.f.shown()?.id), [T0 + M5, T0 + M5, T0 + M5], 'every tab shows the same signal');
  // a tab whose sound is off does not take the sound: a tab with sound on plays it
  const b2 = browser(), mk2 = market();
  mk2.price = 100_100;
  const quiet = feedOf(mk2, b2, { tab: 'q', chime: chimeOf(false) });
  const loud = feedOf(mk2, b2, { tab: 'l' });
  await run(mk2, [quiet.f], T0 + fromSec * 1000 - 5000, T0 + fromSec * 1000 + 5000); // only the quiet tab sees the moment
  await settle(10);
  assert.deepEqual([quiet.chime.played, loud.chime.played], [[], ['Down']], 'heard from the other tab, played there');
  // a signal heard long after it sounded does not sound
  const late = feedOf(mk2, b2, { tab: 'z' });
  mk2.t = T0 + fromSec * 1000 + SOUND_MAX_AGE_MS + 5000;
  quiet.f.channel.postMessage({ type: 'signal', rec: (await quiet.store.signals())[0] });
  await settle(10);
  assert.deepEqual(late.chime.played, []);
});

test('feed: the result on the next candle\'s close: from its open, from continuous live trades (best and worst move), else filled later', async () => {
  const b = browser(), mk = market();
  let asked = 0;
  const rest = { klines: async (interval, { startTime }) => { asked++; assert.equal(interval, '5m'); return [{ t: startTime, o: 100_000, h: 100_300, l: 99_800, c: 100_050 }]; } };
  const { f, store } = feedOf(mk, b, { rest });
  let id = 1;
  const trade = (price, at, jump = 0) => { id += 1 + jump; f.trade({ price, time: at }, id); };
  // the decision candle: up, a Down signal for the next one
  mk.price = 100_100;
  for (let s = 0; s < 300; s += 5) { mk.t = T0 + s * 1000; trade(100_100, mk.t); f.tick(); await settle(2); }
  assert.equal((await store.signals())[0].direction, 'Down');
  // the next candle: opens at 100,000, best 99,700 (+$300 for Down), worst 100,150 (−$150), closes 99,900
  mk.price = 100_000;
  const path = [[100, 100_000], [60_000, 99_700], [120_000, 100_150], [299_500, 99_900]];
  for (const [ms, p] of path) { mk.t = T0 + M5 + ms; trade(p, mk.t); f.tick(); await settle(2); }
  trade(99_910, T0 + 2 * M5 + 100); // the candle after: no trade missed between them, the close is exact
  mk.t = T0 + 2 * M5 + 500; f.tick(); await settle(10);
  const rec = (await store.signals())[0];
  assert.deepEqual([rec.result.source, rec.open, rec.result.close, rec.result.outcome, rec.result.won], ['live', 100_000, 99_900, 'for', true]);
  assert.deepEqual([rec.result.usd, rec.result.maxFavorableUsd, rec.result.maxAdverseUsd], [-100, 300, 150]);
  assert.equal(rec.result.afterSignalUsd, 99_900 - 100_100, 'from the price at the signal');
  assert.equal(asked, 0, 'no request needed');
  // a failed signal keeps the strategies at the close; a trade missed at the close: one 5m request fills it
  mk.price = 100_100;
  for (let s = 0; s < 300; s += 5) { mk.t = T0 + 2 * M5 + s * 1000; trade(100_100, mk.t); f.tick(); await settle(2); }
  mk.price = 100_000;
  for (let s = 0; s < 300; s += 5) { mk.t = T0 + 3 * M5 + s * 1000; trade(100_000, mk.t); f.tick(); await settle(2); }
  trade(100_200, T0 + 4 * M5 + 50, 5);
  mk.t = T0 + 4 * M5 + 3000; f.tick(); await settle(10);
  const second = (await store.signals()).find((x) => x.id === T0 + 3 * M5);
  assert.equal(asked, 1);
  assert.deepEqual([second.result.source, second.open, second.result.close, second.result.won, second.result.maxFavorableUsd], ['filledLater', 100_000, 100_050, false, null]);
});

test('feed: a failed signal keeps the strategies at its candle\'s close', async () => {
  const b = browser(), mk = market();
  const { f, store } = feedOf(mk, b);
  let id = 1;
  mk.price = 100_100;
  for (let s = 0; s < 300; s += 5) { mk.t = T0 + s * 1000; f.trade({ price: 100_100, time: mk.t }, id++); f.tick(); await settle(2); }
  mk.price = 100_000;
  for (let s = 0; s < 300; s += 5) { mk.t = T0 + M5 + s * 1000; f.trade({ price: s < 290 ? 100_000 : 100_040, time: mk.t + 100 }, id++); f.tick(); await settle(2); }
  f.trade({ price: 100_050, time: T0 + 2 * M5 + 100 }, id++);
  mk.t = T0 + 2 * M5 + 500; f.tick(); await settle(10);
  const rec = (await store.signals())[0];
  assert.deepEqual([rec.direction, rec.result.close, rec.result.won], ['Down', 100_040, false]);
  assert.equal(rec.atClose.score, 50);
});

test('feed: a reload finds the signal (no second one, no second sound) and fills what closed while it was away', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100;
  const first = feedOf(mk, b, { tab: 'a' });
  await run(mk, [first.f], T0 + (fromSec - 10) * 1000, T0 + (fromSec + 10) * 1000);
  assert.equal(first.chime.played.length, 1);
  // the page is closed, and opened again after the next candle closed
  mk.t = T0 + 3 * M5 + 30_000;
  let asked = 0;
  const rest = { klines: async (_, { startTime }) => { asked++; return [{ t: startTime, o: 100_000, h: 100_200, l: 99_800, c: 99_850 }]; } };
  const again = feedOf(mk, b, { tab: 'b', rest });
  await again.f.start();
  const rec = (await again.store.signals())[0];
  assert.deepEqual([rec.id, rec.result.source, rec.open, rec.result.outcome, rec.result.maxFavorableUsd], [T0 + M5, 'filledLater', 100_000, 'for', null]);
  assert.equal(asked, 1);
  // a reload in the same candle: the signal is known, nothing new fires or sounds
  const c = browser(), mk3 = market();
  mk3.price = 100_100;
  const one = feedOf(mk3, c, { tab: 'a' });
  await run(mk3, [one.f], T0 + (fromSec - 10) * 1000, T0 + (fromSec + 10) * 1000);
  const two = feedOf(mk3, c, { tab: 'b' });
  await two.f.start();
  assert.equal(two.f.shown().id, T0 + M5, 'shown again after the reload');
  await run(mk3, [two.f], mk3.t, T0 + 299_000);
  assert.equal((await two.store.signals()).length, 1);
  assert.deepEqual(two.chime.played, []);
});

test('feed: a candle without a signal leaves one small record (once over the tabs) with what the rule saw during the candle before', async () => {
  const b = browser(), mk = market();
  mk.price = 100_010; // nothing sure enough: no signal
  const tabs = ['a', 'b'].map((tab) => feedOf(mk, b, { tab }));
  let id = 1;
  for (let s = 0; s < 600; s += 5) {
    mk.t = T0 + s * 1000;
    for (const x of tabs) { x.f.trade({ price: 100_010, time: mk.t }, id); x.f.tick(); }
    id++;
    await settle(2);
  }
  for (const x of tabs) x.f.trade({ price: 100_020, time: T0 + 2 * M5 + 10 }, id);
  mk.t = T0 + 2 * M5 + 500;
  for (const x of tabs) x.f.tick();
  await settle(10);
  const cs = (await tabs[0].store.candles()).sort((x, y) => x.id - y.id);
  assert.equal((await tabs[0].store.signals()).length, 0);
  assert.deepEqual(cs.map((c) => [c.id, c.decided]), [[T0, false], [T0 + M5, true]], 'the first candle had no decision before it: the app opened in it');
  const c = cs[1];
  assert.deepEqual([c.result.direction, c.ohlc.close, c.result.source], ['Up', 100_010, 'live']);
  for (const sec of MOMENTS) {
    assert.equal(c.moments[`s${sec}`].runningMoveUsd, 10, `${sec}`);
    assert.ok(c.moments[`s${sec}`].pUp < 0.5 && c.moments[`s${sec}`].progress > 0, `${sec}`);
  }
  assert.ok(c.coveragePct > 95);
});

test('feed: the hour\'s quota: at least 3 signals a clock hour (weaker ones at the last look), at most 5', async () => {
  const hour = Date.UTC(2026, 11, 10, 15);
  // a quiet hour: nothing is strong; the hour still gets its 3, at the last look of the latest candles
  const b = browser(), mk = market();
  mk.price = 100_010;
  const { f, store } = feedOf(mk, b, { rule: QUOTA });
  await run(mk, [f], hour - M5, hour + 11 * M5 + 299_000, 5000);
  const quiet = (await store.signals()).filter((x) => x.id >= hour && x.id < hour + 3_600_000);
  assert.equal(quiet.length, 3);
  assert.ok(quiet.every((x) => x.tier === 'quota' && x.second === toSec), 'weaker: only at the last look');
  assert.ok(quiet.some((x) => x.quota.forced), 'the last candles of the hour had to give one');
  // a busy hour: a strong lean every candle; the hour stops at 5
  const b2 = browser(), mk2 = market();
  mk2.price = 100_100;
  const busy = feedOf(mk2, b2, { rule: QUOTA });
  await run(mk2, [busy.f], hour - M5, hour + 6 * M5 + 100_000, 5000);
  assert.equal(busy.f.waiting()?.capped, true, 'the floating window shows MAX');
  await run(mk2, [busy.f], mk2.t, hour + 11 * M5 + 299_000, 5000);
  const strong = (await busy.store.signals()).filter((x) => x.id >= hour && x.id < hour + 3_600_000);
  assert.equal(strong.length, 5);
  assert.ok(strong.every((x) => x.tier === 'strong' && x.second === fromSec));
  assert.deepEqual(strong.map((x) => x.id), [0, 1, 2, 3, 4].map((k) => hour + k * M5), 'the first five candles');
  assert.equal(busy.f.waiting()?.capped, false, 'a new hour');
});

test('feed: waiting(): how near the next signal is, for the floating window and the dashboard', async () => {
  const b = browser(), mk = market();
  mk.price = 100_030;
  const { f } = feedOf(mk, b);
  assert.equal(f.waiting(), null, 'no look at the market yet');
  await run(mk, [f], T0, T0 + 100_000);
  const w = f.waiting();
  const p = sig(-1.5 * Math.log(100_030 / 100_000) / (0.0005 * Math.sqrt(5)));
  assert.deepEqual([w.waiting, w.target, w.candle, w.lean, w.capped, w.skipped, w.inWindow], [true, T0 + M5, candleLabel(T0 + M5), 'Down', false, false, false]);
  assert.equal(w.pct, Math.floor(((1 - p - 0.5) / (RULE.strong - 0.5)) * 100));
  assert.equal(f.shown(), null);
  await run(mk, [f], T0 + 100_000, T0 + (toSec + 10) * 1000);
  assert.equal(f.waiting().skipped, true, 'the decision about that candle passed without a signal');
  assert.equal(f.waiting(mk.t + 6000), null, 'an old look is not shown');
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
  const rec = (await import('../src/records/recordOf.js')).signalRecord(T0 + M5, { t: T0 + fromSec * 1000, off: fromSec, price: 100_100, open: 100_000, sigma: 0.0005, rule: evaluateSignal(up(fromSec), RULE) });
  await store.addSignal(rec);
  const r = await f.fillLater();
  assert.deepEqual(r, { filled: 0, left: 0 }, 'the exchange has no bar for it: left alone');
  assert.equal(asked.length, 1);
  for (let k = 0; k < 10; k++) { mk.t += 5000; f.tick(); await settle(2); }
  assert.equal(asked.length, 1, 'not asked again');
  assert.ok(FILL_RETRY_MS >= 10_000);
});

test('feed: a look that comes late (the page stood still) does not sound: at least 30 s must be left before the next candle opens', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100; // a strong Down lean all through the window
  const { f, store, chime } = feedOf(mk, b);
  mk.t = T0 + 100_000; f.tick(); await settle();
  mk.t = T0 + 284_000; f.tick(); await settle(); // the next look only at 284 s: the 270 s look with 16 s left
  assert.deepEqual([(await store.signals()).length, chime.played.length], [0, 0], 'too late to trade: no signal, no sound');
  // the candle after: the last look a little late (270.4 s: 29.6 s left, shown as 30) still sounds
  mk.t = T0 + M5 + 100_000; f.tick(); await settle();
  mk.t = T0 + M5 + 270_400; f.tick(); await settle(10);
  const sigs = await store.signals();
  assert.deepEqual(sigs.map((x) => [x.id, x.second, x.leadSec, x.rule.conditions.lead.ok]), [[T0 + 2 * M5, toSec, 30, true]]);
  assert.equal(sigs[0].rule.conditions.lead.threshold, SIGNAL.minLeadSec);
  assert.deepEqual(chime.played, ['Down']);
});

test('feed: the look timer: each look of the window at its own second, then the next candle\'s first look', async () => {
  const b = browser(), mk = market();
  mk.price = 100_010; // weak: no signal, every look is taken
  const timers = [];
  const setTimer = (fn, ms) => { timers.push({ fn, at: mk.t + ms }); };
  const { f, store } = feedOf(mk, b, { setTimer });
  mk.t = T0 + 100_000; f.tick();
  assert.equal(timers.at(-1).at, T0 + fromSec * 1000 + 20, 'the window\'s first look, just after its second begins');
  const n = timers.length;
  f.tick();
  assert.equal(timers.length, n, 'one timer at a time');
  // run the timers only: every grid second of the window is looked at exactly then
  const seen = [];
  for (let k = 0; k < 8; k++) {
    const job = timers.shift() ?? null;
    if (!job) break;
    mk.t = job.at;
    job.fn();
    seen.push((mk.t - T0) / 1000);
    while (timers.length > 1) timers.shift(); // keep the newest
    await settle();
  }
  assert.deepEqual(seen, [180.02, 195.02, 210.02, 225.02, 240.02, 255.02, 270.02, 480.02]);
  assert.equal((await store.signals()).length, 0);
  // the record of the next candle keeps the looks at their seconds
  mk.t = T0 + 2 * M5 + 1000; f.tick(); await settle(10);
  const c = (await store.candles()).find((x) => x.id === T0 + M5);
  assert.ok(c?.decided);
  for (const sec of MOMENTS) assert.notEqual(c.moments[`s${sec}`].pUp, null, `${sec}`);
});

test('feed: a Reset in the middle: nothing decided before it is recorded after it; the uptime goes on from the Reset without a gap', async () => {
  const b = browser(), mk = market();
  mk.price = 100_100;
  const { f, store } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 199_000, 1000); // a Down signal for T0 + M5 at 180 s
  assert.equal((await store.signals()).length, 1);
  const at = T0 + 200_000;
  mk.t = at;
  await f.reset();
  assert.equal(await store.meta('lastReset'), at);
  assert.equal((await store.signals()).length, 0);
  mk.price = 100_010; // nothing strong from here on
  await run(mk, [f], at + 1000, T0 + 4 * M5 + 2000, 1000);
  const signals = await store.signals(), candles = (await store.candles()).sort((x, y) => x.id - y.id);
  assert.equal(signals.length, 0, 'no second signal for the candle signalled before the Reset');
  assert.deepEqual(candles.map((x) => x.id), [T0 + 2 * M5, T0 + 3 * M5],
    'T0 + M5 (decided, and signalled, before the Reset) is not written as a candle without a signal');
  assert.ok(candles.every((x) => x.decided));
  // the uptime: from the Reset's moment, no part from before, no "closed" gap at the Reset
  const up = await store.uptime();
  assert.ok(up.every((u) => u.start >= at), JSON.stringify(up.map((u) => u.start - at)));
  assert.equal(Math.min(...up.map((u) => u.start)), at);
  const d = parseExport(exportText(await store.allData(), mk.t));
  assert.deepEqual(d.uptime.map((u) => u.state), ['live']);
  assert.equal(d.uptime[0].start, new Date(at).toISOString());
  assert.ok(Date.parse(d.summary.periodFrom) >= at);
});

test('feed: the record notes whether the sound really played, and where (tech.sound); a sound played in another tab wins', async () => {
  // one tab, sound on, seen in the floating window
  const b = browser(), mk = market();
  mk.price = 100_100;
  const one = feedOf(mk, b, { ranIn: () => 'pip' });
  await run(mk, [one.f], T0 + (fromSec - 5) * 1000, T0 + (fromSec + 5) * 1000);
  await settle(10);
  assert.deepEqual((await one.store.signals())[0].tech.sound, { played: true, muted: false, locked: false, where: 'pip' });
  // the tab that writes the signal has its sound off; another tab (the dashboard) plays it
  const b2 = browser(), mk2 = market();
  mk2.price = 100_100;
  const quiet = feedOf(mk2, b2, { tab: 'q', chime: chimeOf(false), ranIn: () => 'pip' });
  const loud = feedOf(mk2, b2, { tab: 'l', ranIn: () => 'dashboard' });
  await run(mk2, [quiet.f], T0 + (fromSec - 5) * 1000, T0 + (fromSec + 5) * 1000);
  await settle(20);
  assert.deepEqual(loud.chime.played, ['Down']);
  assert.deepEqual((await quiet.store.signals())[0].tech.sound, { played: true, muted: false, locked: false, where: 'dashboard' });
  // nobody could play it: muted, or never unlocked by a tap
  const b3 = browser(), mk3 = market();
  mk3.price = 100_100;
  const muted = feedOf(mk3, b3, { chime: chimeOf(false) });
  await run(mk3, [muted.f], T0 + (fromSec - 5) * 1000, T0 + (fromSec + 5) * 1000);
  await settle(10);
  assert.deepEqual((await muted.store.signals())[0].tech.sound, { played: false, muted: true, locked: false, where: 'dashboard' });
  const b4 = browser(), mk4 = market();
  mk4.price = 100_100;
  const locked = feedOf(mk4, b4, { chime: { muted: false, ready: false, play() { throw new Error('not unlocked'); } } });
  await run(mk4, [locked.f], T0 + (fromSec - 5) * 1000, T0 + (fromSec + 5) * 1000);
  await settle(10);
  assert.deepEqual((await locked.store.signals())[0].tech.sound, { played: false, muted: false, locked: true, where: 'dashboard' });
});

// ---------- what the dashboard shows ----------
test('dashboard signal line: how near the next signal is, the direction and its candle, until it opens, since, the result; the sound button', () => {
  assert.deepEqual([signalLine(null).dir, signalLine(null).tone], ['--%', 'na']);
  assert.match(signalLine(null).meta, new RegExp(`${fromSec}–${toSec} s`));
  const w = (x) => signalLine({ waiting: true, candle: '14:40', lean: 'Up', pct: 62, capped: false, skipped: false, inWindow: false, ...x });
  assert.deepEqual([w().dir, w().tone], ['▲ 62%', 'na']);
  assert.match(w().meta, /14:40 candle/);
  assert.match(w({ inWindow: true }).meta, /deciding now/);
  assert.equal(w({ lean: 'Down', pct: 5 }).dir, '▼ 5%');
  assert.equal(w({ skipped: true }).dir, 'SKIP');
  assert.equal(w({ capped: true }).dir, 'MAX');
  assert.equal(w({ pct: null }).dir, '--%');
  const ahead = signalLine({ direction: 'Down', candle: '14:40', ageSec: 5, startsInSec: 25, ahead: true, running: false, outcome: null });
  assert.deepEqual([ahead.dir, ahead.tone, ahead.meta], ['▼ DOWN', 'bear', 'for the 14:40 candle · opens in 25 s']);
  const up1 = signalLine({ direction: 'Up', candle: '14:35', ageSec: 12, ahead: false, running: true, outcome: null });
  assert.deepEqual([up1.dir, up1.tone, up1.meta], ['▲ UP', 'bull', '14:35 candle · 12 s ago']);
  // which kind: strong, or a weaker one that keeps the hour at its minimum
  assert.equal(signalLine({ direction: 'Up', candle: '14:40', ageSec: 5, startsInSec: 25, ahead: true, tier: 'strong' }).meta, 'for the 14:40 candle · strong · opens in 25 s');
  assert.equal(signalLine({ direction: 'Up', candle: '14:40', ageSec: 40, tier: 'quota', outcome: 'for' }).meta, '14:40 candle · weaker (hourly minimum) · 40 s ago · ✓ for');
  const done = signalLine({ direction: 'Down', candle: '14:40', ageSec: 200, outcome: 'tie', won: true });
  assert.equal(done.meta, '14:40 candle · 3 min 20 s ago · = tie (won)');
  assert.equal(signalLine({ direction: 'Up', candle: '1', ageSec: 1, outcome: 'against' }).meta.endsWith('✗ against'), true);
  assert.equal(sinceText(59.9), '59 s');
  assert.equal(sinceText(-1), '');
  assert.equal(soundState({ muted: true, ready: false }), 'off');
  assert.equal(soundState({ muted: false, ready: false }), 'tap');
  assert.equal(soundState({ muted: false, ready: true }), 'on');
});
