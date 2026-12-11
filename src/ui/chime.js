/**
 * The sound of the M5 signal (src/signal/signalFeed.js), made with Web Audio (no sound file
 * to download). One kind of signal, two tones only: three rising notes = Up (the M5 candle
 * should close green), three falling notes = Down (red), so the direction is clear without
 * looking at the screen. No other sound.
 *
 * Browsers only let a page start audio after a tap, so unlock() must be called from a click
 * (the dashboard's sound button, or Pop out). After that the sound can play by itself, also
 * while the floating window is open over another app (it uses the phone's media volume).
 * muted: the user turned the sound off on the dashboard; `ready` is then false, so another
 * tab whose sound is on plays it instead.
 */
const C5 = 523.25, E5 = 659.25, G5 = 783.99;
/** notes (Hz), wave and peak volume of each sound: Up rises, Down falls. */
export const SOUNDS = Object.freeze({
  Up: Object.freeze({ notes: [C5, E5, G5], wave: 'triangle', peak: 0.5 }),
  Down: Object.freeze({ notes: [G5, E5, C5], wave: 'triangle', peak: 0.5 }),
});

export class Chime {
  constructor(AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext) {
    this.AudioCtx = AudioCtx;
    this.ctx = null;
    this.muted = false;
  }

  /** Call straight from a click. Returns false when this browser has no Web Audio. */
  unlock() {
    if (!this.AudioCtx) return false;
    try {
      this.ctx ??= new this.AudioCtx();
      // a silent one-sample buffer: iPhones only unlock audio for a sound started in the tap
      const buffer = this.ctx.createBuffer(1, 1, 22050);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.ctx.destination);
      source.start(0);
      this.ctx.resume?.()?.catch?.(() => {});
      return true;
    } catch {
      return false;
    }
  }

  /** True when a sound can play now (unlocked, running and not turned off). */
  get ready() { return !this.muted && this.ctx?.state === 'running'; }

  /** direction: 'Up' or 'Down'. Returns true when the sound was scheduled. */
  play(direction) {
    const c = this.ctx, sound = SOUNDS[direction];
    if (!c || !sound || this.muted) return false;
    const { notes, wave, peak } = sound;
    if (c.state !== 'running') c.resume?.()?.catch?.(() => {});
    const t0 = c.currentTime + 0.03;
    notes.forEach((freq, i) => {
      const osc = c.createOscillator(), gain = c.createGain();
      const t = t0 + i * 0.17;
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (i === notes.length - 1 ? 0.6 : 0.3));
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
    return true;
  }
}
