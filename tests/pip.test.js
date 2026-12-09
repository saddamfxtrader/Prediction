import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The phone's floating window (video Picture-in-Picture): data model, the "all four agree"
 * alert, the sound, the layout and the drawing. The drawing runs on a fake 2D context that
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

const { pipModel, frameOf, alignmentOf, alignBanner, AlignAlert, CONFIRM_MS, AlignAge, FlagHold, ageText, dollars, flagOf, agreeOf, zoneOf, VEL_STRONG, LATE, CLOSE_MARGIN, closeMargin, smcOf, srOf, srPosition } = await import('../src/ui/pipModel.js');
const { drawPip, pipLayout, cornerPad, CORNER_CSS, LEVEL_COLORS, COLORS, SR_TOP, lowestIn, polyGap, LEVEL_BACK, SCORE_SIZE } = await import('../src/ui/pipDraw.js');
const { Chime, SOUNDS } = await import('../src/ui/chime.js');
const { VideoPip, pictureSize, windowCssWidth } = await import('../src/ui/videoPip.js');
const { Dashboard } = await import('../src/ui/dashboard.js');
const { masterBias } = await import('../src/engine/masterBias.js');
const { CandleSession } = await import('../src/session/candleSession.js');
const { TIMEFRAMES, TIMEFRAME_ORDER } = await import('../src/config.js');

// ---------- a real H1 candle, replayed (as in masterMeter.test.js) ----------
const ctx0 = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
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
const SR = { support: { score: 72, key: 'strong', price: 99_950, label: 'H1 VWAP' }, resistance: { score: 41, key: 'weak', price: 100_200, label: 'Swing High H1' } };
const infoOf = (snap, id = 'H1', extra = {}) => ({
  id, label: id, model: masterBias(snap, null, 'H1'),
  snap: { open: snap.open, current: snap.current, changePct: snap.percent.change, regime: snap.volatility?.regime ?? null },
  progress: snap.elapsedSec / 3600,
  // the structure of the finished candles (from the context; a replay has none): E up, I turned down
  smc: { external: { trend: 1, bos: 1, choch: 1, high: null, low: null }, internal: { trend: -1, bos: 1, choch: -1, high: null, low: null } },
  sr: SR,
  live: true, state: 'Live', stateTone: 'bull', ...extra,
});
const emptyInfo = (id) => ({ id, label: id, model: masterBias(null, null, id), snap: null, progress: null, smc: null, sr: null, live: false, state: 'Connecting', stateTone: 'bear' });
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
  assert.equal(f.scoreTone, zoneOf(up.consensus.net, TIMEFRAMES.H1.meter.sideEnter));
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
  assert.equal(frameOf(emptyInfo('H1')).closeLead, null);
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
  assert.equal(m.align.text, 'WAITING FOR DATA');
  assert.equal(m.live, false);
  for (const t of strings({ ...m, frames: null })) assert.doesNotMatch(t, BAD, t);
  const none = pipModel([]);
  assert.deepEqual(none.frames.map((f) => f.label), TIMEFRAME_ORDER); // always the four cells
  assert.equal(none.align.text, 'WAITING FOR DATA');
  assert.equal(none.state, 'Connecting');
});

test('banner: all four on one side, or how they split', () => {
  const fr = (side) => ({ side });
  assert.equal(alignmentOf(['Bullish', 'Bullish', 'Bullish', 'Bullish']), 'Bullish');
  assert.equal(alignmentOf(['Bearish', 'Bearish', 'Bearish', 'Bearish']), 'Bearish');
  assert.equal(alignmentOf(['Bullish', 'Bullish', 'Bullish', 'Balanced']), null);
  assert.equal(alignmentOf(['Bullish', 'Bullish', 'Bullish', null]), null);
  assert.equal(alignmentOf([]), null);
  assert.equal(alignBanner(['Bullish', 'Bullish', 'Bullish', 'Bullish'].map(fr)).text, '▲ ALL 4 BULLISH');
  assert.equal(alignBanner(['Bearish', 'Bearish', 'Bearish', 'Bearish'].map(fr)).text, '▼ ALL 4 BEARISH');
  const mixed = alignBanner(['Bullish', 'Bearish', 'Balanced', null].map(fr));
  assert.equal(mixed.text, 'MIXED ▲1 ▼1 =1 ?1');
  assert.equal(mixed.short, '▲1 ▼1 =1 ?1');
  assert.deepEqual(mixed.counts, { bull: 1, bear: 1, balanced: 1, na: 1 });
});

test('whole model: four frames, live price, worst connection state', () => {
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  const m = pipModel(infos);
  assert.equal(m.frames.length, 4);
  assert.deepEqual(m.frames.map((f) => f.label), TIMEFRAME_ORDER);
  assert.equal(m.align.side, 'Bullish');
  assert.equal(m.live, true);
  assert.match(m.price, /^\$\d{1,3}(,\d{3})*$/);
  infos[2] = { ...infos[2], live: false, state: 'Stale', stateTone: 'warn' };
  const stale = pipModel(infos);
  assert.equal(stale.state, 'Stale');
  assert.equal(stale.live, false);
});

// ---------- the "all four agree" alert ----------
const S = (pattern) => pattern.split('').map((ch) => ({ b: 'Bullish', r: 'Bearish', e: 'Balanced', n: null }[ch]));

test('alert rings once when all four agree, not again while they stay so', () => {
  const a = new AlignAlert({ confirmMs: 0 });
  assert.equal(a.update(S('bbbe'), 0), null);
  assert.equal(a.update(S('bbbb'), 1000), 'Bullish');
  for (let t = 2000; t < 600_000; t += 1000) assert.equal(a.update(S('bbbb'), t), null);
});

