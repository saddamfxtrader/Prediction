import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The M5 signal, rule 4 (README "M5 সিগনাল"): during the running M5 candle it tells how the
 * NEXT one will close, trend following, top down, in layers (src/engine/m5Signal.js LAYERS,
 * the numbers in SIGNAL of src/config.js): the trend (M15 and M5 E/I), the timing (M1 I), no
 * family of cards against, the recent flow, not stretched, an efficient path, no caution, held
 * for SIGNAL.holdSec seconds. Its run time (src/signal/signalFeed.js): at most one signal per
 * next candle, at most SIGNAL.maxPerHour an hour and no minimum, none when the data is not
 * Live, a sound once over the page, the floating window and every other tab, the result on the
 * next candle's close, the records of candles without one, the uptime log, a reload, and what
 * the dashboard shows (src/ui/signalPanel.js).
 */
const { SIGNAL } = await import('../src/config.js');
const { evaluateSignal, sigmaOf, targetOf, hourOf, slotOf, SignalState, HourCount, LAYERS, trendOf, familiesAgainst } = await import('../src/engine/m5Signal.js');
const m5Signal = await import('../src/engine/m5Signal.js');
const { agreementOf, FAMILIES, RECENT } = await import('../src/engine/agreement.js');
const { SignalFeed, SOUND_MAX_AGE_MS, PAUSE_GAP_MS, SHOW_MS, RESULT_MS, FILL_RETRY_MS, nearer } = await import('../src/signal/signalFeed.js');
const { RecordStore, MemoryRecords } = await import('../src/records/recordStore.js');
const { signalLine, sinceText, soundState } = await import('../src/ui/signalPanel.js');
const { candleLabel } = await import('../src/records/recordOf.js');
const { MOMENTS } = await import('../src/records/schema.js');
const { exportText, parseExport } = await import('../src/records/exportFile.js');

const M5 = 300_000;
const T0 = Date.UTC(2026, 11, 10, 14, 35);
const RULE = SIGNAL;
const { fromSec, toSec } = SIGNAL.window;
/** The first second a signal can fire: the window's first look held for SIGNAL.holdSec seconds. */
const FIRST = fromSec + (SIGNAL.holdSec - 1) * SIGNAL.gridSec;
const TFS = ['M15', 'M5', 'M1'];
/**
 * Components for these tests (the real list is tested in agreement.test.js), each pointing
 * `dir` (+1 Up, −1 Down, 0 Balanced, null N/A) unless set apart by its id in `set`:
 * on each timeframe its E and I structure (`M5 E structure`), two cards of every family
 * (`M5 flow 1`, `M5 flow 2`) and the RECENT components (family momentum); the cautions on
 * every timeframe, `gates` the ones that are on.
 */
const view = (dir, { set = {}, gates = [] } = {}) => {
  const c = (id, tf, group, family) => ({ id, tf, group, family, dir: id in set ? set[id] : dir, conv: 1 });
  const components = TFS.flatMap((tf, k) => [
    c(`${tf} E structure`, tf, k + 1), c(`${tf} I structure`, tf, k + 1),
    ...FAMILIES.flatMap((f) => [1, 2].map((i) => c(`${tf} ${f} ${i}`, tf, 4, f))),
    ...RECENT.map((n) => c(`${tf} ${n}`, tf, 5, 'momentum')),
  ]);
  const ids = TFS.flatMap((tf) => ['WAIT', 'TURN?', 'CONFLICT', 'VOL↑', 'EARLY'].map((g) => [tf, `${tf} ${g}`]));
  return { components, gates: ids.map(([tf, id]) => ({ id, tf, on: gates.includes(id) })) };
};
/** The streak of passing seconds before `off` that makes this look the SIGNAL.holdSec-th. */
const heldBefore = (side, off) => (SIGNAL.holdSec > 1 ? { side, sec: SIGNAL.holdSec - 1, off: off - SIGNAL.gridSec } : null);
/** One look: every component Up, the move from the open small, the path clean, held long enough. */
const look = (off, extra = {}, v = view(1), side = 'Up') => ({
  off, live: true, count: 0, agreement: agreementOf(v), moveSigma: 0.2 * (side === 'Up' ? 1 : -1),
  consistency: Math.max(80, SIGNAL.quality.minConsistency), streak: heldBefore(side, off), ...extra,
});
const cond = (r, name) => r.conditions.find((c) => c.name === name);

