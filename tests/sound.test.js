import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Speaker, BreakoutSound, ConfirmedSound, freshBreakout, BREAKOUT_TONES, CONFIRMED_TONES, CONFIRMED_SOUND } from '../src/ui/sound.js';

/*
 * The range breakout sounds: rising notes for a close above the range, falling, lower ones for a
 * close below; each breakout once (also across a reload), only when its candle has just closed,
 * and only once the user has touched the page (browsers allow no sound before). The card's CONFIRMED:
 * three notes, the same rules (when it is due: tests/trendSure.test.js).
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
const session = (breakout, openTime = OPEN) => ({ openTime, breakout });
function setup(storage = memory()) {
  const ctxs = [], doc = page();
  const sound = new BreakoutSound({ audio: () => { const a = new FakeAudio(); ctxs.push(a); return a; }, storage, doc });
  return { sound, ctxs, doc, storage };
}

test('a fresh breakout is the one of the candle that just closed', () => {
  const out = { t: OPEN - M5, dir: 1 };
  assert.equal(freshBreakout(session(out).breakout, OPEN, M5), out);
  assert.equal(freshBreakout(session({ t: OPEN - 2 * M5, dir: 1 }).breakout, OPEN, M5), null, 'an older one: not played');
  assert.equal(freshBreakout(session(null).breakout, OPEN, M5), null, 'no breakout');
  assert.equal(freshBreakout(null, OPEN, M5), null);
  assert.equal(freshBreakout(session({ t: OPEN - M5, dir: 0 }).breakout, OPEN, M5), null);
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

test('CONFIRMED: three rising notes for BULL, three falling ones for BEAR, once each, also after a reload; not the breakout\'s', () => {
  const storage = memory(), doc = page(), ctxs = [], make = () => new ConfirmedSound({ audio: () => { const a = new FakeAudio(); ctxs.push(a); return a; }, storage, doc });
  const sound = make(), up = { t: OPEN, dir: 1 }, down = { t: OPEN + 9 * M5, dir: -1 };
  doc.touch();
  assert.equal(sound.check(null), 0);
  assert.equal(sound.check(up), 1); assert.equal(sound.check(up), 0, 'the same one: not again');
  const a = ctxs[0].notes.splice(0);
  assert.equal(sound.check(down), -1);
  const b = ctxs[0].notes.splice(0), rises = (q) => q.every((n, i) => !i || (n.freq > q[i - 1].freq && n.start > q[i - 1].start)), falls = (q) => q.every((n, i) => !i || (n.freq < q[i - 1].freq && n.start > q[i - 1].start));
  assert.deepEqual([a.length, b.length], [3, 3]); assert.ok(rises(a) && falls(b));
  for (const d of [1, -1]) assert.notEqual(CONFIRMED_TONES[d].length, BREAKOUT_TONES[d].length);
  doc.on.pointerdown.length = 0; // the page is reloaded inside the same candle
  const again = make(); doc.touch();
  assert.equal(again.check(down), 0); assert.equal(ctxs[1].notes.length, 0);
  // kept apart from the breakout's: the same candle and direction still sounds there
  assert.equal(new BreakoutSound({ storage, doc: null }).check(session({ t: down.t, dir: -1 }, down.t + M5), M5), -1);
});

test('one speaker for both: at the same close the breakout first, as ever, then CONFIRMED, never over each other; alone each starts at once', () => {
  const doc = page(), ctxs = [], speaker = new Speaker({ audio: () => { const a = new FakeAudio(); ctxs.push(a); return a; }, doc });
  const out = new BreakoutSound({ speaker, storage: memory() }), sure = new ConfirmedSound({ speaker, storage: memory() });
  doc.touch();
  assert.equal(ctxs.length, 1, 'one audio');
  const audio = ctxs[0];
  out.check(session({ t: OPEN - M5, dir: 1 }), M5); sure.check({ t: OPEN - M5, dir: 1 });
  const [a, b] = [audio.notes.slice(0, 2), audio.notes.slice(2)], near = (x, y) => Math.abs(x - y) < 1e-9;
  assert.equal(b.length, 3); assert.ok(near(a[0].start, audio.currentTime + 0.02) && near(a[1].start, audio.currentTime + 0.19), 'the breakout as ever');
  assert.ok(Math.min(...b.map((n) => n.start)) > Math.max(...a.map((n) => n.stop)) + 0.1 && b[0].start < audio.currentTime + 1, 'after it, within a second');
  audio.notes.length = 0; audio.currentTime += 60;
  sure.check({ t: OPEN + 12 * M5, dir: -1 });
  assert.ok(near(audio.notes[0].start, audio.currentTime + 0.02));
});

test('the card\'s CONFIRMED is silent now: one switch, off, asked by src/main.js before it asks the card; the ✓ is drawn without asking it', () => {
  assert.equal(CONFIRMED_SOUND, false);
  const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8'), main = read('main.js');
  assert.match(main, /import \{[^}]*\bCONFIRMED_SOUND\b[^}]*\} from '\.\/ui\/sound\.js';/);
  const asked = main.split('\n').filter((line) => line.includes('confirmedSound.')); // every use of that sound
  assert.deepEqual(asked, ['  if (CONFIRMED_SOUND) confirmedSound.check(trends.card({ now: market.now(), m5: m5Candles(m5) }).sound);']);
  assert.ok(!main.replace(asked[0], '').replace(/import .*sound\.js';/, '').includes('CONFIRMED_SOUND'), 'the switch does nothing else');
  assert.ok(!read('ui/pipDraw.js').includes('CONFIRMED_SOUND') && !read('data/trendFeed.js').includes('CONFIRMED_SOUND'));
  assert.match(read('ui/sound.js'), /^export const CONFIRMED_SOUND = false;$/m);
});
