/*
 * The choice "make room": the price scale pressed a little so that no candle and none of its ADX lines lies under the rows; only what is missing, as adxScale does for the ADX row
 * (src/ui/adxDraw.js). fit { hi, lo } → { hi, lo }. box: the rows' place, for the CHoCH / BOS words to keep clear of. how 'words': the scale stays as it is, only those words step aside.
 */
/** Per design: rows, and the widest it gets (in letter sizes). */
export const PLACE = Object.freeze({ A: { rows: 2, wide: 26 }, B: { rows: 1, wide: 31 }, C: { rows: 2, wide: 33 }, D: { rows: 2, wide: 35 }, E: { rows: 2, wide: 21.6 } });
const OFF = { micro: 0.2 + 0.05, middle: 0.45 + 0.075, main: 0.76 + 0.11 }, EDGE = 0.06, ROW = 0.36;
export function roomFor(design, how = 'all') {
  const { rows, wide } = PLACE[design], below = ROW * (1 + rows) + 0.06;
  const f = how === 'words' ? (fit) => fit : (fit, { AX, area, line, slot, list, i0, midOf }) => {
    const x1 = area.x + wide * 0.3 * line, unit = AX?.unit ?? line, over = [];
    const reach = new Map(); AX?.points.forEach((p, i) => reach.set(p.b.t, Math.max(0, ...['micro', 'middle', 'main'].filter((d) => AX.tracks[d][-1][i]).map((d) => OFF[d]))));
    list.forEach((b, k) => { if (midOf(i0 + k) - slot / 2 < x1) { const up = reach.get(b.t) ?? 0; over.push({ p: b.h, px: below * line + (up ? (up + EDGE) * unit * 1.1 : 0.04 * line) }); } });
    for (const l of AX?.G.lines ?? []) if (l.x0 < x1) over.push({ p: l.price, px: below * line });
    // the bottom keeps its own room: the prices there stay where they are
    let { hi, lo } = fit; for (const n of over) { const r = n.px / area.h; if (r < 0.6) hi = Math.max(hi, lo + (n.p - lo) / (1 - r)); }
    return { hi, lo };
  };
  f.box = ({ area, line }) => ({ x0: area.x, x1: area.x + wide * 0.3 * line, y0: area.y + ROW * line, y1: area.y + below * line });
  return f;
}
