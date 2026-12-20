/*
 * One floating-window picture of a real moment, drawn by the app's own src/ui/pipDraw.js.
 * "before": the picture as the app draws it on main (every layer: ranges, POC, CHoCH / BOS, key
 * level, micro trendlines, double tops, VOL, E / I, trend, RSI, FLOW), without the new keys. "after":
 * the very same model with `patterns` and `engulfing` in it, as src/main.js gives them now (the
 * pattern feed with the double tops' reading going first). The model comes from
 * mockups/trendlines/lib/sim.js (the app's engines on real candles).
 */
import { drawPip, CORNER_CSS } from '../../../src/ui/pipDraw.js';
import { pictureFrame } from '../../../src/ui/videoPip.js';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';
import { doubleHistory, doubleReading } from '../../../src/analyzers/doubles.js';
import { hsHistory } from '../../../src/analyzers/headShoulders.js';
import { flagHistory } from '../../../src/analyzers/flags.js';
import { engulfHistory, engulfReading } from '../../../src/analyzers/engulfing.js';
import { PatternFeed } from '../../../src/data/patternFeed.js';

export const SHAPES = Object.freeze({ '16:9': 16 / 9, '1:1': 1, '9:16': 9 / 16 });

/** The picture's size for a window shape (the app's own) and its corner radius for a window `css` px wide. */
export function frameOf(shape = '16:9', css = 260) {
  const f = pictureFrame(SHAPES[shape] ?? shape, 2);
  return { ...f, radius: (CORNER_CSS * f.width) / css };
}

const cache = new Map();
/** Once per M5 candle (its open time T), as the app does in the engine's context. */
export function historiesAt(sim, T) {
  if (!cache.has(T)) {
    if (cache.size > 800) cache.clear();
    const done = sim.finished('M5', T);
    cache.set(T, { tl: trendlineHistory(done), db: doubleHistory(done), hs: hsHistory(done), flag: flagHistory(done), eng: engulfHistory(done) });
  }
  return cache.get(T);
}

/**
 * The whole model at (T, m): { model (before: the app on main), after (with patterns and engulfing),
 * patterns, engulfing, doubles, H (the histories), running }. feed: a PatternFeed kept across frames
 * (developing marks hold), or a new one.
 */
export function modelsAt(sim, T, m, { live = true, prev = null, feed = new PatternFeed() } = {}) {
  const { model: base, running } = sim.frame(T, m, { live });
  const h = historiesAt(sim, T);
  const tl = trendlineReading(h.tl, running, prev?.tl ?? null);
  const doubles = doubleReading(h.db, running, prev?.db ?? null);
  const model = { ...base, trendlines: tl, doubles };
  const patterns = feed.value({ hs: h.hs, flag: h.flag, running, doubles });
  const engulfing = engulfReading(h.eng);
  return { model, after: { ...model, patterns, engulfing }, patterns, engulfing, doubles, tl, H: h, running };
}

/** Draws one picture on a canvas (sized to it): which = 'before' | 'after'. */
export function paint(canvas, which, models, frame) {
  canvas.width = frame.width;
  canvas.height = frame.height;
  const c = canvas.getContext('2d');
  const opts = { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base };
  return drawPip(c, which === 'after' ? models.after : models.model, opts);
}
