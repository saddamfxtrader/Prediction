import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The M5 signal's records (README "রেকর্ড", "Export"): the schema that describes every value,
 * the records built to it, the store (once over every tab, never deleting a signal record),
 * the summary, the Export file (instructions for an AI first, then JSON a standard parser
 * reads) and Reset (records only; the instructions live in code).
 */
const { SCHEMA, SIGNAL_FIELDS, CANDLE_FIELDS, UPTIME_FIELDS, SUMMARY_FIELDS, FILE_FIELDS, CATEGORIES, CONDITIONS, MOMENTS, leafKeys, shaped } = await import('../src/records/schema.js');
const { signalRecord, finishSignal, candleRecord, fillCandle, outcomeOf, colorOf, categoryOf, resultSigma, candleLabel, localIso } = await import('../src/records/recordOf.js');
const { RecordStore, MemoryRecords, openRecords, TRIM_AT, WARN_AT } = await import('../src/records/recordStore.js');
const { summarize, mergeUptime, wilson, longestLosingStreak, mostFlipped, TIE_RULE, sinceReset, hoursOf, leadOf, byAgreement, closestOf, STRATEGIES, SMC_READINGS } = await import('../src/records/summary.js');
const { exportText, parseExport, exportName, valueList } = await import('../src/records/exportFile.js');
const { INSTRUCTIONS, INSTRUCTIONS_START, INSTRUCTIONS_END, VALUE_LIST_LINE, FILE_FACTS, fillInstructions } = await import('../src/records/instructions.js');
const { evaluateSignal } = await import('../src/engine/m5Signal.js');
const { agreementOf, FAMILIES, RECENT } = await import('../src/engine/agreement.js');
const { LAYERS } = await import('../src/engine/m5Signal.js');
const { SECTION_ORDER } = await import('../src/engine/sectionBias.js');
const { APP_VERSION, FILE_SCHEMA_VERSION } = await import('../src/core/version.js');
const { SIGNAL } = await import('../src/config.js');

const T0 = Date.UTC(2026, 11, 10, 14, 35); // an M5 open
const keys = (fields) => fields.map((x) => x.key).sort();
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2})$/;

/** A meter model as masterBias gives it, every section at `bull`. */
const model = (bull = 90, extra = {}) => ({
  ready: true, net: 40, side: 'Bullish', rows: SECTION_ORDER.map((id) => ({ id, bull })),
  pointer: { net: 30 }, bull: { close: 0.7 }, closeN: 300, velocity: { delta: 4, windowSec: 15 },
  agree: { weight: 80, n: 8 }, sectionsTotal: 10, turning: false, conflict: false, volUp: false, early: false, regime: 'TREND', ...extra,
});
/**
 * The agreement of a small list of components (the real list: agreement.test.js): on M15, M5
 * and M1 the E and I structure, one card of every family and the RECENT components, every one
 * `dir` unless set apart by id in `set`; the five cautions of each timeframe, off.
 */
const TFS = ['M15', 'M5', 'M1'];
const agree = (dir = 1, set = {}) => agreementOf({
  components: TFS.flatMap((tf, k) => [
    ...['E', 'I'].map((x) => ({ id: `${tf} ${x} structure`, tf, group: k + 1 })),
    ...FAMILIES.map((f) => ({ id: `${tf} ${f}`, tf, group: 4, family: f })),
    ...RECENT.map((n) => ({ id: `${tf} ${n}`, tf, group: 5, family: 'momentum' })),
  ]).map((c) => ({ ...c, dir: c.id in set ? set[c.id] : dir, conv: 1 })),
  gates: TFS.flatMap((tf) => ['WAIT', 'TURN?', 'CONFLICT', 'VOL↑', 'EARLY'].map((g) => ({ id: `${tf} ${g}`, tf, on: false }))),
});
const N = 3 * (2 + FAMILIES.length + RECENT.length); // components in agree()
/** A rule-4 look at `off`: the move from the open in σ, a clean path, held SIGNAL.holdSec seconds. */
const ruleAt = (off, agreement, price = 100_100, extra = {}) => {
  const side = agreement?.side ?? 'Up';
  return evaluateSignal({
    off, live: true, count: 1, agreement, moveSigma: Math.log(price / 100_000) / (0.0005 * Math.sqrt(5)), consistency: 80,
    streak: SIGNAL.holdSec > 1 ? { side, sec: SIGNAL.holdSec - 1, off: off - SIGNAL.gridSec } : null, ...extra,
  });
};
/** One look at the market during the running candle (the moment a record is made of; its rule is about the next candle). */
function moment(off = 240, price = 100_100, extra = {}) {
  const m5 = model();
  // trend following: the components point the way the running candle moved
  const rule = ruleAt(off, agree(price >= 100_000 ? 1 : -1), price);
  return {
    t: T0 + off * 1000, off, price, open: 100_000, sigma: 0.0005, m5, m15: model(70), m1: model(30, { side: 'Bearish' }),
    snap: { structure: { internal: { trend: 1, bos: 1, choch: -1 }, external: { trend: 'down', bos: -1, choch: 0 } }, volatility: { regime: 'Normal', consistency: 80 } },
    atr: 120, sr: { resistance: { price: 100_250, score: 64 }, support: { price: 99_900, score: 41 } }, level: 37.5, rule, ...extra,
  };
}
const info = { live: true, ranIn: 'both', dataGap: false, missingSeconds: 0, tab: 'ab12cd' };
const M5 = 300_000;
/** A signal record keyed by its target (the next candle), made at a moment of the candle before it. */
const sigRec = (target = T0, m = { ...moment(), t: target - M5 + 240_000 }) => signalRecord(target, m, info);

