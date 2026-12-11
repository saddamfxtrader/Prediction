import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The phone's floating window (video Picture-in-Picture): data model, the three timeframes,
 * the small candle charts, the M5 signal in the header, the sound (two tones only), the layout
 * and the drawing. The drawing runs on a fake 2D context that
 * records every call, so the tests can check that each text stays inside the area the rounded
 * corners cannot reach, that no two texts overlap, and that nothing prints undefined / NaN.
 * (How it looks still needs a real phone; a headless-browser render was checked by eye.)
 */

// ---------- fake DOM (only what VideoPip touches) ----------
const BAD = /undefined|NaN|Infinity|null|\[object/;

/** A 2D context that records calls. Text width = 0.6 × font size per character. */
function recorder() {
  const calls = [];
  const texts = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, baseline: this.textBaseline, alpha: this.globalAlpha, color: this.fillStyle });
      calls.push(['fillText', x, y]);
    },
  };
  for (const name of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'closePath', 'fill', 'stroke', 'save', 'restore', 'clip', 'setTransform']) {
    ctx[name] = (...args) => { calls.push([name, ...args]); };
  }
  // a rectangle added to the path, with the colour it will be filled in (the charts' candles)
  ctx.rect = (...args) => { calls.push(['rect', ...args, ctx.fillStyle, ctx.globalAlpha]); };
  return ctx;
}

class FakeCanvas {
  constructor() { this.width = 300; this.height = 150; this.ctx = recorder(); }
  getContext() { return this.ctx; }
  captureStream() { return {}; }
}
class FakeVideo {
  constructor() { this.style = {}; this.paused = true; this.readyState = 1; this.events = {}; }
  setAttribute() {}
  addEventListener(type, fn) { (this.events[type] ??= []).push(fn); }
  play() { this.paused = false; return Promise.resolve(); }
  requestPictureInPicture() { return Promise.resolve({ ...FakeVideo.window, addEventListener() {} }); }
}
FakeVideo.window = { width: 400, height: 225 }; // the floating window the phone opens (CSS px)
globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeVideo()),
  body: { append() {} },
  pictureInPictureEnabled: true,
};

const { pipModel, frameOf, chartOf, signalOf, CHART_MAX, FlagHold, ageText, dollars, flagOf, agreeOf, zoneOf, VEL_STRONG, LATE, CLOSE_MARGIN, closeMargin, smcOf, srOf, srPosition } = await import('../src/ui/pipModel.js');
const { drawPip, pipLayout, cornerPad, CORNER_CSS, LEVEL_COLORS, COLORS, SR_TOP, SR_CLEAR, SCORE_SIZE, TRI, TRI_LINE, CHART, SIGNAL_REF, meterTriangle } = await import('../src/ui/pipDraw.js');
const { lowestIn } = await import('../src/ui/triangles.js');
const { Chime, SOUNDS } = await import('../src/ui/chime.js');
const { VideoPip, pictureSize, windowCssWidth, FLASH_MS } = await import('../src/ui/videoPip.js');
const { Dashboard } = await import('../src/ui/dashboard.js');
const { masterBias } = await import('../src/engine/masterBias.js');
const { CandleSession } = await import('../src/session/candleSession.js');
const { TIMEFRAMES, TIMEFRAME_ORDER } = await import('../src/config.js');

// ---------- a real M15 candle (900 s), replayed (as in masterMeter.test.js) ----------
const ctx0 = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
function replayed(prices, bv, probability = { ok: true, up: 0.68, down: 0.32, bull: 0.58, bear: 0.27, neutral: 0.15, n: 300, margin: 0.05 }) {
  const s = new CandleSession(0, 100_000, ctx0);
  let o = 100_000;
  prices.forEach((c, i) => {
    s.addBar({ t: i * 1000, o, h: Math.max(o, c) + 2, l: Math.min(o, c) - 2, c, v: 0.1, bv, n: 2 });
    o = c;
  });
  const snap = s.snapshot();
  snap.probability = probability;
  return snap;
}
const up = replayed(Array.from({ length: 900 }, (_, i) => 100_000 + Math.round(30 * Math.sin(i / 20)) + i), 0.06);
// a falling candle with a Close Estimate that agrees with it (no CONFLICT)
const down = replayed(Array.from({ length: 900 }, (_, i) => 100_000 - Math.round(30 * Math.sin(i / 20)) - i), 0.04,
  { ok: true, up: 0.32, down: 0.68, bull: 0.27, bear: 0.58, neutral: 0.15, n: 300, margin: 0.05 });

/** What Dashboard.pipInfo() gives for a snapshot (the nearest levels: a Strong support, a Weak resistance). */
const SR = { support: { score: 72, key: 'strong', price: 99_950, label: 'M15 VWAP' }, resistance: { score: 41, key: 'weak', price: 100_200, label: 'Swing High M15' } };
/** Finished candles before the replayed one, for the small charts: n candles of the timeframe, alternating. */
const pastCandles = (n, ms = 900_000) => Array.from({ length: n }, (_, i) => {
  const o = 99_800 + 10 * i, c = o + (i % 3 === 0 ? -25 : 30);
  return { t: -(n - i) * ms, o, h: Math.max(o, c) + 12, l: Math.min(o, c) - 9, c };
});
const infoOf = (snap, id = 'M15', extra = {}) => ({
  id, label: id, model: masterBias(snap, null, 'M15'),
  snap: { open: snap.open, current: snap.current, changePct: snap.percent.change, regime: snap.volatility?.regime ?? null },
  progress: 0.25, // a quarter of the candle (the replay itself runs a whole candle)
  // the structure of the finished candles (from the context; a replay has none): E up, I turned down
  smc: { external: { trend: 1, bos: 1, choch: 1, high: null, low: null }, internal: { trend: -1, bos: 1, choch: -1, high: null, low: null } },
  sr: SR,
  chart: { candles: pastCandles(CHART_MAX), live: { t: snap.openTime, o: snap.open, h: snap.high, l: snap.low, c: snap.current } },
  live: true, state: 'Live', stateTone: 'bull', ...extra,
});
const emptyInfo = (id) => ({ id, label: id, model: masterBias(null, null, id), snap: null, progress: null, smc: null, sr: null, chart: null, live: false, state: 'Connecting', stateTone: 'bear' });
/** SignalFeed.shown(): an Up signal for the 14:35 candle (running now) that sounded `ageSec` ago. */
const shownOf = (extra = {}) => ({ id: 0, direction: 'Up', candle: '14:35', second: 240, ageSec: 12, startsInSec: null, ahead: false, running: true, outcome: null, won: null, ...extra });
/** SignalFeed.waiting(): no signal yet; the rule leans to one side for the 14:40 candle, `pct` of the way to a signal. */
const waitingOf = (extra = {}) => ({ waiting: true, target: 0, candle: '14:40', lean: 'Up', pct: 62, capped: false, skipped: false, inWindow: false, prob: 0.55, ...extra });
const strings = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);

// ---------- model ----------
test('short texts: dollar change, agreement', () => {
  assert.equal(dollars(1234.4), '+$1,234');
  assert.equal(dollars(-56.6), '-$57');
  assert.equal(dollars(0.3), '$0');
  assert.equal(dollars(NaN), 'N/A');
  // the weight only: the ten squares under the meter already show the count
  assert.equal(agreeOf({ ready: true, lean: { bull: 72, even: 10, bear: 18 }, agree: { n: 7, total: 9, weight: 72 } }), '72% agree');
  // Balanced: the whole split, so a fight and a quiet market look different
  assert.equal(agreeOf({ ready: true, lean: { bull: 40, even: 25, bear: 35 }, agree: null }), '▲40% =25% ▼35%');
  assert.equal(agreeOf({ ready: true, lean: { bull: 29, even: 71, bear: 0 }, agree: null }), '▲29% =71% ▼0%');
  assert.equal(agreeOf(masterBias(null)), '');
  assert.equal(zoneOf(15, 15), 'bull');
  assert.equal(zoneOf(12, 15), 'warn');
  assert.equal(zoneOf(-18, 18), 'bear');
  assert.equal(zoneOf(null, 15), 'na');
});

test('caution flag follows the Master Meter caution order', () => {
  const base = { ready: true, turning: false, early: false };
  assert.equal(flagOf({ ready: false }).text, 'WAIT');
  assert.equal(flagOf({ ...base, turning: true, early: true }, 'Expanding').text, 'TURN?');
  assert.equal(flagOf({ ...base, early: true }, 'Expanding').text, 'VOL↑');
  assert.equal(flagOf({ ...base, early: true }, 'Normal').text, 'EARLY');
  assert.equal(flagOf({ ...base, early: true }, 'Normal').soft, true); // drawn as an outline: it lasts long
  assert.equal(flagOf({ ...base, turning: true }).soft, undefined);
  assert.equal(flagOf(base, 'Normal'), null);
});

test('one timeframe: what its Master Meter says, from a replayed candle', () => {
  const f = frameOf(infoOf(up));
  assert.equal(f.bias, 'BULLISH');
  assert.equal(f.tone, 'bull');
  assert.equal(f.score, `+${Math.round(up.consensus.net)}`);
  assert.ok(Math.abs(f.net - up.consensus.net) < 1e-9);
  assert.match(f.agree, /^\d+% agree$/);
  assert.equal(f.scoreTone, zoneOf(up.consensus.net, TIMEFRAMES.M15.meter.sideEnter));
  // Binance Up/Down: UP = the close above the open; the two add up to 100%
  assert.equal(f.down, 'DN 32%');
  assert.equal(f.up, 'UP 68%');
  assert.deepEqual(f.close, { down: 0.32, up: 0.68 });
  assert.equal(f.closeLead, 'up');
  assert.equal(f.dots.length, 10);
  // the squares in two groups: VWAP, Structure, Price | the seven others
  assert.equal(f.dotSplit, 3);
  const lean = { bull: 'bull', bear: 'bear', even: 'warn' };
  const byId = Object.fromEntries(infoOf(up).model.rows.map((r) => [r.id, lean[r.lean] ?? 'na']));
  assert.deepEqual(f.dots.slice(0, 3), ['vwap', 'structure', 'price'].map((id) => byId[id]));
  // the normal move still to come: "±$310"
  assert.equal(f.risk, `±$${Math.round(infoOf(up).model.closeRange).toLocaleString('en-US')}`);
  // nothing under the arc ends: the Bear/Bull % and W are part of the triangle's position
  const m = infoOf(up).model;
  assert.equal('ends' in f, false);
  // the small triangle is the same as in the big meter: the fast sections alone
  assert.equal(m.pointer.net, m.fast.net);
  assert.deepEqual(f.pointer, { net: m.pointer.net, tone: { Bullish: 'bull', Bearish: 'bear', Balanced: 'warn' }[m.pointer.side] });
  assert.equal('fast' in f, false);
  assert.equal(f.change, `+$${Math.round(up.current - up.open)}`);
  assert.equal('changePct' in f, false); // the dollars already say it: no % beside them
  assert.equal('timer' in f, false); // no countdown: the progress bar shows how far the candle is
  // latest CHoCH / BOS of the external (E) and internal (I) structure: +1 up, -1 down, 0 none
  assert.deepEqual(f.smc.map((r) => r.key), ['E', 'I']);
  assert.deepEqual(f.smc[0], { key: 'E', choch: 1, bos: 1, bosOld: false });
  assert.deepEqual(f.smc[1], { key: 'I', choch: -1, bos: 1, bosOld: true }); // the BOS up came before the CHoCH down
  // nearest support / resistance of the Levels list: score and strength category
  assert.deepEqual(f.sr, { support: { score: 72, key: 'strong' }, resistance: { score: 41, key: 'weak' } });
  assert.ok(f.flag === null || ['TURN?', 'VOL↑', 'EARLY'].includes(f.flag.text));
  for (const t of strings(f)) assert.doesNotMatch(t, BAD, t);

  const d = frameOf(infoOf(down));
  assert.equal(d.bias, 'BEARISH');
  assert.match(d.change, /^-\$/);
  assert.equal(d.closeLead, 'down'); // its own Close Estimate agrees: no caution
  assert.equal(d.flag, null);
  // the rising candle's estimate under the falling candle: the meter and the estimate disagree
  const c = frameOf(infoOf({ ...down, probability: up.probability }));
  assert.equal(c.bias, 'BEARISH');
  assert.equal(c.flag.text, 'CONFLICT');
  assert.equal(c.flag.tone, 'warn');
});

