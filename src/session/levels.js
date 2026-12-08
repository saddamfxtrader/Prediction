/**
 * Price levels around a candle, from data the app already downloads (no new endpoint):
 *  - swings     fractal swing highs / lows of this timeframe's recent candles (2 candles on
 *               each side), and two swing highs (lows) within `touchTol` of each other as one
 *               "Equal Highs" ("Equal Lows") level, where stops tend to sit;
 *  - day        the previous UTC day's high / low (PDH / PDL), today's high / low so far, the
 *               latest Asia / London / New York session high and low (UTC hours below), the
 *               previous day's volume POC / value area, and today's VWAP;
 *  - larger timeframes  their running opens (H8 / H4 / H1 for the smaller ones), and on the
 *               dashboard also their VWAP and value area.
 * Static levels (known at the open) go into the candle (PressureAnalyzer: sweep or held;
 * OrderFlowAnalyzer: absorption at a level). The dashboard's Levels list shows them all,
 * with the candle's own levels, sorted by price. None of them adds weight to the meter.
 */
const finite = (x) => x != null && Number.isFinite(x);
const DAY = 86_400_000, HOUR = 3_600_000;

/** Trading sessions in UTC hours (approximate; summer time moves London and New York by an hour). */
export const SESSIONS = Object.freeze([
  { id: 'Asia', from: 0, to: 8 },
  { id: 'London', from: 7, to: 16 },
  { id: 'New York', from: 13, to: 22 },
]);

/** Swing and equal highs/lows of finished candles ({ t, h, l }) before openTime. */
export function swingLevels(candles, openTime, { touchTol = 0, keep = 3, label = '' } = {}) {
  const c = (candles ?? []).filter((b) => b.t < openTime && finite(b.h) && finite(b.l));
  const highs = [], lows = [];
  for (let i = 2; i < c.length - 2; i++) {
    const b = c[i];
    if (b.h > c[i - 1].h && b.h > c[i - 2].h && b.h >= c[i + 1].h && b.h >= c[i + 2].h) highs.push(b.h);
    if (b.l < c[i - 1].l && b.l < c[i - 2].l && b.l <= c[i + 1].l && b.l <= c[i + 2].l) lows.push(b.l);
  }
  const out = [];
  const pick = (list, name, kind) => {
    const recent = list.slice(-keep * 2);
    const used = new Set();
    for (let i = recent.length - 1; i >= 0; i--) {
      if (used.has(i)) continue;
      const twins = recent.map((p, j) => [p, j]).filter(([p, j]) => j !== i && !used.has(j) && Math.abs(p - recent[i]) <= touchTol);
      if (twins.length) {
        for (const [, j] of twins) used.add(j);
        out.push({ price: recent[i], label: `Equal ${name}s ×${twins.length + 1}${label}`, kind });
      } else if (recent.length - i <= keep) out.push({ price: recent[i], label: `Swing ${name}${label}`, kind });
      used.add(i);
    }
  };
  pick(highs, 'High', 'swing');
  pick(lows, 'Low', 'swing');
  return out;
}

/** Volume profile of bars ({ h, l, c, v }) by typical price: { poc, vah, val } (70% value area). */
export function valueAreaOf(bars, bin) {
  const profile = new Map();
  let total = 0;
  for (const b of bars) {
    if (!(b.v > 0)) continue;
    const level = Math.floor((b.h + b.l + b.c) / 3 / bin) * bin;
    profile.set(level, (profile.get(level) ?? 0) + b.v);
    total += b.v;
  }
  if (!total) return null;
  const levels = [...profile.keys()].sort((a, b) => a - b);
  let poc = levels[0], best = -1;
  for (const p of levels) if (profile.get(p) > best) { best = profile.get(p); poc = p; }
  let lo = levels.indexOf(poc), hi = lo, acc = best;
  while (acc < 0.7 * total && (lo > 0 || hi < levels.length - 1)) {
    const down = lo > 0 ? profile.get(levels[lo - 1]) : -1;
    const up = hi < levels.length - 1 ? profile.get(levels[hi + 1]) : -1;
    if (up >= down) { hi++; acc += up; } else { lo--; acc += down; }
  }
  return { poc: poc + bin / 2, vah: levels[hi] + bin, val: levels[lo] };
}

/** VWAP of bars ({ h, l, c, v }) by typical price, null without volume. */
export function vwapOf(bars) {
  let v = 0, pv = 0;
  for (const b of bars) if (b.v > 0) { v += b.v; pv += ((b.h + b.l + b.c) / 3) * b.v; }
  return v ? pv / v : null;
}

/**
 * Day and session levels for a candle opening at openTime.
 * hours: 1h klines ({ t, h, l }) of the last 2–3 days; fives: 5m klines ({ t, h, l, c, v }).
 * Only bars that ended by openTime are used (nothing from inside the candle).
 */
