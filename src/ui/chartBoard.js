import { drawPip, lineOf, chartView, priceView, pipLayout, VIEW_MAX_STRETCH } from './pipDraw.js';
import { METER_H } from './meterDraw.js';
import { stretchHit, stretchRoom } from './stretchDraw.js';

/*
 * The dashboard's chart, under the trading sessions: the floating window's picture (src/ui/pipDraw.js, the
 * same model: the M5 chart and every line under it), drawn on a canvas of the page, its chart scrolled and
 * zoomed in the way of a trading chart. The floating window itself is not touched: a phone's floating window
 * is a video whose touches the phone keeps (moving and resizing the window), so it cannot be scrolled.
 *  - Only on the chart: a layer lies exactly over the chart's box (from under its top line down to its bottom,
 *    the floating VOL / key-level line included) and takes the touches there. The top line, the engines' lines
 *    under the chart, the session card and the rest of the page scroll and behave as ever.
 *  - One finger (or the mouse) on the candles moves the chart with it, every way, as a trading chart does: dragged
 *    right, older candles come in from the left; left, back towards the newest; up or down, the chart goes up or
 *    down with the finger. Let go while moving sideways: it glides on and slows down. Two fingers apart: zoomed in
 *    (fewer, wider candles), together: zoomed out (more, narrower), around the point between the fingers, which may
 *    also move the chart. The mouse wheel zooms around the pointer; a sideways swipe of a touchpad scrolls.
 *  - Every object on the chart (candles, ranges, structure lines, the key level, trendlines, patterns, marks)
 *    moves and scales with the candles (pipDraw's view).
 *  - The price scale fits the candles in the window until the chart is moved up or down or the scale stretched
 *    (below): from then on the chart has a price scale of its own, the prices at its top and bottom kept while it
 *    scrolls (as a map, the candles stay under the finger), within pipDraw's limits (priceView: never stretched or
 *    squeezed more than VIEW_MAX_STRETCH times, the candles never lost). A sideways drag starts the move up or down
 *    only once the finger has gone DRAG_SLOP px up or down, and more up or down than sideways: a drag along the
 *    candles keeps the scale fitted to them.
 *  - At the newest candle the chart follows the market as the floating window does; scrolled back, it keeps
 *    showing the same candles while new ones come (each new candle moves the newest one further right).
 *  - Scrolls back over every finished candle the M5 engine has downloaded (1000, about 3½ days): no new request.
 *  - Its size: the whole width; the chart (the candles' box) CHART_SHARE of the height it would have if the
 *    picture filled the space left under the session card (that space at least the floating window's widest
 *    shape, at most its tallest), and the lines under it at their own size right under it. The Stretch Channels stand in the
 *    room that leaves free, so the candles stay (nearly) as high; the picture is never higher than that space, so the page
 *    needs no scrolling on a phone.
 *  - No round numbers beside the candles (the owner's wish): with the meter the candles have the whole width. (A model without it has pipDraw's scale of round numbers there.)
 *  - The price scale is stretched where it always was: at the chart's right edge, as wide as the round numbers were (pipDraw's `grip`),
 *    now over the newest candles too. One finger dragged up there stretches it (the candles and everything on them taller), down squeezes it (shorter: more prices), around the middle of the chart, as on a trading
 *    chart; the candles' times and the zoom stay. A double tap on the scale fits it to the candles again.
 *    The top line, the floating VOL / key-level line at the chart's bottom and the lines under it stay put.
 *  - Scrolled back (older candles) or on its own price scale, a small round button by the price scale takes the
 *    chart back to the newest candle with the scale fitted to the candles in a quick glide; there it hides.
 *  - A tap on one of the four Stretch Channels (src/ui/stretchDraw.js): what that channel was under the finger (from when to when, how long, how far, what price did after it), or its levels, in one line in the hours' place, for
 *    PICK_MS or until the next tap. A drag that begins there moves the chart as anywhere.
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
/** What is under the dashboard's chart (the meter): the height the picture is sized for. */
const ROWS = [METER_H];

/** On a wide screen, where the lines' size follows the picture's height, they are as small as it takes for the chart to be as high as the meter (WIDE lines in all: the two, the top line and the air between them). */
const WIDE = 2 * METER_H + 1.4;
/** The height the picture's lines are sized for (drawPip's base), for a picture W × H px: its own, on a wide screen less. */
export function boardBase(W, H) {
  const base = H / WIDE / 0.11;
  return lineOf(W, base).line < lineOf(W, H).line ? base : H;
}

