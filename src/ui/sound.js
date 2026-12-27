/*
 * The app's four sounds, each once, when its M5 candle (the last one: its M1 candle) has just closed:
 *  - the breakout of the M5 range (src/analyzers/range.js): a candle that closes above the
 *    range plays two rising notes, one that closes below it two falling, lower notes. A range broken
 *    by the E CHoCH candle itself sounds too, though the CHoCH drops it from the chart and the count.
 *    Not while the chart says DON'T CHASE, and not before it is known whether it does (chaseNow below);
 *  - the trend card's answer becoming CONFIRMED (src/data/trendFeed.js card): three rising notes for
 *    BULL SIDE ONLY, three falling ones for BEAR SIDE ONLY; not for the 70 % hint, and not again for the
 *    same side within an hour. Switched off now, the card's ✓ alone says it: CONFIRMED_SOUND below;
 *  - a DIP on the chart (src/data/dipFeed.js), in its first minute only: two low notes and a higher one in a trend up, a lower one in a
 *    trend down, softer in kind than the other two (a triangle wave); a STRONG DIP says its last note twice. DON'T CHASE has no sound;
 *  - the five-minute call (src/data/fiveFeed.js), only with the trend and only when it is new (not said by one of the five minutes before): two very
 *    short high notes, rising for UP, falling for DOWN; STRONG says the pair twice.
 * A fifth, SMC Confluence (src/data/smcFeed.js news), with the M1 or M5 candle its BUY or SELL is given at: SmcSound below. It comes after those four.
 * Never for an older candle read from history, and not again after a reload or a reconnect (the last one
 * played is remembered). More than one at once: one after the other, the breakout first, then the card, the DIP, the five-minute call.
 *
 * Browsers only let a page play sound after the user touched it: the first tap or key on the
 * page (the Pop out button too) starts the sound; one before that is not played.
 */

/** The one switch of the CONFIRMED sound: true plays it again, nothing else has to be changed (src/main.js asks it). */
export const CONFIRMED_SOUND = false;

/** The notes: [frequency Hz, start s, length s]. Up: E5 then B5; down: A4 then D4. */
export const BREAKOUT_TONES = Object.freeze({
  1: [[659.3, 0, 0.16], [987.8, 0.17, 0.26]],
  '-1': [[440, 0, 0.16], [293.7, 0.17, 0.3]],
});
/** Up: C5, E5, G5; down: E5, C5, A4. */
export const CONFIRMED_TONES = Object.freeze({
  1: [[523.3, 0, 0.13], [659.3, 0.13, 0.13], [784, 0.26, 0.42]],
  '-1': [[659.3, 0, 0.13], [523.3, 0.13, 0.13], [440, 0.26, 0.42]],
});
/** By side, ±2: a STRONG DIP. The last note up: G4; down: C3. */
export const DIP_TONES = Object.freeze({
  1: [[196, 0, 0.11], [196, 0.17, 0.11], [392, 0.36, 0.34]],
  '-1': [[196, 0, 0.11], [196, 0.17, 0.11], [131, 0.36, 0.4]],
  2: [[196, 0, 0.11], [196, 0.17, 0.11], [392, 0.36, 0.2], [392, 0.62, 0.38]],
  '-2': [[196, 0, 0.11], [196, 0.17, 0.11], [131, 0.36, 0.2], [131, 0.62, 0.44]],
});
/** By side, ±2: STRONG. Up: A5 then D6; down: D6 then A5, lower by an octave. */
export const FIVE_TONES = Object.freeze({
  1: [[880, 0, 0.07], [1174.7, 0.09, 0.14]],
  '-1': [[587.3, 0, 0.07], [440, 0.09, 0.14]],
  2: [[880, 0, 0.07], [1174.7, 0.09, 0.14], [880, 0.32, 0.07], [1174.7, 0.41, 0.2]],
  '-2': [[587.3, 0, 0.07], [440, 0.09, 0.14], [587.3, 0.32, 0.07], [440, 0.41, 0.2]],
});
/**
 * SMC Confluence, by side: 1 BUY, 2 STRONG BUY, 3 all ten layers full; minus: SELL. Its own shape, unlike the others: one held note, then a quick run of three away from it, in a reedy square wave.
 * Up: G4, then C5 D5 G5; down: G4, then E♭4 C4 G3. STRONG runs twice; 10/10 ends on a held chord, G major up, C minor down.
 */
