/*
 * The designs of the four channels, drawn on the app's own picture (tools/server.mjs puts the calls into it): under the candles and the white line of the price, always. No price is ever written.
 * What is the same in all of them, so that only the idea differs:
 *  - four channels, always in the same order and hue: AVG blue, RSI pink, HEAT orange, FAIR yellow, each with its name. The state is how much of the hue is lit (Normal dark, Caution half, Extreme full) and a form too.
 *  - a closed candle is solid and never changes; the running one is only hatched or dashed (developing); what developed and did not last to the close is a hollow grey mark with a cross, for three candles.
 *  - a divergence is a white line between its two swings: whole when sure, dashed while it develops, grey with a cross when it was cancelled. It falls for a bearish one and rises for a bullish one, as the measure does.
 *  - the hours stand under them, in the viewer's own time.
 */
export const HUES = Object.freeze({ AVG: '#2487ff', RSI: '#ff9be3', HEAT: '#ff7d14', FAIR: '#f0e84e' });
const BG = '#05070b', INK = '#ffffff', GREY = '#8a96ab', M5 = 300_000, HOUR = 3_600_000, DAY = 86_400_000, LIT = { wall: 0.34, normal: 0.13, caution: 0.5, extreme: 1 }, TAU = 2 * Math.PI;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (h, k, to = BG) => { const a = rgb(h), b = rgb(to); return `rgb(${a.map((x, i) => Math.round(x * k + b[i] * (1 - k))).join(',')})`; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** The lanes with their runs: of one state at one side, candle by candle. */
function read(K) {
  return K.lanes.map((l) => {
    const st = (v) => (v === null ? 0 : Math.sign(v) * (Math.abs(v) >= l.extreme ? 2 : Math.abs(v) >= l.caution ? 1 : 0)), runs = [];
    l.v.forEach((v, i) => { const s = st(v), t = l.t + i * M5, r = runs.at(-1); if (!s) return; if (r && r.s === s && r.t1 === t - M5) { r.t1 = t; if (Math.abs(v) > Math.abs(r.v)) { r.v = v; r.peak = t; } } else runs.push({ s, t0: t, t1: t, peak: t, v }); });
    for (const r of runs) r.over = r.t1 < K.open - M5; // (only then its farthest candle is known for good, and only then it is marked)
    return { ...l, hue: HUES[l.id], runs, now: st(l.live), open: K.open, divs: l.divs.map((q) => ({ ...q, old: K.open - q.j > 20 * M5 })), times: (v) => Math.abs(v) / l.extreme };
  });
}

/** Where the candle that opened at t stands: its left edge and its middle. */
const placeOf = (G) => { const t0 = G.objs[0].t; return { mid: (t) => G.midOf((t - t0) / M5), left: (t) => G.midOf((t - t0) / M5) - G.slot / 2, right: (t) => G.midOf((t - t0) / M5) + G.slot / 2 }; };
const only = (c, G, y0, y1, f) => { c.save(); c.beginPath(); c.rect(G.area.x, y0, G.right - G.area.x, y1 - y0); c.clip(); f(); c.restore(); };
const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
/** The path's inside striped: what is not sure yet. */
function hatch(c, path, box, color, line) { c.save(); path(); c.clip(); c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.035 * line); const h = box.y1 - box.y0, step = 0.1 * line; c.beginPath(); for (let x = box.x0 - h; x < box.x1 + step; x += step) { c.moveTo(x, box.y1); c.lineTo(x + h, box.y0); } c.stroke(); c.restore(); }
function tri(c, x, y, w, h, d) { c.beginPath(); c.moveTo(x, y - (d * h) / 2); c.lineTo(x + w / 2, y + (d * h) / 2); c.lineTo(x - w / 2, y + (d * h) / 2); c.closePath(); }
function cross(c, x, y, s, line, color = GREY) { c.save(); c.lineCap = 'round'; for (const [w, k] of [[0.1, BG], [0.045, color]]) { c.strokeStyle = k; c.lineWidth = w * line; c.beginPath(); c.moveTo(x - s, y - s); c.lineTo(x + s, y + s); c.moveTo(x + s, y - s); c.lineTo(x - s, y + s); c.stroke(); } c.restore(); }
function dot(c, x, y, r, fill, line, hollow = false) { c.beginPath(); c.arc(x, y, r + 0.025 * line, 0, TAU); c.fillStyle = BG; c.fill(); c.beginPath(); c.arc(x, y, r, 0, TAU); if (hollow) { c.strokeStyle = fill; c.lineWidth = 0.035 * line; c.stroke(); } else { c.fillStyle = fill; c.fill(); } }

