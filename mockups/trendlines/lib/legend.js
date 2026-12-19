/*
 * The legend's small pictures, each drawn by the app's own src/ui/trendDraw.js (trendBack / trendFront) on a
 * few made-up candles, at the scale of the floating window's chart (a line of `line` px).
 */
import { trendBack, trendFront, TL_COLORS } from '../../../src/ui/trendDraw.js';

const BG = '#05070b', BULL = '#22c58b', BEAR = '#ff5367';

/**
 * Legend kinds: what is drawn and the candles under it. Prices run 0 … 10, a line rises (d +1) from
 * the first candle; touches / break / retest are candles back from the newest finished one.
 */
const KINDS = {
  forming: { st: 'forming', touches: [8, 3] },
  active: { st: 'active', touches: [8, 5, 2] },
  strong: { st: 'strong', touches: [8, 6, 4, 1] },
  touch: { st: 'active', touches: [8, 5, 2], live: 'touch' },
  pierce: { st: 'active', touches: [8, 5, 2], live: 'break' },
  broken: { st: 'broken', touches: [8, 5, 3], brk: 1, sure: true, main: false },
  fail: { st: 'active', touches: [8, 5, 1], fails: [3] },
  retest: { st: 'retest', touches: [8, 5, 3], brk: 2, sure: true, rt: 0, main: false },
};

/** Made-up candles sitting on a rising line (price 1 + 0.55 per candle) that show the kind; b: candles back from the newest finished one. */
function candlesOf(kind, n) {
  const K = KINDS[kind], out = [];
  for (let i = 0; i < n; i++) {
    const b = n - 2 - i, v = 1 + 0.55 * (8 - b), up = i % 3 !== 1;
    let l = v + 0.7 + 0.35 * ((i * 7) % 3), o = l + (up ? 0.25 : 1.25), c = l + (up ? 1.25 : 0.3);
    if (K.touches.includes(b)) { l = v + 0.04; o = v + 0.5; c = v + 1.4; }
    if (K.fails?.includes(b)) { l = v - 0.7; o = v + 0.5; c = v - 0.35; }
    if (K.fails?.includes(b + 1)) { l = v - 0.4; o = v - 0.3; c = v + 1.1; }
    if (K.brk != null && b <= K.brk) { o = v + 0.2; c = v - 0.9 - (K.brk - b) * 0.35; l = c - 0.25; }
    if (K.rt === b) { o = v - 1.3; c = v - 1.1; l = v - 1.6; }
    if (kind === 'touch' && b === -1) { o = v + 1.3; c = v + 0.9; l = v + 0.05; }
    if (kind === 'pierce' && b === -1) { o = v + 0.7; c = v - 0.55; l = v - 0.7; }
    const h = Math.max(o, c) + 0.35 + (i % 2) * 0.3;
    out.push({ t: i, o, h, l: Math.min(l, o, c), c });
  }
  return out;
}

/** Draws one legend picture on a canvas (its size in px): candles, then the real trendline drawing. */
export function drawLegend(canvas, kind, { beat = true } = {}) {
  const W = canvas.width, Hh = canvas.height, c = canvas.getContext('2d'), K = KINDS[kind];
  const n = 10, line = Hh / 1.25, slot = (W - 8) / n;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = BG;
  c.fillRect(0, 0, W, Hh);
  const list = candlesOf(kind, n);
  const area = { x: 4, y: 4, w: W - 8, h: Hh - 8 }, right = area.x + area.w;
  const midOf = (i) => right - (n - 1 - i) * slot - slot / 2;
  let hi = -Infinity, lo = Infinity;
  for (const b of list) { hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); }
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  const G = { list, running: true, midOf, py, area, right, slot, line, left: beat ? 0 : 1 };
  const L = { id: kind, d: 1, b0: 8, p0: 1, s: 0.55, touches: K.touches, fails: K.fails ?? [], st: K.st, brk: K.brk ?? null, sure: K.sure ?? false,
    rt: K.rt ?? null, main: K.main !== false, live: K.live ?? null };
  const tl = { t: list[n - 2].t, a: 1, lines: [L] };
  trendBack(c, tl, G);
  const body = slot * 0.66;
  for (const [i, b] of list.entries()) {
    c.fillStyle = b.c >= b.o ? BULL : BEAR;
    c.fillRect(midOf(i) - body / 8, py(b.h), body / 4, py(b.l) - py(b.h));
    c.fillRect(midOf(i) - body / 2, py(Math.max(b.o, b.c)), body, Math.max(1, Math.abs(py(b.o) - py(b.c))));
  }
  trendFront(c, tl, G);
}

export { TL_COLORS };