export const SMC_TONES = Object.freeze({
  1: [[392, 0, 0.24], [523.3, 0.27, 0.07], [587.3, 0.35, 0.07], [784, 0.43, 0.3]],
  '-1': [[392, 0, 0.24], [311.1, 0.27, 0.07], [261.6, 0.35, 0.07], [196, 0.43, 0.36]],
  2: [[392, 0, 0.24], [523.3, 0.27, 0.07], [587.3, 0.35, 0.07], [784, 0.43, 0.16], [523.3, 0.63, 0.07], [587.3, 0.71, 0.07], [784, 0.79, 0.34]],
  '-2': [[392, 0, 0.24], [311.1, 0.27, 0.07], [261.6, 0.35, 0.07], [196, 0.43, 0.16], [311.1, 0.63, 0.07], [261.6, 0.71, 0.07], [196, 0.79, 0.4]],
  3: [[392, 0, 0.24], [523.3, 0.27, 0.07], [587.3, 0.35, 0.07], [784, 0.43, 0.16], [392, 0.66, 0.7], [493.9, 0.66, 0.7], [587.3, 0.66, 0.7]],
  '-3': [[392, 0, 0.24], [311.1, 0.27, 0.07], [261.6, 0.35, 0.07], [196, 0.43, 0.16], [261.6, 0.66, 0.76], [311.1, 0.66, 0.76], [392, 0.66, 0.76]],
});
const VOLUME = 0.22;
/** The silence between two sounds that come together (s). */
const BETWEEN = 0.25;
const KEY = 'btc-range-breakout-v1', CONFIRMED_KEY = 'btc-trend-confirmed-v1', DIP_KEY = 'btc-dip-v1', FIVE_KEY = 'btc-five-v1';
const SMC_KEY = 'btc-smc-v1', M1 = 60_000, SMC_SETUPS = 6;

/**
 * The breakout of the candle that closed just before the one opening at openTime (candles of
 * `ms`): the latest breakout ({ t, dir }) when it is that candle's, otherwise null.
 */
export function freshBreakout(breakout, openTime, ms) {
  const out = breakout;
  return out && (out.dir === 1 || out.dir === -1) && out.t === openTime - ms ? out : null;
}

const M5 = 300_000, M15 = 900_000;
/**
 * Does the chart say DON'T CHASE now? true, false, or null: not known yet. src/data/dipFeed.js says nothing in two cases: there is nothing
 * to say, or a candle it is read from has not come. Known only when the data is live and both have: the M5 candle that has just closed and
 * the newest finished M15 one, which at a quarter of an hour comes a second or two after M5's.
 * now: the market's clock; live; m5: { history: M5's finished candles } or null; m15: M15's finished candles; dip: what the feed says now.
 */
export function chaseNow({ now, live = false, m5 = null, m15 = null, dip = null } = {}) {
  const T = Math.floor(now / M5) * M5;
  if (!live || m5?.history?.at(-1)?.t !== T - M5 || m15?.at(-1)?.t !== Math.floor(T / M15) * M15 - M15) return null;
  return dip?.kind === 'chase';
}

/** The page's audio, one for all its sounds. */
export class Speaker {
  /** audio(): a new AudioContext (replaceable in tests). doc: where the first touch is listened for. */
  constructor({
    audio = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(), doc = globalThis.document,
  } = {}) {
    this.audio = audio;
    this.ctx = null;
    this.free = 0; // the audio's time from which on nothing plays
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

  /** Plays the notes (after a sound that is still playing), when sound has been started. */
  play(notes = [], wave = 'sine') {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return false;
    const t0 = Math.max(ctx.currentTime + 0.02, this.free);
    for (const [freq, at, len] of notes) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, t0 + at);
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(VOLUME, t0 + at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + len + 0.02);
      this.free = Math.max(this.free, t0 + at + len + BETWEEN);
    }
    return true;
  }
}

