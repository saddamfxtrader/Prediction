/*
 * The mockups' lines of the M5 chart's ADX depths, in the place of src/ui/adxDraw.js (the same functions, so the app's own
 * pipDraw.js draws everything else as ever). BULLISH under the candles, BEARISH over them. Which design: ?d=A … E.
 * The language is the same in every design: small dots = forming, a filled dot = started, thicker = stronger, amber and
 * thinner = running out, a hollow ring = ended, thin grey on the side it was last = sideways, dashes = the running candle,
 * a double chevron = FAST CHANGE.
 */
const id = new URL(import.meta.url).searchParams.get('d') ?? 'A';
export const DEPTHS = ['micro', 'middle', 'main'];
const NAMES = { micro: 'Micro', middle: 'Middle', main: 'Main' };
/** off: how far from the candles (or from its path), width: thinnest … thickest, both in lines. path: how the way of a line is made. */
const base = { off: { micro: 0.2, middle: 0.44, main: 0.72 }, width: { micro: [0.045, 0.1], middle: [0.06, 0.15], main: [0.08, 0.22] }, dot: { micro: 0.06, middle: 0.085, main: 0.115 }, strength: false, none: 0.024 };
export const DESIGN = { ...base, ...{
  A: { path: 'own' },
  B: { path: 'fixed', off: { micro: 0.14, middle: 0.36, main: 0.62 } },
  C: { path: 'stack', width: { micro: [0.05, 0.1], middle: [0.08, 0.17], main: [0.11, 0.26] } },
  D: { path: 'own', zone: true, off: { micro: 0.2, middle: 0.42, main: 0.6 } },
  E: { path: 'near', off: { micro: 0.2, middle: 0.45, main: 0.76 }, width: { micro: [0.05, 0.1], middle: [0.065, 0.15], main: [0.09, 0.22] }, strength: true },
}[id] };
const S = DESIGN, L = { size: 0.3, row: 0.36, gap: 0.22, near: 0.06 };
/** How many candles a path looks back for its low (high) and how fast it follows it back. */
const PATH = { own: { micro: [2, 0.36], middle: [7, 0.2], main: [18, 0.1] }, near: { micro: [2, 0.36], middle: [5, 0.24], main: [10, 0.15] } };
const WARM = 60, STEEP = 1.9, EDGE = 0.06;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const rgbOf = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), css = (a) => `rgb(${a.map(Math.round).join()})`;

export function adxOf(tf, sides, depths) {
  if (tf?.id !== 'M5' || !depths?.rows?.length) return null;
  const byTime = new Map(depths.rows.map((r) => [r.t, r])); for (const r of depths.ahead ?? []) byTime.set(r.t, { ...r, ahead: true });
  return { byTime, last: depths.rows.at(-1) };
}
/** A depth's word in the row of names. */
export function adxWord(d, q) {
  const run = q.phase === 'weakening' || q.phase === 'ending', to = q.side || q.to;
  return { name: NAMES[d], side: q.side, to, amber: run, mark: q.side ? (q.phase === 'ending' ? (to > 0 ? '△' : '▽') : to > 0 ? '▲' : '▼') : q.to ? (to > 0 ? '△' : '▽') : '–', num: S.strength && q.side ? String(q.strength) : '' };
}