test('alert rings again after a real change of direction, not after a flicker', () => {
  const a = new AlignAlert({ rearmMs: 30_000, confirmMs: 0 });
  assert.equal(a.update(S('bbbb'), 0), 'Bullish');
  // M15 turns Balanced for 8 s, then back: a flicker, no second sound
  assert.equal(a.update(S('bbbe'), 1000), null);
  assert.equal(a.update(S('bbbe'), 9000), null);
  assert.equal(a.update(S('bbbb'), 10_000), null);
  // H4 turns Bearish for 40 s: a real change; when all four are Bullish again, it rings
  assert.equal(a.update(S('brbb'), 20_000), null);
  assert.equal(a.update(S('brbb'), 60_000), null);
  assert.equal(a.update(S('bbbb'), 61_000), 'Bullish');
  assert.equal(a.update(S('bbbb'), 62_000), null);
});

test('a timeframe without a reading (new candle) is not a change of direction', () => {
  const a = new AlignAlert({ rearmMs: 30_000, confirmMs: 0 });
  assert.equal(a.update(S('bbbb'), 0), 'Bullish');
  // a new M15 candle: no score for its first seconds, then Bullish again
  assert.equal(a.update(S('bbbn'), 1000), null);
  assert.equal(a.update(S('bbbn'), 120_000), null);
  assert.equal(a.update(S('bbbb'), 121_000), null);
});