test('score colour follows the zone of the needle: a side kept by hysteresis looks weak', () => {
  const info = infoOf(up);
  info.model = { ...info.model, side: 'Bullish', net: 12 }; // kept Bullish (exit at 10), needle in yellow
  const f = frameOf(info);
  assert.equal(f.bias, 'BULLISH');
  assert.equal(f.tone, 'bull');
  assert.equal(f.scoreTone, 'warn');
  info.model = { ...info.model, net: 40 };
  assert.equal(frameOf(info).scoreTone, 'bull');
});

test('Close Estimate: the larger side leads, none on a tie or without data', () => {
  const info = infoOf(up);
  const at = (bull, bear, neutral) => frameOf({ ...info, model: { ...info.model, bull: { ...info.model.bull, close: bull }, bear: { ...info.model.bear, close: bear }, neutral } });
  // Up and Down add to 1 (Binance Up/Down: a tie at the open counts half each)
  assert.equal(at(0.45, 0.55, 0).closeLead, 'down');
  assert.equal(at(0.5, 0.5, 0).closeLead, null);
  assert.equal(at(0.501, 0.499, 0).closeLead, null); // both print 50%
  // the two printed shares add to 100: 50.5 / 49.5 prints 51 / 49, never 51 / 50
  const half = at(0.505, 0.495, 0);
  assert.deepEqual([half.down, half.up, half.closeLead], ['DN 49%', 'UP 51%', 'up']);
  assert.equal(frameOf(emptyInfo('M15')).closeLead, null);
});

test('no data: every text is N/A, never undefined or NaN', () => {
  for (const id of TIMEFRAME_ORDER) {
    const f = frameOf(emptyInfo(id));
    assert.equal(f.bias, 'WAIT'); // the bias says it, so there is no separate WAIT flag
    assert.equal(f.score, 'N/A');
    assert.equal(f.net, null);
    assert.equal(f.flag, null);
    assert.equal(f.tone, 'na');
    assert.equal(f.threshold, TIMEFRAMES[id].meter.sideEnter);
    for (const t of strings(f)) assert.doesNotMatch(t, BAD, t);
  }
  const m = pipModel(TIMEFRAME_ORDER.map(emptyInfo));
  assert.equal(m.price, 'N/A');
  assert.equal(m.state, 'Connecting');
  assert.equal(m.live, false);
  for (const t of strings({ ...m, frames: null })) assert.doesNotMatch(t, BAD, t);
  const none = pipModel([]);
  assert.deepEqual(none.frames.map((f) => f.label), TIMEFRAME_ORDER); // always the three cells
  assert.deepEqual(TIMEFRAME_ORDER, ['M15', 'M5', 'M1']);
  assert.deepEqual(none.charts.map((x) => [x.label, x.candles.length]), [['M15', 0], ['M5', 0], ['M1', 0]]); // three empty charts
  assert.equal(none.signal.text, 'M5 --%');
  assert.equal(none.state, 'Connecting');
});

test('whole model: three frames M15, M5, M1, their charts, the M5 signal, live price, worst connection state', () => {
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  const m = pipModel(infos, shownOf());
  assert.equal(m.frames.length, 3);
  assert.deepEqual(m.frames.map((f) => f.label), ['M15', 'M5', 'M1']);
  assert.deepEqual(m.charts.map((x) => x.label), ['M15', 'M5', 'M1']); // left to right
  assert.equal(m.signal.text, '▲ UP 14:35');
  // all three Bullish: no ALL 3 / MIXED banner any more (a weak signal); the M5 signal has its place
  assert.equal('align' in m, false);
  assert.equal(m.live, true);
  assert.match(m.price, /^\$\d{1,3}(,\d{3})*$/);
  infos[2] = { ...infos[2], live: false, state: 'Stale', stateTone: 'warn' };
  const stale = pipModel(infos);
  assert.equal(stale.state, 'Stale');
  assert.equal(stale.live, false);
  assert.equal(stale.charts[2].live, false); // the M1 chart is dimmed like its cell
  assert.equal(stale.signal.text, 'M5 --%'); // no signal and no look yet
  assert.equal(pipModel(infos, waitingOf()).signal.text, 'M5 ▲62%'); // no signal: how near the next one is
});

test('chart data: finished candles kept with the context, then the running one; at most CHART_MAX; empty without data', () => {
  const info = infoOf(up, 'M5');
  const ch = chartOf(info);
  assert.equal(ch.label, 'M5');
  assert.equal(ch.candles.length, CHART_MAX);
  const last = ch.candles.at(-1);
  // the running candle last: its open, high, low and the price now, so it moves with the price
  assert.deepEqual(last, { t: up.openTime, o: up.open, h: up.high, l: up.low, c: up.current });
  assert.equal(ch.price, up.current);
  assert.equal(ch.running, true);
  assert.ok(ch.candles.every((b, i) => !i || b.t > ch.candles[i - 1].t), 'oldest first');
  // a context candle at the running one's open is not drawn twice; bad bars are left out
  const dup = chartOf({ ...info, chart: { candles: [...pastCandles(3), { t: up.openTime, o: 1, h: 2, l: 0, c: 1 }, { t: -1, o: NaN, h: 1, l: 1, c: 1 }], live: info.chart.live } });
  assert.equal(dup.candles.length, 4);
  // a live candle whose high / low lag the price is widened to hold its open and close
  const w = chartOf({ ...info, chart: { candles: [], live: { t: 0, o: 100, h: 100, l: 100, c: 104 } } });
  assert.deepEqual(w.candles[0], { t: 0, o: 100, h: 104, l: 100, c: 104 });
  for (const x of [chartOf(emptyInfo('M1')), chartOf(null)]) {
    assert.deepEqual(x.candles, []);
    assert.equal(x.price, null);
    assert.equal(x.running, false);
  }
});

test('signal in the floating window: how near the next one is, its direction and candle, until it opens, since it sounded, its result', () => {
  // no signal: a short number instead of "waiting": the lean and the share of the way to a signal, and its candle
  assert.deepEqual(signalOf(null), { tone: 'na', running: false, ageSec: null, lean: null, progress: null, text: 'M5 --%', sub: '', short: 'M5 --%', tiny: '--%' });
  const w = signalOf(waitingOf());
  assert.deepEqual([w.tone, w.text, w.sub, w.short, w.tiny, w.lean, w.progress, w.running], ['na', 'M5 ▲62%', '→14:40', 'M5 ▲62%', '▲62%', 'Up', 0.62, false]);
  assert.equal(signalOf(waitingOf({ lean: 'Down', pct: 7 })).text, 'M5 ▼7%');
  assert.equal(signalOf(waitingOf({ pct: 140 })).tiny, '▲99%', 'never 100% before it sounds');
  assert.deepEqual([signalOf(waitingOf({ skipped: true })).text, signalOf(waitingOf({ skipped: true })).sub], ['M5 SKIP', '→14:40']);
  assert.deepEqual([signalOf(waitingOf({ capped: true })).text, signalOf(waitingOf({ capped: true })).sub], ['M5 MAX', '5/h']);
  assert.equal(signalOf(waitingOf({ pct: null })).text, 'M5 --%');
  for (const t of strings(signalOf(waitingOf()))) assert.doesNotMatch(t, BAD, t);
  // a signal before its candle opens: the seconds until it does
  const ahead = signalOf(shownOf({ candle: '14:40', ahead: true, running: false, startsInSec: 25, ageSec: 5 }));
  assert.deepEqual([ahead.tone, ahead.text, ahead.sub, ahead.running], ['bull', '▲ UP 14:40', 'in 0:25', false]);
  const upSig = signalOf(shownOf());
  assert.deepEqual([upSig.tone, upSig.text, upSig.sub, upSig.running], ['bull', '▲ UP 14:35', '0:12 ago', true]);
  const dn = signalOf(shownOf({ direction: 'Down', candle: '09:05', ageSec: 75 }));
  assert.deepEqual([dn.tone, dn.text, dn.sub], ['bear', '▼ DOWN 09:05', '1:15 ago']);
  // after the close: the result instead of the age
  assert.equal(signalOf(shownOf({ running: false, outcome: 'for', won: true, ageSec: 300 })).sub, '✓ FOR');
  assert.equal(signalOf(shownOf({ running: false, outcome: 'against', won: false })).sub, '✗ AGAINST');
  // a tie counts as Down: a Down signal wins it, an Up signal loses it
  assert.equal(signalOf(shownOf({ running: false, outcome: 'tie', won: false })).sub, '= TIE ✗');
  assert.equal(signalOf(shownOf({ direction: 'Down', running: false, outcome: 'tie', won: true })).sub, '= TIE ✓');
  for (const t of strings(signalOf(shownOf()))) assert.doesNotMatch(t, BAD, t);
  // one text for a narrow header: direction and candle, then ✓ / ✗ once the result is in
  assert.deepEqual([upSig.short, upSig.tiny], ['▲ UP 14:35', '▲ UP']);
  assert.deepEqual([dn.short, dn.tiny], ['▼ DOWN 09:05', '▼ DOWN']);
  const won = signalOf(shownOf({ running: false, outcome: 'for', won: true })), lost = signalOf(shownOf({ direction: 'Down', running: false, outcome: 'against', won: false }));
  assert.deepEqual([won.short, won.tiny], ['▲ UP ✓', '▲ ✓']);
  assert.deepEqual([lost.short, lost.tiny], ['▼ DOWN ✗', '▼ ✗']);
  const tie = signalOf(shownOf({ direction: 'Down', running: false, outcome: 'tie', won: true }));
  assert.deepEqual([tie.short, tie.tiny], ['▼ DOWN ✓', '▼ ✓']);
  // closed, result not in yet: still the candle
  assert.equal(signalOf(shownOf({ running: false, ageSec: 310 })).short, '▲ UP 14:35');
  // the seconds since it sounded
  assert.equal(ageText(0), '0:00');
  assert.equal(ageText(45.9), '0:45');
  assert.equal(ageText(599), '9:59');
  assert.equal(ageText(3900), '1h05m');
  assert.equal(ageText(null), '');
});