export function adxPlan(c, adx, G) {
  const { all, i0, midOf, slot, area, right, line } = G, points = [];
  let first = all.length, end = i0;
  for (let i = i0; i < all.length; i++) { const x = midOf(i - i0); if (x > area.x - 1.5 * slot && x < right + 1.5 * slot) { first = Math.min(first, i); end = i + 1; } }
  const from = Math.max(0, first - WARM), P = PATH[S.path] ?? PATH.own, rail = {};
  for (let i = from; i < end; i++) {
    const b = all[i], p = { x: midOf(i - i0), b, i, row: adx.byTime.get(b.t) ?? null, rail: {} };
    for (const d of DEPTHS) {
      const [n, soft] = S.path === 'own' || S.path === 'near' ? P[d] : P.micro;
      let lo = b.l, hi = b.h; for (let j = Math.max(0, i - n + 1); j < i; j++) { lo = Math.min(lo, all[j].l); hi = Math.max(hi, all[j].h); }
      const r = rail[d]; rail[d] = r ? { lo: Math.min(lo, r.lo + soft * (lo - r.lo)), hi: Math.max(hi, r.hi + soft * (hi - r.hi)) } : { lo, hi };
      p.rail[d] = rail[d];
    }
    if (i >= first) points.push(p);
  }
  if (!points.some((p) => p.row)) return null;
  const size = L.size * line, w = (s) => (s ? G.measure(c, s, size) : 0), names = DEPTHS.map((d) => adxWord(d, adx.last[d]));
  const widths = names.map((n) => w(n.name) + L.near * line + w(n.mark) + (n.num ? 0.02 * line + w(n.num) : 0)), tag = w('ADX');
  const k = Math.min(1, (right - area.x) / (tag + widths.reduce((s, x) => s + x + L.gap * line, 0)));
  const widest = k * (tag + DEPTHS.reduce((s, d) => s + w(`${NAMES[d]}▲`) + (S.strength ? w('99') : 0) + (L.near + L.gap) * line, 0));
  const plan = { adx, points, G, unit: line * clamp(Math.sqrt(slot / G.slot0), 0.4, 1), legend: { names, widths, tag, k, size: size * k, widest } };
  // which sides of the candles are used at all in the window (a fixed lane keeps its room on both)
  plan.tracks = tracksOf(plan);
  return plan;
}

/** Per depth and side (1 under, −1 over the candles) what is drawn at every candle: null or { kind, w, tone, … }. */
function tracksOf({ points, adx }) {
  const out = {};
  for (const d of DEPTHS) {
    const T = (out[d] = { 1: [], [-1]: [] }), [thin, thick] = S.width[d];
    points.forEach((p, i) => {
      const q = p.row?.[d]; T[1][i] = T[-1][i] = null; if (!q) return;
      const ahead = Boolean(p.row.ahead), lane = q.side || q.last || 1;
      if (q.side) {
        const f = clamp((q.side * q.v) / 2, 0, 1), run = q.phase === 'ending' ? 1 : q.phase === 'weakening' ? 0.55 : 0;
        T[lane][i] = { kind: ahead ? 'dash' : 'line', w: (thin + (thick - thin) * Math.sqrt(f)) * (run === 1 ? 0.75 : 1), side: q.side, run, dot: q.phase === 'start' ? 'full' : null, fast: q.fast === -q.side ? q.fast : 0, soon: ahead && q.phase === 'start' };
        if (q.was === -q.side && q.age === 0) T[-lane][i] = { kind: ahead ? 'dash' : 'line', w: thin * 0.8, side: -lane, run: 1, dot: 'ring', fast: q.fast };
        return;
      }
      T[lane][i] = { kind: 'none', w: S.none, side: 0, run: 0, dot: q.phase === 'end' ? 'ring' : null, was: lane, fast: q.phase === 'end' && q.fast ? q.fast : 0, dash: ahead };
      if (q.to) T[q.to][i] = { kind: 'dots', w: thin + 0.5 * (thick - thin) * clamp((Math.abs(q.v) - 0.3) / 0.3, 0, 1), side: q.to, run: 0, k: clamp((Math.abs(q.v) - 0.2) / 0.4, 0.3, 1), dot: q.phase === 'end' ? 'ring' : null, was: lane };
    });
  }
  return out;
}
/** The outermost used offset at a candle on a side (lines). */
const reach = (plan, i, lane) => Math.max(0, ...DEPTHS.filter((d) => plan.tracks[d][lane][i] || (S.path === 'fixed')).map((d) => S.off[d] + S.width[d][1] / 2));