/** A divergence from (x0, y0) to (x1, y1). flat: the design has no room for a slope, so the newer end is an arrow head: ▼ bearish, ▲ bullish. */
function tie(c, q, x0, y0, x1, y1, line, k = 1, flat = false) {
  const off = q.st === 'cancelled', dev = q.st === 'dev', ink = off ? GREY : q.old ? '#8f97a8' : INK, path = () => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); };
  c.save(); c.lineCap = 'butt'; c.strokeStyle = BG; c.lineWidth = 0.115 * line * k; path(); c.stroke(); c.strokeStyle = ink; c.lineWidth = 0.042 * line * k; if (dev || off) c.setLineDash([0.13 * line, 0.08 * line]); path(); c.stroke(); c.restore();
  dot(c, x0, y0, 0.06 * line * k, ink, line, dev || off); if (off) cross(c, x1, y1, 0.065 * line * k, line); else if (flat) { const t = (g, f) => { tri(c, x1, y1, g * line, 0.85 * g * line, q.d); c[f](); }; c.fillStyle = BG; t(0.27, 'fill'); if (dev) { c.strokeStyle = ink; c.lineWidth = 0.035 * line; t(0.15, 'stroke'); } else { c.fillStyle = ink; t(0.18, 'fill'); } } else dot(c, x1, y1, 0.06 * line * k, ink, line, dev);
}
/** Those with at least half of their length in the window. */
const shown = (l, G, P) => l.divs.filter((q) => P.mid(q.j) - G.area.x >= (P.mid(q.j) - P.mid(q.i)) / 2);

/** The hours under the channels, in the viewer's time. */
function hours(c, G, P, y0, y1, yText, { grid = true } = {}) {
  const first = Math.ceil((G.objs[0].t) / HOUR) * HOUR, last = G.objs.at(-1).t, far = G.slot * 12 < 2.1 * G.line ? 2 : 1, s = 0.25 * G.line;
  for (let t = first; t <= last; t += HOUR) { const x = P.left(t), d = new Date(t); if (x < G.area.x + 1 || x > G.right) continue; if (grid) { c.fillStyle = 'rgba(255,255,255,0.13)'; c.fillRect(Math.round(x), y0, Math.max(1, Math.round(0.016 * G.line)), y1 - y0); }
    if (d.getHours() % far) continue; const str = `${String(d.getHours()).padStart(2, '0')}:00`, w = G.measure(c, str, s); if (x - w / 2 > G.area.x - 0.5 * G.line && x + w / 2 < G.right + 0.1 * G.line) G.text(c, str, x, yText, s, GREY, { align: 'center' }); }
}
const name = (c, G, l, y, k = 0.27) => G.text(c, l.id, G.area.x - 0.09 * G.line, y, k * G.line, l.hue, { align: 'right', maxW: G.area.x - 0.16 * G.line });
/** FAIR begins anew at 00:00 UTC: the channel is cut there. */
function dayCut(c, G, P, l, y0, y1) { if (l.id !== 'FAIR') return; for (let t = Math.ceil(G.objs[0].t / DAY) * DAY; t <= G.objs.at(-1).t; t += DAY) { const x = P.left(t); if (x > G.area.x) { c.fillStyle = BG; c.fillRect(x - 0.05 * G.line, y0 - 1, 0.1 * G.line, y1 - y0 + 2); } } }