// ---------- the rule ----------
test('the rule: every condition with its value, threshold and margin; it fires only when every layer passes', () => {
  const r = evaluateSignal(look(fromSec));
  assert.equal(r.fire, true);
  assert.deepEqual([r.side, r.trend, r.pct, r.progress, r.strength], ['Up', 1, 100, 1, 100]);
  assert.deepEqual(r.conditions.map((c) => c.name), ['live', 'fromSec', 'toSec', 'grid', 'lead', 'cap', ...LAYERS]);
  assert.deepEqual(LAYERS, ['trend', 'timing', 'families', 'recent', 'stretch', 'quality', 'cautions', 'hold']);
  for (const c of r.conditions) assert.equal(c.ok, true, c.name);
  assert.equal(r.ruleVersion, SIGNAL.ruleVersion);
  assert.deepEqual(r.streak, { side: 'Up', sec: SIGNAL.holdSec, off: fromSec }, 'the run of passing seconds, for the next look');
  // each condition alone stops it
  const no = (x, name, v, side) => {
    const e = evaluateSignal(look(x.off ?? fromSec, x, v, side));
    assert.equal(e.fire, false, name);
    assert.equal(cond(e, name).ok, false, name);
    return e;
  };
  no({ live: false }, 'live');                                     // data not Live
  no({ off: fromSec - 1 }, 'fromSec');                             // too early: the running candle is not far enough
  no({ off: toSec + 1 }, 'toSec');                                 // too late to trade the next candle
  no({ off: fromSec + 0.5 }, 'grid');                              // between two looks
  no({ off: toSec, leadSec: 29 }, 'lead');                         // the look came late: under 30 s left to trade
  assert.equal(evaluateSignal(look(toSec, { leadSec: 30 })).fire, true, 'on time: 30 s left');
  assert.equal(cond(evaluateSignal(look(fromSec, { leadSec: 120 })), 'lead').margin, 120 - SIGNAL.minLeadSec);
  assert.equal(cond(evaluateSignal(look(fromSec)), 'lead').ok, true, 'a replay looks exactly on time (no leadSec)');
  no({ count: SIGNAL.maxPerHour }, 'cap');                         // the hour had its most signals
  assert.equal(evaluateSignal(look(fromSec, { count: SIGNAL.maxPerHour - 1 })).fire, true);
  // trend: every E and I structure of M15 and M5 the same way
  for (const id of ['M15 E structure', 'M15 I structure', 'M5 E structure', 'M5 I structure']) {
    const e = no({}, 'trend', view(1, { set: { [id]: -1 } }));
    assert.deepEqual([e.trend, cond(e, 'trend').value, cond(e, 'trend').threshold], [0, 3, 4], id);
    no({}, 'trend', view(1, { set: { [id]: null } }));             // no break yet: no trend
  }
  assert.equal(evaluateSignal(look(fromSec, {}, view(1, { set: { 'M1 E structure': -1 } }))).fire, true, 'M1 E is not read');
  // timing: M1 I that way (its pull-back over)
  no({}, 'timing', view(1, { set: { 'M1 I structure': -1 } }));
  no({}, 'timing', view(1, { set: { 'M1 I structure': null } }));
  // families: one family against on M15 or M5 stops it; even, no evidence or M1 do not
  const e = no({}, 'families', view(1, { set: { 'M5 flow 1': -1, 'M5 flow 2': -1 } }));
  assert.deepEqual([e.familiesAgainst, cond(e, 'families').value], [['M5 flow'], -1]);
  no({}, 'families', view(1, { set: { 'M15 wick 1': -1, 'M15 wick 2': 0 } }));
  for (const [what, set] of [
    ['a family even', { 'M5 flow 1': -1 }],
    ['a family Balanced', { 'M5 flow 1': 0, 'M5 flow 2': 0 }],
    ['a family N/A or no event', { 'M5 book 1': null, 'M5 book 2': null }],
    ['a family against on M1', { 'M1 flow 1': -1, 'M1 flow 2': -1 }],
  ]) assert.equal(evaluateSignal(look(fromSec, {}, view(1, { set }))).fire, true, what);
  // recent: the last seconds on M5 lean that way by SIGNAL.recent.minNet or more
  const recentSet = (n) => Object.fromEntries(RECENT.map((r, i) => [`M5 ${r}`, i < n ? -1 : 0]));
  const lean = (n) => RECENT.length - 2 * n; // n of them against, the rest Up
  const minNet = SIGNAL.recent.minNet;
  const worst = Array.from({ length: RECENT.length + 1 }, (_, n) => n).find((n) => lean(n) < minNet);
  no({}, 'recent', view(1, { set: Object.fromEntries(RECENT.map((r, i) => [`M5 ${r}`, i < worst ? -1 : 1])) }));
  assert.equal(cond(evaluateSignal(look(fromSec, {}, view(1, { set: recentSet(0) }))), 'recent').value, 0, 'all Balanced: net 0');
  // stretch: the running candle not already too far that way (σ); the other way is fine
  const max = SIGNAL.stretch.maxSigma;
  assert.equal(evaluateSignal(look(fromSec, { moveSigma: max })).fire, true, 'at the limit');
  no({ moveSigma: max + 0.01 }, 'stretch');
  no({ moveSigma: null }, 'stretch');                               // no σ: not known
  assert.equal(evaluateSignal(look(fromSec, { moveSigma: -2 })).fire, true, 'a pull-back inside the candle');
  // quality: the M5 path efficient enough
  const q = SIGNAL.quality.minConsistency;
  assert.equal(evaluateSignal(look(fromSec, { consistency: q })).fire, true);
  no({ consistency: q - 1 }, 'quality');
  no({ consistency: null }, 'quality');
  // cautions on M15 or M5 stop it; on M1 they do not
  for (const g of ['M5 TURN?', 'M15 CONFLICT', 'M5 VOL↑', 'M15 WAIT', 'M5 EARLY']) no({}, 'cautions', view(1, { gates: [g] }));
  assert.equal(evaluateSignal(look(fromSec, {}, view(1, { gates: ['M1 TURN?', 'M1 EARLY'] }))).fire, true);
  // hold: the seconds before passed too, at the grid second before, on the same side
  if (SIGNAL.holdSec > 1) {
    no({ streak: null }, 'hold');
    no({ streak: { side: 'Up', sec: SIGNAL.holdSec - 1, off: fromSec - 2 } }, 'hold');
    no({ streak: { side: 'Down', sec: SIGNAL.holdSec - 1, off: fromSec - 1 } }, 'hold');
    no({ streak: { side: 'Up', sec: SIGNAL.holdSec - 2, off: fromSec - 1 } }, 'hold');
  }
  // a component against, Balanced or N/A does not stop it by itself: its family and the layers decide
  for (const [what, d] of [['against', -1], ['Balanced', 0], ['N/A', null]]) {
    const x = evaluateSignal(look(fromSec, {}, view(1, { set: { 'M5 location 1': d } })));
    assert.equal(x.fire, true, what);
    assert.ok(x.pct < 100, what);
  }
  no({ agreement: null }, 'trend');                                // nothing read: no signal
  // a mirror image: every component Down
  const down = evaluateSignal(look(fromSec, {}, view(-1), 'Down'));
  assert.deepEqual([down.side, down.trend, down.fire], ['Down', -1, true]);
  assert.equal(evaluateSignal(look(fromSec, { moveSigma: -max - 0.01 }, view(-1), 'Down')).fire, false, 'stretched down');
  // nothing points anywhere: no side
  const flat = evaluateSignal(look(fromSec, {}, view(0)));
  assert.deepEqual([flat.side, flat.trend, flat.fire], [null, 0, false]);
  // the window, the grid and the hour's maximum as configured; no model, no minimum, no quota
  assert.deepEqual([SIGNAL.ruleVersion, SIGNAL.gridSec, SIGNAL.minLeadSec, fromSec, toSec], [4, 1, 30, 180, 270]);
  assert.deepEqual([SIGNAL.trend.tfs, SIGNAL.trend.timingTf, SIGNAL.families.tfs, SIGNAL.recent.tf, SIGNAL.cautions.tfs],
    [['M15', 'M5'], 'M1', ['M15', 'M5'], 'M5', ['M15', 'M5']]);
  assert.ok(SIGNAL.maxPerHour <= 7 && SIGNAL.minLeadSec >= 30, 'the user\'s limits: at most 7 an hour, at least 30 s to trade');
  assert.ok(FIRST + 30 <= 300 && toSec <= 270, 'every look leaves 30 s to trade');
  for (const gone of ['quota', 'strong', 'model', 'clip']) assert.equal(SIGNAL[gone], undefined, gone);
  for (const gone of ['featuresOf', 'probUp', 'quotaOf', 'thresholdForShare', 'modelRow', 'FEATURES']) assert.equal(m5Signal[gone], undefined, gone);
});

