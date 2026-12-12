/**
 * Price levels around a candle, from the candles the app already downloads: fractal swing
 * highs / lows of this timeframe's recent candles (2 candles on each side), and two swing
 * highs (lows) within `touchTol` of each other as one equal-highs (equal-lows) level,
 * where stops tend to sit; it is kept even when older than the last `keep` swings. The candle watches them (PressureAnalyzer: sweep or held;
 * OrderFlowAnalyzer: absorption at a level).
 */
const finite = (x) => x != null && Number.isFinite(x);

/** Swing and equal highs/lows ({ price }) of finished candles ({ t, h, l }) before openTime. */
export function swingLevels(candles, openTime, { touchTol = 0, keep = 3 } = {}) {
  const c = (candles ?? []).filter((b) => b.t < openTime && finite(b.h) && finite(b.l));
  const highs = [], lows = [];
  for (let i = 2; i < c.length - 2; i++) {
    const b = c[i];
    if (b.h > c[i - 1].h && b.h > c[i - 2].h && b.h >= c[i + 1].h && b.h >= c[i + 2].h) highs.push(b.h);
    if (b.l < c[i - 1].l && b.l < c[i - 2].l && b.l <= c[i + 1].l && b.l <= c[i + 2].l) lows.push(b.l);
  }
  const out = [];
  const pick = (list) => {
    const recent = list.slice(-keep * 2);
    const used = new Set();
    for (let i = recent.length - 1; i >= 0; i--) {
      if (used.has(i)) continue;
      const twins = recent.map((p, j) => [p, j]).filter(([p, j]) => j !== i && !used.has(j) && Math.abs(p - recent[i]) <= touchTol);
      for (const [, j] of twins) used.add(j);
      if (twins.length || recent.length - i <= keep) out.push({ price: recent[i] });
      used.add(i);
    }
  };
  pick(highs);
  pick(lows);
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
    if (!last || !near(last.price, l.price)) out.push({ price: l.price, dir: l.price > open ? 1 : -1 });
  }
  return out;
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
