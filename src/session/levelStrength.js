/**
 * Strength (0–100) of the price levels in the dashboard's Levels list, and where levels of
 * several timeframes meet (multi-timeframe confluence). SHOWN ONLY: nothing here moves the
 * meter, the Close Estimate or the floating window.
 *
 * Levels closer than one zone width become one zone. Its score adds five parts:
 *   importance  0–35  its strongest level: what kind (previous high/low, VWAP, value area,
 *                     swing, open …) and of which timeframe (an H8 level outweighs an M15 one)
 *   timeframes  0–20  how many timeframes have a level in the zone (M1 … H8, and the
 *                     day D, week W and month MN): 2 = +8, 3 = +14, 4 = +18, 5 or more = +20
 *   kinds       0–10  how many different kinds of level meet there (swing + VWAP + open …)
 *   reaction    0–25  how price behaved there in the last ~2 days of 5m bars: each time it came
 *                     to the zone and turned away by `rejectDist` = held (+5), each time it
 *                     closed through = broken (−6); recent tests count more (half-life 12 h).
 *                     A level not tested yet starts at 12, the middle.
 *   volume      0–10  the larger of: volume traded per $ in the zone against the average of
 *                     the 2-day range (a high volume node: price was accepted there and tends
 *                     to stop again), and the volume of the 5m bars that touched the zone
 *                     against the average bar (heavy trading at a turn: absorption, stops
 *                     taken). A low volume node price only passed through scores low; 5 = average
 * The weights are display choices from how traders read levels, not a fitted model.
 *
 * One price counts once: levels measured from the same moment (`same`: the opens, VWAPs, value
 * areas and running highs / lows of candles that opened together, e.g. H8, H4, H1 and M15 at
 * 08:00 UTC, or the Daily and Weekly Open on a Monday) are one level, the largest timeframe's.
 */
const finite = (x) => x != null && Number.isFinite(x);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** The five categories, strongest first. */
export const STRENGTH = Object.freeze([
  { min: 85, key: 'vstrong', name: 'Very Strong' },
  { min: 70, key: 'strong', name: 'Strong' },
  { min: 50, key: 'medium', name: 'Medium' },
  { min: 30, key: 'weak', name: 'Weak' },
  { min: 0, key: 'vweak', name: 'Very Weak' },
]);

/** Category of a 0–100 score (null for no score). */
export function strengthOf(score) {
  if (!finite(score)) return null;
  return STRENGTH.find((c) => score >= c.min) ?? STRENGTH[STRENGTH.length - 1];
}

/**
 * Timeframes in order, smallest first: the candles (M1, M5, M15 shown; H1, H4, H8 level
 * sources only), then day, week and month.
 */
export const LEVEL_TFS = Object.freeze(['M1', 'M5', 'M15', 'H1', 'H4', 'H8', 'D', 'W', 'MN']);
/** 0.15 less for each step down the ladder (H8 1 → M1 0.25): a smaller candle's level is weaker. */
const TF_FACTOR = { M1: 0.25, M5: 0.4, M15: 0.55, H1: 0.7, H4: 0.85, H8: 1 };

/** Importance of the levels a candle timeframe owns, for H8; smaller timeframes × TF_FACTOR. */
const TF_ROLE = { equal: 32, prev: 30, vwap: 28, swing: 26, open: 26, poc: 24, va: 22, extreme: 20 };
/** Importance of the day, week and month levels and of round numbers. */
const FIXED_ROLE = {
  prevWeek: 35, monthOpen: 34, pdh: 33, weekOpen: 32, dayOpen: 30, ypoc: 28, dayVwap: 28,
  yva: 25, today: 24, session: 22, asia: 19, round1000: 16, round500: 9,
};
/** The timeframe a day/week/month level belongs to. */
const ROLE_TF = { pdh: 'D', dayOpen: 'D', ypoc: 'D', yva: 'D', today: 'D', dayVwap: 'D', prevWeek: 'W', weekOpen: 'W', monthOpen: 'MN' };
/** Kinds of level, for "how many different kinds meet here". */
const FAMILY = {
  prev: 'range', pdh: 'range', prevWeek: 'range', extreme: 'range', today: 'range', session: 'range', asia: 'range',
  equal: 'swing', swing: 'swing',
  vwap: 'vwap', dayVwap: 'vwap',
  poc: 'profile', va: 'profile', ypoc: 'profile', yva: 'profile',
  open: 'open', dayOpen: 'open', weekOpen: 'open', monthOpen: 'open',
  round1000: 'round', round500: 'round',
};