export function adxScale(plan, fit) {
  const { points, legend, unit, G } = plan, { area, right, strip, line, slot } = G, over = [], under = [];
  points.forEach((p, i) => {
    if (p.x <= area.x - slot / 2 || p.x >= right + slot / 2) return;
    const row = p.x < area.x + legend.widest + slot / 2 ? L.row * line : 0, up = reach(plan, i, -1), dn = reach(plan, i, 1);
    if (up) over.push({ p: p.b.h, px: (up + EDGE) * unit * 1.1 + row }); else if (row) over.push({ p: p.b.h, px: row + (G.tops?.has(p.b.t) ? 0.32 : 0.04) * line });
    under.push({ p: p.b.l, px: (dn ? (dn + EDGE) * unit * 1.1 : 0.1 * line) + strip });
  });
  for (const l of G.lines ?? []) if (l.x0 < area.x + legend.widest) over.push({ p: l.price, px: (L.row + 0.06) * line });
  let top = fit.hi, bottom = fit.lo;
  for (let k = 0; k < 24; k++) {
    for (const n of under) { const r = n.px / area.h; if (r < 0.6) bottom = Math.min(bottom, top - (top - n.p) / (1 - r)); }
    for (const n of over) { const r = n.px / area.h; if (r < 0.6) top = Math.max(top, bottom + (n.p - bottom) / (1 - r)); }
  }
  return { hi: top, lo: bottom };
}

export function adxPlace(plan, py, colors) {
  const { points, unit, legend, tracks, G } = plan, { area, slot, line, strip } = G, C = { 1: rgbOf(colors.bull), [-1]: rgbOf(colors.bear), 0: rgbOf(colors.na), warn: rgbOf(colors.warn), bg: rgbOf(colors.bg) };
  const floor = area.y + area.h - strip - EDGE * unit, roof = (x) => area.y + (x < area.x + legend.widest + slot / 2 ? L.row * line : 0) + EDGE * unit, out = [];
  const near = points.map((p) => ({ 1: py(p.rail.micro.lo), [-1]: py(p.rail.micro.hi) }));
  const steep = (i, lane) => { const y = near.map((n) => n[lane]), m = Math.min(Math.abs(y[i] - (y[i - 1] ?? y[i])), Math.abs((y[i + 1] ?? y[i]) - y[i])) / slot; return Math.min(STEEP, Math.sqrt(1 + m * m)); };
  const far = S.off.main + S.width.main[1] / 2, stack = { 1: [], [-1]: [] };
  for (const d of DEPTHS) for (const lane of [1, -1]) {
    let q = null; // the stack's soft offset
    const pts = points.map((p, i) => {
      const t = tracks[d][lane][i], last = lane > 0 ? 'lo' : 'hi', off = S.off[d], k = S.path === 'fixed' ? 1 : steep(i, lane);
      let y;
      if (S.path === 'fixed') y = lane > 0 ? floor - (far - off) * unit : area.y + L.row * line + EDGE * unit + (far - off) * unit;
      else if (S.path === 'stack') { // each on the one before it, no gap; an empty place closes softly
        const under = stack[lane][i] ?? 0.13, w = t ? t.w : 0, to = under + w / 2; q = q == null ? to : Math.max(to - 0.02, q + 0.6 * (to - q)); stack[lane][i] = t ? q + w / 2 + 0.018 : under;
        const room = lane > 0 ? floor - near[i][1] : near[i][-1] - roof(p.x); // the whole stack fits, even in a steep move
        y = near[i][lane] + lane * q * unit * clamp(room / (0.78 * unit), 0.6, k);
      } else {
        y = py(p.rail[d][last]) + lane * off * k * unit;
        const edge = (reach(plan, i, lane) - off) * unit; y = lane > 0 ? Math.min(y, floor - edge) : Math.max(y, roof(p.x) + edge);
      }
      return { x: p.x, y, t: t && { ...t, rgb: ink(t, C) }, i, lane };
    });
    pts.forEach((p, i) => { p.cut = i > 0 && p.t?.dot === 'ring' && lane * (p.y - pts[i - 1].y) > 1.2 * slot; });
    out.push({ d, lane, pts });
  }
  out.C = C; adxPlace.seen = { at: out, plan, py }; return out;
}
function ink(t, C) {
  if (t.kind === 'none') return mix(C.bg, C[0], 0.5);
  if (t.kind === 'dots') return mix(C.bg, C[t.side], 0.35 + 0.6 * t.k);
  return mix(C[t.side], C.warn, t.run);
}
const ease = (s, out) => { const q = clamp(out ? s / 0.6 : (s - 0.4) / 0.6, 0, 1); return q * q * (3 - 2 * q); };
/** The line between two candles, s = 0 … 1: no overshoot; a tall step is done beside the candle, not over its corner. */
export function between(pts, k, s) {
  const b = pts[k], d = pts[k + 1], a = k && !b.cut ? pts[k - 1] : b, e = pts[k + 2] && !pts[k + 2].cut ? pts[k + 2] : d, w = d.x - b.x, dy = d.y - b.y;
  const y = 0.5 * (2 * b.y + (d.y - a.y) * s + (2 * a.y - 5 * b.y + 4 * d.y - e.y) * s * s + (3 * b.y - a.y - 3 * d.y + e.y) * s * s * s), tall = clamp(Math.abs(dy) / w - 0.8, 0, 1);
  return { x: b.x + w * s, y: (1 - tall) * clamp(y, Math.min(b.y, d.y), Math.max(b.y, d.y)) + tall * (b.y + dy * ease(s, b.lane * dy > 0)) };
}

