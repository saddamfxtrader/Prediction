import { VideoPip, videoPipSupported } from './videoPip.js';

// Window position, size and mode; one window holds all three timeframes (the active tab is saved in main.js).
const KEY = 'btc-candle-window-v2';
const MIN_W = 300, MIN_H = 360;
/** Narrower screens (phones) always use the whole screen. */
const SMALL = 640;

/**
 * Draggable, resizable in-page window + OS-level pop-out where supported.
 * Modes: normal (a window), max (whole screen: phones, or a double click on the title bar
 * on a computer), pip (inside the pop-out window).
 * pipSource(): the three timeframes' Dashboard.pipInfo(), for the phone's floating window;
 * signalSource(): the M5 signal shown (SignalFeed.shown()); chime: the app's one sound.
 */
export class FloatingWindow {
  constructor(win, { pipSource = () => [], signalSource = () => null, chime } = {}) {
    this.win = win;
    this.pip = null;
    this.state = this.#load();
    const header = win.querySelector('.titlebar');
    const grip = win.querySelector('.grip');
    this.#drag(header, (start, dx, dy) => { this.state.x = start.x + dx; this.state.y = start.y + dy; });
    this.#drag(grip, (start, dx, dy) => { this.state.w = start.w + dx; this.state.h = start.h + dy; });
    header.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) this.toggleMax(); });
    this.pipButton = win.querySelector('[data-win="pip"]');
    this.pipButton.addEventListener('click', () => this.popOut());
    // Phones: no Document PiP, so float a live picture of the key numbers instead.
    if (!('documentPictureInPicture' in window) && videoPipSupported()) {
      this.videoPip = new VideoPip(win, (on) => {
        this.pipButton.textContent = on ? 'Close mini' : 'Pop out';
      }, { source: pipSource, signal: signalSource, ...(chime ? { chime } : {}) });
      this.pipButton.title = 'Floating mini window over other apps: M15, M5 and M1 with their charts, and the M5 signal with its sound';
    }
    addEventListener('resize', () => this.apply());
    this.apply();
  }

  /**
   * New data arrived: redraw the phone's floating window if it is open; if not, keep the
   * clock of how long all three timeframes have agreed, for when it is opened.
   */
  refreshPip() {
    if (!this.videoPip) return;
    if (this.videoPip.active) this.videoPip.refresh();
    else this.videoPip.observe();
  }

  #load() {
    const w = Math.min(880, innerWidth - 32), h = Math.min(760, innerHeight - 32);
    const base = { x: Math.max(0, (innerWidth - w) / 2), y: Math.max(0, (innerHeight - h) / 2), w, h, mode: 'normal' };
    let state = base;
    try { state = { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* storage unavailable */ }
    if (state.mode !== 'max') state.mode = 'normal'; // a window saved minimised by older versions opens normally
    return state;
  }

  /** Whole screen ⇄ window, on a computer (a phone always uses the whole screen). */
  toggleMax() {
    if (this.pip || innerWidth < SMALL) return;
    this.state.mode = this.state.mode === 'max' ? 'normal' : 'max';
    this.apply();
    this.#save();
  }

  apply() {
    if (this.pip) return;
    const s = this.state;
    s.w = Math.min(Math.max(s.w, MIN_W), innerWidth);
    s.h = Math.min(Math.max(s.h, MIN_H), innerHeight);
    s.x = Math.min(Math.max(s.x, 0), Math.max(0, innerWidth - s.w));
    s.y = Math.min(Math.max(s.y, 0), Math.max(0, innerHeight - 44));
    const mode = innerWidth < SMALL ? 'max' : s.mode;
    this.win.dataset.mode = mode;
    const style = this.win.style;
    if (mode === 'max') style.cssText = '';
    else {
      style.left = `${s.x}px`;
      style.top = `${s.y}px`;
      style.width = `${s.w}px`;
      style.height = `${s.h}px`;
    }
  }

  #drag(handle, move) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || this.pip || this.win.dataset.mode === 'max') return;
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
