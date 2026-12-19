/*
 * MOCKUPS ONLY. Draws the app's real picture (src/ui/pipDraw.js drawPip) for a scenario of real BTC
 * data, with the lowest line either the app's own ("before") or one of the mockup designs.
 */
import { drawPip, smcOf, chartOf, trendOf } from '../../src/ui/pipDraw.js';
import { drawDesign } from './designs.js';

export const data = await (await fetch('data/scenarios.json')).json();
export const byId = Object.fromEntries(data.scenarios.map((s) => [s.id, s]));

/** The scenario's picture model, as the app builds it (only the E / I line is what the mockups change). */
export function modelOf(sc) {
  const x = sc.ctx;
  return {
    live: true,
    status: 'live',
    chart: chartOf(x.candles, x.running, 'M5', [], 222, null),
    smc: smcOf(sc.byTf),
    trend: trendOf(x.trend),
    vol: { level: 3, trend: 1, spike: false },
  };
}

/** Draws scenario `id` with design `design` ('before' = the app's own line) into `canvas`. */
export function render(canvas, id, design, { width = 1280, height = 720, radius = 0 } = {}) {
  const sc = byId[id];
  canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d');
  const L = drawPip(c, modelOf(sc), { width, height, radius });
  let info = null;
  if (design !== 'before') info = drawDesign(c, design, smcOf(sc.byTf), sc.byTf, L.smc);
  return { L, info };
}

/** PNG data URL of the bottom `rows` lines of a picture shown at `scale` (a phone shows the picture smaller than it is drawn), `zoom` × bigger without smoothing. */
export function crop(id, design, { width = 1280, height = 720, radius = 0, rows = 2, scale = 1, zoom = 1 } = {}) {
  const cv = document.createElement('canvas');
  const { L } = render(cv, id, design, { width, height, radius });
  const top = rows >= 2 ? L.rows[rows - 1].y : L.smc.y, h = height - top;
  const out = document.createElement('canvas');
  out.width = Math.round(width * scale * zoom); out.height = Math.round(h * scale * zoom);
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  if (zoom > 1) {
    const small = document.createElement('canvas'); small.width = Math.round(width * scale); small.height = Math.round(h * scale);
    const sc = small.getContext('2d'); sc.imageSmoothingQuality = 'high'; sc.drawImage(cv, 0, top, width, h, 0, 0, small.width, small.height);
    c.imageSmoothingEnabled = false; c.drawImage(small, 0, 0, out.width, out.height);
  } else c.drawImage(cv, 0, top, width, h, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** The whole picture at `scale` as a data URL. */
export function whole(id, design, { width = 1280, height = 720, scale = 1 } = {}) {
  const cv = document.createElement('canvas');
  render(cv, id, design, { width, height });
  const out = document.createElement('canvas'); out.width = Math.round(width * scale); out.height = Math.round(height * scale);
  const c = out.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** The line on its own, big, on a clean canvas (for the anatomy drawing): returns { canvas, info }. */
export function bigLine(id, design, { width = 1350, height = 150 } = {}) {
  const sc = byId[id];
  const cv = document.createElement('canvas'); cv.width = width; cv.height = height;
  const c = cv.getContext('2d'); c.fillStyle = '#05070b'; c.fillRect(0, 0, width, height);
  let info;
  if (design === 'before') {
    // the app's own line, drawn by drawPip on a picture whose line is this big: draw the whole picture, then copy the line
    const w = 1280, h = 720, tmp = document.createElement('canvas');
    const { L } = render(tmp, id, 'before', { width: w, height: h });
    const k = Math.min(width / L.smc.w, height / L.smc.h);
    c.drawImage(tmp, L.smc.x, L.smc.y, L.smc.w, L.smc.h, (width - L.smc.w * k) / 2, (height - L.smc.h * k) / 2, L.smc.w * k, L.smc.h * k);
    info = { s: 0.72 * L.smc.h * k };
  } else info = drawDesign(c, design, smcOf(sc.byTf), sc.byTf, { x: 0, y: 0, w: width, h: height });
  return { canvas: cv, info };
}

export { smcOf };
