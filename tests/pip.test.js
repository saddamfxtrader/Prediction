import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The phone's floating window (video Picture-in-Picture): the 5-minute decision model, the
 * signal sound, the layout and the drawing. The drawing runs on a fake 2D context that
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
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, baseline: this.textBaseline });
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


const { pipModel, timeLeft, dollars, stateOf, entryOf, minWin } = await import('../src/ui/pipModel.js');
const { drawPip, pipLayout, cornerPad, CORNER_CSS } = await import('../src/ui/pipDraw.js');
const { Chime } = await import('../src/ui/chime.js');
const { VideoPip, pictureSize, windowCssWidth } = await import('../src/ui/videoPip.js');
const { PREDICT } = await import('../src/config.js');

const T = Date.UTC(2026, 11, 5, 15, 0, 0);
const LIVE = { connection: 'live', synced: true, live: true };
const features = { values: { trend15: 1.24, trend60: -0.41 }, sigma: 0.0008, z: 0.62 };

/** A predictor read() for a given display state. */
function readOf(state, { p = 0.63, elapsedSec = 108, live = true, reason = null, model = 'fitted' } = {}) {
  const side = p >= 0.5 ? 'UP' : 'DOWN', pSide = Math.max(p, 1 - p), be = 0.5;
  const display = { state, reason, p, side, pSide, edge: pSide - be, breakEven: be, maxPrice: pSide - PREDICT.minEdge };
  return {
    openTime: T, strike: 91_200, price: 91_234.4, diff: 34.4, sigmaMove: 0.62,
    elapsedSec, remainingSec: 300 - elapsedSec, live,
    pred: { p, features }, raw: display, display,
    payout: 1, entry: PREDICT.entry, model,
  };
}
const strings = (o) => Object.values(o).flatMap((v) => (v && typeof v === 'object' ? strings(v) : typeof v === 'string' ? [v] : []));

test('short texts: time left and dollar change', () => {
  assert.equal(timeLeft(192), '03:12');
  assert.equal(timeLeft(0), '00:00');
  assert.equal(timeLeft(-5), '00:00');
  assert.equal(timeLeft(null), '--:--');
  assert.equal(dollars(34.4), '+$34');
  assert.equal(dollars(-1234.6), '-$1,235');
  assert.equal(dollars(0.2), '$0');
  assert.equal(dollars(NaN), 'N/A');
});

test('Win ≥ for 1 USDT matches the most to pay (Binance One-Tap shows Win)', () => {
  assert.equal(minWin(0.5), '2.00');
  assert.equal(minWin(0.579), '1.76'); // floored to 57¢ first: never looks cheaper than shown
  assert.equal(minWin(0.88), '1.14');
  assert.equal(minWin(0.001), '100.00');
});

test('connection state and entry window', () => {
  assert.equal(stateOf(null).text, 'CONNECTING');
  assert.equal(stateOf({ connection: 'offline' }).text, 'OFFLINE');
  assert.equal(stateOf({ connection: 'live', synced: false }).text, 'SYNCING');
  assert.equal(stateOf({ connection: 'live', synced: true, live: false }).text, 'STALE');
  assert.equal(stateOf(LIVE).text, 'LIVE');
  const e = { fromSec: 5, toSec: 240 };
  assert.equal(entryOf(2, e).text, 'OPENING');
  assert.equal(entryOf(100, e).text, 'ENTRY 02:20');
  assert.equal(entryOf(100, e).open, true);
  assert.equal(entryOf(250, e).text, 'ENTRY CLOSED');
  assert.equal(entryOf(null, e).open, false);
});

