import { pipModel, alignBanner, AlignAlert, AlignAge, FlagHold } from './pipModel.js';
import { drawPip, CORNER_CSS } from './pipDraw.js';
import { Chime } from './chime.js';
import { diag } from '../core/diag.js';

/**
 * Mobile pop-out. Phones have no Document Picture-in-Picture, but Android Chrome and
 * iOS Safari can float a <video> above other apps. We paint the window on a canvas, stream
 * the canvas into a hidden video and put that video in Picture-in-Picture.
 * The floating window is a live picture (it cannot be tapped into); closing it returns.
 *
 * A page can float only ONE video, so all four timeframes (H8, H4, H1, M15) are drawn in it,
 * each with what its Master Meter says and what qualifies it (src/ui/pipModel.js), painted
 * edge to edge and clear of the rounded corners (src/ui/pipDraw.js). When all four have been
 * Bullish (or all four Bearish) for 12 s a short sound plays once (AlignAlert + Chime): three
 * notes when no cell shows a data caution, two soft notes (and a yellow outline on the banner)
 * when one shows TURN?, CONFLICT or VOL↑ (EARLY is only seen: it comes from the clock, not
 * the data); and a short low double beep when that alignment is really lost (30 s,
 * AlignAlert.lost). Cautions (TURN?, CONFLICT, VOL↑) are held on screen for 10 s so they do
 * not blink (FlagHold).
 * The banner says how long all four have agreed ("▲ ALL 4 · 2:15", AlignAge); that clock
 * also runs while the window is closed (observe), so opening it on an old alignment does
 * not make it look new.
 */
const FPS_MS = 500;
/** Shape asked for: 16:9, the usual floating-window shape. Phones may give another; the drawing follows. */
const ASPECT = 16 / 9;
/** About 0.9 megapixels at any shape (1280 × 720 at 16:9): sharp text when the window is enlarged. */
const PIXELS = 1280 * 720;
/** Window width assumed until the phone reports it (CSS px), for the corner margin. */
const ASSUMED_CSS_W = 260;
/** Android's limits for a floating window's shape. */
const MIN_ASPECT = 1 / 2.39, MAX_ASPECT = 2.39;
/** How long the banner stays outlined after a sound. */
const FLASH_MS = 8000;
/** How long a caution stays on screen after it cleared (FlagHold). */
const HOLD_MS = 10_000;

/** True when this browser can float a video over other apps. */
export function videoPipSupported() {
  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') return false;
  if (document.pictureInPictureEnabled) return true;
  const video = document.createElement('video');
  return typeof video.webkitSetPresentationMode === 'function'
    && video.webkitSupportsPresentationMode?.('picture-in-picture') !== false;
}

/**
 * The floating window's width in CSS px, from what the browser reports. Chrome on Android
 * reports it in device pixels (an OPPO A6 at 2× gave 512 for a 256 CSS px window), so on
 * Android, or whenever it is wider than the screen could be in CSS px, it is divided by the
 * pixel ratio. Used only for the corner margin, so erring larger is the safe side.
 */
export function windowCssWidth(reported, { dpr = 1, screenW = Infinity, android = false } = {}) {
  if (!(reported > 0)) return null;
  const device = android || reported > screenW * 1.05;
  return device ? reported / Math.max(1, dpr || 1) : reported;
}

/** Picture size for a window shape: about PIXELS pixels in all. */
export function pictureSize(aspect) {
  const a = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect || ASPECT));
  const width = Math.round(Math.sqrt(PIXELS * a));
  return { width, height: Math.round(width / a) };
}

export class VideoPip {
  /**
   * win: the app window. onChange(open): called when the floating window opens or closes.
   * source(): the four timeframes' Dashboard.pipInfo(), H8 → M15.
   * chime / now: the sound and the clock (replaceable in tests).
   */
  constructor(win, onChange, { source = () => [], chime = new Chime(), now = () => Date.now() } = {}) {
    this.win = win;
    this.onChange = onChange;
    this.source = source;
    this.chime = chime;
    this.now = now;
    this.active = false;
    this.aspect = ASPECT;
    this.winW = null;
    this.alert = new AlignAlert();
    this.hold = new FlagHold({ holdMs: HOLD_MS });
    this.age = new AlignAge(); // kept when the window is closed and opened again
    this.alertAt = -Infinity;
    this.alertCaution = false; // the last alignment sound came with a caution on some cell
    this.lastDraw = -Infinity;
    this.lastRead = -Infinity;
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas, pictureSize(this.aspect));
    this.ctx = this.canvas.getContext('2d');
    const video = document.createElement('video');
    Object.assign(video, { muted: true, playsInline: true, autoplay: true });
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    // Must be in the DOM (iOS) but invisible; 1px keeps it "rendered".
    video.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.append(video);
    this.video = video;
    // Prime the stream now so the click can go straight to Picture-in-Picture (iOS needs that).
    this.refresh(true);
    video.srcObject = this.canvas.captureStream(4);
    video.play().catch(() => {});
    video.addEventListener('leavepictureinpicture', () => this.#stopped());
    video.addEventListener('webkitpresentationmodechanged', () => {
      if (video.webkitPresentationMode !== 'picture-in-picture') this.#stopped();
    });
  }

