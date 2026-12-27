import test from 'node:test';
import assert from 'node:assert/strict';
import { SmcSound, Speaker, SMC_TONES, BREAKOUT_TONES, CONFIRMED_TONES, DIP_TONES, FIVE_TONES } from '../src/ui/sound.js';

/* The sound of SMC Confluence (instructions, section 11): a new BUY or SELL once, in the first minute after its close, once more when the same setup rises, never again after a reload. (With the engine: tests/smcFeed.test.js.) */
const M1 = 60_000, T = Date.parse('2026-05-05T06:10:00Z');
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
/** A speaker that only remembers what it is given. */
const ear = () => { const heard = []; return { heard, unlock() {}, play(notes, wave) { heard.push({ notes, wave }); return true; } }; };
const make = (storage = memory()) => { const speaker = ear(); return { sound: new SmcSound({ storage, speaker }), heard: speaker.heard, storage }; };
const news = (over = {}) => ({ setup: 'REVERSAL:1:1777960800000', side: 1, grade: 1, t: T, ...over });

test('every signal has its own tune: BUY and SELL, STRONG, 10/10', () => {
  const { sound, heard } = make(); let k = 0;
  for (const side of [1, -1]) for (const grade of [1, 2, 3]) { assert.equal(sound.check(news({ setup: `S${k++}`, side, grade }), T + 1500), side * grade); assert.deepEqual(heard.at(-1), { notes: SMC_TONES[side * grade], wave: 'square' }); }
  const last = (d) => SMC_TONES[d][3][0], shape = (n) => JSON.stringify(n); assert.ok(last(1) > SMC_TONES[1][0][0] && last(-1) < SMC_TONES[-1][0][0], 'up rises, down falls');
  assert.equal(new Set(Object.values(SMC_TONES).map(shape)).size, 6); assert.ok(SMC_TONES[2].length > SMC_TONES[1].length && SMC_TONES[-2].length > SMC_TONES[-1].length);
  for (const d of [3, -3]) assert.equal(SMC_TONES[d].slice(-3).every((n) => n[1] === SMC_TONES[d].at(-1)[1]), true, 'all ten full: it ends on a chord');
  // unlike the other four: none of them starts with a held note and goes on with three quick ones, and none has this wave
  for (const tones of [BREAKOUT_TONES, CONFIRMED_TONES, DIP_TONES, FIVE_TONES]) for (const notes of Object.values(tones)) assert.ok(!(notes[0][2] >= 0.2 && notes.length >= 4));
  for (const notes of Object.values(SMC_TONES)) { assert.ok(notes[0][2] >= 0.2 && notes[1][2] < 0.1 && notes[2][2] < 0.1); assert.ok(notes.at(-1)[1] + notes.at(-1)[2] < 1.6, 'short'); }
});

test('the same setup sounds once, and again only when it rises: at most three times', () => {
  const { sound, heard } = make(); assert.equal(sound.check(news(), T + 1000), 1); for (let k = 2; k < 100; k++) assert.equal(sound.check(news(), T + k * 500), 0);
  assert.equal(sound.check(news({ grade: 2, t: T + 5 * M1 }), T + 5 * M1 + 900), 2); assert.equal(sound.check(news({ grade: 2, t: T + 5 * M1 }), T + 5 * M1 + 1400), 0);
  assert.equal(sound.check(news({ grade: 1, t: T + 6 * M1 }), T + 6 * M1), 0, 'a lower one after a higher: nothing');
  assert.equal(sound.check(news({ grade: 3, t: T + 7 * M1 }), T + 7 * M1), 3); assert.equal(sound.check(news({ grade: 2, t: T + 8 * M1 }), T + 8 * M1), 0); assert.equal(heard.length, 3);
  assert.equal(sound.check(news({ setup: 'REVERSAL:-1:1777961700000', side: -1, t: T + 9 * M1 }), T + 9 * M1 + 5), -1, 'another setup is another sound');
  assert.equal(sound.check(news({ t: T + 10 * M1 }), T + 10 * M1), 0, 'and the first one is still remembered after it');
});

test('only in the first minute after its close, and nothing old after a reload or a reconnect', () => {
  const { sound, heard, storage } = make(); assert.equal(sound.check(news(), T - 1), 0); assert.equal(sound.check(news(), T + M1), 0); assert.equal(sound.check(news(), T + 3 * M1), 0, 'the page was opened three minutes late'); assert.equal(heard.length, 0);
  assert.equal(sound.check(news(), T + M1 - 1), 1); const again = make(storage); assert.equal(again.sound.check(news(), T + M1 - 1), 0, 'a reload in the same minute'); assert.equal(again.sound.check(news({ grade: 2, t: T + M1 }), T + M1 + 1), 2, 'which rises then'); assert.equal(make(storage).sound.check(news({ grade: 2, t: T + M1 }), T + M1 + 2), 0);
});

test('nothing without news, without a storage it still sounds once, and what is kept stays short', () => {
  const { sound, heard, storage } = make(); assert.equal(sound.check(null, T), 0); assert.equal(sound.check(undefined, T), 0); assert.equal(heard.length, 0);
  for (let k = 0; k < 50; k++) assert.equal(sound.check(news({ setup: `CONTINUATION:1:${T + k}` }), T), 1); assert.ok(storage.getItem('btc-smc-v1').length < 300);
  const bad = make({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }); assert.equal(bad.sound.check(news(), T), 1); assert.equal(bad.sound.check(news(), T), 0);
  const odd = make({ getItem: () => 'rubbish|| 7', setItem() {} }); assert.equal(odd.sound.check(news(), T), 1, 'something else in its place is no harm');
});

test('the browser lets nothing sound before a touch, and it waits for a sound that still plays', () => {
  const notes = [], ctx = { state: 'running', currentTime: 5, destination: {}, createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }), createOscillator: () => { const n = {}; notes.push(n); return { set type(w) { n.wave = w; }, frequency: { setValueAtTime(f) { n.freq = f; } }, connect() {}, start(t) { n.start = t; }, stop() {} }; } };
  const speaker = new Speaker({ audio: () => ctx, doc: null }), sound = new SmcSound({ speaker, storage: memory() }); sound.check(news(), T); assert.equal(notes.length, 0); sound.check(news(), T + 5); assert.equal(notes.length, 0, 'it is not made up for later');
  speaker.unlock(); speaker.play(BREAKOUT_TONES[1]); const n = notes.length; sound.check(news({ grade: 2 }), T); assert.equal(notes.length, n + SMC_TONES[2].length); assert.ok(notes[n].start > notes[n - 1].start + 0.26); assert.equal(notes[n].wave, 'square');
});
