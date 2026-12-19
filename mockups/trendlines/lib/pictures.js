/*
 * One floating-window picture of a real moment, drawn by the app's own src/ui/pipDraw.js: "before"
 * (the model without the `trendlines` key: the picture as it was before the trendlines, pixel for
 * pixel, see tools/pixel-check.mjs) or "after" (the same model with the engine's reading in it).
 * Both get the very same model from lib/sim.js; "after" adds only `trendlines`.
 */
import { drawPip, CORNER_CSS } from '../../../src/ui/pipDraw.js';
import { pictureFrame } from '../../../src/ui/videoPip.js';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';

export const SHAPES = Object.freeze({ '16:9': 16 / 9, '1:1': 1, '9:16': 9 / 16 });

/** The picture's size for a window shape (the app's own: about 0.9 MP, two engine lines taller) and its corner radius for a window `css` px wide. */
export function frameOf(shape = '16:9', css = 260) {
  const f = pictureFrame(SHAPES[shape] ?? shape, 2);
  return { ...f, radius: (CORNER_CSS * f.width) / css };
}

const histories = new Map();
/** The engine's history of the M5 candles finished before T (once per candle, as the app: the context download). */
export function historyAt(sim, T) {
  if (!histories.has(T)) {
    if (histories.size > 600) histories.clear();
    histories.set(T, trendlineHistory(sim.finished('M5', T)));
  }
  return histories.get(T);
}

/** The whole model at (T, m): { model (before), after (with trendlines), reading, H }. prev: the last frame's reading (its live states hold). */
export function modelsAt(sim, T, m, { live = true, prev = null } = {}) {
  const { model, running } = sim.frame(T, m, { live });
  const H = historyAt(sim, T);
  const reading = trendlineReading(H, running, prev);
  return { model, after: { ...model, trendlines: reading }, reading, H, running };
}

/** Draws one picture on a canvas (sized to it): which = 'before' | 'after'. */
export function paint(canvas, which, models, frame) {
  canvas.width = frame.width;
  canvas.height = frame.height;
  const c = canvas.getContext('2d');
  const opts = { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base };
  return drawPip(c, which === 'after' ? models.after : models.model, opts);
}