// ---------- the schema: one description for everything ----------
test('schema: every key of every record is described once (meaning and unit), and every described key is in the records', () => {
  for (const [part, fields] of Object.entries(SCHEMA)) {
    const list = fields.map((x) => x.key);
    assert.equal(new Set(list).size, list.length, `${part}: a key twice`);
    for (const x of fields) assert.ok(x.meaning && x.unit, `${part} ${x.key}`);
  }
  // a signal record, before and after its close: exactly the schema's keys, missing values null (never left out)
  const rec = sigRec();
  assert.deepEqual(leafKeys(rec).sort(), keys(SIGNAL_FIELDS));
  const done = finishSignal(rec, { open: 100_000, close: 99_900, source: 'live', favorable: 120, adverse: 230, atClose: moment(299, 99_900) });
  assert.deepEqual(leafKeys(done).sort(), keys(SIGNAL_FIELDS));
  // a candle without a signal, and the same filled from the exchange later
  const c = candleRecord({ openTime: T0, ohlc: { open: 100_000, high: 100_200, low: 99_800, close: 100_050 }, sigma: 0.0005, atr: 120, snap: moment().snap, regime: 'TREND', moments: { [MOMENTS[0]]: moment(MOMENTS[0]) }, decided: true, coveragePct: 99.3, live: true, source: 'live' });
  assert.deepEqual(leafKeys(c).sort(), keys(CANDLE_FIELDS));
  const open = candleRecord({ openTime: T0, ohlc: null, moments: {}, coveragePct: 40, live: true, source: null });
  assert.equal(open.result.source, null);
  assert.deepEqual(leafKeys(fillCandle(open, { o: 1, h: 2, l: 0.5, c: 1.5 })).sort(), keys(CANDLE_FIELDS));
  // the summary and the file facts
  assert.deepEqual(Object.keys(summarize({}).summary).map((k) => `summary.${k}`).sort(), keys(SUMMARY_FIELDS));
  // a value outside the schema cannot get into a record
  assert.throws(() => shaped(SIGNAL_FIELDS, { 'not.listed': 1 }), /not in the schema/);
  assert.deepEqual(CONDITIONS, ['live', 'fromSec', 'toSec', 'grid', 'lead', 'cap', ...LAYERS]);
  // rule 2's model, quota and tiers are gone from the records
  for (const gone of ['tier', 'modelProb', 'modelUp', 'expectedEdge', 'threshold', 'quota.count', 'quota.forced', 'rule.bucket']) assert.ok(!keys(SIGNAL_FIELDS).includes(gone), gone);
  // the moments a candle record keeps: looks of the signal window, in the candle before it
  assert.ok(MOMENTS.every((x, i) => x >= SIGNAL.window.fromSec && x <= SIGNAL.window.toSec && x % SIGNAL.gridSec === 0 && (!i || x > MOMENTS[i - 1])));
  assert.equal(MOMENTS.at(-1), SIGNAL.window.toSec, 'the last look of the window');
});

test('signal record: the next candle it is about, the moment in the candle before, every strategy and every rule condition, technical facts', () => {
  const m = { ...moment(225), t: T0 + 225_000 }; // the running candle opened at T0: the signal is about T0 + 5 min
  const r = signalRecord(T0 + M5, m, info);
  assert.equal(r.id, T0 + M5);
  assert.equal(r.candle, candleLabel(T0 + M5));
  assert.equal(r.candleOpenUtc, new Date(T0 + M5).toISOString());
  assert.match(r.signalAtLocal, ISO);
  assert.equal(r.signalAtUtc, new Date(T0 + 225_000).toISOString());
  assert.equal(r.utcOffsetMin, -new Date(T0).getTimezoneOffset());
  assert.equal(r.weekdayUtc, 'Thu');
  assert.equal(r.hourUtc, 14);
  assert.deepEqual([r.second, r.leadSec], [225, 75]);
  assert.deepEqual([r.direction, m.rule.side], ['Up', 'Up'], 'trend following: the running candle up, every component Up');
  assert.deepEqual([r.strength, r.hour.count], [100, 1]);
  assert.equal(r.open, null, 'the next candle has not opened: its open comes with the result');
  assert.deepEqual([r.running.open, r.running.moveUsd], [100_000, 100]);
  assert.ok(Math.abs(r.running.moveSigma - Math.log(100_100 / 100_000) / (0.0005 * Math.sqrt(5))) < 1e-4);
  assert.deepEqual([r.fairUp, r.fairSide], [0.5, 0.5]);
  for (const gone of ['tier', 'modelProb', 'expectedEdge', 'threshold', 'quota']) assert.equal(r[gone], undefined, gone);
  assert.equal(typeof r.volatility.sigma1mUsd, 'number');
  // the strategies at the signal
  for (const id of SECTION_ORDER) assert.equal(r.atSignal.sections[id], 90);
  assert.equal(r.atSignal.score, 40);
  assert.equal(r.atSignal.smc.internal.choch, -1);
  assert.equal(r.atSignal.smc.external.trend, 'down');
  assert.equal(r.atSignal.sr.resistance.distUsd, 150);
  assert.equal(r.atSignal.sr.support.score, 41);
  assert.equal(r.atSignal.triangles.white, 30);
  assert.equal(r.atSignal.triangles.cyan, 37.5);
  assert.equal(r.atSignal.closeEstimate.up, 0.7);
  assert.equal(r.atSignal.m1.side, 'Bearish');
  assert.equal(r.atSignal.cautions.turn, false);
  // each condition: its value, threshold and margin
  for (const c of CONDITIONS) assert.equal(typeof r.rule.conditions[c].ok, 'boolean', c);
  for (const c of CONDITIONS) assert.equal(r.rule.conditions[c].ok, true, c);
  assert.deepEqual([r.rule.conditions.trend.value, r.rule.conditions.trend.threshold], [4, 4], 'M15 and M5, E and I, all Up');
  assert.deepEqual([r.rule.conditions.families.value, r.rule.conditions.families.ok], [0, true], 'no family against');
  assert.deepEqual([r.rule.conditions.recent.value, r.rule.conditions.recent.threshold], [RECENT.length, SIGNAL.recent.minNet]);
  assert.ok(Math.abs(r.rule.conditions.stretch.value + r.running.moveSigma) < 1e-3, 'the move from the open in σ (the margin left: the limit minus it)');
  assert.deepEqual([r.rule.conditions.quality.value, r.rule.conditions.quality.threshold], [80, SIGNAL.quality.minConsistency]);
  assert.deepEqual([r.rule.conditions.hold.value, r.rule.conditions.hold.threshold], [SIGNAL.holdSec, SIGNAL.holdSec]);
  assert.deepEqual([r.rule.conditions.cautions.value, r.rule.conditions.cautions.ok], [0, true]);
  assert.deepEqual([r.rule.conditions.cap.value, r.rule.conditions.cap.threshold], [-1, -(SIGNAL.maxPerHour - 1)]);
  // every component's direction at the signal: the counts and one letter each
  const a = r.atSignal.agree;
  assert.deepEqual([a.side, a.pct, a.strength, a.total, a.up, a.down, a.balanced, a.na, a.none, a.cautions], ['Up', 100, 100, N, N, 0, 0, 0, 0, 0]);
  assert.deepEqual([a.code, a.cautionCode, a.eiCode, a.familyCode, a.recentNet], ['U'.repeat(N), '0'.repeat(15), 'UUUUUU', 'U'.repeat(3 * FAMILIES.length), RECENT.length]);
  // not failed yet: nothing at the close
  assert.equal(r.atClose.score, null);
  assert.equal(r.result.outcome, null);
  assert.deepEqual([r.tech.appVersion, r.tech.ruleVersion, r.tech.schemaVersion, r.tech.ranIn, r.tech.live], [APP_VERSION, SIGNAL.ruleVersion, FILE_SCHEMA_VERSION, 'both', true]);
});

