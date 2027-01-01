import { drawPip, CORNER_CSS, engineExtra, METER_LINES } from './pipDraw.js';

/**
 * Mobile pop-out. Phones have no Document Picture-in-Picture, but Android Chrome and
 * iOS Safari can float a <video> above other apps. We paint the window on a canvas, stream
 * the canvas into a hidden video and put that video in Picture-in-Picture.
 * The floating window is a live picture (it cannot be tapped into); closing it returns.
 * What it shows: the M5 chart and under it the meter (src/ui/pipDraw.js),
 * painted edge to edge and clear of the rounded corners. Its candles are narrower than the dashboard's (PIP_ZOOM); everything else has the same size.
 * The window is always tall and narrow, 2:3 (PIP_SHAPE, the owner's choice). Chrome on Android opens it in the shape of the video ELEMENT's box on the page, in device pixels rounded outwards
 * (PictureInPictureActivity.createActivity), and only then asks the phone for the video's own shape, which some phones (an OPPO A6) do not follow any more. So both are 2:3 from the start: the hidden
 * element (PIP_BOX; when it was 1 × 1 px its box came out as 2 × 2 device pixels, a square window, or now and then as 2 × 3) and the picture, one size from the first frame on, whatever shape the phone
 * reports (Chrome stretches the picture to the window).
 */
const FPS_MS = 500;
/** The floating window's shape, width ÷ height: tall and narrow, always. */
export const PIP_SHAPE = 2 / 3;
/** The hidden video element's size on the page, CSS px: the shape the window opens in. Multiples of 16, so whole device pixels at every usual pixel ratio. */
export const PIP_BOX = Object.freeze({ width: 160, height: 240 });
/** A picture's base shape when none is given. */
const ASPECT = 16 / 9;
/** About 0.9 megapixels at any shape (1280 × 720 at 16:9): sharp text when the window is enlarged. */
const PIXELS = 1280 * 720;
/** Window width assumed until the phone reports it (CSS px; an OPPO A6's 2:3 window), for the corner margin. */
const ASSUMED_CSS_W = 205;
/** The candles' width in the floating window, as a share of the dashboard's: zoomed out, a third more candles are seen. */
export const PIP_ZOOM = 0.75;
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

/** How many engine lines (RSI, volume, or the meter's METER_LINES): a number, or true for one (the RSI engine's alone). */
const engineLines = (lines) => (lines === true ? 1 : Math.max(0, Number(lines) || 0));

/**
 * The picture for a base shape: pictureSize's, made taller by the engines' lines (lines: how many,
 * or true for one), never past the tallest shape a window takes. base: the height the chart and
 * lines are sized for.
 */
export function pictureFrame(aspect, lines = 0) {
  const { width, height } = pictureSize(aspect), n = engineLines(lines);
  if (!n) return { width, height, base: height };
  return { width, height: Math.min(height + engineExtra(width, height, n), Math.floor(width / MIN_ASPECT)), base: height };
}

/**
 * The base shape whose picture (pictureFrame) has a window's shape: found by halving, as the
 * picture's shape grows with the base's. Gives the same base for the shape its own picture has, so
 * a phone that sizes its window to the picture settles at once.
 */
export function baseAspect(windowAspect, lines = 0) {
  const want = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, windowAspect || ASPECT)), n = engineLines(lines);
  if (!n) return want;
  const shape = (a) => { const f = pictureFrame(a, n); return f.width / f.height; };
  let lo = MIN_ASPECT, hi = MAX_ASPECT;
  if (shape(hi) <= want) return hi;
  if (shape(lo) >= want) return lo;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (shape(mid) < want) lo = mid; else hi = mid;
  }
  return Math.abs(shape(lo) - want) <= Math.abs(shape(hi) - want) ? lo : hi;
}

/** The floating window's picture: one size whatever the model (PIP_SHAPE); only the height its chart and lines are sized for (base) goes by how many engine lines there are. */
export function pipFrame(lines = METER_LINES) {
  const of = (n) => pictureFrame(baseAspect(PIP_SHAPE, n), n), { width, height } = of(METER_LINES), f = of(lines);
  return { width, height, base: Math.round((f.base * width) / f.width) };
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
    this.lines = 0;
    this.winW = null;
    this.lastDraw = -Infinity;
    this.canvas = document.createElement('canvas');
    { const { width, height } = pipFrame(); Object.assign(this.canvas, { width, height }); }
    this.ctx = this.canvas.getContext('2d');
    const video = document.createElement('video');
    Object.assign(video, { muted: true, playsInline: true, autoplay: true });
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.setAttribute('aria-hidden', 'true');
    // Must be in the DOM (iOS) and in the window's shape (Android), but invisible and out of every tap's way. At the top left: a box that begins outside the screen is not taken.
    video.style.cssText = `position:fixed;left:0;top:0;width:${PIP_BOX.width}px;height:${PIP_BOX.height}px;object-fit:fill;opacity:0;pointer-events:none;`;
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

  /** How wide the picture is in the real window: sets the corner margin, never the picture's shape. */
  #fit(pw) {
    if (!pw?.width || !pw?.height) return;
    this.winW = windowCssWidth(Math.min(pw.width, pw.height * PIP_SHAPE), {
      dpr: globalThis.devicePixelRatio,
      screenW: globalThis.screen?.width,
      android: /Android/i.test(globalThis.navigator?.userAgent ?? ''),
    });
    this.refresh(true);
  }

  /** Paints the picture, unless it would be exactly the last one (nothing on it changed) and not forced. */
  #draw(model, force = false) {
    this.lines = model.meter ? METER_LINES : (model.rsi !== undefined ? 1 : 0) + (model.flow !== undefined ? 1 : 0) + (model.patternScore !== undefined ? 1 : 0);
    const { width, height, base } = pipFrame(this.lines);
    const opts = { width, height, radius: (CORNER_CSS * width) / (this.winW || ASSUMED_CSS_W), base, zoom: PIP_ZOOM };
    const sig = JSON.stringify([model, opts]);
    if (!force && sig === this.lastSig && this.canvas.width === width && this.canvas.height === height) return;
    this.lastSig = sig;
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    drawPip(this.ctx, model, opts);
  }
}
