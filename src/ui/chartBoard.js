import { drawPip, lineOf, chartView, pipLayout, SMC_H, TREND_H } from './pipDraw.js';

/*
 * The dashboard's chart, under the trading sessions: the floating window's picture (src/ui/pipDraw.js, the
 * same model: the M5 chart and every line under it), drawn on a canvas of the page, its chart scrolled and
 * zoomed in the way of a trading chart. The floating window itself is not touched: a phone's floating window
 * is a video whose touches the phone keeps (moving and resizing the window), so it cannot be scrolled.
 *  - Only on the chart: a layer lies exactly over the chart's box (from under its top line down to its bottom,
 *    the floating VOL / key-level line included) and takes the touches there. The top line, the engines' lines
 *    under the chart, the session card and the rest of the page scroll and behave as ever.
 *  - One finger (or the mouse) dragged right: older candles come in from the left; dragged left: back towards
 *    the newest. Let go while moving: it glides on and slows down. Two fingers apart: zoomed in (fewer, wider
 *    candles), together: zoomed out (more, narrower), around the point between the fingers, which may also move
 *    the chart. The mouse wheel zooms around the pointer; a sideways swipe of a touchpad scrolls.
 *  - Every object on the chart (candles, ranges, structure lines, the key level, trendlines, patterns, marks)
 *    moves and scales with the candles; the price scale always fits the candles in the window (pipDraw's view).
 *  - At the newest candle the chart follows the market as the floating window does; scrolled back, it keeps
 *    showing the same candles while new ones come (each new candle moves the newest one further right).
 *  - Scrolls back over every finished candle the M5 engine has downloaded (1000, about 3½ days): no new request.
 *  - Its size: the whole width; the chart (the candles' box) CHART_SHARE of the height it would have if the
 *    picture filled the space left under the session card (that space at least the floating window's widest
 *    shape, at most its tallest), and the lines under it at their own size right under it: the picture ends
 *    above the window's bottom, so the page needs no scrolling on a phone.
 *  - A price scale of round numbers in the column right of the candles (pipDraw draws it with a view only).
 *  - Not drawn while the page is hidden or the window is popped out (Document Picture-in-Picture keeps the
 *    session card alone, as before).
 */

/** The canvas's pixels per CSS pixel at the most (a sharp picture without needless work). */
const DPR_MAX = 3;
/** The corner radius of the chart's card (CSS px), as the session card's. */
const RADIUS_CSS = 10;
/** The floating window's widest and tallest shapes: the chart's height stays within them. */
const MIN_ASPECT = 1 / 2.39, MAX_ASPECT = 2.39;
/** The least height of the space the picture is fitted to (CSS px) on a short screen: the page scrolls then (outside the chart). */
const MIN_HEIGHT = 240;
/** The chart's height: this share of the chart's height in a picture filling the space under the session card (20% lower). */
export const CHART_SHARE = 0.8;
/** The lines under the dashboard's chart (the E / I line, Trend Strength, RSI, Volume): the heights the picture is sized for. */
const ROWS = [SMC_H, TREND_H, 1, 1];

/** The chart's height (CSS px) in a picture w × h CSS px at dpr canvas px a CSS px, with the dashboard's lines under it. */
function chartHeight(w, h, dpr) {
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  return pipLayout(W, H, RADIUS_CSS * dpr, ROWS.length, H, ROWS).chart.h / dpr;
}

/**
 * The picture's height (CSS px) for a width and the space it would fill: its chart CHART_SHARE as high as in the
 * filling picture, the lines under it at their own size (the chart grows with the picture's height: found by halving).
 */
export function boardHeight(w, fill, dpr = 1) {
  const want = CHART_SHARE * chartHeight(w, fill, dpr);
  let lo = 0, hi = fill;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (chartHeight(w, mid, dpr) < want) lo = mid; else hi = mid;
  }
  return Math.round(hi);
}
/** The glide after a fling: its slowing per ms, and the speed (candles per ms) under which it stops. */
const GLIDE_DECAY = 0.996, GLIDE_STOP = 0.002;
/** The mouse wheel's zoom: a factor e^(−k · Δy px). */
const WHEEL_ZOOM = 0.002;

/**
 * How many candles the newest one is moved right of the chart's edge, for the candles now (newest last):
 * back null = at the newest (0); else back = { t, k }: it was k when the newest candle was the one at t, and
 * every candle newer than t adds one (so the same candles stay in the window while new ones come).
 */
export function offsetIn(back, candles) {
  if (!back) return 0;
  let newer = 0;
  for (let i = (candles?.length ?? 0) - 1; i >= 0 && candles[i].t > back.t; i--) newer++;
  return back.k + newer;
}