test('how near: the share of the layers passed (the floating window\'s %); the trend, the families against', () => {
  const near = (x, v) => evaluateSignal(look(fromSec, x, v));
  assert.equal(near({}).progress, 1);
  // one market layer off: that layer and the hold (nothing held while a layer is off)
  assert.equal(near({ consistency: 0 }).progress, (LAYERS.length - 2) / LAYERS.length);
  assert.equal(near({ streak: null }).progress, SIGNAL.holdSec > 1 ? (LAYERS.length - 1) / LAYERS.length : 1);
  assert.equal(near({ consistency: 0 }).streak, null, 'the run breaks');
  // no trend: the layers that follow it cannot pass either
  const noTrend = near({}, view(1, { set: { 'M5 I structure': -1 } }));
  assert.deepEqual(LAYERS.filter((n) => cond(noTrend, n).ok), ['quality', 'cautions']);
  assert.equal(noTrend.side, 'Up', 'without a trend the side is the one with more weight');
  // the helpers the records use
  const a = agreementOf(view(-1, { set: { 'M15 book 1': 1, 'M15 book 2': 1, 'M5 wick 1': 1, 'M1 flow 1': 1, 'M1 flow 2': 1 } }));
  assert.equal(trendOf(a, ['M15', 'M5']), -1);
  assert.equal(trendOf(agreementOf(view(1, { set: { 'M15 E structure': null } })), ['M15', 'M5']), 0);
  assert.deepEqual(familiesAgainst(a, -1, ['M15', 'M5']), ['M15 book']);
  assert.deepEqual(familiesAgainst(a, -1, ['M15', 'M5', 'M1']), ['M15 book', 'M1 flow']);
  // nearer: more layers first, then fewer components off the side
  const r6 = near({ consistency: 0 }), r8 = near({}), off1 = near({}, view(1, { set: { 'M5 location 1': 0 } }));
  assert.equal(nearer(r8, r6), true);
  assert.equal(nearer(r6, r8), false);
  assert.equal(nearer(r8, off1), true);
  assert.equal(nearer(off1, r8), false);
  assert.equal(nearer(r6, null), true);
  // the target, its clock hour and its place in it
  assert.equal(targetOf(T0), T0 + M5);
  assert.equal(hourOf(T0 + M5), Date.UTC(2026, 11, 10, 14));
  assert.equal(slotOf(T0 + M5), 8);
  // the hour's signals: only those for earlier targets of the same hour
  const hc = new HourCount();
  hc.add(Date.UTC(2026, 11, 10, 14, 35)); hc.add(Date.UTC(2026, 11, 10, 13, 55));
  assert.equal(hc.count(Date.UTC(2026, 11, 10, 14, 45)), 1);
  assert.equal(hc.count(Date.UTC(2026, 11, 10, 14, 30)), 0);
  assert.equal(hc.count(Date.UTC(2026, 11, 10, 15, 0)), 0);
  assert.equal(sigmaOf(Array.from({ length: 10 }, () => ({ c: 1 }))), null);
});

