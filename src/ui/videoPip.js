/**
 * Mobile pop-out. Phones have no Document Picture-in-Picture, but Android Chrome and
 * iOS Safari can float a <video> above other apps. We paint the key live numbers on a
 * canvas, stream the canvas into a hidden video and put that video in Picture-in-Picture.
 * The floating window is a live picture (it cannot be tapped into); closing it returns.
 * A page can float only ONE video, so all four timeframes (H8, H4, H1, M15) are drawn
 * inside it: each with its timer, bias, score, change from its own open and Close Estimate.
 */
const FPS_MS = 500, OUT_W = 600;
// Edge padding is PAD (1px): no empty frame; the freed room goes to larger text instead.
const PAD = 1;
const COLORS = { bull: '#22c58b', bear: '#ff5367', warn: '#f5b942', info: '#5b9dff', na: '#8a93a6' };
const color = (node) => COLORS[node?.dataset?.tone] ?? '#e8ecf3';

/** True when this browser can float a video over other apps. */
export function videoPipSupported() {
  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') return false;
  if (document.pictureInPictureEnabled) return true;
  const video = document.createElement('video');
  return typeof video.webkitSetPresentationMode === 'function'
    && video.webkitSupportsPresentationMode?.('picture-in-picture') !== false;
}

export class VideoPip {
  constructor(win, onChange) {
    this.win = win;
    this.onChange = onChange;
    this.active = false;
    // The wide 2 × 2 grid is asked for first (phones allow up to about 2.39:1); a phone that
    // opens a squarer or taller window gets the 4-row layout at the window's own shape.
    const grid = layoutFor(Infinity);
    this.aspect = grid.w / grid.h;
    this.canvas = Object.assign(document.createElement('canvas'), { width: OUT_W, height: Math.round(OUT_W / this.aspect) });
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
    this.#draw();
    video.srcObject = this.canvas.captureStream(4);
    video.play().catch(() => {});
    video.addEventListener('leavepictureinpicture', () => this.#stopped());
    video.addEventListener('webkitpresentationmodechanged', () => {
      if (video.webkitPresentationMode !== 'picture-in-picture') this.#stopped();
    });
  }

  /** Must be called straight from a click: browsers only allow PiP after a user gesture. */
  async open() {
    this.#draw();
    this.timer ??= setInterval(() => this.#draw(), FPS_MS);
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
  }

  async close() {
    if (document.pictureInPictureElement === this.video) await document.exitPictureInPicture();
    else if (this.video.webkitPresentationMode === 'picture-in-picture') this.video.webkitSetPresentationMode('inline');
    this.#stopped();
  }

  #stopped() {
    if (!this.active && !this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    this.active = false;
    this.onChange(false);
  }

  /** Match the picture to the real PiP window, so phones that pick their own shape do not stretch it. */
  #fit(pw) {
    if (!pw?.width || !pw?.height) return;
    const aspect = pw.width / pw.height;
    if (Math.abs(aspect - this.aspect) / this.aspect < 0.05) return;
    this.aspect = aspect;
    this.#draw();
  }

  /**
   * All four timeframes in the one floating window (a page can only float one video).
   * Wide window: 2 × 2 grid (H8 H4 / H1 M15). Tall or square window: 4 rows, H8 on top.
   */
  #draw() {
    const c = this.ctx, text = (n) => n?.textContent?.trim() || '';
    const L = layoutFor(this.aspect);
    const cw = OUT_W, ch = Math.round(Math.min(1400, Math.max(200, OUT_W / this.aspect)));
    if (this.canvas.width !== cw || this.canvas.height !== ch) Object.assign(this.canvas, { width: cw, height: ch });
    const k = Math.min(cw / L.w, ch / L.h);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#06080c';
    c.fillRect(0, 0, cw, ch);
    c.setTransform(k, 0, 0, k, (cw - L.w * k) / 2, (ch - L.h * k) / 2);
    c.textBaseline = 'alphabetic';
    const font = (size, weight = 600) => { c.font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`; };
    // Draw text at `size`, shrinking it only if it would be wider than maxW (so nothing overlaps).
    const put = (str, x, y, size, weight, maxW) => {
      font(size, weight);
      const w = c.measureText(str).width;
      if (maxW > 0 && w > maxW) font(Math.max(8, Math.floor((size * maxW) / w)), weight);
      c.fillText(str, x, y);
      return Math.min(w, maxW > 0 ? maxW : w);
    };
    const width = (str, size, weight) => { font(size, weight); return c.measureText(str).width; };
    const GAP = 8;

    // header: symbol · state · live price (the same for every timeframe)
    const state = this.win.querySelector('.title-row [data-ref="state"]');
    const price = this.win.querySelector('.tf-mini [data-ref="price"]');
    const priceText = text(price) || 'N/A';
    // The price gets at most ~55 % of the row, so the symbol and state always fit beside it (one-column layout is narrow).
    const priceW = Math.min(width(priceText, 40, 800), L.w * 0.55);
    c.fillStyle = '#e8ecf3'; c.textAlign = 'right';
    put(priceText, L.w - PAD, 42, 40, 800, priceW);
    c.textAlign = 'left';
    const room = L.w - 2 * PAD - priceW - 2 * GAP;
    const titleW = put('BTCUSDT', PAD, 40, 28, 800, room * 0.62);
    c.fillStyle = color(state);
    put(text(state), PAD + titleW + GAP, 40, 22, 700, Math.max(1, room - titleW - GAP));

    const cards = [...this.win.querySelectorAll('.tf-mini')];
    cards.forEach((card, i) => {
      const col = i % L.cols, row = Math.floor(i / L.cols);
      const x0 = col * CELL.w + PAD, y0 = HEAD + row * CELL.h;
      const x1 = (col + 1) * CELL.w - PAD - (col < L.cols - 1 ? GAP / 2 : 0);
      const left = x0 + (col ? GAP / 2 : 0), span = x1 - left;
      const ref = (name) => card.querySelector(`[data-ref="${name}"]`);
      const mc = ref('masterCompact');
      const pick = (sel) => mc?.querySelector(sel);

      // separators
      c.fillStyle = '#1b2130';
      c.fillRect(x0, y0, CELL.w - 2 * PAD, 2);
      if (col) c.fillRect(col * CELL.w - 1, y0, 2, CELL.h);

      // line 1: timeframe · bias ............ timer
      const timerText = text(ref('timer'));
      const timerW = width(timerText, 30, 800);
      c.fillStyle = '#e8ecf3'; c.textAlign = 'right';
      put(timerText, x1, y0 + 36, 30, 800);
      c.textAlign = 'left'; c.fillStyle = COLORS.info;
      const tagW = put(card.dataset.tf || '', left, y0 + 36, 30, 900);
      c.fillStyle = COLORS[mc?.dataset?.tone] ?? '#e8ecf3';
      put(text(pick('.mm-c-bias')) || 'N/A', left + tagW + GAP, y0 + 36, 28, 900, span - tagW - timerW - 2 * GAP);

      // line 2: change from this timeframe's open ............ score
      const scoreText = text(pick('.mm-c-score'));
      const scoreW = width(scoreText, 24, 700);
      c.fillStyle = '#c9d1de'; c.textAlign = 'right';
      put(scoreText, x1, y0 + 70, 24, 700);
      c.textAlign = 'left'; c.fillStyle = color(ref('miniChange'));
      put(text(ref('miniChange')), left, y0 + 70, 24, 700, span - scoreW - GAP);

      // close estimate bar: red | neutral | green (square ends)
      const share = (sel) => parseFloat(pick(sel)?.style.width) / 100 || 0;
      const by = y0 + 80, bh = 13;
      let x = left;
      c.fillStyle = '#1b2130'; c.fillRect(left, by, span, bh);
      for (const [sel, fill] of [['.mm-dual .r', COLORS.bear], ['.mm-dual .y', COLORS.warn], ['.mm-dual .g', COLORS.bull]]) {
        const w = share(sel) * span;
        c.fillStyle = fill; c.fillRect(x, by, w, bh); x += w;
      }
      const bullText = text(pick('.mm-c-labels .bull'));
      const bullW = width(bullText, 22, 700);
      c.textAlign = 'right'; c.fillStyle = COLORS.bull;
      put(bullText, x1, y0 + 116, 22, 700);
      c.textAlign = 'left'; c.fillStyle = COLORS.bear;
      put(text(pick('.mm-c-labels .bear')), left, y0 + 116, 22, 700, span - bullW - GAP);
    });
  }
}

/** One timeframe cell and the header, in layout units. */
const HEAD = 52;
const CELL = { w: 300, h: 124 };
/** 2 × 2 when the window is wide enough (≈2.1:1), else 4 rows (≈0.56:1). */
function layoutFor(aspect) {
  const cols = aspect >= 1.2 ? 2 : 1;
  const rows = 4 / cols;
  return { cols, w: cols * CELL.w, h: HEAD + rows * CELL.h };
}