test('caution hold: TURN? and VOL↑ stay 10 s after they clear, a higher one stays in front', () => {
  const h = new FlagHold({ holdMs: 10_000 });
  const fr = (text, ready = true) => [{ id: 'M15', ready, flag: text ? { text, tone: text === 'WAIT' ? 'na' : 'warn' } : null }];
  const shown = (text, t, ready) => h.apply(fr(text, ready), t)[0].flag?.text ?? null;
  assert.equal(shown('TURN?', 0), 'TURN?');
  assert.equal(shown(null, 1000), 'TURN?');   // blinked off for a second: still shown
  assert.equal(shown('TURN?', 2000), 'TURN?');
  assert.equal(shown(null, 11_000), 'TURN?'); // 9 s after the last TURN?
  assert.equal(shown(null, 12_000), null);    // 10 s: gone
  assert.equal(shown('VOL↑', 13_000), 'VOL↑');
  assert.equal(shown('TURN?', 14_000), 'TURN?');
  assert.equal(shown('VOL↑', 15_000), 'TURN?'); // higher one held in front
  assert.equal(shown('EARLY', 20_000), 'TURN?');
  assert.equal(shown('EARLY', 24_000), 'EARLY');
  assert.equal(shown(null, 25_000), null);    // EARLY ends on the clock: not held
  assert.equal(shown('TURN?', 26_000), 'TURN?');
  assert.equal(shown(null, 27_000, false), null); // a new candle without a score: nothing held
  assert.equal(shown(null, 28_000), null);
});

// ---------- sound ----------
function fakeAudio() {
  const made = [];
  class Param {
    constructor() { this.events = []; }
    setValueAtTime(v, t) { this.events.push(['set', v, t]); }
    exponentialRampToValueAtTime(v, t) { this.events.push(['ramp', v, t]); }
  }
  class Ctx {
    constructor() { this.state = 'suspended'; this.currentTime = 10; this.destination = {}; made.push(this); this.oscs = []; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createBuffer() { return {}; }
    createBufferSource() { return { connect() {}, start() {} }; }
    createOscillator() { const o = { frequency: new Param(), connect() {}, start(t) { o.at = t; }, stop() {} }; this.oscs.push(o); return o; }
    createGain() { return { gain: new Param(), connect() {} }; }
  }
  return { Ctx, made };
}

test('sound: one kind of signal, two tones only: rising for Up, falling for Down; unlocked by a tap; can be turned off', () => {
  const { Ctx, made } = fakeAudio();
  const chime = new Chime(Ctx);
  assert.deepEqual(Object.keys(SOUNDS), ['Up', 'Down']); // no caution tones, no "lost" beep
  assert.equal(chime.ready, false);
  assert.equal(chime.play('Up'), false); // not unlocked yet: nothing to play on
  assert.equal(chime.unlock(), true);
  assert.equal(chime.ready, true);
  assert.equal(chime.unlock(), true);
  assert.equal(made.length, 1); // one audio context, reused
  assert.equal(chime.play('Up'), true);
  const freqs = (from) => made[0].oscs.slice(from).map((o) => o.frequency.events[0][1]);
  const rise = freqs(0);
  assert.equal(rise.length, 3);
  assert.ok(rise[0] < rise[1] && rise[1] < rise[2]);
  assert.equal(chime.play('Down'), true);
  const fall = freqs(3);
  assert.ok(fall[0] > fall[1] && fall[1] > fall[2]);
  // the same notes backwards, at the same loudness: only the direction differs
  assert.deepEqual(fall, [...rise].reverse());
  assert.equal(SOUNDS.Up.peak, SOUNDS.Down.peak);
  // anything else is not a sound any more
  for (const old of ['Bullish', 'Bearish', 'BullishCaution', 'BearishCaution', 'Lost', 'Balanced']) assert.equal(chime.play(old), false, old);
  assert.equal(made[0].oscs.length, 6);
  // turned off on the dashboard: not ready (another tab may play it) and silent
  chime.muted = true;
  assert.equal(chime.ready, false);
  assert.equal(chime.play('Up'), false);
  assert.equal(made[0].oscs.length, 6);
  assert.equal(new Chime(null).unlock(), false); // no Web Audio: no error
});

// ---------- layout and drawing ----------
const SHAPES = [16 / 9, 2, 2.39, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];

test('layout fills the picture edge to edge at every window shape', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const radius of [0, 60, 140]) {
      const L = pipLayout(width, height, radius);
      const xs = L.cells.map((c) => c.x), right = L.cells.map((c) => c.x + c.w), bottom = L.cells.map((c) => c.y + c.h);
      assert.ok(Math.abs(Math.min(...xs) - L.pad) < 1e-6, `left edge at ${aspect}`);
      assert.ok(Math.abs(Math.max(...right) - (width - L.pad)) < 1e-6, `right edge at ${aspect}`);
      assert.ok(Math.abs(Math.max(...bottom) - (height - L.pad)) < 1e-6, `bottom edge at ${aspect}`);
      assert.equal(L.head.x, L.pad);
      assert.equal(L.head.w, width - 2 * L.pad);
      assert.equal(L.cells.length, 4);
      // the content rectangle's corner lies inside the rounded corner, so nothing is cut
      assert.ok(Math.SQRT2 * Math.max(0, radius - L.pad) <= radius, `corner safe at ${aspect}, r ${radius}`);
      assert.ok(L.unit > 0 && Number.isFinite(L.unit));
    }
  }
  const wide = pipLayout(1280, 720, 80);
  assert.equal(wide.cols, 2); // 16:9: charts M15 / M5 M1
  assert.equal(pipLayout(...Object.values(pictureSize(0.5625)), 80).cols, 1); // tall: four rows, charts on top
  assert.equal(pipLayout(...Object.values(pictureSize(1)), 80).cols, 1); // square: four full-width rows, not half-empty cells
  assert.equal(cornerPad(0), 2);
  assert.ok(cornerPad(100) >= 100 * (1 - Math.SQRT1_2));
});

test('picture size: about the same pixel count at every shape, within Android limits', () => {
  assert.deepEqual(pictureSize(16 / 9), { width: 1280, height: 720 });
  for (const a of SHAPES) {
    const { width, height } = pictureSize(a);
    assert.ok(Math.abs(width * height - 1280 * 720) / (1280 * 720) < 0.01, `${a}`);
  }
  assert.deepEqual(pictureSize(10), pictureSize(2.39));
  assert.deepEqual(pictureSize(0), pictureSize(16 / 9));
});