test('results: green / red / tie (a tie counts as Down), the four groups by σ, live or filled later', () => {
  assert.equal(colorOf(100, 101), 'Up');
  assert.equal(colorOf(100, 99), 'Down');
  assert.equal(colorOf(100, 100), 'tie');
  assert.deepEqual(outcomeOf('Up', 100, 101), { outcome: 'for', won: true });
  assert.deepEqual(outcomeOf('Up', 100, 99), { outcome: 'against', won: false });
  assert.deepEqual(outcomeOf('Up', 100, 100), { outcome: 'tie', won: false });
  assert.deepEqual(outcomeOf('Down', 100, 100), { outcome: 'tie', won: true });
  // σ of the whole candle: ln(close/open) ÷ (σ₁ₘ × √5); ±0.5σ splits "very" from "slightly"
  const sig = 0.001, edge = 100_000 * Math.exp(0.5 * sig * Math.sqrt(5));
  assert.ok(Math.abs(resultSigma(100_000, edge, sig) - 0.5) < 1e-12);
  assert.equal(categoryOf('Up', 100_000, edge + 1, sig), 'veryFor');
  assert.equal(categoryOf('Up', 100_000, 100_001, sig), 'slightlyFor');
  assert.equal(categoryOf('Up', 100_000, 99_999, sig), 'slightlyAgainst');
  assert.equal(categoryOf('Up', 100_000, 99_000, sig), 'notAtAll');
  assert.equal(categoryOf('Down', 100_000, 99_000, sig), 'veryFor');
  assert.equal(categoryOf('Down', 100_000, 100_000, sig), 'slightlyFor'); // a tie: the project's rule
  assert.equal(categoryOf('Up', 100_000, 100_000, sig), 'slightlyAgainst');
  assert.deepEqual(Object.values(CATEGORIES), ['খুব ভালোভাবে পক্ষে', 'সামান্য পক্ষে', 'সামান্য বিপক্ষে', 'একদমই পক্ষে নয়']);
  // a live result of a failed signal keeps the strategies again at the close; a won one does not
  const r = { ...sigRec(), direction: 'Up' };
  const lost = finishSignal(r, { open: 100_000, close: 100_000 - 50, source: 'live', favorable: 20, adverse: 90, atClose: moment(299, 99_950) });
  assert.deepEqual([lost.open, lost.result.usd, lost.result.outcome, lost.result.won, lost.result.source, lost.result.maxAdverseUsd], [100_000, -50, 'against', false, 'live', 90]);
  assert.equal(lost.result.afterSignalUsd, 99_950 - r.price);
  assert.equal(lost.result.categoryBn, CATEGORIES[lost.result.category]);
  assert.equal(lost.atClose.score, 40);
  assert.equal(lost.result.closedAtUtc, new Date(T0 + 300_000).toISOString());
  const won = finishSignal(r, { open: 100_000, close: 100_000 + 50, source: 'live', favorable: 60, adverse: 10, atClose: moment(299) });
  assert.equal(won.atClose.score, null);
  // filled later: the open and close from the exchange, what cannot be measured afterwards stays null
  const later = finishSignal(r, { open: 100_000, close: 100_000 + 5, source: 'filledLater', favorable: null, adverse: null, atClose: null });
  assert.deepEqual([later.result.source, later.result.maxFavorableUsd, later.result.maxAdverseUsd, later.atClose.score], ['filledLater', null, null, null]);
  assert.equal(r.result.outcome, null, 'a new record each time: the original is left as it was');
});

