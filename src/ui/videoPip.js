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
const WIDE = {
  w: 600, h: 252, title: [34, 20], state: [0, 18], timer: [36, 26], price: [98, 52], change: [130, 22],
  dir: [96, 28], agree: [130, 17, 'right'], sep: 146, bias: [182, 26], score: [0, 20], bar: [198, 10], labels: [234, 16],
};
const SQUARE = {
  w: 400, h: 320, title: [34, 18], state: [0, 16], timer: [36, 24], price: [104, 56], change: [142, 22],
  dir: [142, 26], agree: [172, 17, 'left'], sep: 190, bias: [234, 30], score: [0, 22], bar: [254, 14], labels: [296, 18],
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

  #ref(name) { return this.win.querySelector(`[data-ref="${name}"]`); }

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
    const R = L.w - 20;

    // top row: symbol · connection state · countdown
    font(L.title[1], 700); c.fillStyle = '#e8ecf3'; c.textAlign = 'left';
    c.fillText('BTCUSDT · H1', 20, L.title[0]);
    const stateX = 20 + c.measureText('BTCUSDT · H1').width + 12;
    font(L.state[1]); c.fillStyle = color(state);
    c.fillText(text(state), stateX, L.title[0]);
    font(L.timer[1], 700); c.fillStyle = '#e8ecf3'; c.textAlign = 'right';
    c.fillText(`⏱ ${text(timer)}`, R, L.timer[0]);

    // price + change + direction
    c.textAlign = 'left';
    font(L.price[1], 800); c.fillStyle = color(price);
    c.fillText(text(price), 20, L.price[0]);
    font(L.change[1]); c.fillStyle = color(change);
    c.fillText(text(change), 20, L.change[0]);
    font(L.dir[1], 800); c.fillStyle = color(dir); c.textAlign = 'right';
    c.fillText(text(dir), R, L.dir[0]);
    font(L.agree[1], 500); c.fillStyle = '#8a93a6'; c.textAlign = L.agree[2];
    c.fillText(text(pick('.mm-c-agree')), L.agree[2] === 'right' ? R : 20, L.agree[0]);

    // master bias line
    c.fillStyle = '#1b2130'; c.fillRect(20, L.sep, L.w - 40, 2);
    c.textAlign = 'left';
    font(L.bias[1], 800); c.fillStyle = COLORS[mc?.dataset?.tone] ?? '#e8ecf3';
    c.fillText(text(pick('.mm-c-bias')) || 'N/A', 20, L.bias[0]);
    font(L.score[1]); c.fillStyle = '#c9d1de'; c.textAlign = 'right';
    c.fillText(text(pick('.mm-c-score')), R, L.bias[0]);

    // close estimate bar: red | neutral | green
    const share = (sel) => parseFloat(pick(sel)?.style.width) / 100 || 0;
    const parts = [['.mm-dual .r', COLORS.bear], ['.mm-dual .y', COLORS.warn], ['.mm-dual .g', COLORS.bull]];
    const [by, bh] = L.bar;
    let x = 20;
    c.fillStyle = '#1b2130'; c.fillRect(20, by, L.w - 40, bh);
    for (const [sel, fill] of parts) {
      const w = share(sel) * (L.w - 40);
      c.fillStyle = fill; c.fillRect(x, by, w, bh); x += w;
    }
    font(L.labels[1]); c.textAlign = 'left'; c.fillStyle = COLORS.bear;
    c.fillText(text(pick('.mm-c-labels .bear')), 20, L.labels[0]);
    c.textAlign = 'right'; c.fillStyle = COLORS.bull;
    c.fillText(text(pick('.mm-c-labels .bull')), R, L.labels[0]);
  }
}
