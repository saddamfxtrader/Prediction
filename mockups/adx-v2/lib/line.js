/* From a number to a line of sides, and its match with the true trend. */

/** Sides: a side starts at `on` or more (straight from the other one too) and stays while the number, its way, is over `off`. */
export function sides(v, on, off = on, out = new Int8Array(v.length)) {
  let s = 0;
  for (let i = 0; i < v.length; i++) { const x = v[i]; if (x >= on) s = 1; else if (x <= -on) s = -1; else if (s && s * x < off) s = 0; out[i] = s; }
  return out;
}

/** The 3 × 3 table over [from, to) lists: t[3 × (true + 1) + (line + 1)]. */
export function table(line, truth, ranges, t = new Float64Array(9)) {
  t.fill(0);
  for (const [a, b] of ranges) for (let i = a; i < b; i++) t[3 * (truth[i] + 1) + line[i] + 1]++;
  return t;
}
/** Quadratic weighted kappa × 100. */
export function match(t) {
  const r = [t[0] + t[1] + t[2], t[3] + t[4] + t[5], t[6] + t[7] + t[8]], c = [t[0] + t[3] + t[6], t[1] + t[4] + t[7], t[2] + t[5] + t[8]], n = r[0] + r[1] + r[2];
  let o = 0, e = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const w = (i - j) ** 2; o += w * t[3 * i + j]; e += (w * r[i] * c[j]) / n; }
  return e ? 100 * (1 - o / e) : 0;
}
/** { match, right, wrong, false } of a table. */
export function read(t) {
  const trend = t[0] + t[1] + t[2] + t[6] + t[7] + t[8], flat = t[3] + t[4] + t[5], f = (x) => +(100 * x).toFixed(1);
  return { match: +match(t).toFixed(1), right: f((t[0] + t[8]) / trend), wrong: f((t[2] + t[6]) / trend), false: f((t[3] + t[5]) / flat) };
}
/** New sides per 100 candles. */
export function starts(line, ranges) {
  let c = 0, n = 0;
  for (const [a, b] of ranges) { n += b - a; for (let i = a + 1; i < b; i++) if (line[i] && line[i] !== line[i - 1]) c++; }
  return (100 * c) / n;
}

/** As sides, but a side (also the other one) has to be there `wait` candles in a row before the line shows it. */
export function sidesWait(v, on, off, wait, out = new Int8Array(v.length)) {
  let s = 0, p = 0, c = 0;
  for (let i = 0; i < v.length; i++) {
    const x = v[i], w = x >= on ? 1 : x <= -on ? -1 : 0;
    if (w && w !== s) { c = w === p ? c + 1 : 1; p = w; if (c >= wait) { s = w; c = 0; p = 0; } else if (s && s * x < off) s = 0; } else { p = 0; c = 0; if (s && s * x < off) s = 0; }
    out[i] = s;
  }
  return out;
}
/** As sides, and a side also ends when price has come back `give` ATRref (give[i]) from its best close since the side began. */
export function sidesGive(v, on, off, give, c, ref, out = new Int8Array(v.length)) {
  let s = 0, best = 0;
  for (let i = 0; i < v.length; i++) {
    const x = v[i], w = x >= on ? 1 : x <= -on ? -1 : 0;
    if (w && w !== s) { s = w; best = c[i]; }
    if (s) { best = s > 0 ? Math.max(best, c[i]) : Math.min(best, c[i]); if (s * x < off || s * (best - c[i]) > give * ref[i]) s = 0; }
    out[i] = s;
  }
  return out;
}

/**
 * The line of layers 3 – 6: as sides, with what a filter may do, each optional: start(i, side) false = no new side now;
 * hold(i, side) false = the side ends now; on(i, side) and off(i, side) = another limit at this candle.
 */
export function sidesWith(v, { on, off, start = null, hold = null, onAt = null, offAt = null }, out = new Int8Array(v.length)) {
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    const x = v[i], w = x >= 0 ? 1 : -1, a = onAt ? onAt(i, w) : on;
    if (w !== s && w * x >= a && (!start || start(i, w))) s = w;
    else if (s && (s * x < (offAt ? offAt(i, s) : off) || (hold && !hold(i, s)))) s = 0;
    out[i] = s;
  }
  return out;
}