test('candle record without a signal: OHLC, result, what the rule saw about it during the candle before, filled from the exchange later', () => {
  const [a, b] = [MOMENTS[0], MOMENTS.at(-1)];
  const c = candleRecord({ openTime: T0, ohlc: { open: 100_000, high: 100_200, low: 99_800, close: 99_900 }, sigma: 0.0005, atr: 120, snap: moment().snap, regime: 'TREND', moments: { [a]: moment(a), [b]: moment(b, 99_950) }, decided: true, coveragePct: 98.33, live: true, source: 'live' });
  assert.deepEqual([c.result.direction, c.result.usd, c.result.source, c.coveragePct, c.decided], ['Down', -100, 'live', 98.3, true]);
  assert.equal(c.moments[`s${a}`].runningMoveUsd, 100);
  assert.equal(c.moments[`s${b}`].runningMoveUsd, -50);
  if (MOMENTS.length > 2) assert.equal(c.moments[`s${MOMENTS[1]}`].runningMoveUsd, null); // not seen: null, never left out
  const at = c.moments[`s${a}`];
  assert.deepEqual([at.agreeSide, at.agreePct, at.offSide, at.cautions, at.score, at.m1Side, at.m15Side], ['Up', 100, 0, 0, 40, 'Bearish', 'Bullish']);
  assert.deepEqual([c.moments[`s${b}`].agreeSide, c.moments[`s${b}`].agreePct], ['Down', 100], 'the running candle down by then: every component Down');
  const pending = candleRecord({ openTime: T0, ohlc: null, sigma: 0.0005, moments: { [a]: moment(a) }, coveragePct: 30, live: true, source: null });
  assert.deepEqual([pending.ohlc.close, pending.result.direction, pending.result.source, pending.decided], [null, null, null, false]);
  const filled = fillCandle(pending, { o: 100_000, h: 100_100, l: 99_990, c: 100_000 });
  assert.deepEqual([filled.ohlc.close, filled.result.direction, filled.result.source, filled.moments[`s${a}`].runningMoveUsd], [100_000, 'tie', 'filledLater', 100]);
});

// ---------- the store ----------
test('store: a signal is written once over every tab; a reload finds everything again', async () => {
  const backend = new MemoryRecords();
  const tabA = new RecordStore(backend, { storage: null }), tabB = new RecordStore(backend, { storage: null });
  const rec = sigRec();
  const [a, b] = await Promise.all([tabA.addSignal(rec), tabB.addSignal({ ...rec, second: 99 })]);
  assert.deepEqual([a, b].sort(), [false, true]);
  assert.equal((await tabA.signals()).length, 1);
  // something that must happen once (the sound of a signal): only the first caller
  assert.deepEqual(await Promise.all([tabA.claim(`sound:${rec.id}`), tabB.claim(`sound:${rec.id}`)]).then((x) => x.sort()), [false, true]);
  await tabA.putUptime({ key: 'ab:1', tab: 'ab', start: 1, end: 2, state: 'live' });
  // the page is opened again: a new store on the same database sees the same records
  const reloaded = new RecordStore(backend, { storage: null });
  assert.deepEqual(await reloaded.getSignal(rec.id), rec);
  assert.equal((await reloaded.uptime()).length, 1);
  // a record handed out is a copy: changing it changes nothing stored
  const got = await reloaded.getSignal(rec.id);
  got.direction = 'x';
  assert.equal((await reloaded.getSignal(rec.id)).direction, rec.direction);
  // without IndexedDB: memory (nothing survives a reload there, but nothing breaks)
  assert.ok((await openRecords(null)) instanceof MemoryRecords);
  assert.ok((await openRecords({ open() { throw new Error('denied'); } })) instanceof MemoryRecords);
});

test('store: asks for persistent storage; near the quota only old candle records are trimmed (counted), never a signal', async () => {
  let usage = 0.5;
  const storage = { persisted: async () => false, persist: async () => true, estimate: async () => ({ usage, quota: 1 }) };
  const store = new RecordStore(new MemoryRecords(), { storage });
  assert.equal(await store.persist(), true);
  for (let i = 0; i < 20; i++) await store.addSignal(sigRec(T0 + i * 300_000));
  for (let i = 0; i < 30; i++) await store.addCandle({ id: T0 + i * 300_000, i });
  assert.equal((await store.candles()).length, 30);
  assert.equal(store.warning, false);
  usage = TRIM_AT + 0.01; // past the line: the oldest tenth of the candle records goes
  assert.equal(await store.checkSpace(), 3);
  assert.deepEqual((await store.candles()).map((c) => c.i).slice(0, 2), [3, 4]);
  assert.equal((await store.signals()).length, 20, 'no signal record is ever trimmed');
  assert.equal(await store.meta('trimmedCandles'), 3);
  usage = WARN_AT + 0.01;
  await store.checkSpace();
  assert.equal(store.warning, true, 'the summary asks for an Export');
  assert.equal((await store.signals()).length, 20);
});