  /** Must be called straight from a click: browsers only allow PiP (and sound) after a user gesture. */
  async open() {
    this.chime.unlock(); // before any await, so it still counts as part of the tap
    this.alert = new AlignAlert();
    this.hold = new FlagHold({ holdMs: HOLD_MS });
    this.alertAt = -Infinity;
    this.refresh(true);
    this.timer ??= setInterval(() => this.refresh(), FPS_MS);
    try {
      if (this.video.paused) await this.video.play();
      if (this.video.readyState < 1) await new Promise((r) => this.video.addEventListener('loadedmetadata', r, { once: true }));
      if (this.video.requestPictureInPicture) {
        const pw = await this.video.requestPictureInPicture();
        this.#fit(pw);
        pw?.addEventListener?.('resize', () => this.#fit(pw));
      } else this.video.webkitSetPresentationMode('picture-in-picture');
    } catch (e) {
      clearInterval(this.timer);
      this.timer = null;
      throw e;
    }
    this.active = true;
    this.onChange(true);
    this.refresh(true); // all four already on one side: the sound plays now
  }

  async close() {
    if (document.pictureInPictureElement === this.video) await document.exitPictureInPicture();
    else if (this.video.webkitPresentationMode === 'picture-in-picture') this.video.webkitSetPresentationMode('inline');
    this.#stopped();
  }

  /**
   * Redraws the floating window and plays the sound when all four timeframes have just
   * lined up, or when the alignment that sounded is really lost. Runs every half second and
   * after every dashboard update (main.js), so it keeps going even if a phone slows down
   * timers while another app is in front.
   */
  refresh(force = false) {
    const t = this.now();
    if (!force && t - this.lastDraw < 200) return;
    this.lastDraw = t;
    const model = this.#read(t);
    this.hold.apply(model.frames, t);
    if (this.active) {
      const held = model.alignAge ? model.alignAge.sec * 1000 : null;
      const side = this.alert.update(model.frames.map((f) => f.side), t, model.live, held);
      if (side) {
        // a data caution on screen (held ones included): TURN?, CONFLICT or VOL↑ on any cell;
        // EARLY (soft, from the clock) does not soften the sound
        this.alertCaution = model.frames.some((f) => f.flag && !f.flag.soft && f.flag.tone === 'warn');
        this.chime.play(this.alertCaution ? `${side}Caution` : side);
        this.alertAt = t;
      } else if (this.alert.lost) {
        this.alertCaution = false;
        this.chime.play('Lost');
        this.alertAt = t;
      }
    }
    this.#draw(model, t, force);
  }

  /**
   * While the window is closed: only keeps the alignment's clock (AlignAge) going, so the
   * banner shows the real age when the window is opened. Called after every dashboard
   * update (main.js); nothing is drawn and no sound plays.
   */
  observe() {
    if (this.active) { this.refresh(); return; }
    const t = this.now();
    if (t - this.lastRead < 200) return;
    this.#read(t);
  }

  /** The four timeframes now, with the alignment's age in the banner. */
  #read(t) {
    this.lastRead = t;
    let infos = [];
    try { infos = this.source() ?? []; } catch (e) { diag.log('warn', `floating window: ${e.message}`); /* draw N/A rather than stop */ }
    const model = pipModel(infos);
    const age = this.age.update(model.frames.map((f) => f.side), t, model.live);
    if (age) model.align = alignBanner(model.frames, age);
    model.alignAge = age;
    return model;
  }

  #stopped() {
    if (!this.active && !this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    this.active = false;
    this.onChange(false);
  }

  /**
   * Match the picture to the real window, so a phone that picks its own shape gets a full
   * picture instead of empty bands at the sides; its width also sets the corner margin.
   */
  #fit(pw) {
    if (!pw?.width || !pw?.height) return;
    this.winW = windowCssWidth(pw.width, {
      dpr: globalThis.devicePixelRatio,
      screenW: globalThis.screen?.width,
      android: /Android/i.test(globalThis.navigator?.userAgent ?? ''),
    });
    const aspect = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, pw.width / pw.height));
    if (Math.abs(aspect - this.aspect) / this.aspect >= 0.05) this.aspect = aspect;
    this.refresh(true);
  }

  /** Paints the picture, unless it would be exactly the last one (nothing on it changed) and not forced. */
  #draw(model, t, force = false) {
    const { width, height } = pictureSize(this.aspect);
    const opts = {
      width, height,
      radius: (CORNER_CSS * width) / (this.winW || ASSUMED_CSS_W),
      sound: this.chime.ready ? 'on' : 'off',
      flash: t - this.alertAt < FLASH_MS ? (this.alertCaution ? 'caution' : true) : false,
    };
    const { alignAge, ...shown } = model;
    const sig = JSON.stringify([shown, opts]);
    if (!force && sig === this.lastSig && this.canvas.width === width && this.canvas.height === height) return;
    this.lastSig = sig;
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    drawPip(this.ctx, model, opts);
  }
}
