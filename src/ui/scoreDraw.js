/*
 * The two cards of the structure score beside the six state cards of the E / I line, called from src/ui/pipDraw.js: Bearish % (red, ▼)
 * always the left one, Bullish % (green, ▲) always the right one, both of one size, and between them three rising bars: how much evidence
 * there is (little, middling, much; no direction in their colour). So 51 % with three bars is a hard fight and 51 % with one bar means
 * that hardly anything is known. The numbers say how heavy the structure is each way (src/analyzers/structureScore.js), not a chance.
 *  - The side ahead has a lit card with a rim; the percent on it is always the real one, never a smoothed one.
 *  - Every percent has one size and one place, whatever it says: nothing jumps. The sign says the side too, so no colour is needed.
 *  - Not known: a dash on both cards and no bar, never a made-up 50 / 50.
 *  - A wide picture has them left of the six cards. One that is not has no room there: they get a row of their own right above, with
 *    the words BEARISH and BULLISH on them (scoreRow).
 */

/** The cards' width beside the six ones and the space between them, in lines. */
export const SCORE_W = 3.42, SCORE_GAP = 0.16;
/** Whether the cards need a row of their own: in a picture less than 1.25 times as wide as high. */
export const scoreRow = (width, height) => width < 1.25 * height;

const NONE = Object.freeze({ bull: null, bear: null, step: 0, lit: 0 });
/** The feed's value (src/data/scoreFeed.js) as it can be drawn; anything that is not whole is not known: { bull, bear (0 – 100, 100 together, or both null), step, lit }. */
export function scoreOf(x) {
  const whole = (v) => Number.isInteger(v) && v >= 0 && v <= 100;
  if (!whole(x?.bullPct) || !whole(x.bearPct) || x.bullPct + x.bearPct !== 100) return NONE;
  return { bull: x.bullPct, bear: x.bearPct, step: [1, 2, 3].includes(x.step) ? x.step : 0, lit: x.lit === 1 || x.lit === -1 ? x.lit : 0 };
}

/**
 * The cards in the box r. s: scoreOf; u: a whole line's height; own: r is a row of their own. kit: pipDraw.js's own drawing
 * ({ text, measure, roundRect, mark, alpha, colors, card: { bg, track } }).
 */
export function scoreCards(c, s, r, u, own, { text, measure, roundRect, mark, alpha, colors: T, card }) {
  const y = r.y + 0.04 * r.h, h = 0.92 * r.h, my = y + h / 2, none = s.bull == null;
  const bw = (own ? 0.5 : 0.36) * u, gap = (own ? 0.18 : 0.1) * u, w = (r.w - bw - 2 * gap) / 2;
  /** A number and its small %, ending at x; no wider than `most`, the size taken from "88" so that it is the same for every percent. → its width */
  const percent = (v, x, size, most, color) => {
    const wide = (str, q) => measure(c, str, q) + (v == null ? 0 : 0.03 * q + measure(c, '%', 0.62 * q));
    let q = size; for (let i = 0; i < 4 && v != null && wide('88', q) > most; i++) q *= most / wide('88', q);
    const str = v == null ? '—' : String(v), full = wide(str, q);
    text(c, str, x - full, my + 0.01 * u, q, color);
    if (v != null) text(c, '%', x - full + measure(c, str, q) + 0.03 * q, my + 0.01 * u + 0.13 * q, 0.62 * q, color);
    return full;
  };
  [-1, 1].forEach((side, i) => {
    const x = r.x + i * (w + bw + 2 * gap), lit = s.lit === side, color = side > 0 ? T.bull : T.bear, ink = none ? T.na : lit ? T.text : T.muted, v = side > 0 ? s.bull : s.bear;
    roundRect(c, x, y, w, h, 0.2 * h);
    c.fillStyle = lit ? alpha(color, 0.42) : card.bg; c.fill();
    if (lit) { c.lineWidth = Math.max(1.5, 0.035 * h); c.strokeStyle = color; c.stroke(); }
    mark(c, x + (own ? 0.27 : 0.22) * u, my, (own ? 0.42 : 0.37) * u, side > 0, false, none ? T.na : color);
    if (!own) { percent(v, x + w - 0.08 * u, 0.5 * u, w - 0.48 * u, ink); return; }
    const nw = percent(v, x + w - 0.16 * u, 0.58 * u, Infinity, ink);
    text(c, side > 0 ? 'BULLISH' : 'BEARISH', x + 0.56 * u, my + 0.02 * u, 0.34 * u, ink, { maxW: w - nw - 0.86 * u });
  });
  // the evidence: as many bars filled as the step
  const x0 = r.x + w + gap, b = 0.24 * bw, H = 0.72 * h, foot = y + 0.86 * h;
  [0.42, 0.71, 1].forEach((k, i) => {
    roundRect(c, x0 + (i * (bw - b)) / 2, foot - k * H, b, k * H, 0.25 * b);
    c.fillStyle = i < s.step ? SCORE_BARS : card.track; c.fill();
  });
}
/** The bars' colour: slate, of no side. */
export const SCORE_BARS = '#c9d3e6';