// ---------- the summary ----------
test('summary: totals, for / against / tie, win rate with its range, uptime and signals per hour (live hours only), the four groups', () => {
  const H = 3_600_000;
  const mk = (i, dir, close, extra = {}) => {
    const r = signalRecord(T0 + i * 300_000, { ...moment(), t: T0 + i * 300_000 - 60_000 }, info);
    r.direction = dir;
    r.strength = i < 3 ? 95 : 65;
    return finishSignal(r, { open: 100_000, close, source: i % 2 ? 'filledLater' : 'live', favorable: null, adverse: null, atClose: moment(299, close), ...extra });
  };
  const signals = [mk(0, 'Up', 100_300), mk(1, 'Up', 99_700), mk(2, 'Down', 100_000), mk(3, 'Down', 99_990), mk(4, 'Up', 99_000)];
  const pending = signalRecord(T0 + 50 * 300_000, { ...moment(), t: T0 + 50 * 300_000 - 60_000 }, info);
  const uptime = [
    { start: T0, end: T0 + 2 * H, state: 'live', key: 'a', tab: 'a' },
    { start: T0 + H, end: T0 + 3 * H, state: 'live', key: 'b', tab: 'b' }, // another tab at the same time: not counted twice
    { start: T0 + 3 * H, end: T0 + 4 * H, state: 'stale', key: 'c', tab: 'a' }, // not live: not uptime
  ];
  const { summary: s } = summarize({ signals: [...signals, pending], candles: [{ id: T0 }], uptime, lastReset: T0 - H, trimmed: 2 });
  assert.deepEqual([s.signals, s.pending, s.for, s.against, s.tie, s.won], [5, 1, 2, 2, 1, 3]);
  assert.equal(s.winRatePct, 60);
  const [lo, hi] = wilson(3, 5);
  assert.equal(s.winRateLowPct, Math.round(lo * 1000) / 10);
  assert.equal(s.winRateHighPct, Math.round(hi * 1000) / 10);
  assert.equal(s.uptimeHours, 3);
  assert.equal(s.signalsPerHour, 2); // 6 signals in 3 live hours
  assert.equal(Object.values(s.categories).reduce((a, b) => a + b, 0), 5);
  assert.equal(s.byDirection.Up.signals, 3);
  assert.equal(s.byDirection.Down.winRatePct, 100); // the tie is a Down win
  assert.deepEqual([s.byStrength['90–100'].signals, s.byStrength['90–100'].won, s.byStrength['60–69'].signals, s.byStrength['60–69'].won], [3, 2, 2, 1]);
  for (const gone of ['byTier', 'byForced', 'forcedByTrend']) assert.equal(s[gone], undefined, gone);
  // the simple rule of the same kind at the same moments (trend): the running candle was up ($100), so it says Up
  assert.equal(s.simpleRulePct, 20); // one of the five closed Up (the tie counts as Down)
  assert.deepEqual(Object.keys(s.byCandlePart), ['240–299 s']);
  assert.equal(s.lastReset, new Date(T0 - H).toISOString());
  assert.deepEqual([s.nonSignalCandles, s.trimmedCandles, s.tieRule], [1, 2, TIE_RULE]);
  assert.equal(s.longestLosingStreak, 1);
  assert.ok(s.mostFlipped.failures === 2);
  assert.match(TIE_RULE, /সমান/);
  assert.match(TIE_RULE, /Down/);
  // the merged uptime line: the best state of any tab, "closed" where no page was open
  const merged = mergeUptime([{ start: 0, end: 10, state: 'live' }, { start: 5, end: 20, state: 'offline' }, { start: 30, end: 40, state: 'paused' }]);
  assert.deepEqual(merged.list, [{ start: 0, end: 10, state: 'live' }, { start: 10, end: 20, state: 'offline' }, { start: 20, end: 30, state: 'closed' }, { start: 30, end: 40, state: 'paused' }]);
  assert.equal(merged.liveMs, 10);
  assert.equal(longestLosingStreak([{ id: 1, result: { won: false } }, { id: 2, result: { won: false } }, { id: 3, result: { won: true } }]), 2);
  assert.deepEqual(mostFlipped([]), { strategy: null, times: 0, failures: 0 });
  // nothing yet: a summary with nulls, not NaN
  const empty = summarize({}).summary;
  assert.equal(empty.winRatePct, null);
  assert.equal(empty.signalsPerHour, null);
  assert.doesNotMatch(JSON.stringify(empty), /NaN|Infinity/);
});

test('summary: full live hours and their signals, the lead before the next candle, SMC E/I and every strategy for or against the signal', () => {
  const H = 3_600_000;
  const hour = Date.UTC(2026, 11, 10, 15);
  const slot = (h, k) => h + k * M5;
  const rec = (id, dir, close, smc = {}) => {
    const m = { ...moment(), t: id - 30_000 };
    const r = signalRecord(id, m, info);
    r.direction = dir;
    r.leadSec = 30;
    Object.assign(r.atSignal.smc.internal, { trend: null }, smc.internal ?? {});
    Object.assign(r.atSignal.smc.external, smc.external ?? {});
    return finishSignal(r, { open: 100_000, close, source: 'live', favorable: null, adverse: null, atClose: null });
  };
  // hour 15: every candle decided (3 signals + 9 candle records); hour 16: 2 signals, all decided; hour 17: one candle not
  // decided; hour 18: every candle decided, no signal (right under rule 3: there is no minimum)
  const signals = [
    rec(slot(hour, 2), 'Up', 100_100, { internal: { trend: 'up' } }),
    rec(slot(hour, 7), 'Down', 99_900, { internal: { trend: 'up' } }),
    rec(slot(hour, 11), 'Down', 100_100, { internal: { trend: 'down' } }),
    rec(slot(hour + H, 0), 'Up', 99_900),
    rec(slot(hour + H, 5), 'Up', 100_100),
    rec(slot(hour + 2 * H, 3), 'Up', 100_100),
  ];
  signals[3].leadSec = 120;
  const cand = (id, decided = true) => ({ ...candleRecord({ openTime: id, ohlc: null, moments: {}, decided, coveragePct: 100, live: true, source: null }) });
  const candles = [];
  for (const [h, taken] of [[hour, [2, 7, 11]], [hour + H, [0, 5]], [hour + 2 * H, [3]], [hour + 3 * H, []]]) {
    for (let k = 0; k < 12; k++) if (!taken.includes(k)) candles.push(cand(slot(h, k), !(h === hour + 2 * H && k === 6)));
  }
  const hrs = hoursOf(signals, candles);
  assert.deepEqual(hrs, {
    fullHours: 3, maxPerHour: SIGNAL.maxPerHour, withoutSignal: 1, overMax: 0, mean: 1.67,
    perHour: { '2026-12-10T15:00Z': 3, '2026-12-10T16:00Z': 2, '2026-12-10T18:00Z': 0 },
  });
  // older rules' records are left out of the hours
  const old = { ...signals[0], id: slot(hour + 4 * H, 0), tech: { ...signals[0].tech, ruleVersion: 2 } };
  assert.equal(hoursOf([...signals, old], candles).fullHours, 3);
  assert.deepEqual(leadOf(signals), { n: 6, mean: 45, min: 30, max: 120 });
  assert.deepEqual(leadOf([]), { n: 0, mean: null, min: null, max: null });
  // SMC I trend: up agreed with the Up signal (won) and opposed the Down signal at 7 (won); down agreed with Down at 11 (lost)
  const { summary: s } = summarize({ signals, candles });
  assert.deepEqual(s.bySmc['I trend'], {
    agree: { signals: 2, won: 1, winRatePct: 50 }, oppose: { signals: 1, won: 1, winRatePct: 100 }, none: { signals: 3, won: 2, winRatePct: 66.7 },
  });
  assert.deepEqual(Object.keys(s.bySmc), Object.keys(SMC_READINGS));
  assert.deepEqual(Object.keys(s.byStrategy), STRATEGIES);
  for (const g of Object.values(s.byStrategy)) assert.equal(g.agree.signals + g.oppose.signals + g.none.signals, 6);
  // the M5 sections in these records lean Bullish (90): they agree with the Up signals
  assert.equal(s.byStrategy['section vwap'].agree.signals, 4);
  assert.deepEqual(byAgreement([], () => 1).agree, { signals: 0, won: 0, winRatePct: null });
  assert.deepEqual([s.hours.fullHours, s.hours.withoutSignal, s.leadSec.max], [3, 1, 120]);
});