/** The role of a level (given, or read from the labels the day levels carry). */
export function roleOf(l) {
  if (l?.role) return l.role;
  const s = l?.label ?? '';
  if (/^Yesterday (High|Low)$/.test(s)) return 'pdh';
  if (s === 'Yesterday POC') return 'ypoc';
  if (/^Yesterday VA[HL]$/.test(s)) return 'yva';
  if (/^Today (High|Low)$/.test(s)) return 'today';
  if (/^Asia (High|Low)$/.test(s)) return 'asia';
  if (/^(London|New York) (High|Low)$/.test(s)) return 'session';
  if (s === 'Day VWAP') return 'dayVwap';
  if (s.startsWith('Equal ')) return 'equal';
  if (s.startsWith('Swing ')) return 'swing';
  return null;
}

/** The timeframe a level belongs to, or null (sessions, round numbers). */
export const tfOf = (l) => l?.tf ?? ROLE_TF[roleOf(l)] ?? null;

/** Importance 0–35 of one level. */
export function importanceOf(l) {
  const role = roleOf(l);
  const f = TF_FACTOR[l?.tf];
  if (TF_ROLE[role] != null && f != null) return TF_ROLE[role] * f;
  return FIXED_ROLE[role] ?? 8;
}

/** Bonus for the number of timeframes with a level in the zone. */
export const TF_BONUS = Object.freeze([0, 0, 8, 14, 18, 20]);
export const tfBonus = (n) => TF_BONUS[Math.min(n, TF_BONUS.length - 1)];
/** Bonus for the number of different kinds of level in the zone. */
export const kindBonus = (n) => clamp(3.5 * (n - 1), 0, 10);

/** Round numbers within `reach` of price: every $1000 and every $500 between. */
export function roundLevels(price, reach) {
  if (!finite(price) || !(reach > 0)) return [];
  const out = [];
  for (let p = Math.ceil((price - reach) / 500) * 500; p <= price + reach; p += 500) {
    out.push({ price: p, label: 'Round number', role: p % 1000 === 0 ? 'round1000' : 'round500' });
  }
  return out;
}

/** Levels measured from the same moment (same `same` key) once: the most important one. */
export function dedupeSame(levels) {
  const best = new Map();
  for (const l of levels ?? []) {
    if (!l?.same || !finite(l.price)) continue;
    const b = best.get(l.same);
    if (!b || importanceOf(l) > importanceOf(b)) best.set(l.same, l);
  }
  return (levels ?? []).filter((l) => !l?.same || best.get(l.same) === l);
}

/**
 * Levels within `half` × 2 of each other (from the lowest of the group) as zones, each with
 * its members, timeframes and kinds. Members are deduplicated by label and by `same`.
 */
export function buildZones(levels, half) {
  const sorted = dedupeSame(levels).filter((l) => finite(l?.price)).sort((a, b) => a.price - b.price);
  const zones = [];
  let cur = null;
  for (const l of sorted) {
    if (!cur || l.price - cur.lo > 2 * half) {
      cur = { lo: l.price, hi: l.price, members: [] };
      zones.push(cur);
    }
    cur.hi = l.price;
    if (!cur.members.some((m) => m.label === l.label)) cur.members.push({ ...l, weight: importanceOf(l) });
  }
  for (const z of zones) {
    z.members.sort((a, b) => b.weight - a.weight);
    const w = z.members.reduce((s, m) => s + m.weight, 0);
    z.price = w > 0 ? z.members.reduce((s, m) => s + m.price * m.weight, 0) / w : (z.lo + z.hi) / 2;
    z.label = z.members.map((m) => m.label).join(' · ');
    const tfs = new Set(z.members.map(tfOf).filter(Boolean));
    z.tfs = LEVEL_TFS.filter((t) => tfs.has(t));
    z.kinds = [...new Set(z.members.map((m) => FAMILY[roleOf(m)] ?? 'other'))];
    z.kind = z.members[0].kind ?? null;
  }
  return zones;
}