test('UP: big green decision, probability, edge over break-even, most to pay, context', () => {
  const m = pipModel(readOf('UP'), LIVE);
  assert.equal(m.live, true);
  assert.deepEqual(m.decision, { text: 'UP', tone: 'bull' });
  assert.equal(m.prob, '63% UP');
  assert.equal(m.edge, 'edge +13 · need 50%');
  assert.equal(m.maxPrice, 'buy ≤ 57¢ · Win ≥ 1.76'); // 1 USDT at 57¢ returns 1.754…, rounded up
  assert.equal(m.price, '$91,234');
  assert.equal(m.timer, '03:12');
  assert.equal(m.strike, 'Open $91,200');
  assert.equal(m.diff, '+$34 · +0.6σ');
  assert.equal(m.diffTone, 'bull');
  assert.deepEqual(m.context.map((c) => `${c.label} ${c.arrow} ${c.text}`), ['15m ▲ +1.2σ', '1h – −0.4σ']);
  assert.equal(m.model, 'model ✓');
  for (const t of strings(m)) assert.doesNotMatch(t, BAD, t);

  const d = pipModel(readOf('DOWN', { p: 0.3 }), LIVE);
  assert.deepEqual(d.decision, { text: 'DOWN', tone: 'bear' });
  assert.equal(d.prob, '70% DOWN');
});

test('NO TRADE: grey, says why, still shows the probability', () => {
  const m = pipModel(readOf('NO_TRADE', { p: 0.53, reason: 'edge' }), LIVE);
  assert.deepEqual(m.decision, { text: 'NO TRADE', tone: 'na' });
  assert.equal(m.reason, 'Edge too small');
  assert.equal(m.prob, '53% UP');
  assert.equal(m.maxPrice, '');
  const w = pipModel(readOf('NO_TRADE', { reason: 'closed', elapsedSec: 260 }), LIVE);
  assert.equal(w.reason, 'Entry closed');
  assert.equal(w.entry.text, 'ENTRY CLOSED');
});

test('STALE: the signal is hidden whatever the model says', () => {
  for (const feed of [{ connection: 'live', synced: true, live: false }, { connection: 'offline' }, { connection: 'live', synced: false }]) {
    const m = pipModel(readOf('UP'), feed);
    assert.equal(m.live, false);
    assert.notEqual(m.decision.text, 'UP');
    assert.equal(m.decision.tone, 'na');
    assert.equal(m.prob, 'N/A');
    assert.equal(m.maxPrice, '');
    assert.equal(m.edge, 'signal hidden');
  }
  // the engine says live but the predictor's own check does not: hidden too
  assert.equal(pipModel(readOf('UP', { live: false }), LIVE).decision.text, 'STALE');
});

test('no data: every text is N/A or a placeholder, never undefined or NaN', () => {
  const m = pipModel(null, null);
  assert.equal(m.price, 'N/A');
  assert.equal(m.state.text, 'CONNECTING');
  assert.equal(m.timer, '--:--');
  assert.equal(m.live, false);
  for (const t of strings(m)) assert.doesNotMatch(t, BAD, t);
});

test('the key changes only when something visible changes', () => {
  const a = pipModel(readOf('UP'), LIVE), b = pipModel(readOf('UP'), LIVE);
  assert.equal(a.key, b.key);
  assert.notEqual(pipModel(readOf('UP', { elapsedSec: 109 }), LIVE).key, a.key); // the clock
  assert.notEqual(pipModel(readOf('DOWN', { p: 0.3 }), LIVE).key, a.key);
});

// ---------- layout and drawing ----------
const SHAPES = [[1280, 720], [960, 960], [720, 1280], [1600, 670], [2000, 840]];

test('layout: every part inside the picture and clear of the corners, at every shape', () => {
  for (const [w, h] of SHAPES) {
    const radius = (CORNER_CSS * w) / 256;
    const L = pipLayout(w, h, radius);
    assert.ok(L.pad >= cornerPad(radius));
    for (const r of [L.head, L.bar, L.decision, L.prob, L.strike, L.context]) {
      assert.ok(r.x >= L.pad - 1e-6 && r.y >= L.pad - 1e-6, `${w}x${h}`);
      assert.ok(r.x + r.w <= w - L.pad + 1e-6 && r.y + r.h <= h - L.pad + 1e-6, `${w}x${h}`);
      assert.ok(r.w > 0 && r.h > 0);
    }
    assert.equal(L.stacked, w / h < 1.25, `${w}x${h}`);
  }
});