test('summary and Export: the uptime from the last Reset on (a part written in the moment of the Reset is cut at it)', () => {
  const R = T0 + 600_000;
  const segs = [
    { start: T0, end: T0 + 100_000, state: 'live' },            // all before the Reset: out
    { start: R - 10_000, end: R + 50_000, state: 'live' },      // across it: from the Reset on
    { start: R + 60_000, end: R + 120_000, state: 'stale' },
  ];
  assert.deepEqual(sinceReset(segs, R), [{ start: R, end: R + 50_000, state: 'live' }, { start: R + 60_000, end: R + 120_000, state: 'stale' }]);
  assert.equal(sinceReset(segs, null), segs);
  const { summary: s } = summarize({ uptime: segs, lastReset: R });
  assert.equal(s.periodFrom, new Date(R).toISOString());
  assert.equal(s.uptimeHours, Math.round((50_000 / 3_600_000) * 100) / 100);
  const d = parseExport(exportText({ signals: [], candles: [], uptime: segs, lastReset: R, trimmed: 0, events: [] }, R + 200_000));
  assert.deepEqual(d.uptime.map((u) => [u.start, u.state]), [[new Date(R).toISOString(), 'live'], [new Date(R + 50_000).toISOString(), 'closed'], [new Date(R + 60_000).toISOString(), 'stale']]);
});

test('candle record and summary: the closest look of a candle without a signal, and the layers and families that blocked it most', () => {
  // the look nearest a signal: M5 flow against the Up trend, one card Balanced; the layers passed there and every component's direction
  const a = agree(1, { 'M5 flow': -1, 'M15 location': 0 });
  const near = { ...moment(204), rule: ruleAt(204, a) };
  const c = candleRecord({ openTime: T0, ohlc: null, moments: {}, closest: near, decided: true, coveragePct: 100, live: true, source: null });
  assert.deepEqual([c.closest.second, c.closest.trend, c.closest.layers, c.closest.failed, c.closest.familiesAgainst], [204, 'Up', LAYERS.length - 2, 'families,hold', 'M5 flow']);
  assert.deepEqual([c.closest.side, c.closest.up, c.closest.down, c.closest.balanced, c.closest.na, c.closest.total], ['Up', N - 2, 1, 1, 0, N]);
  assert.deepEqual([c.closest.pct, c.closest.code, c.closest.cautionCode], [a.pct, a.code, '0'.repeat(15)]);
  const fam = FAMILIES.indexOf('flow');
  assert.equal(c.closest.familyCode[FAMILIES.length + fam], 'D', 'M5 flow votes Down');
  assert.equal(c.closest.familyCode[FAMILIES.indexOf('location')], 'B', 'M15 location even');
  const empty = candleRecord({ openTime: T0, ohlc: null, moments: {}, decided: false, coveragePct: 0, live: true, source: null });
  assert.deepEqual([empty.closest.second, empty.closest.layers, empty.closest.failed], [null, null, null]);
  // over the candles: how near they came, which layers failed and which families were against most often
  const cand = (layers, failed, against = '') => ({ id: T0, tech: { ruleVersion: SIGNAL.ruleVersion }, closest: { layers, failed, familiesAgainst: against } });
  const { closest, blockers, familyBlockers } = closestOf([
    cand(6, 'families,hold', 'M5 flow,M15 wick'), cand(7, 'hold'), cand(2, 'trend,timing,families,recent,stretch,hold', 'M5 flow'),
    { ...cand(8, ''), tech: { ruleVersion: 3 } },
  ]);
  assert.deepEqual(closest, { candles: 3, min: 2, median: 6, max: 7, all7: 1 });
  assert.deepEqual(blockers.slice(0, 2), [{ layer: 'hold', times: 3, sharePct: 100 }, { layer: 'families', times: 2, sharePct: 66.7 }]);
  assert.deepEqual(blockers.map((b) => b.layer).sort(), ['families', 'hold', 'recent', 'stretch', 'timing', 'trend']);
  assert.deepEqual(familyBlockers, [{ family: 'M5 flow', times: 2, sharePct: 66.7 }, { family: 'M15 wick', times: 1, sharePct: 33.3 }]);
});