/** In a picture w × h CSS px at dpr canvas px a CSS px, with the dashboard's lines under it: the chart's height and a line's (CSS px). */
function chartIn(w, h, dpr) {
  const W = Math.round(w * dpr), H = Math.round(h * dpr), L = pipLayout(W, H, RADIUS_CSS * dpr, ROWS.length, boardBase(W, H), ROWS);
  return { h: L.chart.h / dpr, line: L.line / dpr };
}

/**
 * The picture's height (CSS px) for a width and the space it would fill: its chart CHART_SHARE as high as in the
 * filling picture, the lines under it at their own size (the chart grows with the picture's height: found by halving);
 * and the Stretch Channels' strip on top of that, as far as the space goes.
 */
export function boardHeight(w, fill, dpr = 1) {
  const full = chartIn(w, fill, dpr), want = CHART_SHARE * full.h, strip = stretchRoom(full.h, full.line);
  let lo = 0, hi = fill;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const c = chartIn(w, mid, dpr);
    if (c.h - strip * c.line < want) lo = mid; else hi = mid;
  }
  return Math.round(hi);
}
/** The glide after a fling: its slowing per ms, and the speed (candles per ms) under which it stops. */
const GLIDE_DECAY = 0.996, GLIDE_STOP = 0.002;
/** The mouse wheel's zoom: a factor e^(−k · Δy px). */
const WHEEL_ZOOM = 0.002;
/** The back-to-the-newest button: shown once the newest candle is this many candles right of the edge; its glide (ms). */
export const LIVE_SHOW = 0.5, LIVE_MS = 260;
/** A drag on the candles moves the chart up or down once the finger has gone this far (CSS px) up or down, more than half as far as sideways. */
export const DRAG_SLOP = 8;
/** A drag on the price scale: the span of its prices times e^(SCALE_DRAG · the finger's way down over the chart's height). */
export const SCALE_DRAG = 2;
/** A tap on the price scale: at most this long (ms) and this far (CSS px); two within DOUBLE_TAP ms fit the scale to the candles. */
const TAP_MS = 300, TAP_PX = 10, DOUBLE_TAP = 350;
/** What a tap on a Stretch Channel tells stays this long (ms). */
export const PICK_MS = 15_000;
/** The button's size and its distance from the price scale and the chart's bottom (CSS px). */
const LIVE_SIZE = 34, LIVE_GAP = 8;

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

/**
 * The chart's own price scale after a drag on the price scale (price: its prices at the chart's top and bottom
 * when the drag began, the fitted ones if it had none): the finger's way down `dy` over the chart's height `h`
 * (the same px) squeezes it, up stretches it, around its middle.
 */
export function stretchPrice(price, dy, h) {
  const mid = (price.hi + price.lo) / 2, span = (price.hi - price.lo) * Math.exp((SCALE_DRAG * dy) / Math.max(1, h));
  return { hi: mid + span / 2, lo: mid - span / 2 };
}