test('hold: the streak goes on second by second; a second off, a gap or the other side starts it again', () => {
  const v = view(1);
  let streak = null, fired = null;
  for (let off = fromSec; off <= toSec && !fired; off += SIGNAL.gridSec) {
    const r = evaluateSignal(look(off, { streak }, v));
    if (r.fire) fired = off;
    streak = r.streak;
  }
  assert.equal(fired, FIRST, 'the first second that held SIGNAL.holdSec seconds');
  // a second with a layer off in between: the count starts again after it
  streak = null; fired = null;
  for (let off = fromSec; off <= toSec && !fired; off += SIGNAL.gridSec) {
    const r = evaluateSignal(look(off, { streak, consistency: off === fromSec + 1 ? 0 : 80 }, v));
    if (r.fire) fired = off;
    streak = r.streak;
  }
  assert.equal(fired, SIGNAL.holdSec > 1 ? fromSec + 1 + SIGNAL.holdSec : fromSec);
  // the hold as a setting: with holdSec 5 the fifth second in a row fires; a gap, a second off
  // or the other side starts the count again (SIGNAL.holdSec itself was chosen on the training days)
  const cfg = { ...SIGNAL, holdSec: 5 };
  const at = (off, streak, x = {}, vv = v, side = 'Up') => evaluateSignal(look(off, { streak, ...x }, vv, side), cfg);
  streak = null; fired = null;
  for (let off = fromSec; off <= toSec && !fired; off += 1) {
    const r = at(off, streak);
    assert.equal(cond(r, 'hold').value, off - fromSec + 1);
    if (r.fire) fired = off;
    streak = r.streak;
  }
  assert.equal(fired, fromSec + 4);
  assert.equal(at(fromSec + 4, { side: 'Up', sec: 4, off: fromSec + 2 }).fire, false, 'a second missed: not in a row');
  assert.equal(at(fromSec + 4, { side: 'Down', sec: 4, off: fromSec + 3 }).fire, false, 'the other side');
  assert.equal(at(fromSec + 4, { side: 'Down', sec: 4, off: fromSec + 3 }, {}, view(-1), 'Down').fire, true, 'Down held');
  assert.equal(at(fromSec + 4, { side: 'Up', sec: 4, off: fromSec + 3 }, { consistency: 0 }).streak, null, 'a layer off breaks the run');
  assert.deepEqual(cond(at(fromSec, null), 'hold').threshold, 5);
});