test('instructions: the user\'s master instructions (version 6), their own rules word for word, the file facts filled', () => {
  const text = exportText(sampleData(), T0 + 3_600_000);
  for (const must of [
    '# AI-এর জন্য মাস্টার নির্দেশনা (সংস্করণ ৬)',
    '> **সবার আগে পড়ুন (ব্যবহারকারীর কঠোর নির্দেশ)**',
    '## ২. ব্যবহারকারীর স্থায়ী নিয়ম (অলঙ্ঘনীয়: AI এই অংশ বদলাতে, মুছতে বা নরম করতে পারবে না)',
    '- PiP-এর বর্তমান Size, গোলাকার Corners আর Layout কোনোভাবেই বদলাবে না।',
    '- কোনো ন্যূনতম নেই। কোনো ঘণ্টায় একটিও সিগনাল না এলে সেটাই ঠিক (ব্যবহারকারীর সিদ্ধান্ত, নির্দেশনা সংস্করণ ৫)।',
    '- সর্বোচ্চ: ৭টি পর্যন্ত চলবে, এর বেশি নয়।',
    '**২.৯ সিগনালের নিয়ম: Trend Following, স্তরে স্তরে (ব্যবহারকারীর সিদ্ধান্ত)**',
    '- সাউন্ড বাজবে শুধু তখন, যখন অংশ ১-এর ৮টি স্তরের সবকটি একসাথে পূরণ হয়। কোনো স্তর নিজে থেকে বাদ দেবেন না বা নরম করবেন না।',
    '- কৌশল Trend Following: সিগনালের দিক সবসময় M15 ও M5-এর E/I ট্রেন্ডের দিক। ব্যবহারকারীর সিদ্ধান্ত ছাড়া দিক উল্টানো (mean reversion) যাবে না।',
    '- ব্যবহারকারীর ট্রেড নেওয়ার সময় রাখতে হবে: এখনকার মতো কমপক্ষে ৩০ সেকেন্ড আগে।',
    '## ১২. মানের তালিকা',
  ]) assert.ok(text.includes(must), must);
  // 2.7 stays, with the one exception of the user's own decision
  assert.match(text, /প্রমাণ ছাড়া কোনো কৌশল বদলাবেন না।/);
  assert.match(text, /পরের চক্রগুলোতে ২\.৭ আগের মতোই চলবে।/);
  // the hourly minimum is gone everywhere
  for (const gone of ['কমপক্ষে ৩টি সিগনাল', '৩টির কম', 'minPerHour', 'quota', 'forced', 'tier']) assert.ok(!INSTRUCTIONS.includes(gone), gone);
  const facts = text.slice(text.indexOf('### এই ফাইলের তথ্য'), text.indexOf('## ২.'));
  assert.doesNotMatch(facts, /\[\.\.\]/);
  assert.match(facts, new RegExp(`ফাইলের গঠনের সংস্করণ: ${FILE_SCHEMA_VERSION}`));
  // the value list names the new values
  for (const k of ['tech.sound.played', 'tech.sound.where', 'rule.conditions.lead.ok', 'summary.hours', 'summary.leadSec', 'summary.bySmc', 'summary.byStrategy', 'tech.notLiveSec', 'strength', 'hour.count', 'atSignal.agree.code', 'atSignal.agree.eiCode', 'atSignal.agree.familyCode', 'atSignal.agree.recentNet', 'closest.code', 'closest.second', 'closest.layers', 'closest.failed', 'closest.familiesAgainst', 'rule.conditions.hold.value', 'rule.conditions.stretch.margin', 'summary.byStrength', 'summary.closest', 'summary.blockers', 'summary.familyBlockers', 'file.components', 'file.families', 'file.ei']) assert.ok(valueList().includes(`| ${k} |`), k);
});

// ---------- Export ----------
function sampleData() {
  const signals = [finishSignal(sigRec(T0), { open: 100_000, close: 100_200, source: 'live', favorable: 210, adverse: 15, atClose: null }), sigRec(T0 + 300_000)];
  const candles = [candleRecord({ openTime: T0 + 600_000, ohlc: { open: 1, high: 2, low: 0.5, close: 1.5 }, sigma: 0.0005, moments: {}, coveragePct: 100, live: true, source: 'live' })];
  const uptime = [{ key: 'a:1', tab: 'a', start: T0 - 60_000, end: T0 + 900_000, state: 'live' }, { key: 'a:2', tab: 'a', start: T0 + 960_000, end: T0 + 990_000, state: 'paused' }];
  return { signals, candles, uptime, lastReset: T0 - 86_400_000, trimmed: 0 };
}

