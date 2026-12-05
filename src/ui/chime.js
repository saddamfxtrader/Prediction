/**
 * The trade-signal sound, made with Web Audio (no sound file to download).
 * UP = three rising notes, DOWN = three falling notes, so the direction is clear without
 * looking at the screen. (Bullish / Bearish are kept as aliases for older callers.)
 *
 * Browsers only let a page start audio after a tap, so unlock() must be called from the
 * Pop out click. After that the sound can play by itself, also while the floating window is
 * open over another app (it uses the phone's media volume).
 */
const RISING = [523.25, 659.25, 783.99], FALLING = [783.99, 659.25, 523.25];
const NOTES = { UP: RISING, DOWN: FALLING, Bullish: RISING, Bearish: FALLING };

export class Chime {
  constructor(AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext) {
    this.AudioCtx = AudioCtx;
    this.ctx = null;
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

  /** True when a sound can play now. */
  get ready() { return this.ctx?.state === 'running'; }

  /** side: 'UP' | 'DOWN' (or 'Bullish' | 'Bearish'). Returns true when the sound was scheduled. */
  play(side) {
    const c = this.ctx, notes = NOTES[side];
    if (!c || !notes) return false;
    if (c.state !== 'running') c.resume?.()?.catch?.(() => {});
    const t0 = c.currentTime + 0.03;
    notes.forEach((freq, i) => {
      const osc = c.createOscillator(), gain = c.createGain();
      const t = t0 + i * 0.17;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (i === notes.length - 1 ? 0.6 : 0.3));
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
    return true;
  }
}