test('alignment lost: reported once, at the moment a real change re-arms the alert', () => {
  const a = new AlignAlert({ rearmMs: 30_000, confirmMs: 0 });
  assert.equal(a.update(S('bbbb'), 0), 'Bullish');
  assert.equal(a.lost, null);
  // a flicker: nothing lost
  a.update(S('bbbe'), 1000);
  a.update(S('bbbe'), 20_000);
  assert.equal(a.lost, null);
  a.update(S('bbbb'), 21_000);
  // H1 Balanced for 30 s: lost, once
  a.update(S('bbeb'), 30_000);
  a.update(S('bbeb'), 59_000);
  assert.equal(a.lost, null);
  a.update(S('bbeb'), 60_000);
  assert.equal(a.lost, 'Bullish');
  a.update(S('bbeb'), 61_000);
  assert.equal(a.lost, null);
  for (let t = 62_000; t < 300_000; t += 1000) { a.update(S('bber'), t); assert.equal(a.lost, null); }
  // the opposite alignment rings its own sound, not "lost"
  const b = new AlignAlert({ confirmMs: 0 });
  b.update(S('bbbb'), 0);
  assert.equal(b.update(S('rrrr'), 1000), 'Bearish');
  assert.equal(b.lost, null);
  // a timeframe without a reading, or data that is not live, loses nothing
  const c = new AlignAlert({ rearmMs: 30_000, confirmMs: 0 });
  c.update(S('bbbb'), 0);
  for (let t = 1000; t < 100_000; t += 1000) { c.update(S('bbbn'), t); assert.equal(c.lost, null); }
  for (let t = 100_000; t < 200_000; t += 1000) { c.update(S('eeee'), t, false); assert.equal(c.lost, null); }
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

test('the entry sound waits until all four have agreed for 12 s; a shorter alignment stays silent', () => {
  const a = new AlignAlert();
  assert.equal(CONFIRM_MS, 12_000);
  assert.equal(a.update(S('bbbb'), 0), null);
  assert.equal(a.update(S('bbbe'), 5000), null); // broke after 5 s: no sound
  assert.equal(a.update(S('bbbb'), 6000), null);
  assert.equal(a.update(S('bbbb'), 17_000), null);
  assert.equal(a.update(S('bbbb'), 18_000), 'Bullish'); // 12 s since 6 s
  assert.equal(a.update(S('bbbb'), 19_000), null);
  // an alignment already standing for a minute (window opened late) rings at once
  const b = new AlignAlert();
  assert.equal(b.update(S('rrrr'), 100_000, true, 60_000), 'Bearish');
});

test('the opposite alignment rings at once', () => {
  const a = new AlignAlert({ confirmMs: 0 });
  assert.equal(a.update(S('bbbb'), 0), 'Bullish');
  assert.equal(a.update(S('rrrb'), 1000), null);
  assert.equal(a.update(S('rrrr'), 2000), 'Bearish');
  assert.equal(a.update(S('rrrr'), 3000), null);
});

test('no sound, and no re-arming, while the data is not live', () => {
  const a = new AlignAlert({ rearmMs: 30_000, confirmMs: 0 });
  assert.equal(a.update(S('bbbb'), 0, false), null);
  assert.equal(a.update(S('bbbb'), 1000, true), 'Bullish');
  assert.equal(a.update(S('eeee'), 2000, false), null);
  assert.equal(a.update(S('eeee'), 100_000, false), null);
  assert.equal(a.update(S('bbbb'), 101_000, true), null);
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

test('sound: unlocked by the tap, rising for Bullish, falling for Bearish', () => {
  const { Ctx, made } = fakeAudio();
  const chime = new Chime(Ctx);
  assert.equal(chime.ready, false);
  assert.equal(chime.play('Bullish'), false); // not unlocked yet: nothing to play on
  assert.equal(chime.unlock(), true);
  assert.equal(chime.ready, true);
  assert.equal(chime.unlock(), true);
  assert.equal(made.length, 1); // one audio context, reused
  assert.equal(chime.play('Bullish'), true);
  const freqs = (from) => made[0].oscs.slice(from).map((o) => o.frequency.events[0][1]);
  const bull = freqs(0);
  assert.equal(bull.length, 3);
  assert.ok(bull[0] < bull[1] && bull[1] < bull[2]);
  assert.equal(chime.play('Bearish'), true);
  const bear = freqs(3);
  assert.ok(bear[0] > bear[1] && bear[1] > bear[2]);
  assert.equal(chime.play('Balanced'), false);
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
  assert.equal(wide.cols, 2); // 16:9: H8 H4 / H1 M15
  assert.equal(pipLayout(...Object.values(pictureSize(0.5625)), 80).cols, 1); // tall: four rows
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
  const live = pipModel(TIMEFRAME_ORDER.map((id, i) => infoOf(i % 2 ? down : up, id)));
  const aligned = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  const empty = pipModel(TIMEFRAME_ORDER.map(emptyInfo));
  // long texts on purpose: a big move, the longest bias word, a caution on every cell, the widest level badges
  const wide = { support: { score: 100, key: 'vstrong' }, resistance: { score: 100, key: 'vstrong' } };
  const long = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id, { sr: wide })));
  for (const f of long.frames) Object.assign(f, { bias: 'BALANCED', change: '-$12,345', agree: '▲100% =100% ▼100%', vel: { text: '▼-100', tone: 'bear' }, flag: { text: 'TURN?', tone: 'warn' } });
  const soft = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  soft.frames.forEach((f, i) => Object.assign(f, { flag: { text: 'EARLY', tone: 'warn', soft: true }, live: i !== 3 }));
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
  for (const id of TIMEFRAME_ORDER) assert.ok(all.includes(id), `${id} label`);
  assert.ok(all.includes('BULLISH') && all.includes('BEARISH'));
  assert.ok(all.some((t) => /^MIXED/.test(t)));
  assert.ok(all.some((t) => /^DN \d+%$/.test(t)) && all.some((t) => /^UP \d+%$/.test(t)));
  assert.ok(all.some((t) => t.startsWith('±$')), 'the move still to come');
  assert.ok(all.some((t) => /^\d+% agree$/.test(t)));
  assert.ok(!all.some((t) => /%$/.test(t) && /\$/.test(t)), 'no % beside the dollar change');
  assert.ok(all.includes('LIVE'));
  assert.ok(checkDrawing(aligned, 16 / 9, 80, 'banner').texts.some((t) => t.str === '▲ ALL 4 BULLISH'));
});

// ---------- VideoPip: the tap, the redraw and the sound ----------
function fakeChime() {
  return { unlocked: 0, played: [], get ready() { return this.unlocked > 0; }, unlock() { this.unlocked++; return true; }, play(side) { this.played.push(side); return true; } };
}

test('floating window: sound unlocked in the tap, rings once when all four agree', async () => {
  let t = 0;
  let infos = TIMEFRAME_ORDER.map((id, i) => infoOf(i === 3 ? down : up, id));
  const chime = fakeChime();
  const changes = [];
  const pip = new VideoPip({}, (on) => changes.push(on), { source: () => infos, chime, now: () => t });
  try {
  assert.deepEqual([pip.canvas.width, pip.canvas.height], [1280, 720]);
  assert.ok(pip.canvas.ctx.texts.some((x) => x.str === 'H8')); // drawn before the tap

  const opening = pip.open();
  assert.equal(chime.unlocked, 1); // in the click itself, before any await
  await opening;
  assert.equal(pip.active, true);
  assert.deepEqual(changes, [true]);
  assert.deepEqual(chime.played, []); // M15 is Bearish: not all four agree

  t += 1000;
  infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  pip.refresh();
  assert.deepEqual(chime.played, []); // all four agree, not yet for 12 s
  for (let k = 0; k < 24; k++) { t += 500; pip.refresh(); }
  assert.deepEqual(chime.played, ['Bullish']);
  for (let k = 0; k < 20; k++) { t += 500; pip.refresh(); }
  assert.deepEqual(chime.played, ['Bullish']); // once, not again and again

  // a broken data source still draws instead of stopping the window
  pip.source = () => { throw new Error('boom'); };
  t += 1000;
  pip.refresh();
  assert.ok(pip.canvas.ctx.texts.some((x) => x.str === 'WAITING FOR DATA'));

  await pip.close();
  assert.equal(pip.active, false);
  assert.deepEqual(changes, [true, false]);
  pip.source = () => infos;
  t += 1000;
  pip.refresh(); // closed: no sound
  assert.deepEqual(chime.played, ['Bullish']);
  } finally {
    await pip.close(); // never leave its timer running
  }
});

test('floating window: already aligned when opened = one sound; refreshes are throttled', async () => {
  let t = 0;
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(down, id));
  const chime = fakeChime();
  const pip = new VideoPip({}, () => {}, { source: () => infos, chime, now: () => t });
  try {
  // the page saw them agree for 15 s before the window was opened (observe)
  for (let k = 0; k < 30; k++) { t += 500; pip.observe(); }
  await pip.open();
  assert.deepEqual(chime.played, ['Bearish']);
  const before = pip.canvas.ctx.calls.length;
  pip.refresh(); // same instant: skipped
  assert.equal(pip.canvas.ctx.calls.length, before);
  t += 250;
  pip.refresh(); // nothing on the picture changed: not painted again
  assert.equal(pip.canvas.ctx.calls.length, before);
  infos[3] = { ...infos[3], progress: infos[3].progress + 0.001 };
  t += 250;
  pip.refresh(); // the candle moved on (its progress bar): painted
  assert.ok(pip.canvas.ctx.calls.length > before);
  assert.equal(pip.aspect, 16 / 9);
  await pip.close();
  // re-opening starts a fresh alert: the sound plays again for the same alignment
  await pip.open();
  assert.deepEqual(chime.played, ['Bearish', 'Bearish']);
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

test('Dashboard.pipInfo: meter model, change and time left of its own candle', () => {
  const snap = up;
  const fake = {
    tf: TIMEFRAMES.H1, snap, master: { model: masterBias(snap, null, 'H1') },
    market: { now: () => snap.openTime + 900_000 }, feed: { state: 'Live', stateTone: 'bull', live: true },
  };
  fake.nearest = SR;
  fake.levelPos = { net: 37, toSupport: 4, toResistance: 9 }; // as the dashboard's LevelTracker left it
  const info = Dashboard.prototype.pipInfo.call(fake);
  assert.equal(info.id, 'H1');
  assert.equal(info.progress, 0.25);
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
  assert.equal(all.filter((t) => t === '▲+12').length, 2);
  assert.equal(all.filter((t) => t === '▼-20').length, 2);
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
  infos[3] = { ...infos[3], live: false, state: 'Syncing', stateTone: 'warn' };
  const m = pipModel(infos);
  assert.equal(m.state, 'Syncing');
  assert.equal(m.priceLive, true); // taken from a live timeframe
  const c = checkDrawing(m, 16 / 9, 80, 'dim');
  const label = (id) => c.texts.find((t) => t.str === id);
  assert.equal(label('H8').alpha, 1);
  assert.equal(label('H1').alpha, 1);
  assert.ok(label('M15').alpha < 0.6);
  const offline = pipModel(TIMEFRAME_ORDER.map((id) => ({ ...infoOf(up, id), live: false, state: 'Offline', stateTone: 'bear' })));
  assert.equal(offline.priceLive, false);
  const d = checkDrawing(offline, 16 / 9, 80, 'offline');
  assert.notEqual(d.texts.find((t) => t.str === offline.price).color, '#eef1f7');
  for (const id of TIMEFRAME_ORDER) assert.ok(d.texts.find((t) => t.str === id).alpha < 0.6);
});

test('floating window: the alignment that sounded, really lost, plays the "lost" beep once', async () => {
  let t = 0;
  let infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  const chime = fakeChime();
  const pip = new VideoPip({}, () => {}, { source: () => infos, chime, now: () => t });
  try {
    for (let k = 0; k < 30; k++) { t += 500; pip.observe(); }
    await pip.open();
    assert.deepEqual(chime.played, ['Bullish']);
    infos = TIMEFRAME_ORDER.map((id, i) => infoOf(i === 2 ? down : up, id)); // H1 turns Bearish
    for (let k = 0; k < 70; k++) { t += 500; pip.refresh(); }
    assert.deepEqual(chime.played, ['Bullish', 'Lost']);
    for (let k = 0; k < 40; k++) { t += 500; pip.refresh(); }
    assert.deepEqual(chime.played, ['Bullish', 'Lost']);
    infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
    for (let k = 0; k < 25; k++) { t += 500; pip.refresh(); }
    assert.deepEqual(chime.played, ['Bullish', 'Lost', 'Bullish']);
  } finally {
    await pip.close();
  }
});

test('sound: the "lost" beep is two low notes on one pitch', () => {
  const { Ctx, made } = fakeAudio();
  const chime = new Chime(Ctx);
  chime.unlock();
  assert.equal(chime.play('Lost'), true);
  const f = made[0].oscs.map((o) => o.frequency.events[0][1]);
  assert.equal(f.length, 2);
  assert.equal(f[0], f[1]);
  assert.ok(f[0] < 523.25);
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
  assert.equal(frameOf(emptyInfo('H1')).closeRough, false);
  // drawn: "~" texts, the bar at lower opacity, nothing cut or overlapping
  const model = pipModel(TIMEFRAME_ORDER.map((id) => ({ ...infoOf(up, id), model: { ...infoOf(up, id).model, closeN: 40 } })));
  for (const aspect of SHAPES) {
    const c = checkDrawing(model, aspect, 80, `rough ${aspect.toFixed(2)}`);
    assert.ok(c.texts.some((t) => t.str === 'UP ~68%'));
  }
});

test('sound: with a caution, the same direction in two soft notes', () => {
  const { Ctx, made } = fakeAudio();
  const chime = new Chime(Ctx);
  chime.unlock();
  const peak = (o) => Math.max(...o.gain.events.filter((e) => e[0] === 'ramp').map((e) => e[1]));
  const played = (name) => {
    const from = made[0].oscs.length;
    assert.equal(chime.play(name), true);
    return made[0].oscs.slice(from);
  };
  const gains = [];
  const orig = made[0].createGain.bind(made[0]);
  made[0].createGain = () => { const g = orig(); gains.push(g); return g; };
  const clean = played('Bullish'), cleanGains = gains.splice(0);
  const soft = played('BullishCaution'), softGains = gains.splice(0);
  assert.equal(clean.length, 3);
  assert.equal(soft.length, 2);
  const f = (list) => list.map((o) => o.frequency.events[0][1]);
  assert.ok(f(soft)[0] < f(soft)[1]); // still rising = Bullish
  assert.ok(Math.max(...softGains.map(peak)) < Math.max(...cleanGains.map(peak))); // quieter
  const bear = played('BearishCaution');
  assert.equal(bear.length, 2);
  assert.ok(f(bear)[0] > f(bear)[1]); // falling = Bearish
  for (const key of ['Bullish', 'Bearish', 'BullishCaution', 'BearishCaution', 'Lost']) assert.ok(SOUNDS[key], key);
});

test('floating window: all four agree with a caution on screen = the soft sound and a yellow outline', async () => {
  let t = 0;
  const base = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  // H1: fast sections turning: TURN? on that cell
  let infos = base.map((info, i) => (i === 2 ? { ...info, model: { ...info.model, turning: true } } : info));
  const chime = fakeChime();
  const pip = new VideoPip({}, () => {}, { source: () => infos, chime, now: () => t });
  try {
    await pip.open();
    assert.deepEqual(chime.played, [], 'not before the alignment has stood 12 s');
    for (let k = 0; k < 25; k++) { t += 500; pip.refresh(); }
    assert.deepEqual(chime.played, ['BullishCaution']);
    assert.equal(pip.alertCaution, true);
    // still all four: no second sound when the caution clears
    infos = base;
    for (let k = 0; k < 10; k++) { t += 500; pip.refresh(); }
    assert.deepEqual(chime.played, ['BullishCaution']);
    await pip.close();
    // a clean alignment, already standing: the full three-note sound at once
    await pip.open();
    assert.deepEqual(chime.played, ['BullishCaution', 'Bullish']);
    assert.equal(pip.alertCaution, false);
  } finally {
    await pip.close();
  }
});

test('floating window: EARLY alone does not soften the sound (it comes from the clock)', async () => {
  let t = 0;
  const infos = TIMEFRAME_ORDER.map((id, i) => {
    const info = infoOf(up, id);
    return i === 2 ? { ...info, model: { ...info.model, early: true, caution: 'Early in the candle: low reliability.' } } : info;
  });
  const chime = fakeChime();
  const pip = new VideoPip({}, () => {}, { source: () => infos, chime, now: () => t });
  try {
    await pip.open();
    for (let k = 0; k < 25; k++) { t += 500; pip.refresh(); }
    assert.deepEqual(chime.played, ['Bullish']);
    assert.equal(pip.alertCaution, false);
  } finally {
    await pip.close();
  }
});

test('banner outline after a sound: white, or yellow when the alignment came with a caution', () => {
  const aligned = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  const strokeColors = (flash) => {
    const c = recorder();
    const seen = [];
    const stroke = c.stroke;
    c.stroke = () => { seen.push(c.strokeStyle); stroke(); };
    drawPip(c, aligned, { width: 1280, height: 720, radius: 80, flash });
    return seen;
  };
  assert.equal(strokeColors(true)[0], '#eef1f7');
  assert.equal(strokeColors('caution')[0], '#f5b942');
  assert.notEqual(strokeColors(false)[0], '#f5b942');
});

// ---------- how long all four have agreed ----------
test('alignment age: "2:15" below an hour, "1h05m" above, "≥" when the start was not seen', () => {
  assert.equal(ageText(0), '0:00');
  assert.equal(ageText(45.9), '0:45');
  assert.equal(ageText(135), '2:15');
  assert.equal(ageText(3599), '59:59');
  assert.equal(ageText(3600), '1h00m');
  assert.equal(ageText(3900), '1h05m');
  assert.equal(ageText(135, false), '≥2:15');
  assert.equal(ageText(null), '');
  const fr = (side) => ({ side });
  const bull = ['Bullish', 'Bullish', 'Bullish', 'Bullish'].map(fr);
  const a = alignBanner(bull, { side: 'Bullish', sec: 135, exact: true });
  assert.equal(a.text, '▲ ALL 4 BULLISH · 2:15');
  assert.equal(a.short, '▲ ALL 4 · 2:15');
  assert.equal(a.tiny, '▲ 2:15');
  assert.equal(a.since, '2:15');
  const b = alignBanner(['Bearish', 'Bearish', 'Bearish', 'Bearish'].map(fr), { side: 'Bearish', sec: 40, exact: false });
  assert.equal(b.short, '▼ ALL 4 · ≥0:40');
  // an age of another side, or no alignment: no age
  assert.equal(alignBanner(bull, { side: 'Bearish', sec: 40, exact: true }).text, '▲ ALL 4 BULLISH');
  assert.equal(alignBanner(['Bullish', 'Bullish', 'Bullish', 'Balanced'].map(fr), { side: 'Bullish', sec: 40, exact: true }).text, 'MIXED ▲3 ▼0 =1');
  assert.equal(alignBanner(bull).text, '▲ ALL 4 BULLISH');
});

test('alignment age: timed from the moment all four turned, a flicker does not restart it', () => {
  const g = new AlignAge();
  let t = 0;
  assert.equal(g.update(S('bbre'), t), null);
  t += 1000;
  assert.deepEqual(g.update(S('bbbb'), t), { side: 'Bullish', sec: 0, exact: true });
  t += 135_000;
  assert.deepEqual(g.update(S('bbbb'), t), { side: 'Bullish', sec: 135, exact: true });
  // M15 Balanced for 20 s, then back: the same alignment, the clock goes on
  for (let k = 0; k < 20; k++) { t += 1000; assert.equal(g.update(S('bbbe'), t), null); }
  t += 1000;
  assert.equal(g.update(S('bbbb'), t).sec, 156);
  // a new candle (no reading yet) is not a change, however long it lasts
  for (let k = 0; k < 60; k++) { t += 1000; g.update(S('bbbn'), t); }
  t += 1000;
  assert.equal(g.update(S('bbbb'), t).sec, 217);
  // a real change for 30 s ends it; the next alignment starts from 0:00
  for (let k = 0; k < 31; k++) { t += 1000; g.update(S('bbbr'), t); }
  t += 1000;
  assert.deepEqual(g.update(S('bbbb'), t), { side: 'Bullish', sec: 0, exact: true });
  // the opposite alignment starts its own clock at once
  t += 5000;
  assert.deepEqual(g.update(S('rrrr'), t), { side: 'Bearish', sec: 0, exact: true });
});

test('alignment age: "≥" when already aligned when first seen, or after the data was out of sight', () => {
  const g = new AlignAge();
  let t = 0;
  // the page has just opened and all four already agree: it began then or earlier
  assert.deepEqual(g.update(S('bbbb'), t), { side: 'Bullish', sec: 0, exact: false });
  t += 90_000;
  assert.deepEqual(g.update(S('bbbb'), t), { side: 'Bullish', sec: 90, exact: false });
  // timeframes getting their first reading one by one are not "seen off the side"
  const h = new AlignAge();
  h.update(S('nnnn'), 0);
  h.update(S('bbnn'), 1000);
  assert.equal(h.update(S('bbbb'), 2000).exact, false);
  // not live: nothing starts, nothing ends
  const k = new AlignAge();
  k.update(S('bbre'), 0);
  assert.equal(k.update(S('bbbb'), 1000, false), null);
  assert.equal(k.side, null);
  // a short pause of the data (M15 resyncing at its new candle) keeps what was seen
  assert.equal(k.update(S('bbbb'), 3000).exact, true);
  for (let j = 0; j < 40; j++) k.update(S('rrrr'), 4000 + j * 1000, false);
  assert.equal(k.side, 'Bullish');
  // out of sight longer than 30 s: an alignment found after it may have begun unseen
  const m = new AlignAge();
  m.update(S('bbre'), 0);
  assert.equal(m.update(S('bbbb'), 60_000).exact, false);
});

test('floating window: the age keeps counting while the window is closed, and is drawn in the banner', async () => {
  let t = 0;
  let infos = TIMEFRAME_ORDER.map((id, i) => infoOf(i === 3 ? down : up, id));
  const chime = fakeChime();
  const pip = new VideoPip({}, () => {}, { source: () => infos, chime, now: () => t });
  try {
    const drawn = () => pip.canvas.ctx.calls.length;
    const before = drawn();
    t += 1000; pip.observe();
    infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id)); // all four agree, window closed
    t += 1000; pip.observe();
    t += 100; pip.observe(); // throttled like the redraw
    for (let k = 0; k < 270; k++) { t += 500; pip.observe(); }
    assert.equal(drawn(), before, 'closed: nothing drawn');
    assert.deepEqual(chime.played, []);
    await pip.open();
    // the sound plays on opening, but the banner shows that this alignment is 2:15 old
    assert.deepEqual(chime.played, ['Bullish']);
    const banner = pip.canvas.ctx.texts.filter((x) => x.str.startsWith('▲ ALL 4')).at(-1);
    assert.match(banner.str, /· 2:15$/);
    t += 60_000; pip.refresh();
    assert.match(pip.canvas.ctx.texts.filter((x) => x.str.startsWith('▲ ALL 4')).at(-1).str, /· 3:15$/);
    // closing and opening again does not restart the clock (the sound does play again)
    await pip.close();
    t += 5000; pip.observe();
    await pip.open();
    assert.deepEqual(chime.played, ['Bullish', 'Bullish']);
    assert.match(pip.canvas.ctx.texts.filter((x) => x.str.startsWith('▲ ALL 4')).at(-1).str, /· 3:20$/);
  } finally {
    await pip.close();
  }
});

test('banner with its age: fits at every shape and never loses the age', () => {
  const aligned = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  const long = { ...aligned, align: alignBanner(aligned.frames, { side: 'Bullish', sec: 12 * 3600 + 300, exact: false }) };
  assert.equal(long.align.text, '▲ ALL 4 BULLISH · ≥12h05m');
  for (const aspect of SHAPES) {
    for (const radius of [0, 90]) {
      const c = checkDrawing(long, aspect, radius, `age ${aspect.toFixed(2)} r${radius}`);
      const banner = c.texts.find((x) => x.str.startsWith('▲'));
      assert.ok(banner, `banner at ${aspect.toFixed(2)}`);
      assert.match(banner.str, /^▲( ALL 4( BULLISH)? ·)? ≥12h05m$/);
    }
  }
  // the usual 16:9 window: the user's example, at a readable size
  const m = { ...aligned, align: alignBanner(aligned.frames, { side: 'Bullish', sec: 135, exact: true }) };
  const L = pipLayout(1280, 720, 80);
  const c = checkDrawing(m, 16 / 9, 80, 'age 16:9');
  const banner = c.texts.find((x) => x.str.startsWith('▲ ALL 4'));
  assert.match(banner.str, /^▲ ALL 4( BULLISH)? · 2:15$/);
  assert.ok(banner.size >= 0.15 * L.unit, `banner ${banner.size.toFixed(1)}px`);
});

// ---------- the last 10% of the candle ----------
test('last 10% of the candle: the progress bar turns yellow (no countdown is drawn)', () => {
  assert.equal(LATE, 0.9);
  const at = (progress) => frameOf(infoOf(up, 'H1', { progress, remainingSec: 3600 * (1 - progress) }));
  assert.equal(at(0.25).late, false);
  assert.equal(at(0.899).late, false);
  assert.equal(at(0.9).late, true);
  assert.equal(at(1).late, true);
  assert.equal(frameOf(emptyInfo('M15')).late, false);
  const infos = TIMEFRAME_ORDER.map((id) => infoOf(up, id));
  infos[3] = { ...infos[3], progress: 0.95, remainingSec: 45 }; // M15: 45 s left
  const model = pipModel(infos);
  for (const aspect of [16 / 9, 1]) {
    const c = recorder();
    const fills = [];
    const fill = c.fill;
    c.fill = () => { fills.push(c.fillStyle); fill(); };
    drawPip(c, model, { width: pictureSize(aspect).width, height: pictureSize(aspect).height, radius: 80 });
    assert.ok(!c.texts.some((x) => /^\d+:\d\d$|^\d+h\d\dm$/.test(x.str)), `no time left drawn at ${aspect}`);
    // progress bars: three blue, one yellow
    assert.equal(fills.filter((x) => x === '#5b9dff').length, 3);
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
    const cell = L.cells[0];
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
    assert.ok(s.y0 > mine.find((t) => t.str === 'H8').y1 && s.y0 < score.y1, 'under the gauge, level with the score');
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
  const cell = L.cells[0];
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
        assert.equal(c.texts.filter((t) => t.str === 'E').length, 4);
        assert.equal(c.texts.filter((t) => t.str === 'I').length, 4);
      }
    }
  }
  const none = checkDrawing(models[1], 16 / 9, 80, 'none');
  assert.equal(none.texts.filter((t) => t.str === '—').length, 8); // support and resistance of four cells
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
  const f = frameOf(infoOf(up, 'H1', { sr: { support: { score: 72, key: 'strong', price: p - 100 }, resistance: { score: 41, key: 'weak', price: p + 300 } } }));
  assert.ok(Math.abs(f.level.net - 50) < 1e-9);
  assert.equal(frameOf(infoOf(up, 'H1', { sr: { support: SR.support, resistance: null } })).level, null);
  assert.equal(frameOf(emptyInfo('H1')).level, null);
  // shown only: the model of the meter is the same with or without it
  const a = frameOf(infoOf(up, 'H1', { sr: null })), b = frameOf(infoOf(up, 'H1'));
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

/** The cyan and white triangles of the first cell, the level at `net` and the white one at `white`. */
function drawnTriangles(net, white) {
  const m = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
  for (const f of m.frames) Object.assign(f, { level: { net, toSupport: 1, toResistance: 1 }, pointer: white == null ? null : { net: white, tone: 'bull' } });
  const c = pathRecorder();
  const L = drawPip(c, m, { ...pictureSize(16 / 9), radius: 80 });
  const [, cx, cy, R] = c.calls.find(([n, , , , a]) => n === 'arc' && Math.abs(a - Math.PI) < 1e-9); // the red zone of cell 1
  const u = L.unit, inner = R - (0.075 * u) / 2;
  const cyan = c.paths.filter((p) => p.fills.includes(COLORS.level));
  const whites = c.paths.filter((p) => p.pts.length === 3 && p.fills.includes(COLORS.text) && p.strokes.length); // not the needle
  return { c, cx, cy, R, u, inner, cyan, white: whites[0] };
}

test('polyGap: the gap between two convex polygons, 0 when they touch, overlap or cross', () => {
  const sq = (x, y, k = 1) => [[x, y], [x + k, y], [x + k, y + k], [x, y + k]];
  assert.equal(polyGap(sq(0, 0), sq(3, 0)), 2);
  assert.ok(Math.abs(polyGap(sq(0, 0), sq(2, 2)) - Math.SQRT2) < 1e-12, 'corner to corner');
  assert.equal(polyGap(sq(0, 0), sq(0.5, 0.5)), 0, 'overlap');
  assert.equal(polyGap(sq(0, 0, 4), sq(1, 1)), 0, 'one inside the other');
  assert.equal(polyGap(sq(0, 0), [[1, 0.5], [2, 0], [2, 1]]), 0, 'touching');
  // two triangles crossing with no corner inside the other (a six-pointed star)
  const up3 = [[0, 0], [6, 0], [3, 5.2]], down3 = [[0, 3.5], [6, 3.5], [3, -1.7]];
  assert.equal(polyGap(up3, down3), 0, 'crossing');
  assert.ok(polyGap(up3, sq(10, 10)) > 0, 'apart');
});

test('cyan level triangle beside the white one: a step back toward the centre, just enough that the two never cover each other', () => {
  const tipOf = (d) => Math.hypot(d.cyan[0].pts[0][0] - d.cx, d.cyan[0].pts[0][1] - d.cy);
  let partial = 0;
  for (const net of [-100, -60, -20, 0, 20, 60, 100]) {
    for (const off of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 17, 20, 40]) {
      for (const white of [net + off, net - off].filter((w) => w >= -100 && w <= 100)) {
        const d = drawnTriangles(net, white);
        const pad = d.cyan[0].strokes[0].width / 2, wpad = d.white.strokes[0].width * 1.2; // round halo, mitred outline
        const gap = polyGap(d.cyan[0].pts, d.white.pts), back = (d.inner - tipOf(d)) / d.u, label = `level ${net} white ${white}`;
        assert.ok(gap >= pad + wpad - 1e-9, `${label}: on the white one`);
        assert.ok(back >= -1e-9 && back <= LEVEL_BACK + 1e-9, `${label}: back ${back}`);
        // just enough: one step (0.002 u) closer to the band it would reach the white one
        if (back > 1e-9 && back < LEVEL_BACK - 1e-9) {
          partial++;
          assert.ok(gap < pad + wpad + 0.0025 * d.u, `${label}: further back than needed`);
        }
        if (off === 0) assert.ok(back > 0.03, `${label}: tip to tip, a step back`);
        if (off >= 40) assert.ok(back < 1e-9, `${label}: on the band`);
      }
    }
  }
  assert.ok(partial > 5, 'the white one near but not on it: part of the step');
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

test('cyan level triangle on the arc from inside: its angle, its tip on the band, hidden without both levels, never white', () => {
  assert.notEqual(COLORS.level, COLORS.text);
  for (const net of [-100, -50, 0, 37, 100]) {
    // alone, or with the white triangle far off: the tip right on the band's inner edge, as the
    // white one sits on the band from outside (it was 0.04 u short of it)
    for (const white of [null, net > 0 ? -100 : 100]) {
      const { c, cx, cy, inner, cyan } = drawnTriangles(net, white);
      assert.equal(cyan.length, 4, 'one per cell');
      // drawn before the zones: the band stays whole over its halo, the cyan tip right against it
      assert.ok(c.paths.indexOf(cyan[0]) < c.paths.findIndex((p) => p.strokes.some((x) => x.color === COLORS.bear)), 'under the band');
      const tri = cyan[0].pts;
      // its tip points out at the arc, at the angle of `net` (−100 left … +100 right)
      const a = Math.PI + ((net + 100) / 200) * Math.PI;
      const tipR = Math.hypot(tri[0][0] - cx, tri[0][1] - cy);
      assert.ok(Math.abs(Math.atan2(tri[0][1] - cy, tri[0][0] - cx) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-9, `${net}`);
      assert.ok(Math.abs(tipR - inner) < 1e-6, `${net} ${white}: on the band's inner edge`);
      assert.ok(tri.slice(1).every(([x, y]) => Math.hypot(x - cx, y - cy) < tipR), 'inside the arc, pointing out');
      assert.deepEqual(cyan[0].strokes.map((s) => s.join), ['round'], 'a dark halo under the fill, round joins');
    }
  }
  // no level on one side: no cyan triangle (the badge shows "—")
  const none = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id, { sr: { support: SR.support, resistance: null } })));
  const c = pathRecorder();
  drawPip(c, none, { ...pictureSize(16 / 9), radius: 80 });
  assert.equal(c.paths.filter((p) => p.fills.includes(COLORS.level)).length, 0);
});

