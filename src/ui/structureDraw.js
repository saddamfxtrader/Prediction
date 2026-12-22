/*
 * Paints the market structure lines (src/analyzers/structure.js: the latest CHoCH and BOS) on the M5
 * chart, each at the price of the swing it broke, from that swing's candle to the candle that closed
 * beyond it, with a small word. Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - Two levels, told apart at a glance without the colour: E (External, the large swings) a solid line
 *    and a larger word, I (Internal, the small swings) a thin dashed one, lighter, with a smaller word.
 *    The words: "E CHoCH▲", "E BOS▼", "I CHoCH▼", "I BOS▲".
 *  - They are the M5 card of the E / I line, on the chart: the same value (pipDraw's cardLines), so the
 *    half that is lit on the card (the current state of that level) is in its side's colour here (up green,
 *    down red) and the other half, a small grey reminder there, is grey here too.
 *  - A break older than the candles shown is not lost: a small arrow at the left edge at its price ("it is
 *    further back") with its word; its price off the scale, or nothing but candles there: a small "‹" and the
 *    word at the nearest clear spot in the left half. So the chart holds as many of the four as the card does.
 *  - A word never lies on another text, in the price column or on the floating line, and takes the spot along
 *    its line with the fewest candles and lines behind it (wordSpot).
 *  - A line without a level (one structure alone, pipDraw's structureLines) is drawn as E, its word without
 *    the letter, centred.
 */

