/*
 * Five ways to show Bearish % and Bullish % beside the six state cards. Only canvas calls; kit: pipDraw.js's own { text, measure, roundRect, alpha, mark,
 * smcLine, SMC_WIDTH, SMC_CARD, colors }. Bearish is always the left card (red, ▼), Bullish the right one (green, ▲); the six cards are always at the right.
 * u = a whole line's height. score: { bullPct, bearPct, step (0 none, 1 – 3 how much evidence), lit (+1, −1, 0) }, percents null: "—".
 *   A FILL    each card fills up to its percent; the evidence is how solid the fill is (dashed and hollow, thin, solid)
 *   B TUG     one plate, one bar pulled between red and green; the evidence is the bar's thickness
 *   C STACK   one narrow column, ▼ over ▲, three steps at its right
 *   D LEADER  the side ahead is big and has its word, the other one is small
 *   E BARS    two equal cards and between them three rising bars of evidence (as the VOL bars rise)
 */
export const DESIGNS = Object.freeze({
  A: { name: 'ভরা কার্ড', wide: 3.0, tall: 'line' }, B: { name: 'টানাটানির বার', wide: 3.05, tall: 'row' }, C: { name: 'স্তূপ', wide: 1.42, tall: 'line' },
  D: { name: 'বড় বিজয়ী', wide: 3.2, tall: 'row' }, E: { name: 'দুই কার্ড + প্রমাণের বার', wide: 3.42, tall: 'row' },
});
const GAP = 0.16; // between the percents and the six cards
/** Whether a design takes a row of its own: only where the picture is not wide (its six cards leave no room beside them). */
export const ownRow = (design, { width, height }) => DESIGNS[design].tall === 'row' && width < 1.25 * height;

const DASH = '—';
function kitOf(c, k) {
  const { colors: X, alpha, text, measure, roundRect, mark } = k, R = X.bear, G = X.bull, sizes = [];
  /** A percent with its smaller sign, from x (align left) or ending at x (right); → its width. */
  const num = (v, x, y, s, color, align = 'left', most = Infinity) => {
    const t = v == null ? DASH : String(v), p = v == null ? '' : '%', wide = (q, str = t) => measure(c, str, q) + (p ? measure(c, p, 0.62 * q) + 0.03 * q : 0);
    let q = s; for (let i = 0; i < 4 && p && wide(q, '88') > most; i++) q *= most / wide(q, '88'); // one size for every number: it never jumps with the percent
    if (v != null) sizes.push(q);
    const w = wide(q), x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, a = measure(c, t, q);
    text(c, t, x0, y, q, color); if (p) text(c, p, x0 + a + 0.03 * q, y + 0.13 * q, 0.62 * q, color); return w;
  };
  const plate = (x, y, w, h, fill, edge = null, dash = null, rad = 0.2 * h) => { roundRect(c, x, y, w, h, rad); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.setLineDash?.(dash ?? []); c.lineWidth = Math.max(1.5, 0.035 * h); c.strokeStyle = edge; c.stroke(); c.setLineDash?.([]); } };
  return { sizes, X, alpha, text, measure, roundRect, mark, num, plate, tone: (s) => (s > 0 ? G : R), quiet: X.muted, bg: k.SMC_CARD.bg, track: k.SMC_CARD.track, ink: X.text, slate: '#c9d3e6' };
}
/** The three rising bars of evidence, w × h from (x, y): as many filled as the step, no direction in their colour. */
function bars(c, K, x, y, w, h, step) {
  const b = 0.24 * w, g = (w - 3 * b) / 2;
  for (let i = 0; i < 3; i++) { const q = h * [0.42, 0.71, 1][i]; K.roundRect(c, x + i * (b + g), y + h - q, b, q, 0.25 * b); c.fillStyle = i < step ? K.slate : K.track; c.fill(); }
}
const pct = (score, s) => (s > 0 ? score.bullPct : score.bearPct);