test('at most one signal for each next candle (SignalState)', () => {
  const st = new SignalState();
  const fire = evaluateSignal(look(fromSec));
  const target = targetOf(T0);
  assert.equal(st.step(target, fire), fire);
  assert.equal(st.step(target, evaluateSignal(look(fromSec + SIGNAL.gridSec))), null);
  assert.ok(st.step(target + M5, evaluateSignal(look(fromSec))), 'the candle after may get one again');
  st.markFired(target + 2 * M5);
  assert.equal(st.step(target + 2 * M5, evaluateSignal(look(fromSec))), null, 'another tab already signalled it');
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

/** A stand-in meter (the M5, M15 and M1 masterBias models of the records). */
const meter = () => ({ ready: true, net: 50, side: 'Bullish', rows: [], bull: { close: 0.5 }, pointer: { net: 40 } });
/**
 * The components of the test market follow the running candle (trend following): $50 or
 * more from its open, every one points that way and every layer passes; less, the M1
 * internal structure has no break yet (the timing layer is off: 6 of 8 layers); at the open,
 * all Balanced.
 */
const trendView = (move) => {
  const dir = Math.sign(move);
  return Math.abs(move) >= 50 ? view(dir) : view(dir, { set: { 'M1 I structure': null } });
};
/** A market the feed looks at: M5 candles opening every 5 minutes from T0, each at $100,000, the price set by the test. */
function market(over = {}) {
  const mk = {
    t: T0, price: 100_000, live: true, state: 'live',
    look() {
      const openTime = Math.floor(mk.t / M5) * M5;
      return {
        state: mk.state, live: mk.live, openTime, open: 100_000, price: mk.price, high: Math.max(100_000, mk.price), low: Math.min(100_000, mk.price), sigma: 0.0005,
        snap: { openTime, high: Math.max(100_000, mk.price), low: Math.min(100_000, mk.price), structure: {}, volatility: { regime: 'Normal', consistency: 80 } },
        atr: 100, m5: mk.model, m15: mk.model, m1: mk.model, sr: null, level: null, missingSeconds: 0,
        view: trendView(mk.price - 100_000), ...over,
      };
    },
    model: meter(),
  };
  return mk;
}
function feedOf(mk, b, { chime = chimeOf(), rest = null, tab = 'a', rule = RULE, ranIn = undefined, setTimer = null } = {}) {
  const store = new RecordStore(b.backend, { storage: null });
  const f = new SignalFeed({ look: () => mk.look(), store, chime, rest, now: () => mk.t, channel: b.channel(), tab, rule, ranIn, setTimer, agree: (v) => agreementOf(v) });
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
  mk.price = 99_900; // the running candle down and every component with it: the next one closes Down
  const { f, store, chime } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 299_000);
  const sigs = await store.signals();
  assert.equal(sigs.length, 1);
  assert.equal(sigs[0].id, T0 + M5, 'the record is the next candle\'s');
  assert.deepEqual([sigs[0].second, sigs[0].leadSec, sigs[0].direction, sigs[0].strength], [FIRST, 300 - FIRST, 'Down', 100]);
  assert.equal(sigs[0].open, null, 'the next candle has not opened');
  assert.deepEqual([sigs[0].running.open, sigs[0].running.moveUsd], [100_000, -100]);
  assert.deepEqual(chime.played, ['Down'], 'one sound, falling for Down');
  // shown from the moment it sounds: its candle, the seconds until it opens, then while it runs
  const at = T0 + FIRST * 1000;
  const ahead = f.shown(at + 12_000);
  assert.deepEqual([ahead.direction, ahead.candle, ahead.ageSec, ahead.ahead, ahead.running, ahead.startsInSec], ['Down', candleLabel(T0 + M5), 12, true, false, 300 - FIRST - 12]);
  const running = f.shown(T0 + M5 + 40_000);
  assert.deepEqual([running.ahead, running.running, running.startsInSec], [false, true, null]);
  assert.equal(f.shown(T0 + M5 + SHOW_MS), null, 'gone RESULT_MS after its candle closed');
  assert.equal(SHOW_MS, M5 + RESULT_MS);
  // the next decision, data stale: no signal, no sound
  mk.live = false; mk.state = 'stale';
  await run(mk, [f], T0 + M5, T0 + 2 * M5 - 1000);
  assert.equal((await store.signals()).length, 1);
  assert.deepEqual(chime.played, ['Down']);
  // Live again, the running candle up: an Up signal for the candle after it
  mk.live = true; mk.state = 'live'; mk.price = 100_100;
  await run(mk, [f], T0 + 2 * M5, T0 + 3 * M5 - 1000);
  assert.deepEqual((await store.signals()).map((s) => [s.id, s.direction]), [[T0 + M5, 'Down'], [T0 + 3 * M5, 'Up']]);
  assert.deepEqual(chime.played, ['Down', 'Up']);
});

test('feed: a moment the data was not Live before the signal is counted in seconds (tech.notLiveSec), not called a data gap; a missing second is', async () => {
  // all live: 0 seconds not live, no gap
  const b0 = browser(), mk0 = market();
  mk0.price = 99_900;
  const all = feedOf(mk0, b0);
  await run(mk0, [all.f], T0, T0 + 299_000);
  const [s0] = await all.store.signals();
  assert.deepEqual([s0.tech.dataGap, s0.tech.missingSeconds, s0.tech.notLiveSec], [false, 0, 0]);
  // stale for a few seconds in the running candle (no trade message for a moment), then live again: the bars are whole
  const b = browser(), mk = market();
  mk.price = 99_900;
  const { f, store } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 100_000);
  mk.live = false; mk.state = 'stale';
  await run(mk, [f], T0 + 100_500, T0 + 103_500);
  mk.live = true; mk.state = 'live';
  await run(mk, [f], T0 + 104_000, T0 + 299_000);
  const [s] = await store.signals();
  assert.equal(s.second, FIRST);
  assert.deepEqual([s.tech.dataGap, s.tech.missingSeconds, s.tech.notLiveSec, s.tech.live], [false, 0, 4, true]);
  // seconds really missing from the candle's bars: a gap
  const b2 = browser(), mk2 = market({ missingSeconds: 2 });
  mk2.price = 99_900;
  const g = feedOf(mk2, b2);
  await run(mk2, [g.f], T0, T0 + 299_000);
  const [s2] = await g.store.signals();
  assert.deepEqual([s2.tech.dataGap, s2.tech.missingSeconds, s2.tech.notLiveSec], [true, 2, 0]);
});