/** The chart's own price scale after the chart is moved `dy` px down (up when negative) on a chart `h` px high: the prices follow. */
export function shiftPrice(price, dy, h) {
  const d = (dy / Math.max(1, h)) * (price.hi - price.lo);
  return { hi: price.hi + d, lo: price.lo + d };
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
    this.view = { zoom: 1, back: null, price: null };
    this.info = null; // the view as last drawn (pipDraw's L.view)
    this.pick = null; // the Stretch Channel and the candle tapped last ({ id, t }), while it is told
    this.pointers = new Map();
    this.css = { w: 0, h: 0 };
    if (!el) return;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'M5 chart: drag to move it, pinch or wheel to zoom, drag up or down at its right edge to stretch it');
    this.ctx = this.canvas.getContext('2d');
    // the touch layers: over the candles (the chart moved, zoomed) and over the chart's right edge (the price scale stretched, squeezed)
    this.touch = document.createElement('div');
    this.touch.className = 'board-touch';
    this.scale = document.createElement('div');
    this.scale.className = 'board-scale';
    // the button back to the newest candle, shown while scrolled back
    this.live = document.createElement('button');
    this.live.type = 'button';
    this.live.className = 'board-live';
    this.live.setAttribute('aria-label', 'Back to the newest candle, the price scale fitted');
    this.live.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5 8 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    this.live.addEventListener('click', () => this.#toLive());
    el.append(this.canvas, this.touch, this.scale, this.live);
    for (const t of [this.touch, this.scale]) {
      t.addEventListener('pointerdown', (e) => this.#down(e));
      t.addEventListener('pointermove', (e) => this.#move(e));
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) t.addEventListener(ev, (e) => this.#up(e));
      t.addEventListener('wheel', (e) => this.#wheel(e), { passive: false });
      t.addEventListener('gesturestart', (e) => e.preventDefault()); // older Safari: no page zoom on the chart
    }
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
    const slot0 = Math.max(5, 0.4 * lineOf(width, boardBase(width, height)).line);
    const view = { slot: slot0 * this.view.zoom, offset: offsetIn(this.view.back, this.#candles()), price: this.view.price };
    let L;
    try { L = drawPip(this.ctx, this.model, { width, height, radius: RADIUS_CSS * this.dpr, base: boardBase(width, height), view, pick: this.pick }); } catch { return; }
    this.info = L.view ?? null;
    if (!this.info) return;
    // the touch layers exactly over the chart's box: the candles, and the price scale's place at the right edge
    const k = 1 / this.dpr, I = this.info, place = (el, x0, x1) => {
      const s = el.style;
      s.left = `${x0 * k}px`; s.top = `${L.chart.y * k}px`; s.width = `${(x1 - x0) * k}px`; s.height = `${L.chart.h * k}px`;
    };
    place(this.touch, L.chart.x, I.grip);
    place(this.scale, I.grip, L.chart.x + L.chart.w);
    // the button: by the price scale's place, at the chart's bottom; shown while scrolled back or on the chart's own scale
    const b = this.live.style;
    b.left = `${I.grip * k - LIVE_GAP - LIVE_SIZE}px`; b.top = `${I.y1 * k - LIVE_GAP - LIVE_SIZE}px`;
    const show = I.offset > LIVE_SHOW || I.price != null;
    if (show !== ('show' in this.live.dataset)) {
      if (show) this.live.dataset.show = ''; else delete this.live.dataset.show;
    }
  }

  /** Draws at the next frame (gestures: many moves, one drawing a frame). */
  #redraw() {
    this.frame ??= requestAnimationFrame(() => this.#draw());
  }

  /**
   * Sets the view (offset in candles, slot in picture px, price: the chart's own price scale { hi, lo } or null to fit
   * it; kept as it is when not given), kept within its limits as the chart has them (the price scale's when drawn).
   */
  #set(offset, slot, price = this.view.price) {
    const I = this.info;
    if (!I) return;
    const V = chartView({ offset, slot, price }, I.n, I.x1 - I.x0, I.slot0);
    this.view = { zoom: V.slot / I.slot0, back: backOf(V.offset, this.#candles()), price: V.price };
    this.info = { ...I, ...V, price: priceView(V.price, I.fit) };
    this.#redraw();
    return V;
  }

  /** The chart's own price scale `want` within its limits for the candles in the window now (as it will be drawn). */
  #priceIn(want) {
    return priceView(want, this.info?.fit) ?? want;
  }

  /** A point's distance left of the candles' right edge, in picture px, from a pointer's client x. */
  #fromRight(clientX) {
    const r = this.canvas.getBoundingClientRect();
    return this.info.x1 - (clientX - r.left) * (this.canvas.width / (r.width || 1));
  }

  #down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const on = e.currentTarget ?? this.touch;
    on.setPointerCapture?.(e.pointerId);
    this.#stopGlide();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, scale: on === this.scale });
    on.dataset.drag = '';
    this.#start();
  }

  /**
   * A gesture (re)starts from the pointers now: one = a drag (on the price scale: the scale stretched or squeezed;
   * on the candles: the chart moved, up or down too at once when it has its own price scale), two = a pinch.
   */
  #start() {
    const I = this.info, pts = [...this.pointers.values()];
    if (!I || !pts.length) { this.gesture = null; return; }
    const t = performance.now(), price = I.price ?? I.fit;
    if (pts.length === 1 && pts[0].scale) {
      this.gesture = { kind: 'scale', x: pts[0].x, y: pts[0].y, t, far: 0, price };
    } else if (pts.length === 1) {
      this.gesture = { kind: 'drag', x: pts[0].x, y: pts[0].y, offset: I.offset, free: I.price != null && Boolean(price), y0: pts[0].y, price, t, far: 0,
        samples: [{ t, offset: I.offset }] };
    } else {
      const [a, b] = pts, cx = (a.x + b.x) / 2;
      this.gesture = { kind: 'pinch', d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), u0: this.#fromRight(cx), slot: I.slot, offset: I.offset };
    }
  }

  #move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    e.preventDefault();
    this.pointers.set(e.pointerId, { ...this.pointers.get(e.pointerId), x: e.clientX, y: e.clientY });
    const g = this.gesture, I = this.info;
    if (!g || !I) return;
    const px = this.canvas.width / (this.canvas.getBoundingClientRect().width || 1); // picture px per CSS px
    const h = I.y1 - I.y0;
    if (g.kind === 'scale') { // the finger's way up stretches the scale, down squeezes it, around the chart's middle
      const p = this.pointers.values().next().value;
      g.far = Math.max(g.far, Math.hypot(p.x - g.x, p.y - g.y));
      if (!g.price) return;
      // (the span kept within VIEW_MAX_STRETCH of the candles' own before it is made prices: exact however far the finger goes)
      const F = I.fit ? I.fit.hi - I.fit.lo : 0, mid = (g.price.hi + g.price.lo) / 2;
      const span = (g.price.hi - g.price.lo) * Math.exp((SCALE_DRAG * (p.y - g.y) * px) / Math.max(1, h));
      const s = F > 0 ? Math.min(F * VIEW_MAX_STRETCH, Math.max(F / VIEW_MAX_STRETCH, span)) : span;
      const want = { hi: mid + s / 2, lo: mid - s / 2 }, price = this.#priceIn(want);
      // at a limit: the way back changes it at once (the drag goes on from here)
      if (s !== span || price.hi !== want.hi || price.lo !== want.lo) Object.assign(g, { y: p.y, price });
      this.#set(I.offset, I.slot, price);
    } else if (g.kind === 'drag') {
      const p = this.pointers.values().next().value;
      g.far = Math.max(g.far, Math.hypot(p.x - g.x, p.y - g.y0));
      // up or down: at once on the chart's own scale; on the fitted one once the finger has gone up or down on purpose
      const dy0 = Math.abs(p.y - g.y0), dx0 = Math.abs(p.x - g.x);
      if (!g.free && g.price && dy0 >= DRAG_SLOP && dy0 >= 0.5 * dx0) Object.assign(g, { free: true, y: p.y, price: I.price ?? I.fit });
      let price;
      if (g.free) { // the prices follow the finger (the candle under it stays under it)
        const dy = (p.y - g.y) * px, want = shiftPrice(g.price, dy, h);
        price = this.#priceIn(want);
        if (price.hi !== want.hi || price.lo !== want.lo) Object.assign(g, { y: p.y, price }); // at a limit: back at once (on from here)
      }
      const V = this.#set(g.offset + ((p.x - g.x) * px) / I.slot, I.slot, price);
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
    delete this.scale.dataset.drag;
    this.gesture = null;
    const lifted = e.type !== 'pointercancel' && e.type !== 'lostpointercapture';
    if (lifted && g && g.kind !== 'pinch' && this.#tapChannel(g)) return;
    if (g?.kind === 'scale' && lifted) this.#tapScale(g);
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

  /** A tap (short, still) on a Stretch Channel: what it was there is told, a second one on the same ends that. → it was one. Any other tap ends it too. */
  #tapChannel(g) {
    if (performance.now() - g.t > TAP_MS || g.far > TAP_PX) return false;
    const r = this.canvas.getBoundingClientRect(), k = this.canvas.width / (r.width || 1), I = this.info, B = I?.stretch;
    const hit = B ? stretchHit(B, (g.x - r.left) * k, ((g.y0 ?? g.y) - r.top) * k, { mid: B.mid, slot: I.slot, t: B.t }) : null, was = this.pick;
    if (!hit && !was) return false;
    clearTimeout(this.pickTimer);
    this.pick = hit && !(was?.id === hit.id && was.t === hit.t) ? hit : null;
    if (this.pick) this.pickTimer = setTimeout(() => { this.pick = null; this.#redraw(); }, PICK_MS);
    this.#redraw();
    return Boolean(hit);
  }

  /** A tap on the price scale (short, still); the second of two close together fits the scale to the candles. */
  #tapScale(g) {
    const now = performance.now();
    if (now - g.t > TAP_MS || g.far > TAP_PX) { this.tapAt = null; return; }
    if (this.tapAt != null && now - this.tapAt <= DOUBLE_TAP) {
      this.tapAt = null;
      if (this.info) this.#set(this.info.offset, this.info.slot, null);
    } else this.tapAt = now;
  }

  /**
   * Back to the newest candle with the price scale fitted to the candles (from the chart's own scale towards the
   * fitted one), in a quick glide (none if motion is reduced).
   */
  #toLive() {
    const I = this.info;
    if (!I) return;
    this.#stopGlide();
    const from = { offset: I.offset, price: I.price }, t0 = performance.now();
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const step = (t) => {
      const k = still ? 1 : Math.min(1, Math.max(0, (t - t0) / LIVE_MS)), e = 1 - (1 - k) ** 3; // ease out
      const F = this.info.fit, P = from.price;
      const price = k < 1 && P && F ? { hi: P.hi + (F.hi - P.hi) * e, lo: P.lo + (F.lo - P.lo) * e } : null;
      this.#set(from.offset * (1 - e), this.info.slot, price);
      this.glideFrame = k < 1 ? requestAnimationFrame(step) : null;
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
