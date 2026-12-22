/*
 * The sounds of the mockup, as notes: { f Hz, at s, len s, g loudness 0 … 1, type }. 1: BULL SIDE ONLY has become CONFIRMED, −1: BEAR.
 * now: the app's own range breakout (src/ui/sound.js), to hear that they are not mixed up.
 */
const note = (f, at, len, g = 1, type = 'sine') => ({ f, at, len, g, type });
/** A struck bell: the note and three quieter, shorter ones above it. */
const bell = (f, at, len) => [note(f, at, len, 0.8), note(2 * f, at, 0.6 * len, 0.3), note(2.76 * f, at, 0.35 * len, 0.16), note(5.4 * f, at, 0.12 * len, 0.07)];
export const TONES = {
  now: { 1: [note(659.3, 0, 0.16), note(987.8, 0.17, 0.26)], '-1': [note(440, 0, 0.16), note(293.7, 0.17, 0.3)] },
  bell: { 1: [...bell(659.3, 0, 0.7), ...bell(880, 0.26, 1.2)], '-1': [...bell(659.3, 0, 0.7), ...bell(440, 0.26, 1.2)] },
  three: { 1: [note(523.3, 0, 0.13), note(659.3, 0.13, 0.13), note(784, 0.26, 0.42)], '-1': [note(659.3, 0, 0.13), note(523.3, 0.13, 0.13), note(440, 0.26, 0.42)] },
  twice: { 1: [note(987.8, 0, 0.12, 0.9), note(987.8, 0.18, 0.2, 0.9)], '-1': [note(440, 0, 0.12), note(440, 0.18, 0.2)] },
};
export const VOLUME = 0.22;
/** Puts the notes on a context from t0 on. */
export function put(ctx, notes, t0) {
  for (const { f, at, len, g, type } of notes) {
    const o = ctx.createOscillator(), v = ctx.createGain(), peak = VOLUME * g;
    o.type = type; o.frequency.setValueAtTime(f, t0 + at);
    v.gain.setValueAtTime(0.0001, t0 + at); v.gain.exponentialRampToValueAtTime(peak, t0 + at + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
    o.connect(v); v.connect(ctx.destination); o.start(t0 + at); o.stop(t0 + at + len + 0.02);
  }
}