test('feed: several tabs (and the floating window, part of its tab) record a signal once and sound it once', async () => {
  const b = browser(), mk = market();
  mk.price = 99_900;
  const tabs = ['a', 'b', 'c'].map((tab) => feedOf(mk, b, { tab }));
  await run(mk, tabs.map((x) => x.f), T0, T0 + fromSec * 1000 + 20_000);
  assert.equal((await tabs[0].store.signals()).length, 1, 'one record');
  assert.equal(tabs.reduce((n, x) => n + x.chime.played.length, 0), 1, 'one sound over every tab');
  assert.deepEqual(tabs.map((x) => x.f.shown()?.id), [T0 + M5, T0 + M5, T0 + M5], 'every tab shows the same signal');
  // a tab whose sound is off does not take the sound: a tab with sound on plays it
  const b2 = browser(), mk2 = market();
  mk2.price = 99_900;
  const quiet = feedOf(mk2, b2, { tab: 'q', chime: chimeOf(false) });
  const loud = feedOf(mk2, b2, { tab: 'l' });
  await run(mk2, [quiet.f], T0 + fromSec * 1000 - 5000, T0 + FIRST * 1000 + 5000); // only the quiet tab sees the moment
  await settle(10);
  assert.deepEqual([quiet.chime.played, loud.chime.played], [[], ['Down']], 'heard from the other tab, played there');
  // a signal heard long after it sounded does not sound
  const late = feedOf(mk2, b2, { tab: 'z' });
  mk2.t = T0 + FIRST * 1000 + SOUND_MAX_AGE_MS + 5000;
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
  // the decision candle: down $80 (under SIGNAL.stretch.maxSigma σ), a Down signal for the next one (trend following)
  mk.price = 99_920;
  for (let s = 0; s < 300; s += 1) { mk.t = T0 + s * 1000; trade(99_920, mk.t); f.tick(); await settle(2); }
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
  assert.equal(rec.result.afterSignalUsd, 99_900 - 99_920, 'from the price at the signal');
  assert.equal(asked, 0, 'no request needed');
  // a failed signal keeps the strategies at the close; a trade missed at the close: one 5m request fills it
  mk.price = 99_900;
  for (let s = 0; s < 300; s += 1) { mk.t = T0 + 2 * M5 + s * 1000; trade(99_900, mk.t); f.tick(); await settle(2); }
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
  mk.price = 99_900;
  for (let s = 0; s < 300; s += 1) { mk.t = T0 + s * 1000; f.trade({ price: 99_900, time: mk.t }, id++); f.tick(); await settle(2); }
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
  mk.price = 99_900;
  const first = feedOf(mk, b, { tab: 'a' });
  await run(mk, [first.f], T0 + (fromSec - 10) * 1000, T0 + (FIRST + 10) * 1000);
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
  mk3.price = 99_900;
  const one = feedOf(mk3, c, { tab: 'a' });
  await run(mk3, [one.f], T0 + (fromSec - 10) * 1000, T0 + (FIRST + 10) * 1000);
  const two = feedOf(mk3, c, { tab: 'b' });
  await two.f.start();
  assert.equal(two.f.shown().id, T0 + M5, 'shown again after the reload');
  await run(mk3, [two.f], mk3.t, T0 + 299_000);
  assert.equal((await two.store.signals()).length, 1);
  assert.deepEqual(two.chime.played, []);
});

test('feed: a candle without a signal leaves one small record (once over the tabs) with what the rule saw during the candle before', async () => {
  const b = browser(), mk = market();
  mk.price = 100_010; // up a little: the two lightest components Balanced, no signal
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
  const a = agreementOf(trendView(10)); // every component Up but the M1 internal structure (no break yet)
  assert.deepEqual([a.counts.na, a.missing], [1, ['M1 I structure']]);
  for (const sec of MOMENTS) {
    const m = c.moments[`s${sec}`];
    assert.deepEqual([m.runningMoveUsd, m.agreeSide, m.agreePct, m.offSide, m.cautions, m.layers, m.score], [10, 'Up', a.pct, 1, 0, LAYERS.length - 2, 50], `${sec}`);
  }
  // the closest look: the first of the window (every look was as near): 6 layers, the timing and so the hold off
  assert.deepEqual([c.closest.second, c.closest.trend, c.closest.layers, c.closest.failed, c.closest.familiesAgainst], [fromSec, 'Up', LAYERS.length - 2, 'timing,hold', '']);
  assert.deepEqual([c.closest.side, c.closest.pct, c.closest.up, c.closest.balanced, c.closest.down, c.closest.na], ['Up', a.pct, a.counts.total - 1, 0, 0, 1]);
  assert.deepEqual([c.closest.code, c.closest.eiCode, c.closest.recentNet], [a.code, 'UUUUUN', RECENT.length]);
  assert.equal(c.closest.familyCode, 'U'.repeat(3 * FAMILIES.length));
  assert.ok(c.coveragePct > 95);
});

