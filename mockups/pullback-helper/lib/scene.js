/* In the page: a real moment as a copy of the app draws it. look 'now': the app before the plan, under /was; 'A' | 'B' | 'C': its changed copies (lib/build.mjs), under /A, /B, /C; 'app': src/ as it is today. */
export const LOOKS = {};
export let models = null;
let frameFor = null, corner = 0;
export const SHAPES = { '16:9': 16 / 9, '1:1': 1, '9:16': 9 / 16 };
export async function start() {
  for (const [id, at] of [['now', '/was'], ['A', '/A'], ['B', '/B'], ['C', '/C'], ['app', '/src']]) LOOKS[id] = await import(`${at}/ui/pipDraw.js`);
  frameFor = (await import('/was/ui/videoPip.js')).pictureFrame; corner = LOOKS.now.CORNER_CSS;
  models = await (await fetch('/data/models.json')).json(); await document.fonts.load('800 24px system-ui'); await document.fonts.ready;
}
/** The whole picture of model m; css: the window's width on the phone (its corner's radius). → the layout */
export function pip(cv, look, m, { shape = '16:9', css = 300, frame = null, view } = {}) {
  const f = frame ?? frameFor(SHAPES[shape], 2), radius = frame ? frame.radius : (corner * f.width) / css; cv.width = f.width; cv.height = f.height;
  return LOOKS[look].drawPip(cv.getContext('2d'), m, { ...f, radius, view });
}
export const modelOf = (id, look, board = false) => models[id][`${look === 'now' ? 'now' : 'plan'}${board ? 'Board' : ''}`];
/** A part of the picture, box(L) → { x, y, w, h } in its px, times `scale` (the picture is drawn that much larger, not stretched). */
export function part(cv, look, m, box, { shape = '16:9', scale = 1 } = {}) {
  const big = document.createElement('canvas'), f = frameFor(SHAPES[shape], 2);
  const L = pip(big, look, m, { frame: { width: Math.round(f.width * scale), height: Math.round(f.height * scale), base: f.base && f.base * scale, radius: (corner * f.width * scale) / 300 } }), b = box(L, big), [x, y, w, h] = [b.x, b.y, b.w, b.h].map(Math.round);
  cv.width = w; cv.height = h; cv.getContext('2d').drawImage(big, x, y, w, h, 0, 0, w, h); return L;
}
/** The RSI line's box (over the trend line; the volume line is one further up). */
export const rsiBox = (L, cv) => ({ x: L.rows[2].x - 0.12 * L.line, y: L.rows[2].y, w: L.rows[2].w + 0.24 * L.line, h: L.rows[2].h });
export const trendBox = (L) => ({ x: L.rows[1].x - 0.12 * L.line, y: L.rows[1].y - 0.04 * L.line, w: L.rows[1].w + 0.24 * L.line, h: L.rows[1].h + 0.08 * L.line });
export const chartBox = (L, cv) => ({ x: 0, y: L.chart.y, w: cv.width, h: L.chart.h });
