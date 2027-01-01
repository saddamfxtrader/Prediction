/* In the page: a real moment as the app draws it, and with a design of the meter in the place of all other signals. The chart's part is the app's own drawing, not touched: it is only given fewer things to draw. */
import { drawPip, CORNER_CSS } from '/src/ui/pipDraw.js'; import { pictureFrame, baseAspect, PIP_ZOOM } from '/src/ui/videoPip.js'; import { boardHeight } from '/src/ui/chartBoard.js';
import { leanMeter } from './lean.js'; import { DESIGNS, INK, noSide } from './draw.js';
let all = null, meterWords = [], bottom = 0;
export async function start() { all = await (await fetch('/mockups/lean-meter/data/moments.json')).json(); await document.fonts.load('800 24px Inter'); await document.fonts.ready; return all; }
/** wide: the floating window as it opens; tall: made narrow; board: the page's chart on a phone 396 px wide. */
export function frameOf(size) { if (size === 'board') { const w = 396, dpr = 2.625, h = boardHeight(w, 700, dpr); return { width: Math.round(w * dpr), height: Math.round(h * dpr), base: Math.round(h * dpr), radius: 10 * dpr, view: { offset: 0 } }; } const f = pictureFrame(size === 'tall' ? baseAspect(9 / 16, 3) : 16 / 9, 3); return { ...f, radius: (CORNER_CSS * f.width) / (size === 'tall' ? 220 : 300), zoom: PIP_ZOOM }; }
export const meterOf = (id, off = false) => leanMeter(off ? { ...all[id].pip, live: false } : all[id].pip, all[id].raw);
/** What stays on the chart: the candles, the trendlines (the slanted ones, their M1 / M15 rows, and Micro · Middle · Main) and I / E CHoCH and BOS with their line at the bottom. The four lines above that one keep their room for the meter. */
export function kept(m) { return { live: m.live, status: m.status, chart: { ...m.chart, ranges: [] }, smc: m.smc, score: m.score, trend: m.trend, adx: m.adx, trendlines: m.trendlines, trendlineRows: m.trendlineRows, rowLean: m.rowLean && { trendline: m.rowLean.trendline, range: { M1: null, M15: null } }, move: null, rsi: m.rsi, flow: m.flow, patternScore: m.patternScore }; }
/** Draws moment `id` on cv; design null: the app as it is. off: the data is not live. Returns the texts drawn: [text, y, x, width, align, size, turned]. */
export function paint(cv, id, design = null, size = 'wide', { off = false } = {}) {
  const M = all[id], base = size === 'board' ? { ...M.pip, ...M.board } : M.pip, model = off ? { ...base, live: false, status: 'offline' } : base, f = frameOf(size), c = Object.assign(cv, { width: f.width, height: f.height }).getContext('2d'), words = [], own = c.fillText;
  c.fillText = function (s, ...r) { if (/[0-9A-Za-z]/.test(s)) words.push([s, r[1], r[0], this.measureText(s).width, this.textAlign, parseFloat(/([\d.]+)px/.exec(this.font)[1]), this.getTransform().b !== 0]); return own.call(this, s, ...r); };
  const L = drawPip(c, design ? kept(model) : model, f); bottom = Math.ceil(L.rows[0].y); if (!design) return words;
  const rows = L.rows.slice(1), y0 = Math.min(...rows.map((r) => r.y)) + 2, end = Math.max(...rows.map((r) => r.y + r.h)), y1 = end - 0.05 * L.line, box = { x: L.pad, y: y0, w: f.width - 2 * L.pad, h: y1 - y0 };
  for (let i = words.length - 1; i >= 0; i--) if (words[i][1] > y0 - 2 && words[i][1] < y1 + 2) words.splice(i, 1); // (the lines under the meter are painted over)
  c.fillStyle = INK.dark; c.fillRect(0, y0 - 2, f.width, end - y0 + 4); c.globalAlpha = model.live ? 1 : 0.55; const meter = leanMeter(model, M.raw), badge = words.find((q) => /^[A-Z]{4,}$/.test(q[0]) && q[1] < L.chart.y), left = words.find((q) => /^\d:\d\d$/.test(q[0]));
  if (badge && left) { const b = badge[2] + (badge[4] === 'center' ? 0.5 : 1) * badge[3] + 0.55 * L.head.h, t = left[2] - (left[4] === 'right' ? left[3] : 0) - 0.5 * L.head.h; noSide(c, meter, b, t, L.head.y + L.head.h / 2, 0.46 * L.head.h); }
  const n = words.length; DESIGNS[design](c, meter, box); c.globalAlpha = 1; meterWords = words.slice(n).filter((w) => !w[6]); return words;
}

/** Checks one moment, size and design: what of the app's own picture is missing or changed, and words that touch each other or leave their room. */
export function check(id, design, size, off = false) {
  const a = document.createElement('canvas'), b = document.createElement('canvas'), app = paint(a, id, null, size, { off }), now = paint(b, id, design, size, { off }), bad = [], tags = (l) => l.map((q) => q[0]).filter((t) => /CHoCH|BOS/.test(t));
  for (const t of tags(app)) if (!tags(now).includes(t)) bad.push(`missing ${t}`);
  for (const [t] of now) if (/DIP|CHASE/.test(t)) bad.push(`word ${t}`);
  const h = a.height - bottom - 2, px = (cv) => cv.getContext('2d').getImageData(0, cv.height - h, cv.width, h).data, p = px(a), q = px(b); let diff = 0; /* (the trend card, now gone, had its edge on the first two lines) */ for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) diff++; if (diff) bad.push(`E/I row ${diff} px`);
  const boxes = meterWords.map(([t, y, x, w, al, s]) => ({ t, x0: al === 'center' ? x - w / 2 : al === 'right' ? x - w : x, x1: al === 'center' ? x + w / 2 : al === 'right' ? x : x + w, y0: y - 0.73 * s, y1: y }));
  boxes.forEach((u, i) => { if (u.x0 < 0 || u.x1 > b.width || u.y1 > b.height) bad.push(`outside ${u.t}`); boxes.slice(i + 1).forEach((v) => { if (u.x0 < v.x1 - 1 && v.x0 < u.x1 - 1 && u.y0 < v.y1 - 1 && v.y0 < u.y1 - 1) bad.push(`touch ${u.t} ${v.t}`); }); });
  return { words: [app.length, now.length], small: Math.min(...meterWords.map((w) => w[5])), bad };
}