/** True when the point lies inside a W × H rectangle whose corners are rounded with radius R. */
function insideRounded(px, py, W, H, R) {
  const cx = Math.min(Math.max(px, R), W - R), cy = Math.min(Math.max(py, R), H - R);
  return px >= 0 && py >= 0 && px <= W && py <= H && Math.hypot(px - cx, py - cy) <= R + 1e-6;
}
const overlaps = (a, b) => a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;

test('drawing: texts stay inside the rounded window and never overlap, at every shape and state', () => {
  const reads = [[readOf('UP'), LIVE], [readOf('DOWN', { p: 0.27 }), LIVE], [readOf('NO_TRADE', { p: 0.52, reason: 'edge' }), LIVE],
    [readOf('UP'), { connection: 'live', synced: true, live: false }], [null, null]];
  for (const [w, h] of SHAPES) {
    for (const [r, feed] of reads) {
      const c = recorder();
      const R = (CORNER_CSS * w) / 256;
      drawPip(c, pipModel(r, feed), { width: w, height: h, radius: R, sound: 'on' });
      assert.ok(c.texts.length >= 8);
      for (const t of c.texts) {
        assert.doesNotMatch(t.str, BAD, t.str);
        for (const [px, py] of [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]]) {
          assert.ok(insideRounded(px, py, w, h, R), `"${t.str}" cut at ${w}x${h}`);
        }
      }
      for (let i = 0; i < c.texts.length; i++) for (let j = i + 1; j < c.texts.length; j++) {
        assert.ok(!overlaps(c.texts[i], c.texts[j]), `"${c.texts[i].str}" overlaps "${c.texts[j].str}" at ${w}x${h}`);
      }
    }
  }
});

test('drawing: the decision is the biggest text on the picture', () => {
  const c = recorder();
  drawPip(c, pipModel(readOf('UP'), LIVE), { width: 1280, height: 720 });
  const biggest = [...c.texts].sort((a, b) => b.size - a.size)[0];
  assert.equal(biggest.str, '▲ UP');
  assert.ok(biggest.size >= 720 * 0.15, `decision ${biggest.size}px`);
});

// ---------- sound and the floating window ----------
function fakeChime() {
  return { played: [], ready: true, unlocked: 0, unlock() { this.unlocked++; return true; }, play(side) { this.played.push(side); return true; } };
}

test('chime: different notes for UP and DOWN, nothing for anything else', () => {
  const started = [];
  class Osc { constructor() { this.frequency = { setValueAtTime: (f) => started.push(f) }; } connect() {} start() {} stop() {} }
  class Gain { constructor() { this.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {} }; } connect() {} }
  class Ctx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {} }; }
    createOscillator() { return new Osc(); } createGain() { return new Gain(); } resume() { return Promise.resolve(); }
  }
  const chime = new Chime(Ctx);
  assert.equal(chime.play('UP'), false); // not unlocked yet
  assert.equal(chime.unlock(), true);
  assert.equal(chime.play('UP'), true);
  assert.equal(chime.play('DOWN'), true);
  assert.equal(chime.play('NO_TRADE'), false);
  assert.deepEqual(started.slice(0, 3), [523.25, 659.25, 783.99]); // rising = UP
  assert.deepEqual(started.slice(3, 6), [783.99, 659.25, 523.25]); // falling = DOWN
  assert.equal(new Chime(undefined).unlock(), false);
});

test('floating window: sound unlocked in the tap, one sound per candle for a strong confirmed signal', async () => {
  const chime = fakeChime();
  let t = T + 60_000;
  let read = readOf('UP', { p: 0.65 });
  const pip = new VideoPip({}, () => {}, { source: () => ({ read, feed: LIVE }), chime, now: () => t });
  try {
    await pip.open();
    assert.equal(chime.unlocked, 1);
    assert.deepEqual(chime.played, ['UP']);
    t += 1000; pip.refresh();
    read = readOf('DOWN', { p: 0.3 }); // same candle: the limit is one sound
    t += 1000; pip.refresh();
    assert.deepEqual(chime.played, ['UP']);
    read = { ...readOf('DOWN', { p: 0.3 }), openTime: T + 300_000 }; // next candle
    t += 1000; pip.refresh();
    assert.deepEqual(chime.played, ['UP', 'DOWN']);
  } finally {
    await pip.close();
  }
});

