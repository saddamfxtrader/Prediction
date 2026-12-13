import test from 'node:test';
import assert from 'node:assert/strict';
import { BreakoutSound, freshBreakout, BREAKOUT_TONES } from '../src/ui/sound.js';

/*
 * The range breakout sounds: rising notes for a close above the range, falling, lower ones for a
 * close below; each breakout once (also across a reload), only when its candle has just closed,
 * and only once the user has touched the page (browsers allow no sound before).
 */
const M5 = 300_000, OPEN = 1000 * M5;

/** A Web Audio context that records the notes it is asked to play. */
class FakeAudio {
  constructor() { this.state = 'suspended'; this.currentTime = 5; this.notes = []; this.destination = {}; this.resumed = 0; }
  resume() { this.resumed++; this.state = 'running'; return Promise.resolve(); }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  createOscillator() {
    const note = {};
    this.notes.push(note);
    return {
      frequency: { setValueAtTime: (f, t) => { note.freq = f; note.at = t; } },
      connect() {}, start: (t) => { note.start = t; }, stop: (t) => { note.stop = t; },
    };
  }
}
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const page = () => { const on = {}; return { on, addEventListener: (type, fn) => { (on[type] ??= []).push(fn); }, touch() { on.pointerdown?.forEach((f) => f()); } }; };
const session = (out, openTime = OPEN) => ({ openTime, range: { start: openTime - 9 * M5, hi: 2, lo: 1, out } });
function setup(storage = memory()) {
  const ctxs = [], doc = page();
  const sound = new BreakoutSound({ audio: () => { const a = new FakeAudio(); ctxs.push(a); return a; }, storage, doc });
  return { sound, ctxs, doc, storage };
}

test('a fresh breakout is the one of the candle that just closed', () => {
  const out = { t: OPEN - M5, dir: 1 };
  assert.equal(freshBreakout(session(out).range, OPEN, M5), out);
  assert.equal(freshBreakout(session({ t: OPEN - 2 * M5, dir: 1 }).range, OPEN, M5), null, 'an older one: not played');
  assert.equal(freshBreakout(session(null).range, OPEN, M5), null, 'no breakout');
  assert.equal(freshBreakout(null, OPEN, M5), null);
  assert.equal(freshBreakout(session({ t: OPEN - M5, dir: 0 }).range, OPEN, M5), null);
});

test('bullish: two rising notes; bearish: two falling, lower ones; each breakout sounds once', () => {
  const { sound, ctxs, doc } = setup();
  doc.touch(); // the first touch starts the sound
  assert.equal(ctxs.length, 1);
  assert.equal(ctxs[0].state, 'running');
  const audio = ctxs[0];
  assert.equal(sound.check(session({ t: OPEN - M5, dir: 1 }), M5), 1);
  const up = audio.notes.splice(0);
  assert.equal(up.length, 2);
  assert.ok(up[1].freq > up[0].freq && up[1].start > up[0].start, 'rising');
  assert.equal(sound.check(session({ t: OPEN - M5, dir: 1 }), M5), 0, 'the same breakout: not again');
  assert.equal(audio.notes.length, 0);
  // the next candle's context: the breakout is older now, nothing plays
  assert.equal(sound.check(session({ t: OPEN - M5, dir: 1 }, OPEN + M5), M5), 0);
  // a bearish breakout later
  assert.equal(sound.check(session({ t: OPEN + 4 * M5, dir: -1 }, OPEN + 5 * M5), M5), -1);
  const down = audio.notes.splice(0);
  assert.equal(down.length, 2);
  assert.ok(down[1].freq < down[0].freq, 'falling');
  assert.ok(Math.max(...down.map((n) => n.freq)) < Math.min(...up.map((n) => n.freq)), 'lower than the bullish notes');
  assert.deepEqual(down.map((n) => n.freq), BREAKOUT_TONES[-1].map(([f]) => f));
  assert.ok(down.every((n) => n.stop > n.start && n.start >= audio.currentTime));
});

test('not again after a reload or a reconnect; nothing before the user touched the page', () => {
  const storage = memory();
  const first = setup(storage);
  const s = session({ t: OPEN - M5, dir: -1 });
  // no touch yet: no audio, but the breakout is still used up (it would only play late)
  assert.equal(first.sound.check(s, M5), -1);
  assert.equal(first.ctxs.length, 0);
  // the page is reloaded inside the same candle: the same breakout is not played again
  const again = setup(storage);
  again.doc.touch();
  assert.equal(again.sound.check(s, M5), 0);
  assert.equal(again.ctxs[0].notes.length, 0);
  // the next breakout plays
  assert.equal(again.sound.check(session({ t: OPEN + 2 * M5, dir: 1 }, OPEN + 3 * M5), M5), 1);
  assert.equal(again.ctxs[0].notes.length, 2);
  // without storage or Web Audio nothing breaks
  const bare = new BreakoutSound({ audio: () => { throw new Error('no audio'); }, storage: null, doc: null });
  bare.unlock();
  assert.equal(bare.check(s, M5), -1);
  assert.equal(bare.play(1), false);
  // touches only start (or resume) the one context
  const { doc, ctxs } = setup();
  doc.touch();
  doc.touch();
  assert.equal(ctxs.length, 1);
  assert.deepEqual(Object.keys(doc.on).sort(), ['keydown', 'pointerdown', 'touchend']);
});
