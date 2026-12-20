/*
 * One floating-window picture of a real moment, drawn by the app's own src/ui/pipDraw.js.
 * "before": the picture without the double top / bottom (the model without its key: the app as it
 * was), every other layer (ranges, POC, CHoCH / BOS, key level, micro trendlines, VOL, E / I,
 * trend, RSI, FLOW). "after": the very same model with the engine's reading in it, as src/main.js
 * gives it now. The model comes from mockups/trendlines/lib/sim.js (the app's engines on real
 * candles), the trendlines as src/main.js adds them, the pattern from src/analyzers/doubles.js.
 */
import { drawPip, CORNER_CSS } from '../../../src/ui/pipDraw.js';
import { pictureFrame } from '../../../src/ui/videoPip.js';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';
import { doubleHistory, doubleReading } from '../../../src/analyzers/doubles.js';

export const SHAPES = Object.freeze({ '16:9': 16 / 9, '1:1': 1, '9:16': 9 / 16 });

/** The picture's size for a window shape (the app's own: about 0.9 MP, two engine lines taller) and its corner radius for a window `css` px wide. */
export function frameOf(shape = '16:9', css = 260) {
  const f = pictureFrame(SHAPES[shape] ?? shape, 2);
  return { ...f, radius: (CORNER_CSS * f.width) / css };
}

const cache = new Map();
/** Once per M5 candle (its open time T), as the app does in the engine's context: the trendline and pattern histories of the finished candles. */
export function historiesAt(sim, T) {
  if (!cache.has(T)) {
    if (cache.size > 800) cache.clear();
    const done = sim.finished('M5', T);
    cache.set(T, { tl: trendlineHistory(done), db: doubleHistory(done) });
  }
  return cache.get(T);
}

/**
 * The whole model at (T, m): { model (before: today's app), after (with doubles), reading (the
 * pattern's), H (its history), running }. prev: { tl, db } the last frame's readings (developing marks hold).
 */
export function modelsAt(sim, T, m, { live = true, prev = null } = {}) {
  const { model: base, running } = sim.frame(T, m, { live });
  const h = historiesAt(sim, T);
  const tl = trendlineReading(h.tl, running, prev?.tl ?? null);
  const model = { ...base, trendlines: tl };
  const reading = doubleReading(h.db, running, prev?.db ?? null);
  return { model, after: { ...model, doubles: reading }, reading, tl, H: h.db, running };
}

/** Draws one picture on a canvas (sized to it): which = 'before' | 'after'. */
export function paint(canvas, which, models, frame) {
  canvas.width = frame.width;
  canvas.height = frame.height;
  const c = canvas.getContext('2d');
  const opts = { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base };
  return drawPip(c, which === 'after' ? models.after : models.model, opts);
}