/** Every text inside the corner-safe area, no two texts overlapping, no bad text or coordinates. */
function checkDrawing(model, aspect, radius, label) {
  const { width, height } = pictureSize(aspect);
  const c = recorder();
  const L = drawPip(c, model, { width, height, radius, sound: 'on', flash: true });
  const e = 0.5;
  for (const t of c.texts) {
    assert.doesNotMatch(t.str, BAD, `${label}: ${t.str}`);
    assert.equal(t.baseline, 'middle');
    assert.ok(t.x0 >= L.pad - e && t.x1 <= width - L.pad + e, `${label}: "${t.str}" off the sides (${t.x0.toFixed(1)}–${t.x1.toFixed(1)}, pad ${L.pad})`);
    assert.ok(t.y0 >= L.pad - e && t.y1 <= height - L.pad + e, `${label}: "${t.str}" off the top/bottom`);
    assert.ok(t.size >= L.unit * 0.05, `${label}: "${t.str}" shrunk to ${t.size.toFixed(1)}px`);
  }
  for (let i = 0; i < c.texts.length; i++) {
    for (let j = i + 1; j < c.texts.length; j++) {
      const a = c.texts[i], b = c.texts[j];
      const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > e && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > e;
      assert.ok(!overlap, `${label}: "${a.str}" overlaps "${b.str}"`);
    }
  }
  for (const [name, ...args] of c.calls) {
    for (const x of args) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${label}: ${name} got ${x}`);
  }
  return c;
}

test('drawing: texts stay clear of the rounded corners and never overlap, at every shape', () => {
  const live = pipModel(TIMEFRAME_ORDER.map((id, i) => infoOf(i % 2 ? down : up, id)), shownOf());
  const aligned = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)), shownOf({ direction: 'Down', candle: '23:55', ageSec: 3599, running: false, outcome: 'against', won: false }));
  const empty = pipModel(TIMEFRAME_ORDER.map(emptyInfo));
  // long texts on purpose: a big move, the longest bias word, a caution on every cell, the widest level badges
  const wide = { support: { score: 100, key: 'vstrong' }, resistance: { score: 100, key: 'vstrong' } };
  const long = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id, { sr: wide })));
  for (const f of long.frames) Object.assign(f, { bias: 'BALANCED', change: '-$12,345', agree: '▲100% =100% ▼100%', vel: { text: '▼-100', tone: 'bear' }, flag: { text: 'TURN?', tone: 'warn' } });
  const soft = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  soft.frames.forEach((f, i) => Object.assign(f, { flag: { text: 'EARLY', tone: 'warn', soft: true }, live: i !== 2 }));
  // the last part of the candle: larger Close Estimate, a long risk text and a caution
  const late = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  for (const f of late.frames) Object.assign(f, { late: true, risk: '±$12,345', change: '-$12,345', flag: { text: 'CONFLICT', tone: 'warn' } });
  for (const aspect of SHAPES) {
    for (const radius of [0, 90]) {
      checkDrawing(live, aspect, radius, `mixed ${aspect.toFixed(2)} r${radius}`);
      checkDrawing(aligned, aspect, radius, `aligned ${aspect.toFixed(2)} r${radius}`);
      checkDrawing(empty, aspect, radius, `empty ${aspect.toFixed(2)} r${radius}`);
      checkDrawing(long, aspect, radius, `long ${aspect.toFixed(2)} r${radius}`);
      checkDrawing(soft, aspect, radius, `soft ${aspect.toFixed(2)} r${radius}`);
      checkDrawing(late, aspect, radius, `late ${aspect.toFixed(2)} r${radius}`);
    }
  }
  const c = checkDrawing(live, 16 / 9, 80, 'content');
  const all = c.texts.map((t) => t.str);
  // each timeframe's label twice: its cell and its chart
  for (const id of TIMEFRAME_ORDER) assert.equal(all.filter((t) => t === id).length, 2, `${id} label`);
  assert.ok(all.includes('▲ UP 14:35') && all.includes('0:12 ago'), 'the M5 signal');
  assert.ok(all.includes('BULLISH') && all.includes('BEARISH'));
  assert.ok(!all.some((t) => /^MIXED|ALL 3|WAITING FOR DATA/.test(t)), 'no banner');
  assert.ok(all.some((t) => /^DN \d+%$/.test(t)) && all.some((t) => /^UP \d+%$/.test(t)));
  assert.ok(all.some((t) => t.startsWith('±$')), 'the move still to come');
  assert.ok(all.some((t) => /^\d+% agree$/.test(t)));
  assert.ok(!all.some((t) => /%$/.test(t) && /\$/.test(t)), 'no % beside the dollar change');
  assert.ok(all.includes('LIVE'));
  // all three Bullish: still no banner, the signal's result in its place
  const allUp = checkDrawing(aligned, 16 / 9, 80, 'aligned').texts.map((t) => t.str);
  assert.ok(!allUp.some((t) => /ALL 3|MIXED/.test(t)));
  assert.ok(allUp.includes('▼ DOWN 23:55') && allUp.includes('✗ AGAINST'));
});

/** The chart cell's candles as drawn: the rectangles of their paths inside the chart cell. */
function chartRects(c, cell) {
  return c.calls.filter(([n, x, y]) => n === 'rect' && x >= cell.x && x <= cell.x + cell.w && y >= cell.y && y <= cell.y + cell.h);
}

test('chart cell: on top, three charts M15 | M5 | M1 from the left, labels in the corner, own price scale, candles that fit', () => {
  const model = pipModel(TIMEFRAME_ORDER.map((id, i) => infoOf(i % 2 ? down : up, id)), shownOf());
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    const c = recorder();
    const L = drawPip(c, model, { width, height, radius: 80 });
    // the chart cell first: top left of a 2 × 2, the top row of four rows
    assert.equal(L.chart, L.cells[0]);
    assert.ok(L.frames.every((r) => r.y >= L.chart.y - 1e-9), `${aspect}: charts on top`);
    if (L.cols === 2) assert.ok(L.frames[0].x > L.chart.x && L.frames[1].y > L.chart.y, `${aspect}: charts | M15 / M5 | M1`);
    else assert.ok(L.frames.every((r) => r.y > L.chart.y + L.chart.h - 1e-9), `${aspect}: M15, M5, M1 under the charts`);
    // the timeframe cells are as large as before (four equal cells): no text got smaller
    for (const r of L.frames) assert.ok(Math.abs(r.w - L.chart.w) < 1e-9 && Math.abs(r.h - L.chart.h) < 1e-9);
    const inChart = c.texts.filter((t) => t.x0 >= L.chart.x && t.x1 <= L.chart.x + L.chart.w && t.y0 >= L.chart.y && t.y1 <= L.chart.y + L.chart.h);
    const labels = TIMEFRAME_ORDER.map((id) => inChart.find((t) => t.str === id));
    assert.ok(labels.every(Boolean), `${aspect}: corner labels`);
    assert.ok(labels[0].x0 < labels[1].x0 && labels[1].x0 < labels[2].x0, 'M15, M5, M1 from the left');
    // each chart its own scale: its highest and lowest price, whole dollars
    const prices = inChart.filter((t) => /^\d{2,3},\d{3}$/.test(t.str));
    assert.equal(prices.length, 6, `${aspect}: two prices per chart`);
    // the charts fill the cell from its top (no signal strip in it any more: the signal is in the header)
    const u = L.unit, ip = 0.06 * u, gap = 0.05 * u;
    assert.ok(labels.every((t) => t.y0 - L.chart.y < ip + 0.12 * u), `${aspect}: labels at the top of the cell`);
    assert.ok(!inChart.some((t) => /SIGNAL|UP 14:35|ago$/.test(t.str)), `${aspect}: no signal in the chart cell`);
    // as many candles as fit at CHART.slot u each (never thinner than CHART.minSlotPx), the newest at the right:
    // zoomed in, 0.045 u a candle (0.03 before), so 13 at 1280 × 720 (20 before)
    assert.equal(CHART.slot, 0.045);
    const cw = (L.chart.w - 2 * ip - 2 * gap) / 3;
    const slot = Math.max(CHART.minSlotPx, CHART.slot * u), body = Math.max(1, slot * 0.66);
    const fit = Math.min(CHART_MAX, Math.floor((cw - 0.02 * u) / slot));
    assert.ok(fit >= 12, `${aspect}: ${fit} candles per chart`);
    if (aspect === 16 / 9) assert.equal(fit, 13);
    const bodies = chartRects(c, L.chart).filter(([, , , w]) => Math.abs(w - body) < 1e-9);
    for (let i = 0; i < 3; i++) {
      const x0 = L.chart.x + ip + i * (cw + gap);
      const mine = bodies.filter(([, x]) => x >= x0 && x <= x0 + cw);
      assert.equal(mine.length, fit, `${aspect}: chart ${i}`);
      assert.ok(Math.max(...mine.map(([, x, , w]) => x + w)) <= x0 + cw, 'inside its chart');
    }
  }
});

test('chart cell: Japanese candles in the window green and red, the running one moves, a faint price line, a clean empty state', () => {
  const info = infoOf(up, 'M15', { chart: { candles: [{ t: -2, o: 100, h: 112, l: 95, c: 110 }, { t: -1, o: 110, h: 111, l: 99, c: 101 }], live: { t: 0, o: 101, h: 104, l: 100, c: 103 } } });
  const draw = (inf) => {
    const c = recorder();
    const L = drawPip(c, pipModel([inf, emptyInfo('M5'), emptyInfo('M1')]), { width: 1280, height: 720, radius: 80 });
    return { c, L };
  };
  const { c, L } = draw(info);
  // colours of the bars drawn in the first chart: up green, down red, a faint white line at the price now
  const c2 = recorder();
  const L2 = drawPip(c2, pipModel([info, emptyInfo('M5'), emptyInfo('M1')]), { width: 1280, height: 720, radius: 80 });
  const inFirst = c2.calls.filter(([n, x, y]) => (n === 'rect' || n === 'fillRect') && x >= L2.chart.x && x <= L2.chart.x + L2.chart.w / 3 && y >= L2.chart.y);
  const rects = inFirst.filter(([n]) => n === 'rect');
  assert.equal(rects.filter((r) => r[5] === COLORS.bull).length, 4, 'two green candles: wick and body each');
  assert.equal(rects.filter((r) => r[5] === COLORS.bear).length, 2, 'one red candle');
  // one fill per colour, not one per bar: the chart adds little to the half-second drawing
  const fills = c2.calls.filter(([n]) => n === 'fill').length, rectsAll = c2.calls.filter(([n]) => n === 'rect').length;
  assert.ok(rectsAll >= 6 && fills < 40, `${fills} fills for ${rectsAll} bars`);
  // the faint price line (a fillRect at low opacity)
  const fr2 = recorder();
  const lines = [];
  const fillRect = fr2.fillRect;
  fr2.fillRect = (...a) => { lines.push([fr2.fillStyle, fr2.globalAlpha, ...a]); fillRect(...a); };
  drawPip(fr2, pipModel([info, emptyInfo('M5'), emptyInfo('M1')]), { width: 1280, height: 720, radius: 80 });
  assert.ok(lines.find(([col, alpha, x]) => col === COLORS.text && alpha < 0.5 && x >= L2.chart.x && x <= L2.chart.x + L2.chart.w / 3), 'a faint line at the price now');
  // the running candle moves: a new price redraws its body at another height
  const moved = recorder();
  drawPip(moved, pipModel([{ ...info, chart: { ...info.chart, live: { t: 0, o: 101, h: 109, l: 100, c: 109 } } }, emptyInfo('M5'), emptyInfo('M1')]), { width: 1280, height: 720, radius: 80 });
  const greens = (cc) => cc.calls.filter(([n, x], i, a) => n === 'rect' && a[i][5] === COLORS.bull && x < L2.chart.x + L2.chart.w / 3).map((r) => r.slice(1, 5));
  assert.notDeepEqual(greens(moved).slice(-2), greens(c2).slice(-2));
  // the charts without data: "no data yet", centred, no candles, nothing cut
  const empty = c.texts.filter((t) => t.str === 'no data yet');
  assert.equal(empty.length, 2);
  checkDrawing(pipModel(TIMEFRAME_ORDER.map(emptyInfo)), 16 / 9, 80, 'empty charts');
  assert.equal(checkDrawing(pipModel(TIMEFRAME_ORDER.map(emptyInfo)), 1, 80, 'empty charts sq').texts.filter((t) => t.str === 'no data yet').length, 3);
  assert.ok(L.unit > 0);
});

// ---------- VideoPip: the tap, the redraw and the signal ----------
function fakeChime() {
  return { unlocked: 0, played: [], muted: false, get ready() { return !this.muted && this.unlocked > 0; }, unlock() { this.unlocked++; return true; }, play(side) { this.played.push(side); return true; } };
}

test('floating window: the tap unlocks the app\'s one sound; the window plays none itself, not even when all three agree', async () => {
  let t = 0;
  let infos = TIMEFRAME_ORDER.map((id, i) => infoOf(i === 2 ? down : up, id));
  let shown = null;
  const chime = fakeChime();
  const changes = [];
  const pip = new VideoPip({}, (on) => changes.push(on), { source: () => infos, signal: () => shown, chime, now: () => t });
  try {
  assert.deepEqual([pip.canvas.width, pip.canvas.height], [1280, 720]);
  assert.ok(pip.canvas.ctx.texts.some((x) => x.str === 'M15')); // drawn before the tap

  const opening = pip.open();
  assert.equal(chime.unlocked, 1); // in the click itself, before any await
  await opening;
  assert.equal(pip.active, true);
  assert.deepEqual(changes, [true]);

  // all three agree for minutes: no banner and no sound (the sound is the M5 signal's)
  infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  for (let k = 0; k < 400; k++) { t += 500; pip.refresh(); }
  assert.deepEqual(chime.played, []);
  assert.ok(!pip.canvas.ctx.texts.some((x) => /ALL 3|MIXED/.test(x.str)));
  // the M5 signal: drawn in the header (its sound is played by the signal, once for the app)
  shown = shownOf({ ageSec: 2 });
  t += 500; pip.refresh();
  assert.ok(pip.canvas.ctx.texts.some((x) => x.str === '▲ UP 14:35'));
  assert.deepEqual(chime.played, []);

  // a broken data source still draws instead of stopping the window
  pip.source = () => { throw new Error('boom'); };
  pip.signal = () => { throw new Error('boom'); };
  t += 1000;
  pip.refresh();
  assert.ok(pip.canvas.ctx.texts.some((x) => x.str === 'M5 --%'));
  assert.ok(pip.canvas.ctx.texts.some((x) => x.str === 'N/A'));

  await pip.close();
  assert.equal(pip.active, false);
  assert.deepEqual(changes, [true, false]);
  // turned off on the dashboard: the tap does not turn it back on
  chime.muted = true;
  await pip.open();
  assert.equal(chime.unlocked, 1);
  } finally {
    await pip.close(); // never leave its timer running
  }
});

test('floating window: refreshes are throttled; an unchanged picture is not painted again', async () => {
  let t = 0;
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(down, id));
  const chime = fakeChime();
  const pip = new VideoPip({}, () => {}, { source: () => infos, chime, now: () => t });
  try {
  await pip.open();
  assert.deepEqual(chime.played, []);
  const before = pip.canvas.ctx.calls.length;
  pip.refresh(); // same instant: skipped
  assert.equal(pip.canvas.ctx.calls.length, before);
  t += 250;
  pip.refresh(); // nothing on the picture changed: not painted again
  assert.equal(pip.canvas.ctx.calls.length, before);
  infos[2] = { ...infos[2], progress: infos[2].progress + 0.001 };
  t += 250;
  pip.refresh(); // the candle moved on (its progress bar): painted
  assert.ok(pip.canvas.ctx.calls.length > before);
  assert.equal(pip.aspect, 16 / 9);
  } finally {
    await pip.close();
  }
});

test('floating window: a phone that opens another shape gets a full picture of that shape', async () => {
  FakeVideo.window = { width: 300, height: 300 };
  const pip = new VideoPip({}, () => {}, { source: () => TIMEFRAME_ORDER.map((id) => infoOf(up, id)), chime: fakeChime() });
  try {
    await pip.open();
    assert.equal(pip.aspect, 1);
    assert.equal(pip.canvas.width, pip.canvas.height);
    assert.equal(pip.winW, 300);
  } finally {
    await pip.close();
    FakeVideo.window = { width: 400, height: 225 };
  }
});

test('window width: Android reports device pixels, turned back into CSS px', () => {
  assert.equal(windowCssWidth(512, { dpr: 2, screenW: 360, android: true }), 256); // OPPO A6, Chrome
  assert.equal(windowCssWidth(512, { dpr: 2, screenW: 360 }), 256); // wider than the screen: device px
  assert.equal(windowCssWidth(300, { dpr: 3, screenW: 390 }), 300); // iPhone: CSS px already
  assert.equal(windowCssWidth(300), 300);
  assert.equal(windowCssWidth(600, { dpr: 0, android: true }), 600); // no pixel ratio: as reported
  assert.equal(windowCssWidth(0), null);
  assert.equal(windowCssWidth(undefined), null);
});

/** True when the point lies inside a W × H rectangle whose corners are rounded with radius R. */
function insideRounded(px, py, W, H, R) {
  const cx = Math.min(Math.max(px, R), W - R), cy = Math.min(Math.max(py, R), H - R);
  return px >= 0 && py >= 0 && px <= W && py <= H && Math.hypot(px - cx, py - cy) <= R + 1e-6;
}

test('OPPO A6 (ColorOS): square window, 44 px corners at 2×: nothing is cut, rows use the width', async () => {
  // The window the user's phone opened: 513 × 513 device px, corners about 44 device px,
  // reported by Chrome in device px.
  FakeVideo.window = { width: 513, height: 513 };
  Object.assign(globalThis, { devicePixelRatio: 2, screen: { width: 360 } });
  const infos = TIMEFRAME_ORDER.map((id, i) => infoOf(i % 2 ? down : up, id));
  const pip = new VideoPip({}, () => {}, { source: () => infos, chime: fakeChime() });
  try {
    await pip.open();
    assert.equal(pip.aspect, 1);
    assert.ok(Math.abs(pip.winW - 256.5) < 1e-9);
    const { width, height, ctx } = pip.canvas;
    const R = (44 / 513) * width; // the real corner, in picture px
    const L = pipLayout(width, height, (CORNER_CSS * width) / pip.winW);
    assert.ok(L.pad >= cornerPad(R), `pad ${L.pad} < ${cornerPad(R)}`);
    assert.equal(L.cols, 1); // four full-width rows, not half-empty 2 × 2 cells
    ctx.texts.length = 0; // only the last picture
    pip.refresh(true);
    const texts = ctx.texts;
    assert.ok(texts.length > 30);
    for (const t of texts) {
      for (const [px, py] of [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]]) {
        assert.ok(insideRounded(px, py, width, height, R), `"${t.str}" is cut by the rounded corner`);
      }
    }
    // the corner texts that were cut on the phone: BTC at top left, the state at top right
    const btc = texts.find((t) => t.str === 'BTC'), state = texts.find((t) => t.str === 'LIVE');
    assert.ok(btc && state);
    assert.ok(btc.x0 >= R * (1 - Math.SQRT1_2) && width - state.x1 >= R * (1 - Math.SQRT1_2));
    // wide rows: the right-hand texts sit at the right edge, larger than in a 2 × 2 cell
    const sizeOf = (str) => texts.find((t) => t.str === str)?.size / L.unit;
    const f = pipModel(infos).frames[0];
    assert.ok(sizeOf(f.bias) >= 0.24, `bias ${sizeOf(f.bias)}`);
    // the structure block at the right of the first line, long labels at a readable size
    assert.ok(sizeOf('E') >= 0.12 && sizeOf('I') >= 0.12, `structure ${sizeOf('E')}`);
    assert.ok(texts.some((t) => t.str === 'CH▲') && texts.some((t) => /^BOS[▲▼–]$/.test(t.str)), 'long labels in a wide row');
    const e = texts.find((t) => t.str === 'E');
    assert.ok(width - L.pad - texts.filter((t) => Math.abs(t.y0 - e.y0) < 1).reduce((m, t) => Math.max(m, t.x1), 0) < 0.1 * L.unit, 'structure block at the right edge');
    assert.ok(sizeOf(f.down) >= 0.18, `close ${sizeOf(f.down)}`);
    const change = texts.find((t) => t.str === f.change);
    assert.ok(width - L.pad - change.x1 < 0.1 * L.unit, 'change from the open on the right');
  } finally {
    await pip.close();
    FakeVideo.window = { width: 400, height: 225 };
    delete globalThis.devicePixelRatio;
    delete globalThis.screen;
  }
});

test('Dashboard.pipInfo: meter model, change and time left of its own candle, and its chart', () => {
  const snap = up;
  const recent = pastCandles(5);
  const fake = {
    tf: TIMEFRAMES.M15, snap, master: { model: masterBias(snap, null, 'M15') },
    market: { now: () => snap.openTime + 225_000, ctx: { openTime: snap.openTime, recent } }, feed: { state: 'Live', stateTone: 'bull', live: true },
  };
  fake.nearest = SR;
  fake.levelPos = { net: 37, toSupport: 4, toResistance: 9 }; // as the dashboard's LevelTracker left it
  const info = Dashboard.prototype.pipInfo.call(fake);
  assert.equal(info.id, 'M15');
  assert.equal(info.progress, 0.25);
  // the small chart: the finished candles kept with the candle's context (no extra request) and this one
  assert.equal(info.chart.candles, recent);
  assert.deepEqual(info.chart.live, { t: snap.openTime, o: snap.open, h: snap.high, l: snap.low, c: snap.current });
  assert.deepEqual(chartOf(info).candles.length, 6);
  // a context of another candle (the next one being prepared) is not mixed in
  assert.deepEqual(Dashboard.prototype.pipInfo.call({ ...fake, market: { ...fake.market, ctx: { openTime: 1, recent } } }).chart.candles, []);
  assert.equal(info.live, true);
  assert.equal(info.snap.current, snap.current);
  assert.equal(info.snap.changePct, snap.percent.change);
  assert.equal('remainingSec' in info, false);
  // the structure and the nearest levels the cell shows come from this dashboard's own candle and Levels list
  assert.deepEqual(info.smc, { external: snap.structure.external, internal: snap.structure.internal });
  assert.deepEqual(info.smc, { external: null, internal: null }); // a replay without finished candles: none
  assert.equal(info.sr, SR);
  assert.deepEqual(frameOf(info).smc, smcOf(info.smc));
  assert.deepEqual(frameOf(info).sr, srOf(SR));
  // the level triangle: the dashboard's tracked place (held, smoothed), the same as on its meter
  assert.deepEqual(info.level, fake.levelPos);
  assert.deepEqual(frameOf(info).level, fake.levelPos);
  assert.deepEqual(frameOf({ ...info, level: null }).level, null);
  const none = Dashboard.prototype.pipInfo.call({ ...fake, snap: null, feed: { state: 'Connecting', stateTone: 'bear', live: false } });
  assert.equal(none.snap, null);
  assert.equal(none.chart, null);
  assert.deepEqual(chartOf(none).candles, []);
  assert.equal(none.smc, null);
  assert.equal(none.sr, null);
  assert.equal(none.level, null);
  assert.equal(frameOf(none).level, null);
  // no data: grey "–" for every structure mark, "—" under both ends of the gauge
  assert.deepEqual(frameOf(none).smc, [{ key: 'E', choch: 0, bos: 0, bosOld: false }, { key: 'I', choch: 0, bos: 0, bosOld: false }]);
  assert.deepEqual(frameOf(none).sr, { support: null, resistance: null });
});

test('speed arrow beside the bias: the score change over the last short window', () => {
  // the replay above takes one snapshot, so there is no speed yet
  assert.equal(frameOf(infoOf(up)).vel, null);
  const info = infoOf(up);
  info.model = { ...info.model, velocity: { delta: -19.6, windowSec: 30 } };
  assert.deepEqual(frameOf(info).vel, { text: '▼-20', tone: 'bear' });
  info.model = { ...info.model, velocity: { delta: 0.4, windowSec: 30 } };
  assert.deepEqual(frameOf(info).vel, { text: '►0', tone: 'flat' });
  // coloured only when the score really moves (VEL_STRONG points), grey below
  info.model = { ...info.model, velocity: { delta: VEL_STRONG - 1.2, windowSec: 30 } };
  assert.deepEqual(frameOf(info).vel, { text: '▲+4', tone: 'flat' });
  info.model = { ...info.model, velocity: { delta: -VEL_STRONG, windowSec: 30 } };
  assert.deepEqual(frameOf(info).vel, { text: '▼-5', tone: 'bear' });
  assert.equal(frameOf(emptyInfo('M15')).vel, null);
});

test('16:9 (2 × 2): speed arrow and caution are drawn for every cell, the dollar change has no %', () => {
  const infos = TIMEFRAME_ORDER.map((id, i) => {
    const info = infoOf(i % 2 ? down : up, id);
    info.model = { ...info.model, velocity: { delta: i % 2 ? -20 : 12, windowSec: 30 } };
    return info;
  });
  const model = pipModel(infos);
  model.frames[1].flag = { text: 'TURN?', tone: 'warn' };
  model.frames[2].flag = { text: 'EARLY', tone: 'warn', soft: true };
  const c = checkDrawing(model, 16 / 9, 80, '2x2');
  const L = pipLayout(1280, 720, 80);
  assert.equal(L.cols, 2);
  const all = c.texts.map((t) => t.str);
  assert.equal(all.filter((t) => t === '▲+12').length, 2); // M15 and M1
  assert.equal(all.filter((t) => t === '▼-20').length, 1); // M5
  assert.ok(all.includes('TURN?') && all.includes('EARLY'));
  for (const f of model.frames) assert.ok(all.includes(f.change), f.change);
  // the caution sits in the text column (right of the gauge), on the line of the change
  const turn = c.texts.find((t) => t.str === 'TURN?'), change = c.texts.find((t) => t.str === model.frames[1].change);
  assert.ok(Math.abs((turn.y0 + turn.y1) / 2 - (change.y0 + change.y1) / 2) < 1);
  assert.ok(turn.x0 > change.x1);
  assert.ok(turn.size > 0.105 * L.unit, 'larger than the old pill under the gauge');
});

test('only the cells whose data is not live are dimmed; a price that is not live is grey', () => {
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  infos[0] = { ...infos[0], live: false, state: 'Syncing', stateTone: 'warn' }; // M15 resyncing at its new candle
  const m = pipModel(infos);
  assert.equal(m.state, 'Syncing');
  assert.equal(m.priceLive, true); // taken from a live timeframe
  const c = checkDrawing(m, 16 / 9, 80, 'dim');
  // each label twice (its chart and its cell), both dimmed alike
  const labels = (id) => c.texts.filter((t) => t.str === id);
  for (const id of ['M5', 'M1']) assert.ok(labels(id).length === 2 && labels(id).every((t) => t.alpha === 1), id);
  assert.ok(labels('M15').length === 2 && labels('M15').every((t) => t.alpha < 0.6));
  const offline = pipModel(TIMEFRAME_ORDER.map((id) => ({ ...infoOf(up, id), live: false, state: 'Offline', stateTone: 'bear' })));
  assert.equal(offline.priceLive, false);
  const d = checkDrawing(offline, 16 / 9, 80, 'offline');
  assert.notEqual(d.texts.find((t) => t.str === offline.price).color, '#eef1f7');
  for (const id of TIMEFRAME_ORDER) assert.ok(d.texts.filter((t) => t.str === id).every((t) => t.alpha < 0.6));
});

test('Close Estimate from few past candles: "~" and a faded bar', () => {
  // the examples: G 64% from 300 candles ≈ ±5, from 40 candles ≈ ±15
  assert.ok(Math.abs(closeMargin(0.64, 300) - 0.054) < 0.001);
  assert.ok(Math.abs(closeMargin(0.64, 40) - 0.149) < 0.001);
  assert.equal(closeMargin(0.64, null), null);
  const info = infoOf(up);
  const at = (n, green = 0.64) => frameOf({ ...info, model: { ...info.model, closeN: n,
    bull: { ...info.model.bull, close: green }, bear: { ...info.model.bear, close: 1 - green }, neutral: 0 } });
  const many = at(300), few = at(40);
  assert.equal(many.closeRough, false);
  assert.deepEqual([many.down, many.up], ['DN 36%', 'UP 64%']);
  assert.equal(few.closeRough, true);
  assert.deepEqual([few.down, few.up], ['DN ~36%', 'UP ~64%']);
  assert.equal(few.closeLead, 'up'); // which side leads is still shown
  // the line is ±CLOSE_MARGIN of the leading side: G 64% needs about 89 candles
  assert.equal(at(88).closeRough, true);
  assert.equal(at(89).closeRough, false);
  assert.equal(CLOSE_MARGIN, 0.1);
  // a one-sided estimate is narrow even from few candles
  assert.equal(at(40, 0.95).closeRough, false);
  // without the count (older data) nothing is marked
  assert.equal(at(null).closeRough, false);
  assert.equal(frameOf(emptyInfo('M15')).closeRough, false);
  // drawn: "~" texts, the bar at lower opacity, nothing cut or overlapping
  const model = pipModel(TIMEFRAME_ORDER.map((id) => ({ ...infoOf(up, id), model: { ...infoOf(up, id).model, closeN: 40 } })));
  for (const aspect of SHAPES) {
    const c = checkDrawing(model, aspect, 80, `rough ${aspect.toFixed(2)}`);
    assert.ok(c.texts.some((t) => t.str === 'UP ~68%'));
  }
});

test('signal outline in the header: thick and white for FLASH_MS after the signal sounded, its colour otherwise', () => {
  assert.equal(FLASH_MS, 8000);
  const aligned = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)), shownOf());
  const strokes = (flash) => {
    const c = pathRecorder();
    const L = drawPip(c, aligned, { width: 1280, height: 720, radius: 80, flash });
    const inHead = (p) => p.pts.every(([, y]) => y >= L.head.y - 1 && y <= L.head.y + L.head.h + 1);
    const round = c.paths.filter((p) => p.strokes.length && p.round);
    return { head: round.filter(inHead).map((p) => ({ ...p.strokes[0], fill: p.fills[0] })), cells: round.filter((p) => !inHead(p)).map((p) => p.strokes[0]) };
  };
  const on = strokes(true), off = strokes(false);
  // one outlined shape in the header: the signal, filled green while its candle runs
  assert.equal(on.head.length, 1);
  assert.equal(off.head.length, 1);
  assert.equal(off.head[0].fill, COLORS.bull);
  // white and thick after the sound, its colour and thin otherwise
  assert.equal(on.head[0].color, COLORS.text);
  assert.equal(off.head[0].color, COLORS.bull);
  assert.ok(on.head[0].width > 2 * off.head[0].width);
  // the cells below are not outlined for a sound
  assert.deepEqual(on.cells, off.cells);
});

test('header without a signal: the pill filled faintly to the share of the way to the next one, in the colour it leans to', () => {
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  const bars = (shown) => {
    const c = recorder();
    const seen = [];
    c.fillRect = (x, y, w, h) => { seen.push({ x, y, w, h, color: c.fillStyle, alpha: c.globalAlpha }); c.calls.push(['fillRect', x, y, w, h]); };
    const L = drawPip(c, pipModel(infos, shown), { width: 1280, height: 720, radius: 80 });
    return seen.filter((r) => r.y >= L.head.y - 1 && r.y + r.h <= L.head.y + L.head.h + 1 && r.alpha < 1);
  };
  const half = bars(waitingOf({ pct: 50 })), most = bars(waitingOf({ pct: 90, lean: 'Down' }));
  assert.equal(half.length, 1);
  assert.equal(half[0].color, COLORS.bull);
  assert.equal(most[0].color, COLORS.bear);
  assert.ok(Math.abs(most[0].w / half[0].w - 90 / 50) < 1e-9, 'its length follows the share');
  assert.deepEqual(bars(waitingOf({ pct: 0 })), []);
  assert.deepEqual(bars(waitingOf({ capped: true })), []);
  assert.deepEqual(bars(shownOf()), [], 'a signal is filled in its colour instead');
});

test('header: the M5 signal where the ALL 3 / MIXED banner was, between the price and the state, at every shape', () => {
  const signals = [
    shownOf(), // running: "▲ UP 14:35 … 0:12 ago"
    shownOf({ direction: 'Down', candle: '23:55', ageSec: 599, running: false, outcome: 'against', won: false }),
    shownOf({ running: false, outcome: 'tie', won: false, ageSec: 400 }),
    null, // "M5 --%": no look at the market yet
    waitingOf(), // "M5 ▲62% … →14:40"
    waitingOf({ lean: 'Down', pct: 99 }),
    shownOf({ candle: '14:40', ahead: true, running: false, startsInSec: 285, ageSec: 0 }), // "▲ UP 14:40 … in 4:45"
  ];
  for (const shown of signals) {
    const model = pipModel(TIMEFRAME_ORDER.map((id, i) => infoOf(i % 2 ? down : up, id)), shown);
    const sig = model.signal;
    for (const aspect of SHAPES) {
      for (const radius of [0, 90]) {
        const label = `${sig.text} ${aspect.toFixed(2)} r${radius}`;
        const c = checkDrawing(model, aspect, radius, label);
        const { width, height } = pictureSize(aspect);
        const L = pipLayout(width, height, radius, 4);
        const inHead = c.texts.filter((t) => (t.y0 + t.y1) / 2 <= L.head.y + L.head.h);
        const price = inHead.find((t) => t.str === model.price), state = inHead.find((t) => t.str === 'CONNECTING' || t.str === 'LIVE');
        const drawn = inHead.filter((t) => t !== price && t !== state && t.str !== 'BTC').map((t) => t.str);
        // two parts, or one of the narrow forms
        assert.ok([[sig.text, sig.sub], [sig.short], [sig.tiny]].some((f) => f.join('|') === drawn.join('|')), `${label}: ${drawn}`);
        for (const t of inHead.filter((x) => drawn.includes(x.str))) {
          assert.ok(t.x0 > price.x1 && t.x1 < state.x0, `${label}: "${t.str}" between the price and the state`);
          assert.ok(t.size >= 0.75 * 0.82 * 0.155 * L.unit || drawn[0] === sig.tiny, `${label}: "${t.str}" ${(t.size / L.unit).toFixed(3)} u`);
        }
      }
    }
    // the usual 16:9 window: both parts, full size, in the middle of the header
    const c = checkDrawing(model, 16 / 9, 80, `${sig.text} 16:9`);
    const L = pipLayout(1280, 720, 80, 4);
    const u = L.unit;
    const text = c.texts.find((t) => t.str === sig.text), sub = c.texts.find((t) => t.str === sig.sub);
    const price = c.texts.find((t) => t.str === model.price), state = c.texts.find((t) => t.str === 'LIVE');
    assert.ok(text && sub, sig.text);
    assert.ok(Math.abs(text.size - 0.155 * u) < 0.5, `${(text.size / u).toFixed(3)} u`);
    // over the middle of the header, where the banner was: centred, unless a long price pushes it right
    const left = text.x0 - 0.1 * u, right = sub.x1 + 0.1 * u, bw = right - left;
    assert.ok(left < 640 && right > 640, 'over the middle of the header');
    const mid = Math.min(Math.max(640, price.x1 + 0.08 * u + bw / 2), state.x0 - 0.08 * u - bw / 2);
    assert.ok(Math.abs((left + right) / 2 - mid) < 1, 'centred as far as the price lets it');
  }
  // a portrait window: one text, as large as before
  const up9 = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)), shownOf());
  const portrait = checkDrawing(up9, 9 / 16, 80, 'portrait').texts.find((t) => t.str === '▲ UP');
  const Lp = pipLayout(...Object.values(pictureSize(9 / 16)), 80, 4);
  assert.ok(portrait && portrait.size >= 0.15 * Lp.unit);
  // the pill keeps its width while the seconds count: "0:05 ago" and "9:59 ago" start and end alike
  const at = (ageSec) => {
    const c = recorder();
    drawPip(c, pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)), shownOf({ ageSec })), { width: 1280, height: 720, radius: 80 });
    return [c.texts.find((t) => t.str === '▲ UP 14:35').x0, c.texts.find((t) => t.str.endsWith(' ago')).x1];
  };
  assert.deepEqual(at(5), at(599));
  assert.equal(SIGNAL_REF.text.length, '▼ DOWN 23:55'.length); // the widest direction and candle
});

// ---------- the last 10% of the candle ----------
test('last 10% of the candle: the progress bar turns yellow (no countdown is drawn)', () => {
  assert.equal(LATE, 0.9);
  const at = (progress) => frameOf(infoOf(up, 'M15', { progress, remainingSec: 900 * (1 - progress) }));
  assert.equal(at(0.25).late, false);
  assert.equal(at(0.899).late, false);
  assert.equal(at(0.9).late, true);
  assert.equal(at(1).late, true);
  assert.equal(frameOf(emptyInfo('M15')).late, false);
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  infos[2] = { ...infos[2], progress: 0.95, remainingSec: 3 }; // M1: 3 s left
  const model = pipModel(infos);
  for (const aspect of [16 / 9, 1]) {
    const c = recorder();
    const fills = [];
    const fill = c.fill;
    c.fill = () => { fills.push(c.fillStyle); fill(); };
    drawPip(c, model, { width: pictureSize(aspect).width, height: pictureSize(aspect).height, radius: 80 });
    assert.ok(!c.texts.some((x) => /^\d+:\d\d$|^\d+h\d\dm$/.test(x.str)), `no time left drawn at ${aspect}`);
    // progress bars: two blue, one yellow
    assert.equal(fills.filter((x) => x === '#5b9dff').length, 2);
    assert.ok(fills.includes('#f5b942'));
  }
});

// ---------- market structure (E / I) and the nearest support / resistance ----------
test('structure block where the time left was, nearest resistance / support under the gauge ends', () => {
  const infos = TIMEFRAME_ORDER.map((id, i) => infoOf(i % 2 ? down : up, id, {
    smc: { external: { bos: 1, choch: -1 }, internal: { bos: -1, choch: 0 } },
  }));
  const model = pipModel(infos);
  assert.deepEqual(model.frames[0].smc, [{ key: 'E', choch: -1, bos: 1, bosOld: true }, { key: 'I', choch: 0, bos: -1, bosOld: false }]);
  for (const aspect of [16 / 9, 1]) {
    const { width, height } = pictureSize(aspect);
    const c = recorder();
    const fills = [];
    const fill = c.fill;
    c.fill = () => { fills.push(c.fillStyle); fill(); };
    const L = drawPip(c, model, { width, height, radius: 80 });
    const cell = L.frames[0];
    const inCell = (t) => t.x0 >= cell.x && t.x1 <= cell.x + cell.w && t.y0 >= cell.y && t.y1 <= cell.y + cell.h;
    const mine = c.texts.filter(inCell);
    const E = mine.find((t) => t.str === 'E'), I = mine.find((t) => t.str === 'I');
    assert.ok(E && I, `E and I rows at ${aspect}`);
    assert.ok(E.y1 <= I.y0 + 0.5 && Math.abs(E.x0 - I.x0) < 1e-6, 'two rows, one under the other, lined up');
    const bias = mine.find((t) => t.str === model.frames[0].bias);
    assert.ok(E.x0 >= bias.x1, 'right of the bias');
    assert.ok(cell.x + cell.w - Math.max(...mine.filter((t) => Math.abs(t.y0 - E.y0) < 1).map((t) => t.x1)) < 0.1 * L.unit, 'at the right edge');
    // ▲ green = bullish, ▼ red = bearish, – grey = none yet; CHoCH first, then BOS; a BOS
    // against the CHoCH (older than it) keeps its arrow in grey
    const row = (y) => mine.filter((t) => Math.abs(t.y0 - y) < 1 && t.str !== 'E' && t.str !== 'I').sort((a, b) => a.x0 - b.x0);
    const [ech, ebos] = row(E.y0), [ich, ibos] = row(I.y0);
    assert.match(ech.str, /^CH?▼$/); assert.equal(ech.color, '#ff5367');
    assert.match(ebos.str, /^B(OS)?▲$/); assert.equal(ebos.color, '#8a93a6');
    assert.match(ich.str, /^CH?–$/); assert.equal(ich.color, '#8a93a6');
    assert.match(ibos.str, /^B(OS)?▼$/); assert.equal(ibos.color, '#ff5367');
    assert.ok(Math.abs(ech.x0 - ich.x0) < 1e-6 && Math.abs(ebos.x0 - ibos.x0) < 1e-6, 'columns line up');
    // the nearest resistance (41, Weak) left of the score (red end), the support (72, Strong) right of it (green end), under the arc
    const score = mine.find((t) => t.str === model.frames[0].score);
    const s = mine.find((t) => t.str === '72'), r = mine.find((t) => t.str === '41');
    assert.ok(r.x1 < score.x0 && s.x0 > score.x1, 'beside the score, never on it: R left, S right');
    assert.ok(s.y0 > mine.find((t) => t.str === 'M15').y1 && s.y0 < score.y1, 'under the gauge, level with the score');
    assert.equal(s.color, LEVEL_COLORS.strong.ink);
    assert.equal(r.color, LEVEL_COLORS.weak.ink);
    assert.ok(fills.includes(LEVEL_COLORS.strong.fill), 'Strong badge filled in the Levels list colour');
    // the countdown is gone
    assert.ok(!mine.some((t) => /^\d+:\d\d$|^\d+h\d\dm$/.test(t.str)));
  }
});

test('structure rows: a BOS against the CHoCH is older than it, so it is grey and the CHoCH is the state now', async () => {
  const { structureBreak } = await import('../src/analyzers/structure.js');
  // every pair: only a BOS pointing against a CHoCH is old
  for (const choch of [-1, 0, 1]) for (const bos of [-1, 0, 1]) {
    const [r] = smcOf({ external: { choch, bos } });
    assert.equal(r.bosOld, choch !== 0 && bos !== 0 && bos !== choch, `CH ${choch} BOS ${bos}`);
  }
  // why: on any run of breaks labelled as SMC does, a BOS against the latest CHoCH always came
  // before it, and the CHoCH's arrow is the trend now
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let run = 0; run < 300; run++) {
    const st = { trend: 0, bos: 0, choch: 0 };
    let lastBos = -1, lastChoch = -1;
    for (let i = 0; i < 40; i++) {
      const dir = rnd() < 0.5 ? 1 : -1;
      const before = { ...st };
      structureBreak(st, dir);
      if (st.choch !== before.choch || before.trend === -dir) lastChoch = i; else lastBos = i;
      const [r] = smcOf({ external: st });
      if (r.bosOld) assert.ok(lastBos < lastChoch, 'the grey BOS is older than the CHoCH');
      if (st.choch) assert.equal(st.trend, st.choch, 'the CHoCH arrow is the trend');
      else assert.equal(st.trend, st.bos);
    }
  }
  // drawn: E CH▲ BOS▼ (the case on the phone) = CH▲ green, BOS▼ grey; I CH▲ BOS▲ = both green
  const model = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id, {
    smc: { external: { trend: 1, choch: 1, bos: -1 }, internal: { trend: 1, choch: 1, bos: 1 } },
  })));
  const c = recorder();
  const L = drawPip(c, model, { ...pictureSize(16 / 9), radius: 80 });
  const cell = L.frames[0];
  const mine = c.texts.filter((t) => t.x0 >= cell.x && t.x1 <= cell.x + cell.w && t.y0 >= cell.y && t.y1 <= cell.y + cell.h);
  const E = mine.find((t) => t.str === 'E'), I = mine.find((t) => t.str === 'I');
  const row = (y) => mine.filter((t) => Math.abs(t.y0 - y) < 1 && t.str !== 'E' && t.str !== 'I').sort((a, b) => a.x0 - b.x0);
  const [ech, ebos] = row(E.y0), [ich, ibos] = row(I.y0);
  assert.deepEqual([ech.str.slice(-1), ech.color, ebos.str.slice(-1), ebos.color], ['▲', '#22c58b', '▼', '#8a93a6']);
  assert.deepEqual([ich.str.slice(-1), ich.color, ibos.str.slice(-1), ibos.color], ['▲', '#22c58b', '▲', '#22c58b']);
});

test('structure block and level badges never overlap or leave the window, whatever their text', () => {
  const marks = [[1, 1], [-1, -1], [0, 0], [1, -1]];
  const models = [
    // the widest score (-100) between two three-digit badges, and no level on either side
    pipModel(TIMEFRAME_ORDER.map((id, i) => infoOf(up, id, {
      sr: i % 2 ? { support: null, resistance: null } : { support: { score: 100, key: 'vstrong' }, resistance: { score: 100, key: 'vstrong' } },
      smc: { external: { choch: marks[i][0], bos: marks[i][1] }, internal: { choch: marks[3 - i][0], bos: marks[3 - i][1] } },
    }))),
  ];
  for (const f of models[0].frames) Object.assign(f, { score: '-100', net: -100, pointer: { net: -100, tone: 'bear' }, bias: 'BALANCED', flag: { text: 'CONFLICT', tone: 'warn' }, vel: { text: '▼-100', tone: 'bear' } });
  models.push(pipModel(TIMEFRAME_ORDER.map(emptyInfo))); // no data: grey dashes and "—" badges
  for (const m of models) {
    for (const aspect of SHAPES) {
      for (const radius of [0, 90]) {
        const c = checkDrawing(m, aspect, radius, `smc ${aspect.toFixed(2)} r${radius}`);
        assert.equal(c.texts.filter((t) => t.str === 'E').length, 3);
        assert.equal(c.texts.filter((t) => t.str === 'I').length, 3);
      }
    }
  }
  const none = checkDrawing(models[1], 16 / 9, 80, 'none');
  assert.equal(none.texts.filter((t) => t.str === '—').length, 6); // support and resistance of three cells
  assert.ok(none.texts.filter((t) => /[▲▼]/.test(t.str) && /^(CH?|B(OS)?)/.test(t.str)).length === 0);
});

// ---------- the level triangle and the R / S badges closer to the arc ----------
test('level triangle model: where the price sits between the nearest resistance and support', () => {
  const lv = (s, r) => ({ support: s == null ? null : { score: 50, key: 'medium', price: s }, resistance: r == null ? null : { score: 50, key: 'medium', price: r } });
  assert.deepEqual(srPosition(lv(99_800, 100_200), 100_000), { net: 0, toSupport: 200, toResistance: 200 }); // halfway: the middle
  assert.equal(srPosition(lv(99_900, 100_300), 100_000).net, 50);   // nearer the support: toward S
  assert.equal(srPosition(lv(99_700, 100_100), 100_000).net, -50);  // nearer the resistance: toward R
  assert.equal(srPosition(lv(100_000, 100_300), 100_000).net, 100); // at the support: the S end
  assert.ok(srPosition(lv(99_000, 100_000.5), 100_000).net < -99.8); // at the resistance: the R end
  // the nearer the level, the nearer the end
  const nets = [400, 300, 200, 100, 10].map((d) => srPosition(lv(100_000 - d, 100_500), 100_000).net);
  assert.ok(nets.every((x, i) => !i || x > nets[i - 1]), nets.join());
  // no level on a side, or no price: no triangle
  assert.equal(srPosition(lv(99_900, null), 100_000), null);
  assert.equal(srPosition(lv(null, 100_100), 100_000), null);
  assert.equal(srPosition(lv(99_900, 100_100), null), null);
  assert.equal(srPosition(null, 100_000), null);
  // in the cell: from the same two levels as the badges and the snapshot's price
  const p = up.current;
  const f = frameOf(infoOf(up, 'M15', { sr: { support: { score: 72, key: 'strong', price: p - 100 }, resistance: { score: 41, key: 'weak', price: p + 300 } } }));
  assert.ok(Math.abs(f.level.net - 50) < 1e-9);
  assert.equal(frameOf(infoOf(up, 'M15', { sr: { support: SR.support, resistance: null } })).level, null);
  assert.equal(frameOf(emptyInfo('M15')).level, null);
  // shown only: the model of the meter is the same with or without it
  const a = frameOf(infoOf(up, 'M15', { sr: null })), b = frameOf(infoOf(up, 'M15'));
  for (const k of ['net', 'score', 'bias', 'pointer', 'agree', 'flag', 'close', 'dots']) assert.deepEqual(b[k], a[k], k);
});

/** A recording context that also keeps each drawn path: its points, fill colours and strokes. */
function pathRecorder() {
  const c = recorder();
  const paths = [];
  let cur = null;
  const begin = c.beginPath, move = c.moveTo, line = c.lineTo, arcTo = c.arcTo, fill = c.fill, stroke = c.stroke;
  c.beginPath = () => { cur = { pts: [], fills: [], strokes: [] }; paths.push(cur); begin(); };
  c.moveTo = (x, y) => { cur.pts.push([x, y]); move(x, y); };
  c.lineTo = (x, y) => { cur.pts.push([x, y]); line(x, y); };
  c.arcTo = (x1, y1, x2, y2, r) => { cur.pts.push([x1, y1]); cur.round = true; arcTo(x1, y1, x2, y2, r); };
  c.fill = () => { cur.fills.push(c.fillStyle); fill(); };
  c.stroke = () => { cur.strokes.push({ color: c.strokeStyle, width: c.lineWidth, join: c.lineJoin ?? 'miter' }); stroke(); };
  c.paths = paths;
  return c;
}

/** The R / S badges drawn: small rounded boxes around a badge's text, as { x0, x1, y0, y1 }. */
function badgeBoxes(c, u, strs = ['100', '8', '72', '41', '—']) {
  const box = (pts) => {
    const xs = pts.map(([x]) => x), ys = pts.map(([, y]) => y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  return c.paths.filter((p) => p.round && p.pts.length === 5).map((p) => box(p.pts))
    .filter((b) => b.x1 - b.x0 < 0.3 * u && b.y1 - b.y0 < 0.2 * u)
    .filter((b) => c.texts.some((t) => strs.includes(t.str) && (t.x0 + t.x1) / 2 > b.x0 && (t.x0 + t.x1) / 2 < b.x1 && (t.y0 + t.y1) / 2 > b.y0 && (t.y0 + t.y1) / 2 < b.y1));
}

/** The cyan and white triangles of the first timeframe cell, the level at `net` and the white one at `white`. */
function drawnTriangles(net, white, aspect = 16 / 9) {
  const m = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  for (const f of m.frames) Object.assign(f, { level: net == null ? null : { net, toSupport: 1, toResistance: 1 }, pointer: white == null ? null : { net: white, tone: 'bull' } });
  const c = pathRecorder();
  const L = drawPip(c, m, { ...pictureSize(aspect), radius: 80 });
  const [, cx, cy, R] = c.calls.find(([n, , , , a]) => n === 'arc' && Math.abs(a - Math.PI) < 1e-9); // the red zone of the M15 cell
  const u = L.unit, sw = 0.075 * u, inner = R - sw / 2, outer = R + sw / 2;
  const tri = (p) => p.pts.length === 3 && p.strokes.length && p.pts.every(([x, y]) => Math.hypot(x - cx, y - cy) < R + 0.3 * u);
  const cyan = c.paths.filter((p) => p.fills.includes(COLORS.level) && tri(p));
  const whites = c.paths.filter((p) => p.fills.includes(COLORS.text) && tri(p)); // not the needle (no outline)
  return { c, L, cx, cy, R, u, sw, inner, outer, cyan: cyan[0] ?? null, white: whites[0] ?? null };
}

const sideLengths = (pts) => pts.map((p, i) => Math.hypot(pts[(i + 1) % 3][0] - p[0], pts[(i + 1) % 3][1] - p[1])).sort((a, b) => a - b);
const radiusOf = (d, [x, y]) => Math.hypot(x - d.cx, y - d.cy);
/** Is p inside the triangle (either winding)? */
function inTriangle(p, [a, b, c]) {
  const s = (o, q, r) => (q[0] - o[0]) * (r[1] - o[1]) - (q[1] - o[1]) * (r[0] - o[0]);
  const d1 = s(a, b, p), d2 = s(b, c, p), d3 = s(c, a, p);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
/** The share of triangle A's area not covered by triangle B (sampled). */
function uncovered(A, B, n = 60) {
  let inA = 0, free = 0;
  const xs = A.map(([x]) => x), ys = A.map(([, y]) => y);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const p = [Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / n, Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / n];
    if (!inTriangle(p, A)) continue;
    inA++;
    if (!inTriangle(p, B)) free++;
  }
  return free / inA;
}

test('cyan level triangle on the arc from inside at every position: the white one mirrored across the band, its head in the band, no step back', () => {
  assert.notEqual(COLORS.level, COLORS.text);
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    for (let net = -100; net <= 100; net += 5) {
      for (const white of [null, net, -net, 100, -100]) {
        const d = drawnTriangles(net, white, aspect);
        const label = `${aspect.toFixed(2)} level ${net} white ${white}`;
        assert.ok(d.cyan, `${label}: drawn`);
        const [b1, b2, tip] = d.cyan.pts;
        // pointing out at the angle of `net` (−100 left … +100 right)
        const a = Math.PI + ((net + 100) / 200) * Math.PI;
        assert.ok(Math.abs(Math.atan2(tip[1] - d.cy, tip[0] - d.cx) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-9, `${label}: angle`);
        // its base just inside the band (TRI.off u from the inner edge), as the white one's base sits just outside it
        const baseMid = [(b1[0] + b2[0]) / 2, (b1[1] + b2[1]) / 2];
        assert.ok(Math.abs(radiusOf(d, baseMid) - (d.inner - TRI.off * d.u)) < 1e-6, `${label}: base off the band`);
        // its head in the band and through it, mirrored on the white one's (always on the arc: no step back,
        // whatever the white triangle does)
        assert.ok(Math.abs(radiusOf(d, tip) - (d.outer + (TRI.length - TRI.off) * d.u - d.sw)) < 1e-6, `${label}: head across the band`);
        assert.ok(radiusOf(d, tip) > d.inner && radiusOf(d, baseMid) < d.inner, `${label}: from inside into the band`);
        // drawn over the band (no gap, no dark line between them): after the zones, before the white one
        const zone = d.c.paths.findIndex((p) => p.strokes.some((x) => x.color === COLORS.bear));
        assert.ok(d.c.paths.indexOf(d.cyan) > zone, `${label}: over the band`);
        if (d.white) assert.ok(d.c.paths.indexOf(d.cyan) < d.c.paths.indexOf(d.white), `${label}: the white one on top`);
      }
    }
  }
  // no level on one side: no cyan triangle (the badge shows "—")
  const none = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id, { sr: { support: SR.support, resistance: null } })));
  const c = pathRecorder();
  drawPip(c, none, { ...pictureSize(16 / 9), radius: 80 });
  assert.equal(c.paths.filter((p) => p.fills.includes(COLORS.level)).length, 0);
});

test('cyan and white triangles look the same size: the same shape, the same outline width, the outline drawn over the fill in both', () => {
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    for (const [net, white] of [[0, 40], [-70, 70], [100, -100], [35, 35]]) {
      const d = drawnTriangles(net, white, aspect);
      const label = `${aspect.toFixed(2)} ${net} ${white}`;
      // congruent: the same three side lengths (TRI.length long, 2 × TRI.half wide)
      const a = sideLengths(d.cyan.pts), b = sideLengths(d.white.pts);
      a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `${label}: side ${i}`));
      assert.ok(Math.abs(a[0] - 2 * TRI.half * d.u) < 1e-9);
      // one fill, then one dark outline over it, at the same width and join: only the colour differs
      for (const t of [d.cyan, d.white]) {
        assert.equal(t.fills.length, 1);
        assert.deepEqual(t.strokes, [{ color: COLORS.panel, width: Math.max(1, TRI_LINE * d.u), join: 'miter' }]);
      }
      assert.deepEqual(d.cyan.fills, [COLORS.level]);
      assert.deepEqual(d.white.fills, [COLORS.text]);
    }
  }
});

test('the two triangles may cover each other; the white one is drawn on top and both stay recognisable', () => {
  // at the same angle they point at each other through the band, like an hourglass; nearby they overlap a little
  for (const aspect of [16 / 9, 1]) {
    for (const net of [-100, -40, 0, 55, 100]) {
      for (const off of [0, 2, 5, 10, 20, 40]) {
        for (const white of [net + off, net - off].filter((x) => x >= -100 && x <= 100)) {
          const d = drawnTriangles(net, white, aspect);
          // the cyan one keeps most of itself in sight (the white one, on top, is always whole)
          assert.ok(uncovered(d.cyan.pts, d.white.pts) > 0.5, `${aspect.toFixed(2)} level ${net} white ${white}: cyan hidden`);
        }
      }
    }
  }
});

test('the score under the gauge: a size smaller than before, in wide rows and 2 × 2 cells alike', () => {
  assert.ok(SCORE_SIZE.wide < 0.2 && SCORE_SIZE.narrow < 0.17, 'smaller than 0.2 / 0.17 u');
  assert.ok(SCORE_SIZE.wide >= 0.16 && SCORE_SIZE.narrow >= 0.14, 'only a little: still the largest figure under the gauge');
  const seen = new Set();
  for (const aspect of [16 / 9, 1, 1 / 2.39, 2.39]) {
    const m = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
    const c = recorder();
    const L = drawPip(c, m, { ...pictureSize(aspect), radius: 80 });
    const score = c.texts.find((t) => t.str === m.frames[0].score);
    assert.ok(score, `${aspect}: the score is drawn`);
    const k = score.size / L.unit, near = (x) => Math.abs(score.size - x * L.unit) <= 0.1; // the font is set to 0.1 px
    const kind = near(SCORE_SIZE.wide) ? 'wide' : near(SCORE_SIZE.narrow) ? 'narrow' : null;
    assert.ok(kind, `${aspect.toFixed(2)}: score at ${k.toFixed(4)} u`);
    seen.add(kind);
  }
  assert.deepEqual([...seen].sort(), ['narrow', 'wide'], 'both kinds of cell drawn');
});

test('R / S badges just under the arc ends, lower only where a triangle reaches, exactly that much, never on a triangle', () => {
  const nets = [-100, -97, -94, -90, -60, 0, 60, 90, 94, 97, 100];
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    for (const white of [...nets, null]) {
      for (const level of [...nets, null]) {
        const m = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id, { sr: { support: { score: 100, key: 'vstrong' }, resistance: { score: 8, key: 'vweak' } } })));
        for (const f of m.frames) Object.assign(f, { pointer: white == null ? null : { net: white, tone: 'bull' }, level: level == null ? null : { net: level } });
        const c = pathRecorder();
        const L = drawPip(c, m, { ...pictureSize(aspect), radius: 80 });
        const u = L.unit;
        const zones = c.calls.filter(([n, , , , a]) => n === 'arc' && Math.abs(a - Math.PI) < 1e-9);
        // triangles as drawn, each with how far its mitred outline reaches (the same for both)
        const tris = c.paths.filter((p) => p.pts.length === 3 && p.strokes.length && (p.fills.includes(COLORS.text) || p.fills.includes(COLORS.level)))
          .map((p) => ({ pts: p.pts, pad: p.strokes[0].width * 1.2 }));
        assert.equal(tris.length, 3 * ((white != null) + (level != null)));
        const badges = badgeBoxes(c, u, ['100', '8']);
        assert.equal(badges.length, 6, 'R and S in each cell');
        zones.forEach(([, cx, gy]) => {
          const mine = badges.filter((b) => b.x1 > cx - 0.45 * u && b.x0 < cx + 0.45 * u && b.y0 > gy - 0.1 * u && b.y0 < gy + 0.2 * u);
          assert.equal(mine.length, 2);
          const own = tris.filter((t) => t.pts.every(([x, y]) => Math.abs(x - cx) < 0.5 * u && Math.abs(y - gy) < 0.5 * u));
          assert.equal(own.length, (white != null) + (level != null));
          for (const b of mine) {
            const label = `${aspect.toFixed(2)} white ${white} level ${level}`;
            const reach = lowestIn(own, b.x0, b.x1);
            // never on a triangle: everything a triangle reaches over the badge's width is above it
            assert.ok(reach <= b.y0 + 1e-6, `${label}: badge on a triangle`);
            // exactly as low as needed: its own place under the arc end, or SR_CLEAR under the triangle
            assert.ok(Math.abs(b.y0 - Math.max(gy + SR_TOP * u, reach + SR_CLEAR * u)) < 1e-6, `${label}: moved more than needed`);
            assert.ok(b.y0 > gy, `${label}: below the arc end`);
          }
        });
      }
    }
  }
});

test('the badges step down only on the side where a triangle reaches into their corner', () => {
  let u = 0;
  const tops = (white, level) => {
    const m = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
    for (const f of m.frames) Object.assign(f, { pointer: white == null ? null : { net: white, tone: 'bear' }, level: level == null ? null : { net: level } });
    const c = pathRecorder();
    const L = drawPip(c, m, { ...pictureSize(16 / 9), radius: 80 });
    u = L.unit;
    const b = badgeBoxes(c, L.unit).sort((p, q) => p.x0 - q.x0);
    assert.equal(b.length, 6);
    return b.map((x) => x.y0);
  };
  const free = tops(null, null);
  // nowhere near an end: no badge moves
  for (const [w, l] of [[0, 0], [-80, 60], [60, -80], [null, 80], [-85, null]]) assert.deepEqual(tops(w, l), free, `${w} ${l}`);
  // the cyan triangle at an end: the badge on that side moves down, the other side's stays
  const moved = (a) => a.map((y, i) => y > free[i] + 1e-6);
  const left = moved(tops(null, -100)), right = moved(tops(null, 100));
  assert.ok(left.some(Boolean) && right.some(Boolean));
  assert.ok(left.every((x, i) => !(x && right[i])), 'never the same badge for both ends');
  // a step of a few hundredths of a unit, not a jump
  const most = Math.max(...tops(-100, -100).map((y, i) => y - free[i]));
  assert.ok(most > 0 && most < 0.1 * u, `${most / u} u`);
});