test('feed: the hour\'s maximum: at most SIGNAL.maxPerHour signals a clock hour, and no minimum (an hour with none is right)', async () => {
  const hour = Date.UTC(2026, 11, 10, 15);
  // a quiet hour: the components never all agree; the hour stays without a signal
  const b = browser(), mk = market();
  mk.price = 100_010;
  const { f, store } = feedOf(mk, b);
  await run(mk, [f], hour - M5, hour + 11 * M5 + 299_000, 5000);
  assert.equal((await store.signals()).length, 0, 'no signal is made up to fill the hour');
  // a busy hour: every component agrees every candle; the hour stops at its maximum
  const b2 = browser(), mk2 = market();
  mk2.price = 99_900;
  const busy = feedOf(mk2, b2);
  await run(mk2, [busy.f], hour - M5, hour + 6 * M5 + 100_000, 1000); // a look every second: the hold
  assert.equal(busy.f.waiting()?.capped, true, 'the floating window shows MAX');
  await run(mk2, [busy.f], mk2.t, hour + 11 * M5 + 299_000, 1000);
  const all = (await busy.store.signals()).filter((x) => x.id >= hour && x.id < hour + 3_600_000);
  assert.equal(all.length, SIGNAL.maxPerHour);
  assert.ok(all.every((x) => x.strength === 100 && x.second === FIRST && x.hour.count < SIGNAL.maxPerHour));
  assert.deepEqual(all.map((x) => x.id), [0, 1, 2, 3, 4].map((k) => hour + k * M5), 'the first five candles');
  assert.equal(busy.f.waiting()?.capped, false, 'a new hour');
});

test('feed: waiting(): how near the next signal is, for the floating window and the dashboard', async () => {
  const b = browser(), mk = market();
  mk.price = 100_030;
  const { f } = feedOf(mk, b);
  assert.equal(f.waiting(), null, 'no look at the market yet');
  await run(mk, [f], T0, T0 + 100_000);
  const w = f.waiting();
  assert.deepEqual([w.waiting, w.target, w.candle, w.lean, w.capped, w.skipped, w.inWindow], [true, T0 + M5, candleLabel(T0 + M5), 'Up', false, false, false]);
  assert.deepEqual([w.pct, w.layersLeft, w.off], [75, 2, 1], '6 of 8 layers (the timing off, so nothing held); one component not on the side');
  mk.price = 100_060; // every layer passes, but before the window nothing is held: 7 of 8 (only a signal is 100)
  await run(mk, [f], T0 + 101_000, T0 + 102_000);
  assert.deepEqual([f.waiting().pct, f.waiting().layersLeft, f.waiting().off], [87, 1, 0]);
  mk.price = 100_030;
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
  const rec = (await import('../src/records/recordOf.js')).signalRecord(T0 + M5, { t: T0 + fromSec * 1000, off: fromSec, price: 99_900, open: 100_000, sigma: 0.0005, rule: evaluateSignal(look(fromSec)) });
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
  mk.price = 99_900; // every component Down all through the window
  const { f, store, chime } = feedOf(mk, b);
  mk.t = T0 + 100_000; f.tick(); await settle();
  mk.t = T0 + 284_000; f.tick(); await settle(); // the next look only at 284 s: the 270 s look with 16 s left
  assert.deepEqual([(await store.signals()).length, chime.played.length], [0, 0], 'too late to trade: no signal, no sound');
  // the candle after: held from 270 − holdSec + 1 s, the last look a little late (270.4 s: 29.6 s left, shown as 30) still sounds
  mk.t = T0 + M5 + 100_000; f.tick(); await settle();
  for (let sec = toSec - SIGNAL.holdSec + 1; sec < toSec; sec++) { mk.t = T0 + M5 + sec * 1000; f.tick(); await settle(); }
  assert.equal((await store.signals()).length, 0, 'not held long enough yet');
  mk.t = T0 + M5 + 270_400; f.tick(); await settle(10);
  const sigs = await store.signals();
  assert.deepEqual(sigs.map((x) => [x.id, x.second, x.leadSec, x.rule.conditions.lead.ok]), [[T0 + 2 * M5, toSec, 30, true]]);
  assert.equal(sigs[0].rule.conditions.lead.threshold, SIGNAL.minLeadSec);
  assert.deepEqual(chime.played, ['Down']);
});

