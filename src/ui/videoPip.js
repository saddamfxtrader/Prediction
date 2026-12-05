/**
 * Mobile pop-out. Phones have no Document Picture-in-Picture, but Android Chrome and
 * iOS Safari can float a <video> above other apps. We paint the key live numbers on a
 * canvas, stream the canvas into a hidden video and put that video in Picture-in-Picture.
 * The floating window is a live picture (it cannot be tapped into); closing it returns.
 */
// Wide and short. Phones cap PiP at about 2.39:1, so 600×252 (2.38:1) is the widest allowed.
const W = 600, H = 252, FPS_MS = 500;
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
    this.canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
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
      if (this.video.requestPictureInPicture) await this.video.requestPictureInPicture();
      else this.video.webkitSetPresentationMode('picture-in-picture');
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

  #draw() {
    const c = this.ctx, text = (n) => n?.textContent?.trim() || '';
    const state = this.#ref('state'), price = this.#ref('price'), change = this.#ref('miniChange');
    const dir = this.#ref('direction'), timer = this.#ref('timer');
    const mc = this.#ref('masterCompact');
    const pick = (sel) => mc?.querySelector(sel);

    c.fillStyle = '#06080c';
    c.fillRect(0, 0, W, H);
    c.textBaseline = 'alphabetic';
    const font = (size, weight = 600) => { c.font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`; };

    // top row: symbol · connection state · countdown
    font(20, 700); c.fillStyle = '#e8ecf3'; c.textAlign = 'left';
    c.fillText('BTCUSDT · H1', 20, 34);
    font(18); c.fillStyle = color(state);
    c.fillText(text(state), 170, 34);
    font(26, 700); c.fillStyle = '#e8ecf3'; c.textAlign = 'right';
    c.fillText(`⏱ ${text(timer)}`, W - 20, 36);

    // price + change
    c.textAlign = 'left';
    font(52, 800); c.fillStyle = color(price);
    c.fillText(text(price), 20, 98);
    font(22); c.fillStyle = color(change);
    c.fillText(text(change), 20, 130);
    font(28, 800); c.fillStyle = color(dir); c.textAlign = 'right';
    c.fillText(text(dir), W - 20, 96);

    // master bias line
    c.fillStyle = '#1b2130'; c.fillRect(20, 146, W - 40, 2);
    c.textAlign = 'left';
    font(26, 800); c.fillStyle = COLORS[mc?.dataset?.tone] ?? '#e8ecf3';
    c.fillText(text(pick('.mm-c-bias')) || 'N/A', 20, 182);
    font(20); c.fillStyle = '#c9d1de'; c.textAlign = 'right';
    c.fillText(text(pick('.mm-c-score')), W - 20, 182);
    font(17, 500); c.fillStyle = '#8a93a6'; c.textAlign = 'right';
    c.fillText(text(pick('.mm-c-agree')), W - 20, 130);

    // close estimate bar: red | neutral | green
    const share = (sel) => parseFloat(pick(sel)?.style.width) / 100 || 0;
    const parts = [['.mm-dual .r', COLORS.bear], ['.mm-dual .y', COLORS.warn], ['.mm-dual .g', COLORS.bull]];
    let x = 20;
    c.fillStyle = '#1b2130'; c.fillRect(20, 198, W - 40, 10);
    for (const [sel, fill] of parts) {
      const w = share(sel) * (W - 40);
      c.fillStyle = fill; c.fillRect(x, 198, w, 10); x += w;
    }
    font(16); c.textAlign = 'left'; c.fillStyle = COLORS.bear;
    c.fillText(text(pick('.mm-c-labels .bear')), 20, 234);
    c.textAlign = 'right'; c.fillStyle = COLORS.bull;
    c.fillText(text(pick('.mm-c-labels .bull')), W - 20, 234);
  }
}