test('R / S badges just under the arc ends, lower only where a triangle reaches, never on a triangle', () => {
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
        // triangles as drawn, each with how far its outline reaches (white: mitred, cyan: its halo)
        const tris = c.paths.filter((p) => p.pts.length === 3 && p.strokes.length && (p.fills.includes(COLORS.text) || p.fills.includes(COLORS.level)))
          .map((p) => ({ pts: p.pts, pad: p.fills.includes(COLORS.level) ? p.strokes[0].width / 2 : p.strokes[0].width * 1.2 }));
        assert.equal(tris.length, 4 * ((white != null) + (level != null)));
        const badges = badgeBoxes(c, u, ['100', '8']);
        assert.equal(badges.length, 8, 'R and S in each cell');
        zones.forEach(([, cx, gy]) => {
          const mine = badges.filter((b) => b.x1 > cx - 0.45 * u && b.x0 < cx + 0.45 * u && b.y0 > gy - 0.1 * u && b.y0 < gy + 0.2 * u);
          assert.equal(mine.length, 2);
          const own = tris.filter((t) => t.pts.every(([x, y]) => Math.abs(x - cx) < 0.5 * u && Math.abs(y - gy) < 0.5 * u));
          assert.equal(own.length, (white != null) + (level != null));
          for (const b of mine) {
            const label = `${aspect.toFixed(2)} white ${white} level ${level}`;
            // never on a triangle: everything a triangle reaches over the badge's width is above it
            assert.ok(lowestIn(own, b.x0, b.x1) <= b.y0 + 1e-6, `${label}: badge on a triangle`);
            // closer to the arc than before (0.065 u), unless a triangle reaches into the corner
            const pushed = lowestIn(own, b.x0, b.x1) > gy + SR_TOP * u - 0.01 * u;
            if (!pushed) assert.ok(Math.abs(b.y0 - (gy + SR_TOP * u)) < 1e-6 && SR_TOP < 0.065, `${label}: just under the arc end`);
            if (white == null || Math.abs(white) < 90) assert.ok(b.y0 < gy + 0.065 * u - 1e-6, `${label}: closer than before`);
            assert.ok(b.y0 > gy, `${label}: below the arc end`);
          }
        });
      }
    }
  }
});