/** Per level: the line's width and its word's size (in lines), opacity of a lit and of a grey one, dash (at 79 px a line; null solid). */
export const STRUCTURE_STYLE = Object.freeze({
  E: Object.freeze({ width: 0.04, size: 0.36, lit: 1, old: 1, dash: null }),
  I: Object.freeze({ width: 0.026, size: 0.3, lit: 0.85, old: 0.65, dash: [7, 5] }),
});
/** Between a line and its word (in lines). */
const GAP = 0.08;
/** The arrow of a break further back than the chart: its length (in lines). */
const STUB = 0.42;
/** Its word stays by the arrow while no more than this lies behind it (clutter). */
const CLEAR = 0.7;

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return a >= 1 ? hex : `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const styleOf = (b) => STRUCTURE_STYLE[b.level] ?? STRUCTURE_STYLE.E;
/** px of a level's line and word at a line's height `line`. */
const sizes = (b, line) => { const S = styleOf(b); return { width: Math.max(b.level === 'I' ? 1.2 : 1.5, S.width * line), size: S.size * line, gap: GAP * line }; };

/** A structure line's word: "E CHoCH▲", "I BOS▼" (without a level: "CHoCH▲"). */
export const structureWordOf = (b) => `${b.level ? `${b.level} ` : ''}${b.kind}${b.dir > 0 ? '▲' : '▼'}`;

/** Its colour: its side's while it is the card's lit half, grey otherwise. */
const colorOf = (b, colors) => alpha(b.old ? colors.na : colors[b.dir > 0 ? 'bull' : 'bear'], styleOf(b)[b.old ? 'old' : 'lit']);

/**
 * Where a structure line lies among the candles (list, newest last): x0 at its swing's candle (the left edge
 * when that is off the chart), x1 at the candle that broke it. With a level, a break left of the chart is
 * { early: true } at the left edge (the chart adds `far`: its price is off the scale too). null when the breaking candle is not there (without a level: not shown).
 */
export function lineSpan(list, b, midOf, area) {
  if (b.level && list.length && b.t < list[0].t) return { x0: area.x, x1: area.x, early: true };
  const i1 = list.findIndex((x) => x.t === b.t);
  if (i1 < 0) return null;
  const x1 = midOf(i1);
  if (b.level && x1 <= area.x) return { x0: area.x, x1: area.x, early: true };
  const i0 = b.from < list[0].t ? -1 : list.findIndex((x) => x.t >= b.from);
  return { x0: i0 < 0 ? area.x : midOf(Math.min(i0, i1)), x1 };
}

/** A structure line over the candles: at the swing's price from x0 to x1 (a break further back has none: its arrow comes with its word). */
export function structureLine(c, b, span, py, line, colors) {
  if (span.early) return;
  const { width } = sizes(b, line), y = py(b.price), color = colorOf(b, colors);
  const S = styleOf(b);
  if (!S.dash) {
    c.fillStyle = color;
    c.fillRect(span.x0, y - width / 2, Math.max(width, span.x1 - span.x0), width);
    return;
  }
  c.setLineDash(S.dash.map((d) => (d * line) / 79));
  c.lineCap = 'butt';
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(span.x0, y); c.lineTo(Math.max(span.x0 + width, span.x1), y);
  c.stroke();
  c.setLineDash([]);
}

/** The arrow at the left edge x, at the price of a break further back. */
function earlyArrow(c, x, y, line, width, color) {
  const h = 0.1 * line, tip = x + width;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'butt';
  c.lineJoin = 'miter';
  c.beginPath();
  c.moveTo(x + STUB * line, y); c.lineTo(tip, y);
  c.moveTo(tip + h, y - h); c.lineTo(tip, y); c.lineTo(tip + h, y + h);
  c.stroke();
}

/** A small "‹" of height 0.52 × size whose tip is at (x, y). */
function chevron(c, x, y, size, color) {
  const h = 0.26 * size;
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, 0.11 * size);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x + 0.9 * h, y - h); c.lineTo(x, y); c.lineTo(x + 0.9 * h, y + h);
  c.stroke();
}

const over = (a, b, m = 0) => Math.min(a.x1, b.x1) + m > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) + m > Math.max(a.y0, b.y0);
/** The area two boxes share. */
const shared = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** True when the segment { x0, y0, x1, y1 } (x0 ≤ x1) passes through the box. */
export function crosses(s, box) {
  const a = Math.max(s.x0, box.x0), b = Math.min(s.x1, box.x1);
  if (!(b >= a)) return false;
  const k = s.x1 > s.x0 ? (s.y1 - s.y0) / (s.x1 - s.x0) : 0, ya = s.y0 + k * (a - s.x0), yb = s.y0 + k * (b - s.x0);
  return Math.max(ya, yb) >= box.y0 && Math.min(ya, yb) <= box.y1;
}

/**
 * How much lies behind a word's box: the share of it that candles cover (each { x0, x1, y0, y1 }) three times,
 * and 0.3 for every line passing through it (the range's, the key level's, a trendline, another structure's).
 */
function clutter(box, candles, lines) {
  const size = Math.max(1, (box.x1 - box.x0) * (box.y1 - box.y0));
  let sum = 0;
  for (const k of candles) sum += (3 * shared(box, k)) / size;
  for (const s of lines) if (crosses(s, box)) sum += 0.3;
  return sum;
}

/**
 * The spot of a word w × size px: of the spots { cx, cy, cost } (cost: how far from the best place it is) moved
 * inside the area, the one with the least clutter and cost that lies on no box taken; null when none is free.
 */
function wordSpot(spots, w, size, { area, taken, candles, lines }) {
  let best = null;
  for (const s of spots) {
    const cx = Math.min(Math.max(s.cx, area.x + w / 2), area.x + area.w - w / 2);
    const cy = Math.min(Math.max(s.cy, area.y + size / 2), area.y + area.h - size / 2);
    const box = { x0: cx - w / 2, x1: cx + w / 2, y0: cy - size / 2, y1: cy + size / 2 };
    if (taken.some((o) => over(o, box))) continue;
    const cost = s.cost + clutter(box, candles, lines);
    if (!best || cost < best.cost - 1e-9) best = { cx, cy, box, cost };
  }
  return best;
}

/** The spots of a word along its line (from L to R at y), the best first: over an up break, under a down one; its middle, then its ends; the other side; level with it at its left, or right of the candle that broke it. */
function spotsAlong(L, R, y, w, size, gap, dir, left) {
  const out = [], xs = R - L > w ? [0.5, 0.25, 0.75, 0, 1].map((f) => [L + w / 2 + f * (R - L - w), Math.abs(f - 0.5) * 0.1])
    : [[(L + R) / 2, 0], [L + w / 2, 0.03], [R - w / 2, 0.03]];
  for (const [side, extra] of [[-dir, 0], [dir, 0.12]]) for (const [cx, k] of xs) out.push({ cx, cy: y + side * (gap + size / 2), cost: extra + k });
  if (left) out.push({ cx: L - gap - w / 2, cy: y, cost: 0.1 });
  out.push({ cx: R + 3 * gap + w / 2, cy: y, cost: 0.3 });
  // further from the line, only when nothing nearer is free
  for (const [side, extra] of [[-dir, 0.5], [dir, 0.6]]) for (const n of [1, 2]) for (const [cx, k] of xs) out.push({ cx, cy: y + side * (gap + size * (0.5 + 1.1 * n)), cost: extra * n + k });
  return out;
}

/**
 * The words of the structure lines (marks: [{ b, span }]), inside the area (above the floating line, left of
 * the price column), none on a box of `taken` (their own boxes are added to it).
 * text(c, str, x, y, size, color, opts), measure(c, str, size): pipDraw's.
 * Without a level: centred on its line, over an up break and under a down one; on the other side when that would
 * cover a word already placed, none when both would.
 * With one: the lit ones first, at the clearest spot along the part of the line in the window (wordSpot;
 * candles, lines: what is on the chart); then those further back: by their arrow at the left edge, or after a "‹".
 */
export function structureWords(c, marks, { py, area, line, taken, candles = [], lines = [], colors, text, measure }) {
  const plain = marks.filter((m) => !m.b.level), card = marks.filter((m) => m.b.level);
  for (const { b, span } of plain.reverse()) {
    const { size, gap } = sizes(b, line), word = structureWordOf(b), w = measure(c, word, size), y = py(b.price);
    const x = Math.min(Math.max((span.x0 + span.x1) / 2, area.x + w / 2), area.x + area.w - w / 2);
    for (const side of b.dir > 0 ? [-1, 1] : [1, -1]) {
      const ty = Math.min(Math.max(y + side * (gap + size / 2), area.y + size / 2), area.y + area.h - size / 2);
      const box = { x0: x - w / 2, x1: x + w / 2, y0: ty - size / 2, y1: ty + size / 2 };
      if (taken.some((o) => over(o, box))) continue;
      text(c, word, x, ty, size, colorOf(b, colors), { align: 'center' });
      taken.push(box);
      break;
    }
  }
  const rank = ({ b, span }) => (span.early ? 4 : 0) + (b.old ? 2 : 0) + (b.level === 'E' ? 0 : 1);
  for (const { b, span } of card.sort((p, q) => rank(p) - rank(q))) {
    const { size, gap } = sizes(b, line), word = structureWordOf(b), y = py(b.price), color = colorOf(b, colors);
    const own = lines.filter((s) => s.b !== b);
    const w = measure(c, word, size), find = (spots, ww = w) => wordSpot(spots, ww, size, { area, taken, candles, lines: own });
    const put = (at) => { text(c, word, at.box.x1, at.cy, size, color, { align: 'right' }); taken.push(at.box); };
    if (!span.early) {
      const at = find(spotsAlong(Math.max(span.x0, area.x), Math.min(span.x1, area.x + area.w), y, w, size, gap, b.dir, span.x0 > area.x));
      if (at) put(at);
      continue;
    }
    if (!span.far) { // by its arrow, where that is clear enough to read
      const stub = STUB * line, arrow = { x0: area.x, x1: area.x + stub, y0: y - 0.1 * line, y1: y + 0.1 * line };
      const at = taken.some((o) => over(o, arrow)) ? null : find([{ cx: area.x + stub + gap + w / 2, cy: y, cost: 0 },
        ...[[-b.dir, 0.05], [b.dir, 0.1]].map(([side, cost]) => ({ cx: area.x + w / 2, cy: y + side * (gap + 0.1 * line + size / 2), cost }))]);
      if (at && at.cost <= CLEAR) {
        earlyArrow(c, area.x, y, line, sizes(b, line).width, color);
        taken.push(arrow);
        put(at);
        continue;
      }
    }
    // its price off the scale, or only candles there: a chevron and its word at the nearest clear spot of the chart's left half
    const cw = 0.45 * size, ww = w + cw, rows = Math.max(1, Math.floor(area.h / (1.15 * size))), spots = [];
    for (let r = 0; r < rows; r++) {
      const cy = area.y + size / 2 + (rows > 1 ? (r * (area.h - size)) / (rows - 1) : 0), away = Math.abs(cy - Math.min(Math.max(y, area.y), area.y + area.h)) / area.h;
      for (let x = area.x; x === area.x || x + ww <= area.x + 0.5 * area.w; x += 0.4 * line) spots.push({ cx: x + ww / 2, cy, cost: 1.5 * away + (x - area.x) / area.w });
    }
    const at = find(spots, ww);
    if (!at) continue;
    chevron(c, at.box.x0 + 0.06 * size, at.cy, size, color);
    put(at);
  }
}