export function dayLevels(hours, fives, openTime, { bin = 25 } = {}) {
  const out = [];
  const day = Math.floor(openTime / DAY) * DAY;
  const done = (hours ?? []).filter((b) => b.t + HOUR <= openTime);
  const span = (list, name, kind) => {
    if (!list.length) return;
    out.push({ price: Math.max(...list.map((b) => b.h)), label: `${name} High`, kind });
    out.push({ price: Math.min(...list.map((b) => b.l)), label: `${name} Low`, kind });
  };
  const yesterday = done.filter((b) => b.t >= day - DAY && b.t < day);
  if (yesterday.length === 24) span(yesterday, 'Yesterday', 'day');
  span(done.filter((b) => b.t >= day), 'Today', 'day');
  // the latest finished (or running, if it began before the open) session of each kind
  for (const s of SESSIONS) {
    for (const start of [day + s.from * HOUR, day - DAY + s.from * HOUR]) {
      const bars = done.filter((b) => b.t >= start && b.t < start - s.from * HOUR + s.to * HOUR);
      if (bars.length && start < openTime) { span(bars, s.id, 'session'); break; }
    }
  }
  const prior = (fives ?? []).filter((b) => b.t >= day - DAY && b.t < day);
  if (prior.length >= 200) {
    const va = valueAreaOf(prior, bin);
    if (va) {
      out.push({ price: va.poc, label: 'Yesterday POC', kind: 'day' });
      out.push({ price: va.vah, label: 'Yesterday VAH', kind: 'day' });
      out.push({ price: va.val, label: 'Yesterday VAL', kind: 'day' });
    }
  }
  return out;
}

/**
 * Levels a candle watches: within `reach` of the open, not at the open itself or at the
 * previous candle's high/low (those are watched already), merged within `tol`, each with its
 * role: above the open = resistance (dir +1), below = support (dir -1).
 */
export function candleLevels(list, open, { tol, reach, skip = [] }) {
  const near = (a, b) => Math.abs(a - b) <= tol;
  const sorted = (list ?? []).filter((l) => finite(l?.price) && Math.abs(l.price - open) <= reach
    && !near(l.price, open) && !skip.some((p) => finite(p) && near(l.price, p)))
    .sort((a, b) => a.price - b.price);
  const out = [];
  for (const l of sorted) {
    const last = out[out.length - 1];
    if (last && near(last.price, l.price)) { if (!last.label.includes(l.label)) last.label += ` · ${l.label}`; continue; }
    out.push({ ...l, dir: l.price > open ? 1 : -1 });
  }
  return out;
}

/**
 * Same-hour volume baseline: the median volume per minute of calibration bars ({ t, v }) from
 * the last `days` days whose time of day falls inside the candle's hours, so the New York open
 * is not compared with the quiet Asian hour before it. null without enough bars.
 */
export function sameHourVolume(bars, openTime, { sec, blockMs }, days = 14) {
  if (!bars?.length) return null;
  const from = openTime - days * DAY;
  const start = openTime % DAY, len = sec * 1000;
  const per = [];
  for (const b of bars) {
    if (b.t < from || b.t >= openTime || !finite(b.v)) continue;
    const tod = ((b.t % DAY) - start + DAY) % DAY;
    if (tod < len) per.push(b.v / (blockMs / 60_000));
  }
  if (per.length < 20) return null;
  per.sort((a, b) => a - b);
  const m = per.length >> 1;
  return per.length % 2 ? per[m] : (per[m - 1] + per[m]) / 2;
}

/** 1-second bars ({ t, o, h, l, c, v, bv, n }) -> bars of `step` ms from `from` on (local klines). */
export function aggregateBars(seconds, step, from = -Infinity) {
  const out = [];
  let cur = null;
  for (const s of seconds) {
    const t = Math.floor(s.t / step) * step;
    if (t < from) continue;
    if (!cur || cur.t !== t) {
      cur = { t, o: s.o, h: s.h, l: s.l, c: s.c, v: 0, bv: 0, n: 0 };
      out.push(cur);
    }
    cur.h = Math.max(cur.h, s.h);
    cur.l = Math.min(cur.l, s.l);
    cur.c = s.c;
    cur.v += s.v ?? 0;
    cur.bv += s.bv ?? 0;
    cur.n += s.n ?? 0;
  }
  return out;
}

/**
 * The dashboard's Levels list: every level, sorted by price (highest first), levels closer
 * than `tol` merged into one row, each with its distance from `price` in dollars
 * (+ above, − below). The row nearest to the price is marked `nearest`.
 */
export function levelLadder(list, price, tol = 0) {
  const sorted = (list ?? []).filter((l) => finite(l?.price)).sort((a, b) => b.price - a.price);
  const out = [];
  for (const l of sorted) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.price - l.price) <= tol) {
      if (!last.label.split(' · ').includes(l.label)) last.label += ` · ${l.label}`;
      continue;
    }
    out.push({ price: l.price, label: l.label, kind: l.kind ?? 'candle' });
  }
  let best = null;
  for (const r of out) {
    r.dist = finite(price) ? r.price - price : null;
    if (r.dist != null && (!best || Math.abs(r.dist) < Math.abs(best.dist))) best = r;
  }
  if (best) best.nearest = true;
  return out;
}
