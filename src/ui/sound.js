/*
 * The breakout sounds of the M5 range (src/analyzers/range.js): a candle that closes above the
 * range plays two rising notes, one that closes below it two falling, lower notes. Each breakout
 * sounds once, when its candle has just closed (the next candle's context brings it), never for
 * an older one read from history, and not again after a reload or a reconnect (the last one
 * played is remembered). A range broken by the E CHoCH candle itself sounds too, though the
 * CHoCH drops it from the chart and the count.
 *
 * Browsers only let a page play sound after the user touched it: the first tap or key on the
 * page (the Pop out button too) starts the sound; a breakout before that is not played.
 */

/** The notes: [frequency Hz, start s, length s]. Up: E5 then B5; down: A4 then D4. */
export const BREAKOUT_TONES = Object.freeze({
  1: [[659.3, 0, 0.16], [987.8, 0.17, 0.26]],
  '-1': [[440, 0, 0.16], [293.7, 0.17, 0.3]],
});
const VOLUME = 0.22;
const KEY = 'btc-range-breakout-v1';

/**
 * The breakout of the candle that closed just before the one opening at openTime (candles of
 * `ms`): the latest breakout ({ t, dir }) when it is that candle's, otherwise null.
 */
export function freshBreakout(breakout, openTime, ms) {
  const out = breakout;
  return out && (out.dir === 1 || out.dir === -1) && out.t === openTime - ms ? out : null;
}

export class BreakoutSound {
  /**
   * audio(): a new AudioContext (replaceable in tests). storage: where the last breakout
   * played is kept. doc: where the first touch is listened for.
   */
  constructor({
    audio = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(),
    storage = globalThis.localStorage, doc = globalThis.document,
  } = {}) {
    this.audio = audio;
    this.storage = storage;
    this.ctx = null;
    try { this.last = storage?.getItem(KEY) ?? null; } catch { this.last = null; }
    this.unlock = this.unlock.bind(this);
    for (const type of ['pointerdown', 'keydown', 'touchend']) doc?.addEventListener?.(type, this.unlock, { capture: true, passive: true });
  }

  /** From a user's touch: creates or resumes the audio. */
  unlock() {
    try {
      this.ctx ??= this.audio();
      if (this.ctx.state === 'suspended') this.ctx.resume?.()?.catch?.(() => {});
    } catch { this.ctx = null; /* no Web Audio: silent */ }
  }

  /**
   * Plays the breakout of the candle that just closed, once. session: the running candle
   * (openTime, breakout); ms: the candle length. Returns the direction played, or 0.
   */
  check(session, ms) {
    const out = freshBreakout(session?.breakout, session?.openTime, ms);
    if (!out) return 0;
    const key = `${out.t}:${out.dir}`;
    if (key === this.last) return 0;
    this.last = key;
    try { this.storage?.setItem(KEY, key); } catch { /* storage unavailable */ }
    this.play(out.dir);
    return out.dir;
  }

  /** The notes of one direction (+1 up, −1 down), when sound has been started. */
  play(dir) {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return false;
    const t0 = ctx.currentTime + 0.02;
    for (const [freq, at, len] of BREAKOUT_TONES[dir] ?? []) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0 + at);
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(VOLUME, t0 + at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + len + 0.02);
    }
    return true;
  }
}