const DRAW = {
  A(c, K, s, r, u) {
    const g = 0.1 * u, w = (r.w - g) / 2, none = s.bullPct == null;
    [-1, 1].forEach((side, i) => {
      const x = r.x + i * (w + g), y = r.y + 0.04 * r.h, h = 0.92 * r.h, v = pct(s, side), lit = s.lit === side, col = K.tone(side), rad = 0.2 * h;
      K.plate(x, y, w, h, K.bg);
      if (!none) {
        // the fill: from the outer edge towards the other card's side
        const f = (w * v) / 100; c.save(); K.roundRect(c, x, y, w, h, rad); c.clip();
        if (s.step === 3) { c.fillStyle = K.alpha(col, lit ? 0.62 : 0.3); c.fillRect(x, y, f, h); }
        else if (s.step === 2) { c.fillStyle = K.alpha(col, lit ? 0.3 : 0.15); c.fillRect(x, y, f, h); c.fillStyle = K.alpha(col, lit ? 1 : 0.55); c.fillRect(x + f - 0.045 * u, y, 0.045 * u, h); }
        else { c.setLineDash?.([0.09 * u, 0.07 * u]); c.lineWidth = 0.035 * u; c.strokeStyle = K.alpha(col, lit ? 1 : 0.6); c.beginPath(); c.moveTo(x + f, y); c.lineTo(x + f, y + h); c.stroke(); c.setLineDash?.([]); }
        c.restore();
        if (lit) K.plate(x, y, w, h, null, col, s.step === 1 ? [0.09 * u, 0.07 * u] : null, rad);
      }
      const my = y + h / 2, ms = 0.4 * u; K.mark(c, x + 0.27 * u, my, ms, side > 0, false, none ? K.X.na : lit ? K.ink : col);
      K.num(v, x + 0.5 * u, my + 0.01 * u, 0.5 * u, none ? K.X.na : K.ink, 'left', w - 0.56 * u);
    });
  },
  B(c, K, s, r, u, own) {
    const y = r.y + 0.04 * r.h, h = 0.92 * r.h, none = s.bullPct == null, big = own ? 0.6 * u : 0.46 * u;
    K.plate(r.x, y, r.w, h, K.bg);
    const pad = 0.12 * u, ms = own ? 0.46 * u : 0.36 * u, ty = own ? y + h / 2 : y + 0.36 * h, L = r.x + pad, R = r.x + r.w - pad, ends = [];
    [-1, 1].forEach((side) => {
      const lit = s.lit === side, col = none ? K.X.na : lit || !s.lit ? K.tone(side) : K.quiet, mx = side < 0 ? L + 0.39 * ms : R - 0.39 * ms;
      K.mark(c, mx, ty, ms, side > 0, false, none ? K.X.na : K.tone(side));
      const w = K.num(pct(s, side), mx - side * 0.52 * ms, ty + 0.01 * u, lit ? big : big * 0.92, none ? K.X.na : lit ? K.ink : K.quiet, side < 0 ? 'left' : 'right');
      ends.push(mx - side * (0.52 * ms + w)); void col;
    });
    // the bar pulled between the two: as long as each side's percent, as thick as the evidence
    const x0 = own ? ends[0] + 0.2 * u : L, x1 = own ? ends[1] - 0.2 * u : R, t = u * (own ? [0.06, 0.1, 0.2, 0.34] : [0.05, 0.07, 0.13, 0.2])[s.step], by = own ? ty : y + h - 0.17 * u, w = x1 - x0;
    if (none) { K.roundRect(c, x0, by - t / 2, w, t, t / 2); c.fillStyle = K.track; c.fill(); return; }
    const cut = x0 + (w * s.bearPct) / 100, g = 0.02 * u;
    c.save(); K.roundRect(c, x0, by - t / 2, w, t, t / 2); c.clip();
    c.fillStyle = K.alpha(K.X.bear, s.lit > 0 ? 0.6 : 1); c.fillRect(x0, by - t, cut - g - x0, 2 * t); c.fillStyle = K.alpha(K.X.bull, s.lit < 0 ? 0.6 : 1); c.fillRect(cut + g, by - t, x1 - cut, 2 * t); c.restore();
    const mid = (x0 + x1) / 2, nh = Math.max(t, 0.1 * u) / 2 + 0.05 * u; c.fillStyle = K.alpha(K.ink, 0.7); c.fillRect(mid - 0.012 * u, by - nh, 0.024 * u, 2 * nh);
  },
  C(c, K, s, r, u) {
    const y = r.y + 0.04 * r.h, h = 0.92 * r.h, none = s.bullPct == null, bw = 0.17 * u, g = 0.03 * h, cw = r.w - bw - 0.07 * u, ch = (h - g) / 2;
    [-1, 1].forEach((side, i) => {
      const cy = y + i * (ch + g), lit = s.lit === side, my = cy + ch / 2;
      K.plate(r.x, cy, cw, ch, lit ? K.alpha(K.tone(side), 0.42) : K.bg, null, null, 0.28 * ch);
      K.mark(c, r.x + 0.2 * u, my, 0.27 * u, side > 0, false, none ? K.X.na : lit ? K.ink : K.tone(side));
      K.num(pct(s, side), r.x + cw - 0.09 * u, my + 0.01 * u, 0.335 * u, none ? K.X.na : lit ? K.ink : K.quiet, 'right', cw - 0.46 * u);
    });
    const bh = (h - 2 * g) / 3, x = r.x + r.w - bw; for (let i = 0; i < 3; i++) { K.roundRect(c, x, y + (2 - i) * (bh + g), bw, bh, 0.25 * bw); c.fillStyle = i < s.step ? K.slate : K.track; c.fill(); }
  },
  D(c, K, s, r, u, own) {
    const y = r.y + 0.04 * r.h, h = 0.92 * r.h, none = s.bullPct == null, g = 0.1 * u, small = own ? 0.24 * r.w : 1.12 * u, W = r.w - g;
    const wOf = (side) => (s.lit === side ? W - small : s.lit ? small : W / 2); let x = r.x;
    for (const side of [-1, 1]) {
      const w = wOf(side), lit = s.lit === side, col = K.tone(side), my = y + h / 2, v = pct(s, side);
      K.plate(x, y, w, h, lit ? K.alpha(col, 0.38) : K.bg, lit ? col : null);
      if (lit) {
        const nw = K.num(v, x + w - 0.12 * u, my + 0.01 * u, 0.62 * u, K.ink, 'right'), tx = own ? x + 0.58 * u : x + 0.1 * u, most = x + w - 0.12 * u - nw - 0.1 * u - tx, tw = own ? 0.3 * u : 0.13 * u, g3 = own ? 0.05 * u : 0.035 * u;
        K.mark(c, own ? x + 0.3 * u : tx + (3 * tw + 2 * g3) / 2, own ? my : my - 0.09 * u, own ? 0.5 * u : 0.46 * u, side > 0, false, col);
        if (own) K.text(c, side > 0 ? 'BULLISH' : 'BEARISH', tx, my - 0.13 * u, 0.32 * u, col, { maxW: most });
        for (let i = 0; i < 3; i++) { K.roundRect(c, tx + i * (tw + g3), my + (own ? 0.12 : 0.15) * u, tw, 0.1 * u, 0.04 * u); c.fillStyle = i < s.step ? K.slate : K.track; c.fill(); }
      } else {
        const wide = w > 1.3 * u, ms = wide ? 0.36 * u : 0.26 * u; K.mark(c, x + (wide ? 0.26 : 0.19) * u, my, ms, side > 0, false, none ? K.X.na : col);
        K.num(v, x + w - 0.08 * u, my + 0.01 * u, wide ? 0.48 * u : 0.36 * u, none ? K.X.na : K.quiet, 'right', w - (wide ? 0.56 : 0.42) * u);
        if (!s.lit) for (let i = 0; i < 3; i++) { const tw = 0.17 * u; if (side < 0) { K.roundRect(c, x + w + g / 2 - 1.5 * tw - 0.04 * u + i * (tw + 0.04 * u), y + h - 0.1 * u, tw, 0.07 * u, 0.03 * u); c.fillStyle = i < s.step ? K.slate : K.track; c.fill(); } }
      }
      x += w + g;
    }
  },
  E(c, K, s, r, u, own) {
    const y = r.y + 0.04 * r.h, h = 0.92 * r.h, my = y + h / 2, none = s.bullPct == null, bw = own ? 0.5 * u : 0.36 * u, g = own ? 0.18 * u : 0.1 * u, w = (r.w - bw - 2 * g) / 2;
    [-1, 1].forEach((side, i) => {
      const x = r.x + i * (w + bw + 2 * g), lit = s.lit === side, col = K.tone(side), v = pct(s, side), ink = none ? K.X.na : lit ? K.ink : K.quiet;
      K.plate(x, y, w, h, lit ? K.alpha(col, 0.42) : K.bg, lit ? col : null);
      const ms = (own ? 0.42 : 0.37) * u; K.mark(c, x + (own ? 0.27 : 0.22) * u, my, ms, side > 0, false, none ? K.X.na : col);
      if (own) { // room for the word
        const nw = K.num(v, x + w - 0.16 * u, my + 0.01 * u, 0.58 * u, ink, 'right'); K.text(c, side > 0 ? 'BULLISH' : 'BEARISH', x + 0.56 * u, my + 0.02 * u, 0.34 * u, none ? K.X.na : lit ? K.ink : K.quiet, { maxW: w - nw - 0.86 * u });
      } else K.num(v, x + w - 0.08 * u, my + 0.01 * u, 0.5 * u, ink, 'right', w - 0.48 * u);
    });
    bars(c, K, r.x + w + g, y + 0.14 * h, bw, 0.72 * h, s.step);
  },
};

/**
 * The whole bottom line: the percents at the left, the six cards at the right as they are, a little smaller only when there is no room for both.
 * r: the line's box; own: a row of its own for the percents (null: none). → what it took, for the tables of the README.
 */
export function drawLine(c, design, score, rows, r, own, line, kit) {
  const K = kitOf(c, kit), D = DESIGNS[design], six = kit.SMC_WIDTH * 0.72 * line, s = { bullPct: null, bearPct: null, step: 0, lit: 0, ...score };
  if (own) {
    DRAW[design](c, K, s, own, line, true); const k = Math.min(1, r.w / six); kit.smcLine(c, rows, r, line);
    return { panel: own.w, six: k, u: line, own: true, sizes: K.sizes };
  }
  const wide = D.wide * line, k = Math.min(1, (r.w - wide - GAP * line) / six), w = six * k;
  DRAW[design](c, K, s, { x: r.x, y: r.y, w: wide, h: r.h }, line, false);
  kit.smcLine(c, rows, { x: r.x + r.w - w, y: r.y, w, h: r.h }, line);
  return { panel: wide, six: k, u: line, own: false, sizes: K.sizes, free: r.w - wide - GAP * line - w };
}