test('floating window: no sound for weak, NO TRADE, stale or late signals', async () => {
  const cases = [
    readOf('UP', { p: 0.56 }),                               // edge 6 < soundEdge 8
    readOf('NO_TRADE', { p: 0.7, reason: 'volatile' }),
    readOf('UP', { p: 0.7, live: false }),
    readOf('UP', { p: 0.7, elapsedSec: PREDICT.entry.toSec - PREDICT.soundLeadSec + 1 }),
  ];
  for (const read of cases) {
    const chime = fakeChime();
    const pip = new VideoPip({}, () => {}, { source: () => ({ read, feed: LIVE }), chime, now: () => T });
    try { await pip.open(); assert.deepEqual(chime.played, [], JSON.stringify(read.display)); } finally { await pip.close(); }
  }
});

test('floating window: repaints only when the picture would change', async () => {
  let t = T;
  const read = readOf('NO_TRADE', { p: 0.52, reason: 'edge' });
  const pip = new VideoPip({}, () => {}, { source: () => ({ read, feed: LIVE }), chime: fakeChime(), now: () => t });
  try {
    await pip.open();
    const n = pip.draws;
    for (let i = 0; i < 5; i++) { t += 250; pip.refresh(); }
    assert.equal(pip.draws, n, 'same picture: no repaint');
    read.elapsedSec += 1; read.remainingSec -= 1; // the clock moved
    t += 250; pip.refresh();
    assert.equal(pip.draws, n + 1);
    pip.refresh(true);
    assert.equal(pip.draws, n + 2, 'forced repaint');
  } finally {
    await pip.close();
  }
});

test('floating window: a phone that opens another shape gets a full picture of that shape', async () => {
  FakeVideo.window = { width: 300, height: 300 };
  const pip = new VideoPip({}, () => {}, { source: () => ({ read: readOf('UP'), feed: LIVE }), chime: fakeChime() });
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

test('picture size: about 0.9 megapixels at any shape', () => {
  for (const a of [16 / 9, 1, 9 / 16, 2.39]) {
    const { width, height } = pictureSize(a);
    assert.ok(Math.abs(width * height - 1280 * 720) / (1280 * 720) < 0.01);
  }
});

test('window width: Android reports device pixels, turned back into CSS px', () => {
  assert.equal(windowCssWidth(512, { dpr: 2, screenW: 360, android: true }), 256); // OPPO A6, Chrome
  assert.equal(windowCssWidth(512, { dpr: 2, screenW: 360 }), 256);
  assert.equal(windowCssWidth(300, { dpr: 3, screenW: 390 }), 300);
  assert.equal(windowCssWidth(300), 300);
  assert.equal(windowCssWidth(0), null);
});

test('OPPO A6 (ColorOS): square window, 44 px corners at 2×: nothing is cut', async () => {
  FakeVideo.window = { width: 513, height: 513 };
  Object.assign(globalThis, { devicePixelRatio: 2, screen: { width: 360 } });
  const pip = new VideoPip({}, () => {}, { source: () => ({ read: readOf('UP'), feed: LIVE }), chime: fakeChime() });
  try {
    await pip.open();
    assert.equal(pip.aspect, 1);
    const { width, height, ctx } = pip.canvas;
    const R = (44 / 513) * width;
    ctx.texts.length = 0;
    pip.refresh(true);
    assert.ok(ctx.texts.length >= 10);
    for (const t of ctx.texts) {
      for (const [px, py] of [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]]) {
        assert.ok(insideRounded(px, py, width, height, R), `"${t.str}" is cut by the rounded corner`);
      }
    }
    const word = ctx.texts.find((t) => t.str === '▲ UP');
    assert.ok(word && word.size >= height * 0.1, 'the decision stays big in a square window');
  } finally {
    await pip.close();
    FakeVideo.window = { width: 400, height: 225 };
    delete globalThis.devicePixelRatio;
    delete globalThis.screen;
  }
});