/** One kind of sound: the notes of its two directions, and the last one played, so that each plays once. */
class Sound {
  /** storage: where the last one played is kept. speaker: shared by the page's sounds (not given: its own, from audio and doc). */
  constructor(tones, key, { storage = globalThis.localStorage, speaker, ...own } = {}, wave = 'sine') {
    this.tones = tones;
    this.wave = wave;
    this.key = key;
    this.storage = storage;
    this.speaker = speaker ?? new Speaker(own);
    try { this.last = storage?.getItem(key) ?? null; } catch { this.last = null; }
  }

  unlock() { this.speaker.unlock(); }

  /** Plays what happened ({ t: its candle, dir: +1 up, −1 down } or null), once. silent: it is not to sound, now or later. Returns the direction played, or 0. */
  once(out, silent = false) {
    if (!out) return 0;
    const key = `${out.t}:${out.dir}`;
    if (key === this.last) return 0;
    this.last = key;
    try { this.storage?.setItem(this.key, key); } catch { /* storage unavailable */ }
    if (silent) return 0;
    this.play(out.dir);
    return out.dir;
  }

  /** The notes of one direction (+1 up, −1 down), when sound has been started. */
  play(dir) { return this.speaker.play(this.tones[dir], this.wave); }
}

export class BreakoutSound extends Sound {
  constructor(options) { super(BREAKOUT_TONES, KEY, options); }

  /**
   * Plays the breakout of the candle that just closed, once. session: the running candle (openTime, breakout); ms: the candle length;
   * chase: chaseNow(). null: it waits; true: this breakout stays silent for good.
   */
  check(session, ms, chase = false) { return chase === null ? 0 : this.once(freshBreakout(session?.breakout, session?.openTime, ms), chase); }
}

export class ConfirmedSound extends Sound {
  constructor(options) { super(CONFIRMED_TONES, CONFIRMED_KEY, options); }

  /** Plays the side that became CONFIRMED with the candle that just closed, once. sound: { t, dir } or null (src/data/trendFeed.js card). */
  check(sound) { return this.once(sound); }
}

export class DipSound extends Sound {
  constructor(options) { super(DIP_TONES, DIP_KEY, options, 'triangle'); }

  /** Plays the DIP of the candle that just closed, once, in its first minute. dip: src/data/dipFeed.js value() (null, late or DON'T CHASE: nothing). */
  check(dip) { return dip?.kind === 'dip' && !dip.late ? this.once({ t: dip.t, dir: dip.side * (dip.strong ? 2 : 1) }) : 0; }
}

export class FiveSound extends Sound {
  constructor(options) { super(FIVE_TONES, FIVE_KEY, options); }

  /** Plays a new five-minute call with the trend, once, in its own minute. five: src/data/fiveFeed.js value() (null, late, not fresh: nothing). */
  check(five) { return five?.fresh && !five.late ? this.once({ t: five.t, dir: five.side * (five.grade === 2 ? 2 : 1) }) : 0; }
}

export class SmcSound extends Sound {
  constructor(options) { super(SMC_TONES, SMC_KEY, options, 'square'); }

  /**
   * Plays a new BUY or SELL of SMC Confluence in the first minute after the close it was given at, and once more when the same setup rises (STRONG, then 10/10): never the same height twice, and never a lower one after a higher.
   * news: src/data/smcFeed.js news() ({ setup, side, grade 1 | 2 | 3, t: that close }) or null; now: the market's clock. The highest one played is kept for each of the last setups, so a reload does not say it again.
   */
  check(news, now) {
    if (!news || !(now >= news.t && now < news.t + M1)) return 0;
    const said = new Map((this.last ?? '').split(' ').filter(Boolean).map((x) => { const [grade, ...setup] = x.split('|'); return [setup.join('|'), +grade]; }));
    if (news.grade <= (said.get(news.setup) ?? 0)) return 0;
    said.delete(news.setup); said.set(news.setup, news.grade); this.last = [...said].slice(-SMC_SETUPS).map(([setup, grade]) => `${grade}|${setup}`).join(' ');
    try { this.storage?.setItem(this.key, this.last); } catch { /* storage unavailable */ }
    this.play(news.side * news.grade); return news.side * news.grade;
  }
}