test('feed: the look timer: each look of the window at its own second, then the next candle\'s first look', async () => {
  const b = browser(), mk = market();
  mk.price = 100_010; // not all agree: no signal, every look is taken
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
  for (let k = 0; k < 100; k++) {
    const job = timers.shift() ?? null;
    if (!job) break;
    mk.t = job.at;
    job.fn();
    seen.push((mk.t - T0) / 1000);
    while (timers.length > 1) timers.shift(); // keep the newest
    await settle();
  }
  const window = Array.from({ length: (toSec - fromSec) / SIGNAL.gridSec + 1 }, (_, k) => +(fromSec + k * SIGNAL.gridSec + 0.02).toFixed(2));
  assert.deepEqual(seen.slice(0, window.length + 1), [...window, 300 + fromSec + 0.02], 'every second of the window');
  assert.equal((await store.signals()).length, 0);
  // the record of the next candle keeps the looks at their seconds
  mk.t = T0 + 2 * M5 + 1000; f.tick(); await settle(10);
  const c = (await store.candles()).find((x) => x.id === T0 + M5);
  assert.ok(c?.decided);
  for (const sec of MOMENTS) assert.notEqual(c.moments[`s${sec}`].agreePct, null, `${sec}`);
});

test('feed: a Reset in the middle: nothing decided before it is recorded after it; the uptime goes on from the Reset without a gap', async () => {
  const b = browser(), mk = market();
  mk.price = 99_900;
  const { f, store } = feedOf(mk, b);
  await run(mk, [f], T0, T0 + 199_000, 1000); // a Down signal for T0 + M5 at FIRST s
  assert.equal((await store.signals()).length, 1);
  const at = T0 + 200_000;
  mk.t = at;
  await f.reset();
  assert.equal(await store.meta('lastReset'), at);
  assert.equal((await store.signals()).length, 0);
  mk.price = 100_010; // never all agree from here on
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
  mk.price = 99_900;
  const one = feedOf(mk, b, { ranIn: () => 'pip' });
  await run(mk, [one.f], T0 + (fromSec - 5) * 1000, T0 + (FIRST + 5) * 1000);
  await settle(10);
  assert.deepEqual((await one.store.signals())[0].tech.sound, { played: true, muted: false, locked: false, where: 'pip' });
  // the tab that writes the signal has its sound off; another tab (the dashboard) plays it
  const b2 = browser(), mk2 = market();
  mk2.price = 99_900;
  const quiet = feedOf(mk2, b2, { tab: 'q', chime: chimeOf(false), ranIn: () => 'pip' });
  const loud = feedOf(mk2, b2, { tab: 'l', ranIn: () => 'dashboard' });
  await run(mk2, [quiet.f], T0 + (fromSec - 5) * 1000, T0 + (FIRST + 5) * 1000);
  await settle(20);
  assert.deepEqual(loud.chime.played, ['Down']);
  assert.deepEqual((await quiet.store.signals())[0].tech.sound, { played: true, muted: false, locked: false, where: 'dashboard' });
  // nobody could play it: muted, or never unlocked by a tap
  const b3 = browser(), mk3 = market();
  mk3.price = 99_900;
  const muted = feedOf(mk3, b3, { chime: chimeOf(false) });
  await run(mk3, [muted.f], T0 + (fromSec - 5) * 1000, T0 + (FIRST + 5) * 1000);
  await settle(10);
  assert.deepEqual((await muted.store.signals())[0].tech.sound, { played: false, muted: true, locked: false, where: 'dashboard' });
  const b4 = browser(), mk4 = market();
  mk4.price = 99_900;
  const locked = feedOf(mk4, b4, { chime: { muted: false, ready: false, play() { throw new Error('not unlocked'); } } });
  await run(mk4, [locked.f], T0 + (fromSec - 5) * 1000, T0 + (FIRST + 5) * 1000);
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
  // a signal: the trend it follows and the strength of the agreement (how clearly the components lean, by the order of importance)
  assert.equal(signalLine({ direction: 'Up', candle: '14:40', ageSec: 5, startsInSec: 25, ahead: true, strength: 74 }).meta, 'for the 14:40 candle · trend · strength 74 · opens in 25 s');
  assert.equal(signalLine({ direction: 'Up', candle: '14:40', ageSec: 40, strength: 61, outcome: 'for' }).meta, '14:40 candle · trend · strength 61 · 40 s ago · ✓ for');
  assert.match(w({ layersLeft: 3 }).meta, /rule for the 14:40 candle · 3 of 8 layers left/);
  assert.doesNotMatch(w({ layersLeft: null }).meta, /layers left/);
  const done = signalLine({ direction: 'Down', candle: '14:40', ageSec: 200, outcome: 'tie', won: true });
  assert.equal(done.meta, '14:40 candle · 3 min 20 s ago · = tie (won)');
  assert.equal(signalLine({ direction: 'Up', candle: '1', ageSec: 1, outcome: 'against' }).meta.endsWith('✗ against'), true);
  assert.equal(sinceText(59.9), '59 s');
  assert.equal(sinceText(-1), '');
  assert.equal(soundState({ muted: true, ready: false }), 'off');
  assert.equal(soundState({ muted: false, ready: false }), 'tap');
  assert.equal(soundState({ muted: false, ready: true }), 'on');
});
