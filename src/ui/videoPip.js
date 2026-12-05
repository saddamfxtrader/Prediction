/**
 * Mobile pop-out. Phones have no Document Picture-in-Picture, but Android Chrome and
 * iOS Safari can float a <video> above other apps. We paint the key live numbers on a
 * canvas, stream the canvas into a hidden video and put that video in Picture-in-Picture.
 * The floating window is a live picture (it cannot be tapped into); closing it returns.
 */
const FPS_MS = 500, OUT_W = 600;
// Two layouts as [y, font size, …]. WIDE is asked for first: phones cap PiP at about 2.39:1,
// so 600×252 (2.38:1) is the widest allowed. Some phones still open a squarer window: then
// SQUARE is used, at the window's own shape, instead of squeezing WIDE into it.
// Edge padding is PAD (1px): no empty frame; the freed room goes to larger text instead.
const PAD = 1;
const WIDE = {
  w: 600, h: 252, title: [26, 30], state: [0, 26], timer: [31, 38], price: [99, 82], change: [134, 33],
  dir: [96, 44], agree: [134, 27, 'right'], sep: 145, bias: [182, 41], score: [0, 33], bar: [193, 19], labels: [244, 27],
};
const SQUARE = {
  w: 400, h: 320, title: [26, 28], state: [0, 24], timer: [31, 34], price: [104, 76], change: [146, 32],
  dir: [146, 36], agree: [180, 26, 'left'], sep: 194, bias: [242, 44], score: [0, 32], bar: [256, 24], labels: [310, 32],
};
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
    this.aspect = WIDE.w / WIDE.h;
    this.canvas = Object.assign(document.createElement('canvas'), { width: OUT_W, height: Math.round(OUT_W / (WIDE.w / WIDE.h)) });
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

  /** A node of the active timeframe: its mini card first, then its dashboard, then the shared title bar. */
  #ref(name) {
    const sel = `[data-ref="${name}"]`;
    return this.win.querySelector(`.tf-mini.active ${sel}`)
      ?? this.win.querySelector(`.body:not([hidden]) ${sel}`)
      ?? this.win.querySelector(`.title-row ${sel}`);
  }

  /** Match the picture to the real PiP window, so phones that pick their own shape do not stretch it. */
  #fit(pw) {
    if (!pw?.width || !pw?.height) return;
    const aspect = pw.width / pw.height;
    if (Math.abs(aspect - this.aspect) / this.aspect < 0.05) return;
    this.aspect = aspect;
    this.#draw();
  }

  #draw() {
    const c = this.ctx, text = (n) => n?.textContent?.trim() || '';
    const state = this.#ref('state'), price = this.#ref('price'), change = this.#ref('miniChange');
    const dir = this.#ref('direction'), timer = this.#ref('timer');
    const mc = this.#ref('masterCompact');
    const pick = (sel) => mc?.querySelector(sel);

    // Canvas follows the window shape; the layout is scaled evenly inside it (never stretched).
    const aspect = this.aspect;
    const cw = OUT_W, ch = Math.round(Math.min(1000, Math.max(200, OUT_W / aspect)));
    if (this.canvas.width !== cw || this.canvas.height !== ch) Object.assign(this.canvas, { width: cw, height: ch });
    const L = aspect >= 1.7 ? WIDE : SQUARE;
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
      if (maxW > 0 && w > maxW) font(Math.max(8, Math.floor(size * maxW / w)), weight);
      c.fillText(str, x, y);
      return Math.min(w, maxW > 0 ? maxW : w);
    };
    const width = (str, size, weight) => { font(size, weight); return c.measureText(str).width; };
    const Lx = PAD, R = L.w - PAD, span = R - Lx, GAP = 8;

    // top row: symbol · connection state · countdown
    const timerText = `⏱ ${text(timer)}`;
    const timerW = width(timerText, L.timer[1], 700);
    c.fillStyle = '#e8ecf3'; c.textAlign = 'right';
    put(timerText, R, L.timer[0], L.timer[1], 700);
    c.textAlign = 'left';
    const titleW = put(`BTCUSDT · ${this.win.dataset.tf || 'H1'}`, Lx, L.title[0], L.title[1], 700, span - timerW - GAP);
    c.fillStyle = color(state);
    const stateX = Lx + titleW + GAP;
    put(text(state), stateX, L.title[0], L.state[1], 600, R - timerW - GAP - stateX);

    // price + change + direction
    const dirText = text(dir), dirW = width(dirText, L.dir[1], 800);
    c.fillStyle = color(dir); c.textAlign = 'right';
    put(dirText, R, L.dir[0], L.dir[1], 800);
    c.textAlign = 'left'; c.fillStyle = color(price);
    put(text(price), Lx, L.price[0], L.price[1], 800, span - (L === WIDE ? dirW + GAP : 0));
    const agreeText = text(pick('.mm-c-agree'));
    const sameRow = L.agree[2] === 'right';
    const agreeW = sameRow ? width(agreeText, L.agree[1], 500) : 0;
    const rowDirW = L === SQUARE ? dirW : 0;
    c.fillStyle = color(change);
    put(text(change), Lx, L.change[0], L.change[1], 600, span - (sameRow ? agreeW : rowDirW) - GAP);
    c.fillStyle = '#8a93a6'; c.textAlign = L.agree[2];
    put(agreeText, sameRow ? R : Lx, L.agree[0], L.agree[1], 500, span);

    // master bias line
    c.fillStyle = '#1b2130'; c.fillRect(Lx, L.sep, span, 2);
    const scoreText = text(pick('.mm-c-score')), scoreW = width(scoreText, L.score[1], 600);
    c.fillStyle = '#c9d1de'; c.textAlign = 'right';
    put(scoreText, R, L.bias[0], L.score[1], 600);
    c.textAlign = 'left'; c.fillStyle = COLORS[mc?.dataset?.tone] ?? '#e8ecf3';
    put(text(pick('.mm-c-bias')) || 'N/A', Lx, L.bias[0], L.bias[1], 800, span - scoreW - GAP);

    // close estimate bar: red | neutral | green (square ends, no rounding)
    const share = (sel) => parseFloat(pick(sel)?.style.width) / 100 || 0;
    const parts = [['.mm-dual .r', COLORS.bear], ['.mm-dual .y', COLORS.warn], ['.mm-dual .g', COLORS.bull]];
    const [by, bh] = L.bar;
    let x = Lx;
    c.fillStyle = '#1b2130'; c.fillRect(Lx, by, span, bh);
    for (const [sel, fill] of parts) {
      const w = share(sel) * span;
      c.fillStyle = fill; c.fillRect(x, by, w, bh); x += w;
    }
    const bullText = text(pick('.mm-c-labels .bull')), bullW = width(bullText, L.labels[1], 600);
    c.textAlign = 'right'; c.fillStyle = COLORS.bull;
    put(bullText, R, L.labels[0], L.labels[1], 600);
    c.textAlign = 'left'; c.fillStyle = COLORS.bear;
    put(text(pick('.mm-c-labels .bear')), Lx, L.labels[0], L.labels[1], 600, span - bullW - GAP);
  }
}