/**
 * How price behaved at a zone in time-ordered bars ({ t, h, l, c }): every time it came to the
 * zone from one side, did it turn away by `rejectDist` (held) or close through to the other
 * side (broken)? A test that does neither within `resolveBars` counts as neither. Weighted by
 * age: half-life `halfLifeMs`. { held, broken, tests, heldN, brokenN, lastT, touchVol }:
 * touchVol = mean volume of the bars that touched the zone ÷ the mean of all bars (null
 * when none touched it).
 */
export function reactionsAt(zone, bars, { tol = 0, rejectDist, now = Date.now(), halfLifeMs = 12 * 3_600_000, resolveBars = 24 } = {}) {
  const lo = zone.lo - tol, hi = zone.hi + tol;
  const out = { held: 0, broken: 0, tests: 0, heldN: 0, brokenN: 0, lastT: null, touchVol: null };
  if (!(rejectDist > 0) || !bars?.length) return out;
  let vAll = 0, nAll = 0, vAt = 0, nAt = 0;
  for (const b of bars) {
    if (!(b.v >= 0)) continue;
    vAll += b.v; nAll++;
    if (b.h >= lo && b.l <= hi) { vAt += b.v; nAt++; }
  }
  if (nAt && vAll > 0) out.touchVol = vAt / nAt / (vAll / nAll);
  const weight = (t) => 0.5 ** (Math.max(0, now - t) / halfLifeMs);
  let side = 0; // where price was last, outside the zone: +1 above, -1 below
  let test = null;
  const finish = (kind) => {
    const w = weight(test.t);
    if (kind === 'held') { out.held += w; out.heldN++; side = test.from; } else { out.broken += w; out.brokenN++; side = -test.from; }
    out.lastT = test.t;
    test = null;
  };
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (!test) {
      if (b.h >= lo && b.l <= hi && side) {
        test = { from: side, t: b.t, i };
        out.tests += weight(b.t);
        // the same bar can already decide: closed through, or turned far away within it
        if (side > 0 ? b.c < lo : b.c > hi) finish('broken');
        else if (side > 0 ? b.c - hi >= rejectDist : lo - b.c >= rejectDist) finish('held');
        continue;
      }
      if (b.c > hi) side = 1; else if (b.c < lo) side = -1;
      continue;
    }
    if (test.from > 0 ? b.c < lo : b.c > hi) finish('broken');
    else if (test.from > 0 ? b.h - hi >= rejectDist : lo - b.l >= rejectDist) finish('held');
    else if (i - test.i >= resolveBars) { test = null; side = b.c > hi ? 1 : b.c < lo ? -1 : 0; }
  }
  return out;
}

/** Reaction part 0–25: 12 untested, +5 per (weighted) hold, −6 per (weighted) break. */
export const reactionScore = (r) => clamp(12 + 5 * (r?.held ?? 0) - 6 * (r?.broken ?? 0), 0, 25);

/**
 * Volume profile of bars ({ h, l, v }): each bar's volume spread evenly over its range in
 * `step` dollar buckets. { step, bins: Map(bucket → volume), mean } (mean volume per bucket
 * between the lowest and the highest bucket), or null without volume.
 */
export function volumeProfile(bars, step = 5) {
  const bins = new Map();
  let total = 0, lo = Infinity, hi = -Infinity;
  for (const b of bars ?? []) {
    if (!(b?.v > 0) || !finite(b.h) || !finite(b.l)) continue;
    const a = Math.floor(b.l / step), z = Math.floor(b.h / step);
    const each = b.v / (z - a + 1);
    for (let k = a; k <= z; k++) bins.set(k, (bins.get(k) ?? 0) + each);
    total += b.v; lo = Math.min(lo, a); hi = Math.max(hi, z);
  }
  if (!total) return null;
  return { step, bins, lo, hi, mean: total / (hi - lo + 1) };
}