/** The kept form of an offset for these candles (offsetIn's back): null at the newest candle. */
export function backOf(offset, candles) {
  return offset > 1e-6 && candles?.length ? { t: candles.at(-1).t, k: offset } : null;
}

/**
 * The offset after a zoom from slot to next (px per candle) that keeps the candle under the point `u` px left
 * of the candles' right edge where it is (pinch: the point between the fingers; wheel: the pointer). With the
 * point moved (u0 at the start, u now) the chart moves with it.
 */
export function zoomOffset(offset, slot, next, u, u0 = u) {
  return offset + u0 / slot - u / next;
}

/** One step of the glide: { offset, v } after dt ms at v candles per ms, slowing down; v 0 when it stops. */
export function glide(offset, v, dt) {
  const next = v * GLIDE_DECAY ** dt;
  return { offset: offset + v * dt, v: Math.abs(next) < GLIDE_STOP ? 0 : next };
}

export class ChartBoard {
  /** el: the section under the session card; body: the scrolling body of the window (the height left). */
  constructor(el, { body = el?.parentElement } = {}) {
    this.el = el;
    this.body = body;
    this.model = null;
    this.view = { zoom: 1, back: null };
    this.info = null; // the view as last drawn (pipDraw's L.view)
    this.pointers = new Map();
    this.css = { w: 0, h: 0 };
    if (!el) return;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'M5 chart: drag to scroll back, pinch or wheel to zoom');
    this.ctx = this.canvas.getContext('2d');
    this.touch = document.createElement('div');
    this.touch.className = 'board-touch';
    el.append(this.canvas, this.touch);
    const t = this.touch;
    t.addEventListener('pointerdown', (e) => this.#down(e));
    t.addEventListener('pointermove', (e) => this.#move(e));
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) t.addEventListener(ev, (e) => this.#up(e));
    t.addEventListener('wheel', (e) => this.#wheel(e), { passive: false });
    t.addEventListener('gesturestart', (e) => e.preventDefault()); // older Safari: no page zoom on the chart
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.#size()) : null;
    ro?.observe(el);
    if (body) ro?.observe(body);
    addEventListener('resize', () => this.#size());
    this.#size();
  }

  /** New data: the picture's model from source() (only made when the chart is seen), drawn now. */
  refresh(source) {
    if (!this.#shown()) return;
    this.model = source();
    this.#draw();
  }

  #shown() {
    return Boolean(this.el) && !document.hidden && this.el.clientWidth > 0;
  }

  /** The picture's size: the whole width; its chart CHART_SHARE of the chart filling the height left under the session card. */
  #size() {
    const w = this.el.clientWidth;
    if (!(w > 0)) return;
    const b = this.body, pad = b ? parseFloat(getComputedStyle(b).paddingBottom) || 0 : 0;
    const left = b ? b.offsetTop + b.clientHeight - pad - this.el.offsetTop : w / 1.6;
    const fill = Math.round(Math.min(w / MIN_ASPECT, Math.max(left, w * MIN_ASPECT, MIN_HEIGHT)));
    const dpr = Math.min(DPR_MAX, Math.max(1, globalThis.devicePixelRatio || 1));
    const h = boardHeight(w, fill, dpr);
    if (h !== this.css.h) this.el.style.height = `${h}px`;
    if (w === this.css.w && h === this.css.h) return;
    this.css = { w, h };
    this.dpr = dpr;
    Object.assign(this.canvas, { width: Math.round(w * this.dpr), height: Math.round(h * this.dpr) });
    this.#draw();
  }

  /** The candles of the model (newest last). */
  #candles() {
    return this.model?.chart?.candles ?? [];
  }

  #draw() {
    this.frame = null;
    if (!this.model || !this.css.w || !this.#shown()) return;
    const { width, height } = this.canvas;
    const slot0 = Math.max(5, 0.4 * lineOf(width, height).line);
    const view = { slot: slot0 * this.view.zoom, offset: offsetIn(this.view.back, this.#candles()) };
    let L;
    try { L = drawPip(this.ctx, this.model, { width, height, radius: RADIUS_CSS * this.dpr, base: height, view }); } catch { return; }
    this.info = L.view ?? null;
    // the touch layer exactly over the chart's box
    const k = 1 / this.dpr, s = this.touch.style;
    s.left = `${L.chart.x * k}px`; s.top = `${L.chart.y * k}px`; s.width = `${L.chart.w * k}px`; s.height = `${L.chart.h * k}px`;
  }

  /** Draws at the next frame (gestures: many moves, one drawing a frame). */
  #redraw() {
    this.frame ??= requestAnimationFrame(() => this.#draw());
  }

  /** Sets the view (offset in candles, slot in picture px), kept within its limits as the chart has them. */
  #set(offset, slot) {
    const I = this.info;
    if (!I) return;
    const V = chartView({ offset, slot }, I.n, I.x1 - I.x0, I.slot0);
    this.view = { zoom: V.slot / I.slot0, back: backOf(V.offset, this.#candles()) };
    this.info = { ...I, ...V };
    this.#redraw();
    return V;
  }

  /** A point's distance left of the candles' right edge, in picture px, from a pointer's client x. */
  #fromRight(clientX) {
    const r = this.canvas.getBoundingClientRect();
    return this.info.x1 - (clientX - r.left) * (this.canvas.width / (r.width || 1));
  }

  #down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.touch.setPointerCapture?.(e.pointerId);
    this.#stopGlide();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.touch.dataset.drag = '';
    this.#start();
  }

  /** A gesture (re)starts from the pointers now: one = a drag, two = a pinch. */
  #start() {
    const I = this.info, pts = [...this.pointers.values()];
    if (!I || !pts.length) { this.gesture = null; return; }
    if (pts.length === 1) {
      this.gesture = { kind: 'drag', x: pts[0].x, offset: I.offset, samples: [{ t: performance.now(), offset: I.offset }] };
    } else {
      const [a, b] = pts, cx = (a.x + b.x) / 2;
      this.gesture = { kind: 'pinch', d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), u0: this.#fromRight(cx), slot: I.slot, offset: I.offset };
    }
  }

  #move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    e.preventDefault();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = this.gesture, I = this.info;
    if (!g || !I) return;
    const px = this.canvas.width / (this.canvas.getBoundingClientRect().width || 1); // picture px per CSS px
    if (g.kind === 'drag') {
      const p = this.pointers.values().next().value;
      const V = this.#set(g.offset + ((p.x - g.x) * px) / I.slot, I.slot);
      const now = performance.now();
      g.samples.push({ t: now, offset: V?.offset ?? I.offset });
      while (g.samples.length > 2 && now - g.samples[0].t > 100) g.samples.shift();
    } else {
      const [a, b] = [...this.pointers.values()];
      const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), u = this.#fromRight((a.x + b.x) / 2);
      const V = chartView({ slot: (g.slot * d) / g.d }, I.n, I.x1 - I.x0, I.slot0);
      this.#set(zoomOffset(g.offset, g.slot, V.slot, u, g.u0), V.slot);
    }
  }

  #up(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    const g = this.gesture;
    if (this.pointers.size) { this.#start(); return; } // a finger of two lifted: the other one drags on
    delete this.touch.dataset.drag;
    this.gesture = null;
    if (g?.kind !== 'drag' || e.type === 'pointercancel') return;
    // a fling: the speed of the last 100 ms, if the finger was still moving when it lifted
    const s = g.samples, a = s[0], b = s.at(-1), now = performance.now();
    if (s.length < 2 || now - b.t > 60 || b.t - a.t < 10) return;
    this.#glide((b.offset - a.offset) / (b.t - a.t));
  }

  #glide(v) {
    let last = performance.now();
    const step = (t) => {
      const I = this.info;
      if (!I) return;
      const next = glide(I.offset, v, Math.min(64, t - last));
      last = t;
      const V = this.#set(next.offset, I.slot);
      v = next.v;
      if (!V || !v || V.offset <= 0 || V.offset >= V.maxOffset) { this.glideFrame = null; return; } // stopped, or at an end
      this.glideFrame = requestAnimationFrame(step);
    };
    this.glideFrame = requestAnimationFrame(step);
  }

  #stopGlide() {
    if (this.glideFrame) cancelAnimationFrame(this.glideFrame);
    this.glideFrame = null;
  }

  #wheel(e) {
    const I = this.info;
    if (!I) return;
    e.preventDefault();
    this.#stopGlide();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const px = this.canvas.width / (this.canvas.getBoundingClientRect().width || 1);
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { // a sideways swipe: scroll (right = towards the newest)
      this.#set(I.offset - (e.deltaX * unit * px) / I.slot, I.slot);
      return;
    }
    const V = chartView({ slot: I.slot * Math.exp(-e.deltaY * unit * WHEEL_ZOOM) }, I.n, I.x1 - I.x0, I.slot0);
    this.#set(zoomOffset(I.offset, I.slot, V.slot, this.#fromRight(e.clientX)), V.slot);
  }
}