export function adxLines(c, at, plan) {
  const { unit, G: { slot, line } } = plan, steps = clamp(Math.round(slot / (0.05 * line)), 1, 8);
  c.save(); c.lineJoin = 'round';
  for (const { d, lane, pts } of at) {
    if (S.zone && d === 'main') { zone(c, at, pts, lane, plan, steps); continue; }
    if (S.zone && d === 'micro') { ticks(c, pts, plan); continue; }
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k], b = pts[k + 1];
      if (a.t?.kind === 'dots') for (const s of [0, 0.5]) { const p = s ? { x: a.x - slot / 2, y: k ? between(pts, k - 1, 0.5).y : a.y } : a; c.beginPath(); c.arc(p.x, p.y, Math.max(0.03, a.t.w * 0.55) * unit, 0, 7); c.fillStyle = css(a.t.rgb); c.fill(); }
      if (!b?.t || !a.t || b.t.kind === 'dots' || b.cut) continue;
      const w0 = (a.t.kind === b.t.kind ? a.t.w : b.t.w) * unit, w1 = b.t.w * unit, r0 = a.t.kind === b.t.kind && a.t.side === b.t.side ? a.t.rgb : b.t.rgb;
      if (b.t.kind === 'dash' || b.t.dash) { c.setLineDash([0.075 * unit, 0.06 * unit]); c.lineCap = 'butt'; c.strokeStyle = css(b.t.rgb); c.lineWidth = Math.max(b.t.dash ? S.none * unit : 0.05 * unit, w1); c.beginPath(); for (let s = 0; s <= steps; s++) { const p = between(pts, k, s / steps); if (s) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); } c.stroke(); c.setLineDash([]); continue; }
      c.lineCap = 'round';
      for (let s = 0; s < steps; s++) { const p = between(pts, k, s / steps), q = between(pts, k, (s + 1) / steps), f = (s + 0.5) / steps; c.strokeStyle = css(mix(r0, b.t.rgb, f)); c.lineWidth = w0 + (w1 - w0) * f; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); }
    }
  }
  c.restore();
}
/** Design D, Main: a soft field from its path outwards, the deeper the stronger, with a firm edge; never over the names or the floating line. */
function zone(c, at, pts, lane, { unit, G: { area, line, strip } }, steps) {
  const lo = area.y + L.row * line, hi = area.y + area.h - strip;
  for (let k = 0; k + 1 < pts.length; k++) {
    const b = pts[k + 1].t, a = pts[k].t;
    if (a?.kind === 'dots') { c.beginPath(); c.arc(pts[k].x, pts[k].y, 0.07 * unit, 0, 7); c.fillStyle = css(a.rgb); c.fill(); }
    if (!a || !b || b.kind === 'dots' || pts[k + 1].cut) continue;
    const path = Array.from({ length: steps + 1 }, (_, s) => between(pts, k, s / steps)), h = b.kind === 'none' ? 0 : (0.16 + 1.5 * b.w) * unit, y1 = pts[k + 1].y;
    if (h) {
      const g = c.createLinearGradient(0, y1, 0, y1 + lane * h), k0 = b.kind === 'dash' ? 0.22 : 0.5; g.addColorStop(0, css(mix(at.C.bg, b.rgb, k0))); g.addColorStop(1, css(mix(at.C.bg, b.rgb, 0.03)));
      c.fillStyle = g; c.beginPath(); path.forEach((p, s) => (s ? c.lineTo(p.x + 0.7, p.y) : c.moveTo(p.x, p.y))); for (const p of [...path].reverse()) c.lineTo(p.x + 0.7, clamp(p.y + lane * h, lo, hi)); c.closePath(); c.fill();
    }
    c.beginPath(); path.forEach((p, s) => (s ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    if (b.kind === 'dash') c.setLineDash([0.075 * unit, 0.06 * unit]);
    c.strokeStyle = css(b.rgb); c.lineWidth = (h ? 0.06 : S.none) * unit; c.lineCap = 'butt'; c.stroke(); c.setLineDash([]);
  }
}
/** Design D, Micro: one short stroke at every candle with a side, longer when stronger. */
function ticks(c, pts, { unit, G: { slot } }) {
  for (const { x, y, t } of pts) { if (!t || t.kind === 'none' || t.dot === 'ring') continue; const w = Math.min(0.34 * slot, 0.13 * unit), h = (0.09 + 0.9 * t.w) * unit; c.fillStyle = css(t.rgb); if (t.kind === 'dash') { c.strokeStyle = css(t.rgb); c.lineWidth = 2; c.strokeRect(x - w, y - h / 2, 2 * w, h); } else c.fillRect(x - w, y - h / 2, 2 * w, h); }
}

/** Where a side started (filled), ended (hollow) and the FAST CHANGE marks. */
export function adxDots(c, at, plan, bg) {
  const { unit, G: { slot } } = plan, C = at.C;
  c.save();
  for (const { d, pts } of at) {
    if (S.zone && d === 'micro') continue;
    const r = Math.min(S.dot[d] * unit, 0.6 * slot); if (r < 0.03 * unit) continue;
    for (const { x, y, t } of pts) {
      if (!t) continue;
      if (t.dot) {
        const hollow = t.dot === 'ring' || t.soon, rgb = t.dot === 'ring' ? mix(C[t.was ?? t.side], C[0], 0.25) : C[t.side];
        c.beginPath(); c.arc(x, y, r + 0.035 * unit, 0, 7); c.fillStyle = bg; c.fill();
        c.beginPath(); c.arc(x, y, hollow ? r - 0.015 * unit : r, 0, 7);
        if (hollow) { c.strokeStyle = css(rgb); c.lineWidth = Math.max(1.5, 0.045 * unit); c.stroke(); } else { c.fillStyle = css(rgb); c.fill(); }
      }
      if (t.fast) { // two chevrons the way price went, on a dark disc
        const R = Math.min((d === 'main' ? 0.17 : 0.13) * unit, 0.8 * slot), u = t.fast;
        c.beginPath(); c.arc(x, y, R * 1.25, 0, 7); c.fillStyle = bg; c.fill(); c.strokeStyle = css(C[t.fast]); c.lineWidth = Math.max(1.5, 0.03 * unit); c.stroke();
        c.lineWidth = Math.max(2, 0.05 * unit); c.lineCap = 'round'; c.lineJoin = 'round';
        for (const o of [-0.38, 0.32]) { c.beginPath(); c.moveTo(x - 0.55 * R, y + u * (o + 0.32) * R); c.lineTo(x, y + u * (o - 0.22) * R); c.lineTo(x + 0.55 * R, y + u * (o + 0.32) * R); c.stroke(); }
      }
    }
  }
  c.restore();
}

export function adxNames(c, plan, colors, text) {
  const { legend: { names, widths, tag, k, size }, G: { area, line } } = plan, y = area.y + 0.17 * line, tone = (s) => (s > 0 ? colors.bull : s < 0 ? colors.bear : colors.na);
  text(c, 'ADX', area.x, y, size, colors.label);
  let x = area.x + k * (tag + L.gap * line);
  names.forEach((n, i) => {
    let a = x + text(c, n.name, x, y, size, tone(n.side)) + k * L.near * line;
    a += text(c, n.mark, a, y, size, n.amber ? colors.warn : tone(n.to));
    if (n.num) text(c, n.num, a + 0.02 * line * k, y, size, colors.text);
    x += k * (widths[i] + L.gap * line);
  });
  return [{ x0: area.x, x1: x, y0: y - size / 2, y1: y + size / 2 }];
}
export const adxBoxes = (at, slot) => at.flatMap(({ pts }) => pts.filter((p) => p.t).map((p) => ({ x0: p.x - slot / 2, x1: p.x + slot / 2, y0: p.y - 6, y1: p.y + 6 })));