test('Export: the instructions first (verbatim, file facts filled, the value list written in), then summary, uptime, signals, candles as JSON', () => {
  const now = T0 + 3_600_000;
  const text = exportText(sampleData(), now);
  assert.ok(text.startsWith(INSTRUCTIONS_START), 'the instructions at the very start');
  assert.ok(text.includes(INSTRUCTIONS_END));
  // every line of the instructions without a blank to fill is there word for word
  for (const line of INSTRUCTIONS.split('\n')) {
    if (line.includes('[..]') || line === VALUE_LIST_LINE) continue;
    assert.ok(text.includes(line), `missing: ${line}`);
  }
  // every "[..]" of the file facts is filled; the only ones left are step 8's template, which the AI fills in its PR
  const head = text.slice(0, text.indexOf('## ২.'));
  assert.doesNotMatch(head, /\[\.\.\]/);
  const step8 = INSTRUCTIONS.split('\n').find((l) => l.includes('এই আপডেটগুলো করা হয়েছে'));
  assert.ok(text.includes(step8));
  assert.equal((text.match(/\[\.\.\]/g) ?? []).length, (step8.match(/\[\.\.\]/g) ?? []).length);
  assert.equal(FILE_FACTS.length, (INSTRUCTIONS.slice(0, INSTRUCTIONS.indexOf('## ২.')).match(/\[\.\.\]/g) ?? []).length);
  assert.ok(!text.includes(VALUE_LIST_LINE), 'the value list is written in');
  assert.match(head, new RegExp(`অ্যাপের সংস্করণ: ${APP_VERSION}`));
  assert.match(head, /শেষ Reset: 2026-12-09T14:35:00\.000Z/);
  // the parts in order
  const order = ['# BTC M5 রেকর্ড: Export', '## ২. সারাংশ', '## ৩. অ্যাপ চালু থাকার তালিকা', '## ৪. সিগনালের রেকর্ড', '## ৫. সিগনাল না আসা ক্যান্ডেলের রেকর্ড'].map((h) => text.indexOf(h));
  assert.ok(order.every((i, k) => i > 0 && (!k || i > order[k - 1])), String(order));
  assert.ok(text.indexOf(INSTRUCTIONS_END) < order[0]);
  assert.equal(exportName(Date.UTC(2026, 11, 10, 9, 5)).replace(/\d{8}-\d{4}/, 'X'), 'btc-m5-records-X.md');
});

test('Export: a standard JSON parser reads the data; numbers as numbers, ISO times, null kept; every key is in the value list', () => {
  const text = exportText(sampleData(), T0 + 3_600_000);
  // each block on its own with JSON.parse, as any tool would
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => JSON.parse(m[1]));
  assert.equal(blocks.length, 4);
  const d = parseExport(text);
  assert.deepEqual(Object.keys(d), ['file', 'summary', 'uptime', 'signals', 'candles']);
  assert.equal(d.signals.length, 2);
  assert.equal(typeof d.signals[0].price, 'number');
  assert.equal(typeof d.signals[0].result.usd, 'number');
  assert.match(d.signals[0].signalAtUtc, ISO);
  assert.match(d.file.exportedAt, ISO);
  assert.equal(d.signals[1].result.close, null, 'a missing value is null, never left out');
  assert.ok('close' in d.signals[1].result);
  assert.deepEqual(d.uptime.map((u) => u.state), ['live', 'closed', 'paused']);
  assert.ok(d.uptime.every((u) => typeof u.seconds === 'number' && ISO.test(u.start) && ISO.test(u.end)));
  assert.equal(d.file.schemaVersion, FILE_SCHEMA_VERSION);
  // the value list (in the file) names every key that appears in it
  const listed = new Set([...valueList().matchAll(/^\| ([^|]+?) \|/gm)].map((m) => m[1].replace(/\\\|/g, '|')));
  const have = new Set([
    ...leafKeys({ file: d.file }), ...Object.keys(d.summary).map((k) => `summary.${k}`),
    ...d.uptime.flatMap((u) => Object.keys(u)), ...d.signals.flatMap((s) => leafKeys(s)), ...d.candles.flatMap((c) => leafKeys(c)),
  ]);
  for (const k of have) assert.ok(listed.has(k), `not in the value list: ${k}`);
  for (const k of [...keys(FILE_FIELDS), ...keys(UPTIME_FIELDS)]) assert.ok(have.has(k), `in the value list but not in the file: ${k}`);
  assert.ok(text.includes(valueList()));
  assert.doesNotMatch(text, /undefined|NaN|Infinity/);
});

test('fillInstructions: facts in order, "নেই" for a missing one', () => {
  const values = Object.fromEntries(FILE_FACTS.map((k, i) => [k, `v${i}`]));
  delete values.lastReset;
  const out = fillInstructions(values, 'LIST');
  const facts = out.slice(0, out.indexOf('## ২.'));
  const seen = [...facts.matchAll(/: v(\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(seen, FILE_FACTS.map((k, i) => i).filter((i) => FILE_FACTS[i] !== 'lastReset'));
  assert.match(facts, /শেষ Reset: নেই/);
  assert.ok(out.includes('LIST') && !out.includes(VALUE_LIST_LINE));
});

// ---------- Reset ----------
test('Reset: the records go (signals, summary numbers, candles, uptime); the instructions stay; the new file starts with the reset time', async () => {
  const store = new RecordStore(new MemoryRecords(), { storage: null });
  const data = sampleData();
  for (const s of data.signals) await store.addSignal(s);
  for (const c of data.candles) await store.addCandle(c);
  for (const u of data.uptime) await store.putUptime(u);
  await store.claim('sound:1');
  const at = T0 + 7_200_000;
  await store.reset(at);
  const after = { signals: await store.signals(), candles: await store.candles(), uptime: await store.uptime(), lastReset: await store.meta('lastReset'), trimmed: (await store.meta('trimmedCandles')) ?? 0 };
  assert.deepEqual([after.signals.length, after.candles.length, after.uptime.length], [0, 0, 0]);
  assert.equal(await store.meta('claim:sound:1'), null);
  assert.equal(after.lastReset, at);
  const text = exportText(after, at + 60_000);
  assert.ok(text.startsWith(INSTRUCTIONS_START) && text.includes(INSTRUCTIONS_END), 'the full instructions');
  const d = parseExport(text);
  assert.deepEqual([d.signals.length, d.candles.length, d.uptime.length, d.summary.signals], [0, 0, 0, 0]);
  assert.equal(d.file.lastReset, new Date(at).toISOString());
  assert.match(text.slice(0, text.indexOf('## ২.')), new RegExp(`শেষ Reset: ${new Date(at).toISOString().replace(/\./g, '\\.')}`));
  assert.match(localIso(at), ISO);
});