/** Volume per bucket in [lo, hi] ÷ the profile's mean; null outside the profile. */
export function volumeRatio(profile, lo, hi) {
  if (!profile) return null;
  const a = Math.floor(lo / profile.step), z = Math.floor(hi / profile.step);
  if (z < profile.lo || a > profile.hi) return null;
  let v = 0;
  for (let k = a; k <= z; k++) v += profile.bins.get(k) ?? 0;
  return v / (z - a + 1) / profile.mean;
}

/** Volume part 0–10: 5 at the average (or unknown), 10 from twice the average, 0 at 0.4× or less. */
export function volumeScore(r) {
  if (!finite(r)) return 5;
  return r >= 1 ? Math.min(10, 5 + 5 * (r - 1)) : Math.max(0, (5 * (r - 0.4)) / 0.6);
}

/**
 * Is a zone shown in the list of timeframe `tf` (M1, M5, M15)? When it has a level of that
 * timeframe or a larger one (the day, week and month included) or a session high / low, or
 * scores 50 or more; a zone of round numbers only from 30 (Weak) on. So M15 is not filled
 * with M1 levels, and M1 sees every larger level near it.
 */
export function shownFor(zone, tf) {
  if (zone.score >= 50) return true;
  const rank = Math.max(0, LEVEL_TFS.indexOf(tf));
  let round = true;
  for (const m of zone.members) {
    const f = FAMILY[roleOf(m)];
    if (f === 'round') continue;
    round = false;
    const t = tfOf(m);
    if (t == null || LEVEL_TFS.indexOf(t) >= rank) return true;
  }
  return round && zone.score >= 30;
}

/**
 * The zones of `levels` around `price`, scored. half: half the zone width ($); bars: 5m bars
 * for the reactions; profile: volumeProfile() for the volume part; rejectDist: the move that
 * makes a test a hold; reach: levels farther than this from price are left out; keep: which
 * zones to return. Sorted by price, highest first, each with its distance from price
 * (+ above, − below) and the nearest one marked.
 */
export function scoreZones(levels, { price, half, bars = [], profile = null, rejectDist, now = Date.now(), reach = Infinity, keep = null } = {}) {
  const near = finite(price) && reach < Infinity ? (levels ?? []).filter((l) => Math.abs(l?.price - price) <= reach + 2 * half) : levels;
  let zones = buildZones(near, half);
  for (const z of zones) {
    const r = reactionsAt(z, bars, { tol: half / 2, rejectDist, now });
    const node = volumeRatio(profile, z.lo - half / 2, z.hi + half / 2);
    const ratio = finite(node) || finite(r.touchVol) ? Math.max(node ?? 0, r.touchVol ?? 0) : null;
    z.parts = {
      importance: z.members[0].weight,
      timeframes: tfBonus(z.tfs.length),
      kinds: kindBonus(z.kinds.length),
      reaction: reactionScore(r),
      volume: volumeScore(ratio),
    };
    z.reactions = r;
    z.volumeRatio = ratio;
    z.volumeFrom = ratio == null ? null : ratio === node ? 'profile' : 'touches';
    z.score = Math.round(clamp(Object.values(z.parts).reduce((a, b) => a + b, 0), 0, 100));
    z.strength = strengthOf(z.score);
    z.mtf = z.tfs.length >= 2;
    z.dist = finite(price) ? z.price - price : null;
  }
  zones = zones.filter((z) => (z.dist == null || Math.abs(z.dist) <= reach) && (!keep || keep(z)));
  zones.sort((a, b) => b.price - a.price);
  let best = null;
  for (const z of zones) if (z.dist != null && (!best || Math.abs(z.dist) < Math.abs(best.dist))) best = z;
  if (best) best.nearest = true;
  return zones;
}
