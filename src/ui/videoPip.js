import { drawPip, CORNER_CSS, engineExtra, scoreExtra } from './pipDraw.js';

/**
 * Mobile pop-out. Phones have no Document Picture-in-Picture, but Android Chrome and
 * iOS Safari can float a <video> above other apps. We paint the window on a canvas, stream
 * the canvas into a hidden video and put that video in Picture-in-Picture.
 * The floating window is a live picture (it cannot be tapped into); closing it returns.
 * What it shows: the M5 chart and the E / I structure of M1, M5 and M15 (src/ui/pipDraw.js),
 * painted edge to edge and clear of the rounded corners. With the RSI and volume engines (a model
 * with an rsi or flow key) the picture is made taller by their lines, so the chart and the other
 * lines keep their size; so it is for the structure score's cards (a score key) where they need a
 * row of their own (a window that is not wide).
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

/** How many engine lines (RSI, volume): a count, or true for one (the RSI engine's alone). */
const engineLines = (lines) => (lines === true ? 1 : Math.max(0, Math.floor(Number(lines)) || 0));

/**
 * The picture for a base shape: pictureSize's, made taller by the engines' lines (lines: how many,
 * or true for one) and, with the structure score's cards (score), by their own row where they need
 * one, never past the tallest shape a window takes. base: the height the chart and lines are sized for.
 */
export function pictureFrame(aspect, lines = 0, score = false) {
  const { width, height } = pictureSize(aspect), n = engineLines(lines), tall = height + (n ? engineExtra(width, height, n) : 0);
  if (!n && !score) return { width, height, base: height };
  return { width, height: Math.min(tall + (score ? scoreExtra(width, tall, height) : 0), Math.floor(width / MIN_ASPECT)), base: height };
}

/**
 * The base shape whose picture (pictureFrame) has a window's shape: found by halving, as the
 * picture's shape grows with the base's. Gives the same base for the shape its own picture has, so
 * a phone that sizes its window to the picture settles at once.
 */
export function baseAspect(windowAspect, lines = 0, score = false) {
  const want = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, windowAspect || ASPECT)), n = engineLines(lines);
  if (!n && !score) return want;
  const shape = (a) => { const f = pictureFrame(a, n, score); return f.width / f.height; };
  let lo = MIN_ASPECT, hi = MAX_ASPECT;
  if (shape(hi) <= want) return hi;
  if (shape(lo) >= want) return lo;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (shape(mid) < want) lo = mid; else hi = mid;
  }
  return Math.abs(shape(lo) - want) <= Math.abs(shape(hi) - want) ? lo : hi;
}

export class VideoPip {
  /**
   * onChange(open): called when the floating window opens or closes.
   * source(): the picture's model (drawPip). now: the clock (replaceable in tests).
   */
  constructor(onChange, { source = () => ({}), now = () => Date.now() } = {}) {
    this.onChange = onChange;
    this.source = source;
    this.now = now;
    this.active = false;
    this.aspect = ASPECT;
    this.lines = 0;
    this.score = false;
    this.winW = null;
    this.lastDraw = -Infinity;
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

  /** Must be called straight from a click: browsers only allow PiP after a user gesture. */
  async open() {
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
    this.refresh(true);
  }

  async close() {
    if (document.pictureInPictureElement === this.video) await document.exitPictureInPicture();
    else if (this.video.webkitPresentationMode === 'picture-in-picture') this.video.webkitSetPresentationMode('inline');
    this.#stopped();
  }

  /**
   * Redraws the floating window. Runs every half second and after every page update
   * (main.js), so it keeps going even if a phone slows down timers while another app is in front.
   */
  refresh(force = false) {
    const t = this.now();
    if (!force && t - this.lastDraw < 200) return;
    this.lastDraw = t;
    let model = {};
    try { model = this.source() ?? {}; } catch { /* draw "no data yet" rather than stop */ }
    this.#draw(model, force);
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
    const frame = pictureFrame(this.aspect, this.lines, this.score), shown = frame.width / frame.height;
    if (Math.abs(aspect - shown) / shown >= 0.05) this.aspect = baseAspect(aspect, this.lines, this.score);
    this.refresh(true);
  }

  /** Paints the picture, unless it would be exactly the last one (nothing on it changed) and not forced. */
  #draw(model, force = false) {
    this.lines = (model.rsi !== undefined ? 1 : 0) + (model.flow !== undefined ? 1 : 0);
    this.score = model.score !== undefined;
    const { width, height, base } = pictureFrame(this.aspect, this.lines, this.score);
    const opts = { width, height, radius: (CORNER_CSS * width) / (this.winW || ASSUMED_CSS_W), base };
    const sig = JSON.stringify([model, opts]);
    if (!force && sig === this.lastSig && this.canvas.width === width && this.canvas.height === height) return;
    this.lastSig = sig;
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    drawPip(this.ctx, model, opts);
  }
}