/** Four lanes in a strip under the candles: their boxes. lane, gap in lines. */
function strip(lane, gap, { foot = 0.3, top = 0.06 } = {}) {
  const tall = (line) => (4 * lane + 3 * gap + foot + top) * line;
  return { chart: (r, line) => ({ ...r, h: r.h - tall(line) }), boxes: (G) => { const y = G.area.y + G.area.h + (0.2 + top) * G.line; return { lanes: [0, 1, 2, 3].map((i) => { const y0 = y + i * (lane + gap) * G.line; return { y0, y1: y0 + lane * G.line, mid: y0 + (lane / 2) * G.line, h: lane * G.line }; }), end: y + (4 * lane + 3 * gap) * G.line, foot: y + (4 * lane + 3 * gap + 0.56 * foot) * G.line }; } };
}

/** R's column of one candle: on the floor when stretched up, hanging from the ceiling when down. share: how high. */
const column = (B, x0, x1, side, share) => ({ x: x0, y: side > 0 ? B.y1 - share * B.h : B.y0, w: x1 - x0, h: share * B.h });
/** How high: Caution a low step; Extreme more than half the lane, all of it at twice the limit and more. */
const highOf = (times, state) => (state < 2 ? 0.3 : 0.6 + 0.4 * clamp(times - 1, 0, 1));

