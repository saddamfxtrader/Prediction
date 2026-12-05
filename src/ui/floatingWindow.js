import { VideoPip, videoPipSupported } from './videoPip.js';

// Window position, size and mode; one window holds all four timeframes (the active tab is saved in main.js).
const KEY = 'btc-candle-window-v2';
const MIN_W = 300, MIN_H = 360;

/**
 * Draggable, resizable, minimisable in-page window + OS-level pop-out where supported.
 * Minimised, it shows one mini card per timeframe (H8, H4, H1, M15, top to bottom).
 * pipSource(): { read: M5Predictor.read(), feed } for the phone's floating window.
 */
export class FloatingWindow {
  constructor(win, { pipSource = () => null } = {}) {
    this.win = win;
    this.pip = null;
    this.state = this.#load();
    const header = win.querySelector('.titlebar');
    const grip = win.querySelector('.grip');
    this.#drag(header, (start, dx, dy) => { this.state.x = start.x + dx; this.state.y = start.y + dy; });
    this.#drag(grip, (start, dx, dy) => { this.state.w = start.w + dx; this.state.h = start.h + dy; });
    header.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) this.toggle('max'); });
    win.querySelector('[data-win="min"]').addEventListener('click', () => this.toggle('min'));
    win.querySelector('[data-win="max"]').addEventListener('click', () => this.toggle('max'));
    this.pipButton = win.querySelector('[data-win="pip"]');
    this.pipButton.addEventListener('click', () => this.popOut());
    // Phones: no Document PiP, so float a live picture of the key numbers instead.
    if (!('documentPictureInPicture' in window) && videoPipSupported()) {
      this.videoPip = new VideoPip(win, (on) => {
        this.pipButton.textContent = on ? 'Close mini' : 'Pop out';
      }, { source: pipSource });
      this.pipButton.title = 'Floating window over other apps: the 5-minute UP / DOWN / NO TRADE decision, with a sound on strong signals';
    }
    addEventListener('resize', () => this.apply());
    this.apply();
  }

  /** New data arrived: redraw the phone's floating window, if it is open. */
  refreshPip() {
    if (this.videoPip?.active) this.videoPip.refresh();
  }

  #load() {
    const small = innerWidth < 640;
    const w = Math.min(880, innerWidth - 32), h = Math.min(760, innerHeight - 32);
    const base = { x: Math.max(0, (innerWidth - w) / 2), y: Math.max(0, (innerHeight - h) / 2), w, h, mode: small ? 'max' : 'normal' };
    try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return base; }
  }

  toggle(mode) {
    if (this.pip) return;
    this.state.mode = this.state.mode === mode ? 'normal' : mode;
    this.apply();
    this.#save();
  }

  apply() {
    if (this.pip) return;
    const s = this.state;
    s.w = Math.min(Math.max(s.w, MIN_W), innerWidth);
    s.h = Math.min(Math.max(s.h, MIN_H), innerHeight);
    s.x = Math.min(Math.max(s.x, 0), Math.max(0, innerWidth - (s.mode === 'min' ? 240 : s.w)));
    s.y = Math.min(Math.max(s.y, 0), Math.max(0, innerHeight - 44));
    this.win.dataset.mode = s.mode;
    const style = this.win.style;
    if (s.mode === 'max') style.cssText = '';
    else {
      style.left = `${s.x}px`;
      style.top = `${s.y}px`;
      style.width = s.mode === 'min' ? '' : `${s.w}px`;
      style.height = s.mode === 'min' ? '' : `${s.h}px`;
    }
  }

  #drag(handle, move) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || this.pip || this.state.mode === 'max') return;
      e.preventDefault();
      const start = { ...this.state, px: e.clientX, py: e.clientY };
      handle.setPointerCapture(e.pointerId);
      const onMove = (ev) => { move(start, ev.clientX - start.px, ev.clientY - start.py); this.apply(); };
      const end = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
        this.#save();
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });
  }

  #save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* optional */ }
  }

  /** Browsers only allow an always-on-top window after a user click. */
  async popOut() {
    if (this.pip) { this.pip.close(); return; }
    if (!('documentPictureInPicture' in window)) {
      if (this.videoPip) {
        if (this.videoPip.active) { this.videoPip.close(); return; }
        try { await this.videoPip.open(); } catch (e) { alert(`Pop-out was blocked: ${e.message}`); }
        return;
      }
      // No floating-window API at all: use the whole screen instead of a dead end.
      this.state.mode = 'max';
      this.apply();
      this.#save();
      return;
    }
    let pip;
    try {
      pip = await window.documentPictureInPicture.requestWindow({ width: 420, height: 640 });
    } catch (e) {
      alert(`Pop-out was blocked: ${e.message}`);
      return;
    }
    for (const sheet of document.styleSheets) {
      const style = pip.document.createElement('style');
      style.textContent = [...sheet.cssRules].map((r) => r.cssText).join('\n');
      pip.document.head.append(style);
    }
    const home = this.win.parentNode;
    this.pip = pip;
    this.win.style.cssText = '';
    this.win.dataset.mode = 'pip';
    pip.document.body.append(this.win);
    this.pipButton.textContent = 'Dock';
    pip.addEventListener('pagehide', () => {
      home.append(this.win);
      this.pip = null;
      this.pipButton.textContent = 'Pop out';
      this.apply();
    });
  }
}