test('the badges step down while the white triangle is near an end; the level triangle at an end half as far', () => {
  const tops = (white, level) => {
    const m = pipModel(TIMEFRAME_ORDER.map((id) => infoOf(up, id)));
    for (const f of m.frames) Object.assign(f, { pointer: white == null ? null : { net: white, tone: 'bear' }, level: level == null ? null : { net: level } });
    const c = pathRecorder();
    const L = drawPip(c, m, { ...pictureSize(16 / 9), radius: 80 });
    u = L.unit;
    const b = badgeBoxes(c, L.unit);
    assert.equal(b.length, 8);
    return b.map((x) => x.y0);
  };
  let u = 0;
  const free = tops(null, null);
  const near = (a, b, d) => a.every((y, i) => Math.abs(y - b[i]) <= d * u);
  assert.deepEqual(tops(0, 0), free);
  assert.deepEqual(tops(-80, 60), free);
  // the level triangle sits on the band now: at an end its corner reaches a little into the
  // badge's corner (about 0.022 u lower, half of the white one's 0.044 u); short of ±90, not at all
  for (const [w, l] of [[-80, 100], [80, -100], [null, 100], [null, -100]]) assert.ok(near(tops(w, l), free, 0.025), `${w} ${l}`);
  for (const l of [-90, -60, 0, 60, 90]) assert.deepEqual(tops(null, l), free, `${l}`);
  // the white triangle at an end: that side's badge moves down (to about where it was before:
  // 0.065 u under the arc end, i.e. 0.035 u lower), the other side's stays
  const left = tops(-100, null), right = tops(100, null);
  assert.ok(left.filter((y, i) => y > free[i] + 0.02 * u).length === 4 && right.filter((y, i) => y > free[i] + 0.02 * u).length === 4);
  assert.notDeepEqual(left, right);
});