const D = {
  /** A: ribbons. The whole lane lights up. */
  A: () => { const S = strip(0.34, 0.07); return { chart: S.chart, front(c, G, lanes) { const P = placeOf(G), B = S.boxes(G), u = G.line; lanes.forEach((l, k) => { const b = B.lanes[k]; name(c, G, l, b.mid); only(c, G, b.y0, b.y1, () => {
    c.fillStyle = mix(l.hue, LIT.normal + 0.05); c.fillRect(G.area.x, b.y0, G.right - G.area.x, b.h);
    for (const r of l.runs) { const x = Math.abs(r.s) === 2, x0 = P.left(r.t0), x1 = P.right(r.t1); c.fillStyle = mix(l.hue, x ? LIT.extreme : LIT.caution); c.fillRect(x0, b.y0, x1 - x0, b.h); tri(c, P.mid(r.t0), b.mid, (x ? 0.25 : 0.17) * u, (x ? 0.19 : 0.13) * u, Math.sign(r.s)); c.fillStyle = x ? BG : mix(l.hue, 1); c.fill(); if (x && r.over && r.peak !== r.t0) { c.beginPath(); c.arc(P.mid(r.peak), b.mid, 0.055 * u, 0, TAU); c.fillStyle = BG; c.fill(); } }
    if (l.now) { const x0 = P.left(l.open), x1 = P.right(l.open), full = Math.abs(l.now) === 2; hatch(c, () => { c.beginPath(); c.rect(x0, b.y0, x1 - x0, b.h); }, { x0, x1, y0: b.y0, y1: b.y1 }, mix(l.hue, full ? 1 : 0.6), u); }
    for (const g of l.gone.filter((q) => l.open - q.t <= 3 * M5)) cross(c, P.mid(g.t), b.mid, 0.08 * u, u);
    for (const q of shown(l, G, P)) tie(c, q, P.mid(q.i), b.mid + q.d * 0.26 * b.h, P.mid(q.j), b.mid - q.d * 0.26 * b.h, u, 0.9);
    dayCut(c, G, P, l, b.y0, b.y1); }); }); hours(c, G, P, B.lanes[0].y0, B.end, B.foot, { grid: false }); } }; },

  /** B: waves. The measure itself, up and down from the lane's middle. */
  B: () => { const S = strip(0.62, 0.05), deep = (l, v) => { const q = Math.abs(v), e = l.extreme, k = q < e ? (0.52 * q) / e : 0.52 + 0.48 * Math.min(1, q / e - 1); return Math.sign(v) * k; }; return { chart: S.chart, front(c, G, lanes) { const P = placeOf(G), B = S.boxes(G), u = G.line; hours(c, G, P, B.lanes[0].y0, B.end, B.foot); lanes.forEach((l, k) => { const b = B.lanes[k], half = b.h / 2 - 0.02 * u, y = (v) => b.mid - deep(l, v) * half; name(c, G, l, b.mid); only(c, G, b.y0, b.y1, () => {
    c.fillStyle = mix(l.hue, LIT.wall); c.fillRect(G.area.x, b.mid - 0.01 * u, G.right - G.area.x, 0.02 * u); c.save(); c.setLineDash([0.04 * u, 0.1 * u]); c.strokeStyle = mix(l.hue, 0.42); c.lineWidth = 0.016 * u; for (const s of [1, -1]) { c.beginPath(); c.moveTo(G.area.x, b.mid - s * 0.52 * half); c.lineTo(G.right, b.mid - s * 0.52 * half); c.stroke(); } c.restore();
    const pts = l.v.map((v, i) => (v === null ? null : [P.mid(l.t + i * M5), y(v), v, l.t + i * M5])).filter((p) => p && p[0] > G.area.x - 2 * G.slot), wave = () => { c.beginPath(); c.moveTo(pts[0][0], b.mid); for (const [x, q] of pts) c.lineTo(x, q); c.lineTo(pts.at(-1)[0], b.mid); c.closePath(); };
    if (!pts.length) return; // (not live: nothing is known)
    wave(); c.fillStyle = mix(l.hue, 0.2); c.fill(); for (const r of l.runs) { c.save(); c.beginPath(); c.rect(P.left(r.t0), b.y0, P.right(r.t1) - P.left(r.t0), b.h); c.clip(); wave(); c.fillStyle = mix(l.hue, Math.abs(r.s) === 2 ? 1 : 0.52); c.fill(); c.restore(); } c.strokeStyle = mix(l.hue, 0.8); c.lineWidth = 0.028 * u; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, q], i) => (i ? c.lineTo(x, q) : c.moveTo(x, q))); c.stroke();
    if (l.live !== null) { c.save(); c.setLineDash([0.07 * u, 0.05 * u]); c.beginPath(); c.moveTo(pts.at(-1)[0], pts.at(-1)[1]); c.lineTo(P.mid(l.open), y(l.live)); c.stroke(); c.restore(); dot(c, P.mid(l.open), y(l.live), 0.06 * u, l.hue, u, true); }
    for (const r of l.runs) if (Math.abs(r.s) === 2 && r.over) dot(c, P.mid(r.peak), y(r.v), 0.05 * u, INK, u);
    const far = (q, t) => { const a = pts.filter((p) => Math.abs(p[3] - t) <= M5); return a.length ? a.reduce((m, p) => (q.d * p[2] < q.d * m[2] ? p : m)) : null; }; // (the measure's farthest at the swing, as the rule reads it)
    for (const q of shown(l, G, P)) { const a = far(q, q.i) ?? [P.mid(q.i), b.mid - q.d * -0.4 * half], z = q.j === l.open ? [P.mid(l.open), y(l.live)] : far(q, q.j); if (z) tie(c, q, a[0], a[1], z[0], z[1], u, 0.85); }
    dayCut(c, G, P, l, b.y0, b.y1); }); }); } }; },

  /** C: the corridor. Each channel is two rails, one over the candles and one under them: stretched up lights the upper, down the lower one. */
  C: () => { const rail = 0.19, gap = 0.06, side = 4 * rail + 3 * gap, foot = 0.3, pad = 0.1; return { chart: (r, line) => ({ ...r, y: r.y + (side + pad) * line, h: r.h - (2 * side + pad + foot + 0.06) * line }), front(c, G, lanes) { const P = placeOf(G), u = G.line, top = G.area.y - (side + pad) * u, low = G.area.y + G.area.h + 0.26 * u; lanes.forEach((l, k) => { for (const s of [1, -1]) {
    const y0 = (s > 0 ? top + k * (rail + gap) * u : low + (3 - k) * (rail + gap) * u), h = rail * u, mid = y0 + h / 2, bar = (x0, x1, k2, color) => { c.fillStyle = color; c.fillRect(x0, mid - (k2 * h) / 2, x1 - x0, k2 * h); }; G.text(c, l.id, G.area.x - 0.1 * u, mid, 0.235 * u, l.hue, { align: 'right' });
    only(c, G, y0 - 0.03 * u, y0 + h + 0.03 * u, () => { bar(G.area.x, G.right, 0.2, mix(l.hue, LIT.wall)); for (const r of l.runs) if (Math.sign(r.s) === s) { const x = Math.abs(r.s) === 2; bar(P.left(r.t0), P.right(r.t1), x ? 1 : 0.55, mix(l.hue, x ? 1 : 0.55)); if (x && r.over) { c.beginPath(); c.arc(P.mid(r.peak), mid, clamp(0.03 + 0.04 * (l.times(r.v) - 1), 0.03, 0.075) * u, 0, TAU); c.fillStyle = BG; c.fill(); } }
      if (Math.sign(l.now) === s) { const x0 = P.left(l.open), x1 = P.right(l.open), q = Math.abs(l.now) === 2 ? 1 : 0.55, b = { x0, x1, y0: mid - (q * h) / 2, y1: mid + (q * h) / 2 }; c.fillStyle = BG; c.fillRect(x0, b.y0, x1 - x0, b.y1 - b.y0); hatch(c, () => { c.beginPath(); c.rect(x0, b.y0, x1 - x0, b.y1 - b.y0); }, b, mix(l.hue, 1), u); }
      for (const g of l.gone.filter((q) => q.side === s && l.open - q.t <= 3 * M5)) cross(c, P.mid(g.t), mid, 0.06 * u, u); for (const q of shown(l, G, P)) if (q.d === -s) tie(c, q, P.mid(q.i), mid, P.mid(q.j), mid, u, 0.8, true); dayCut(c, G, P, l, y0, y0 + h); }); } });
    hours(c, G, P, 0, 0, low + (side + 0.55 * foot) * u, { grid: false }); } }; },

  /** D: the backdrop. The chart itself is four channels, one over the other, behind everything. Takes no room. */
  D: () => { const box = (G, k) => { const h = G.area.h / 4; return { y0: G.area.y + k * h, y1: G.area.y + (k + 1) * h, h, mid: G.area.y + (k + 0.5) * h }; }; return { chart: (r, line) => ({ ...r, h: r.h - 0.3 * line }), ground(c, G, lanes) { const P = placeOf(G), u = G.line; lanes.forEach((l, k) => { const b = box(G, k); only(c, G, b.y0, b.y1, () => {
    c.fillStyle = mix(l.hue, 0.07); c.fillRect(G.area.x, b.y0, G.right - G.area.x, b.h); const wash = (x0, x1, s, lit, thick) => { const g = c.createLinearGradient(0, s > 0 ? b.y0 : b.y1, 0, s > 0 ? b.y1 : b.y0); g.addColorStop(0, mix(l.hue, lit)); g.addColorStop(1, mix(l.hue, 0.1)); c.fillStyle = g; c.fillRect(x0, b.y0, x1 - x0, b.h); c.fillStyle = mix(l.hue, Math.min(1, lit + 0.35)); c.fillRect(x0, s > 0 ? b.y0 : b.y1 - thick * u, x1 - x0, thick * u); };
    for (const r of l.runs) { const x = Math.abs(r.s) === 2; wash(P.left(r.t0), P.right(r.t1), Math.sign(r.s), x ? 0.62 : 0.26, x ? 0.12 : 0.045); if (x) { const y = r.s > 0 ? b.y0 + 0.25 * u : b.y1 - 0.25 * u; tri(c, P.mid(r.t0), y, 0.24 * u, 0.18 * u, Math.sign(r.s)); c.fillStyle = INK; c.fill(); if (r.over && r.peak !== r.t0) dot(c, P.mid(r.peak), y, 0.05 * u, INK, u); } }
    if (l.now) { const x0 = P.left(l.open), x1 = P.right(l.open); hatch(c, () => { c.beginPath(); c.rect(x0, b.y0, x1 - x0, b.h); }, { x0, x1, y0: b.y0, y1: b.y1 }, mix(l.hue, Math.abs(l.now) === 2 ? 0.8 : 0.45), u); }
    for (const g of l.gone.filter((q) => l.open - q.t <= 3 * M5)) cross(c, P.mid(g.t), g.side > 0 ? b.y0 + 0.2 * u : b.y1 - 0.2 * u, 0.08 * u, u);
    for (const q of shown(l, G, P)) { const a = q.d < 0 ? b.y0 + 0.22 * b.h : b.y1 - 0.22 * b.h; tie(c, q, P.mid(q.i), a, P.mid(q.j), a - q.d * 0.3 * b.h, u); } dayCut(c, G, P, l, b.y0, b.y1); }); }); }, front(c, G, lanes) { lanes.forEach((l, k) => G.rimmed(c, l.id, G.area.x + 0.06 * G.line, box(G, k).y1 - 0.24 * G.line, 0.3 * G.line, l.hue)); hours(c, G, placeOf(G), 0, 0, G.area.y + G.area.h + 0.36 * G.line, { grid: false }); } }; },

  /** E: beads on a thread. Nothing but a thread while it is normal; each spell a bead over it (up) or under it (down). The newest finished Extreme tells what price did after it. */
  E: () => { const S = strip(0.5, 0.03); return { chart: S.chart, front(c, G, lanes) { const P = placeOf(G), B = S.boxes(G), u = G.line; lanes.forEach((l, k) => { const b = B.lanes[k], off = 0.125 * u; name(c, G, l, b.mid); only(c, G, b.y0, b.y1, () => {
    c.fillStyle = mix(l.hue, 0.5); c.fillRect(G.area.x, b.mid - 0.014 * u, G.right - G.area.x, 0.028 * u); const pill = (x0, x1, y, h) => G.roundRect(c, x0 + 0.02 * u, y - h / 2, Math.max(h, x1 - x0 - 0.04 * u), h, h / 2);
    for (const r of l.runs) { const x = Math.abs(r.s) === 2, y = b.mid - Math.sign(r.s) * off; pill(P.left(r.t0), P.right(r.t1), y, (x ? 0.21 : 0.12) * u); c.fillStyle = x ? l.hue : BG; c.fill(); if (!x) { c.strokeStyle = mix(l.hue, 0.85); c.lineWidth = 0.032 * u; c.stroke(); } else if (r.over) { c.beginPath(); c.arc(P.mid(r.peak), y, clamp(0.03 + 0.045 * (l.times(r.v) - 1), 0.03, 0.08) * u, 0, TAU); c.fillStyle = BG; c.fill(); } }
    if (l.now) { const x = Math.abs(l.now) === 2, y = b.mid - Math.sign(l.now) * off; pill(P.left(l.open), P.right(l.open), y, (x ? 0.21 : 0.12) * u); c.fillStyle = BG; c.fill(); c.save(); c.setLineDash([0.05 * u, 0.04 * u]); c.strokeStyle = l.hue; c.lineWidth = 0.035 * u; c.stroke(); c.restore(); }
    for (const g of l.gone.filter((q) => l.open - q.t <= 3 * M5)) cross(c, P.mid(g.t), b.mid - g.side * off, 0.06 * u, u);
    for (const q of shown(l, G, P)) tie(c, q, P.mid(q.i), b.mid, P.mid(q.j), b.mid, u, 0.8, true);
    const last = l.spells.filter((s) => s.x0 !== null && s.after && s.after.n && P.left(s.x0) > G.area.x).at(-1); if (last) { const y = b.mid + last.side * off, x0 = P.mid(last.x0), x1 = P.mid(last.x0 + last.after.n * M5), str = `${last.after.pct.toFixed(2)}% ${last.after.n * 5}m`, s = 0.215 * u; c.fillStyle = GREY; for (let x = x0; x <= x1; x += 0.07 * u) c.fillRect(x, y - 0.012 * u, 0.03 * u, 0.024 * u); c.fillRect(x1, y - 0.06 * u, 0.025 * u, 0.12 * u); const w = G.measure(c, str, s), x = x1 + 0.08 * u + w < G.right ? x1 + 0.08 * u : x0 - 0.08 * u - w; G.rimmed(c, str, x, y, s, '#c3cbd9'); }
    dayCut(c, G, P, l, b.y0, b.y1); }); }); hours(c, G, P, B.lanes[0].y0, B.end, B.foot, { grid: false }); } }; },

  /** R: columns. A quiet tube while it is normal; Caution is a low dim step, Extreme a bright column: standing on the floor when stretched up, hanging from the ceiling when down. The higher, the farther; a white edge at the farthest. */
  R: ({ touch = null } = {}) => { const S = strip(0.43, 0.085); return { chart: S.chart, boxes: S.boxes, front(c, G, lanes) { const P = placeOf(G), B = S.boxes(G), u = G.line; lanes.forEach((l, k) => { const b = B.lanes[k]; name(c, G, l, b.mid); c.fillStyle = mix(l.hue, LIT.normal); c.fillRect(G.area.x, b.y0, G.right - G.area.x, b.h); });
    const told = touch && lanes.map((l, k) => ({ l, k, s: l.id === touch.id && l.spells.filter((q) => q.x0 !== null)[l.spells.filter((q) => q.x0 !== null).length - 1 - (touch.back ?? 0)] })).find((q) => q.s);
    if (told) detail(c, G, P, told, B); else hours(c, G, P, B.lanes[0].y0, B.end, B.foot); ahead(c, G, P, lanes);
    lanes.forEach((l, k) => { const b = B.lanes[k]; only(c, G, b.y0 - 0.03 * u, b.y1 + 0.03 * u, () => {
      for (const r of l.runs) { const side = Math.sign(r.s), full = Math.abs(r.s) === 2; c.fillStyle = mix(l.hue, full ? LIT.extreme : LIT.caution); for (let t = r.t0; t <= r.t1; t += M5) { const q = column(b, Math.round(P.left(t)), Math.round(P.right(t)), side, highOf(l.times(l.v[(t - l.t) / M5]), Math.abs(r.s))); c.fillRect(q.x, q.y, q.w, q.h); } }
      for (const r of spellPeaks(l)) { const side = Math.sign(r.v), q = column(b, Math.round(P.left(r.t)), Math.round(P.right(r.t)), side, highOf(l.times(r.v), 2)), h = 0.06 * u, y = side > 0 ? q.y : q.y + q.h - h; c.fillStyle = BG; c.fillRect(q.x, side > 0 ? y + h : y - 0.025 * u, q.w, 0.025 * u); c.fillStyle = INK; c.fillRect(q.x, y, q.w, h); }
      if (l.now) { const side = Math.sign(l.now), e = 0.02 * u, q = column(b, P.left(l.open) + e, P.right(l.open) - e, side, highOf(l.times(l.live), Math.abs(l.now))), path = () => { c.beginPath(); c.rect(q.x, q.y + (side > 0 ? 0 : e / 2), q.w, q.h - e / 2); }; path(); c.fillStyle = BG; c.fill(); hatch(c, path, { x0: q.x, x1: q.x + q.w, y0: q.y, y1: q.y + q.h }, mix(l.hue, 0.8), u); path(); c.strokeStyle = l.hue; c.lineWidth = 0.03 * u; c.stroke(); }
      for (const g of l.gone.filter((q) => l.open - q.t <= 3 * M5)) { const e = 0.03 * u, q = column(b, P.left(g.t) + e, P.right(g.t) - e, g.side, 0.6); c.save(); c.setLineDash([0.05 * u, 0.04 * u]); c.strokeStyle = GREY; c.lineWidth = 0.022 * u; c.strokeRect(q.x, q.y + (g.side > 0 ? 0 : e), q.w, q.h - e); c.restore(); cross(c, q.x + q.w / 2, q.y + q.h / 2, 0.05 * u, u); }
      for (const q of shown(l, G, P)) { const a = q.d < 0 ? b.y0 + 0.14 * b.h : b.y1 - 0.14 * b.h; tie(c, q, P.mid(q.i), a, P.mid(q.j), a - q.d * 0.38 * b.h, u); }
      dayCut(c, G, P, l, b.y0, b.y1); }); });
    if (told) { const b = B.lanes[told.k], x0 = Math.max(G.area.x, P.left(told.s.t0)), x1 = P.right(told.s.t1); c.strokeStyle = BG; c.lineWidth = 0.1 * u; G.roundRect(c, x0 - 0.03 * u, b.y0 - 0.03 * u, x1 - x0 + 0.06 * u, b.h + 0.06 * u, 0.06 * u); c.stroke(); c.strokeStyle = INK; c.lineWidth = 0.04 * u; c.stroke(); } } }; },
};
/** A finger on a channel of the page: its touched spell in one line, where the hours stood: from when to when, how long, how far (times its own limit), and what price did after it, which is past. Nothing covers the chart. */
function detail(c, G, P, { l, s }, B) {
  const u = G.line, z = 0.27 * u, at = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, y = B.foot, air = 0.2 * u; let x = G.area.x;
  const say = (str, color, k = 1) => { x += G.text(c, str, x, y, z * k, color); }; say(`${l.id} `, l.hue); x += 0.02 * u; tri(c, x + 0.1 * u, y, 0.2 * u, 0.16 * u, s.side); c.fillStyle = l.hue; c.fill(); x += 0.2 * u + air;
  say(s.ended ? `${at(s.t0)}–${at(s.t1 + M5)}` : `${at(s.t0)}–NOW`, INK); x += air; say(`${(s.t1 - s.t0) / 60000 + 5}m`, INK); x += air; say(s.ended ? 'PEAK ' : 'SO FAR ', GREY, 0.86); say(`${l.times(s.v).toFixed(1)}×`, INK); x += air;
  if (s.after) { say('THEN ', GREY, 0.86); say(s.after.n ? `${s.after.pct.toFixed(2)}% BACK IN ${s.after.n * 5}m` : 'NOT BACK', INK); }
}
/** The farthest candle of each spell with an Extreme, once it is over: until then a farther one may come. */
const spellPeaks = (l) => l.spells.filter((s) => s.x0 !== null && s.ended).map((s) => ({ t: s.peak, v: s.v }));
/** On the candles, only the newest divergence and only while it is alive (developing, or sure and not older than 20 candles, the app's own time for one): a thin line between price's two swings, the other half of what the channel tells. */
function ahead(c, G, P, lanes) {
  const u = G.line, at = new Map(G.objs.map((b) => [b.t, b])), all = lanes.flatMap((l) => l.divs).filter((q) => q.st !== 'cancelled' && lanes[0].open - q.j <= 20 * M5 && at.has(q.i) && at.has(q.j) && P.mid(q.i) > G.area.x).sort((a, b) => b.j - a.j || b.i - a.i), q = all[0]; if (!q) return;
  const y = (b) => clamp(q.d < 0 ? G.py(b.h) - 0.14 * u : G.py(b.l) + 0.14 * u, G.area.y + 0.08 * u, G.area.y + G.area.h - 0.08 * u); tie(c, q, P.mid(q.i), y(at.get(q.i)), P.mid(q.j), y(at.get(q.j)), u, 0.8);
}

/** A design by its letter at a moment (lanes: data/lanes.json's) → what tools/server.mjs's calls ask for. Not live: nothing is known, the channels are empty. */
export function design(id, K, { live = true, ...opt } = {}) {
  const d = D[id](opt), lanes = live ? read(K) : read({ ...K, lanes: K.lanes.map((l) => ({ ...l, v: [], live: null, spells: [], divs: [], gone: [] })) }); return { chart: d.chart, ground: d.ground && ((c, G) => d.ground(c, G, lanes)), boxes: d.boxes, front: d.front && ((c, G) => d.front(c, G, lanes)) };
}
export const IDS = Object.freeze(['A', 'B', 'C', 'D', 'E', 'R']);
