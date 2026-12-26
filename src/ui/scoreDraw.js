/*
 * The two cards of the structure score beside the six state cards of the E / I line, called from src/ui/pipDraw.js: Bearish % (red, ▼)
 * always the left one, Bullish % (green, ▲) always the right one, both of one size, and between them three rising bars: how much evidence
 * there is (little, middling, much; no direction in their colour). So 51 % with three bars is a hard fight and 51 % with one bar means
 * that hardly anything is known. The numbers say how heavy the structure is each way (src/analyzers/structureScore.js), not a chance.
 *  - It is quiet on purpose (CALM): a call is loud on this picture (DIP, the trend card), a weight is not. The side ahead has a little of its
 *    colour in its card and a thin, faint rim; both percents have the same ink. The percent is always the real one, never a smoothed one.
 *  - Every percent has one size and one place, whatever it says: nothing jumps. The sign says the side too, so no colour is needed.
 *  - Not known: a dash on both cards and no bar, never a made-up 50 / 50.
 *  - They are always on the six cards' own line, left of them, at every picture shape: an arrow and a percent, no words. Where the line
 *    is too narrow for all of them, they and the six cards are made smaller alike (shareSmc in src/ui/pipDraw.js).
 */

/** The cards' width beside the six ones and the space between them, in lines. */
export const SCORE_W = 3.42, SCORE_GAP = 0.16;

/**
 * How much of each colour is seen (0 – 1): fill: the side's colour in the card ahead; rim: that card's edge, `line` of its height thick; sign: ▼ and ▲;
 * bars: the evidence.
 */
export const CALM = Object.freeze({ fill: 0.13, rim: 0.4, line: 0.02, sign: 0.6, bars: 0.6 });

const NONE = Object.freeze({ bull: null, bear: null, step: 0, lit: 0 });
/** The feed's value (src/data/scoreFeed.js) as it can be drawn; anything that is not whole is not known: { bull, bear (0 – 100, 100 together, or both null), step, lit }. */
export function scoreOf(x) {
  const whole = (v) => Number.isInteger(v) && v >= 0 && v <= 100;
  if (!whole(x?.bullPct) || !whole(x.bearPct) || x.bullPct + x.bearPct !== 100) return NONE;
  return { bull: x.bullPct, bear: x.bearPct, step: [1, 2, 3].includes(x.step) ? x.step : 0, lit: x.lit === 1 || x.lit === -1 ? x.lit : 0 };
}

/**
 * The cards in the box r. s: scoreOf; u: the size they are drawn at (a whole line's height, less where the line is narrow). kit: pipDraw.js's own drawing
 * ({ text, measure, roundRect, mark, alpha, colors, card: { bg, track } }).
 */
export function scoreCards(c, s, r, u, { text, measure, roundRect, mark, alpha, colors: T, card }) {
  const y = r.y + 0.04 * r.h, h = 0.92 * r.h, my = y + h / 2, none = s.bull == null;
  const bw = 0.36 * u, gap = 0.1 * u, w = (r.w - bw - 2 * gap) / 2;
  /** Draws with only so much of the colour seen. */
  const faint = (share, draw) => { const was = c.globalAlpha; c.globalAlpha = was * share; draw(); c.globalAlpha = was; };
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
    const x = r.x + i * (w + bw + 2 * gap), lit = s.lit === side, color = side > 0 ? T.bull : T.bear, ink = none ? T.na : T.muted, v = side > 0 ? s.bull : s.bear;
    roundRect(c, x, y, w, h, 0.2 * h);
    c.fillStyle = card.bg; c.fill();
    if (lit) { c.fillStyle = alpha(color, CALM.fill); c.fill(); faint(CALM.rim, () => { c.lineWidth = Math.max(1, CALM.line * h); c.strokeStyle = color; c.stroke(); }); }
    faint(none ? 1 : CALM.sign, () => mark(c, x + 0.22 * u, my, 0.37 * u, side > 0, false, none ? T.na : color));
    percent(v, x + w - 0.08 * u, 0.5 * u, w - 0.48 * u, ink);
  });
  // the evidence: as many bars filled as the step
  const x0 = r.x + w + gap, b = 0.24 * bw, H = 0.72 * h, foot = y + 0.86 * h;
  [0.42, 0.71, 1].forEach((k, i) => {
    roundRect(c, x0 + (i * (bw - b)) / 2, foot - k * H, b, k * H, 0.25 * b);
    const lit = i < s.step; c.fillStyle = lit ? SCORE_BARS : card.track; faint(lit ? CALM.bars : 1, () => c.fill());
  });
}
/** The bars' colour: slate, of no side. */
export const SCORE_BARS = '#c9d3e6';
