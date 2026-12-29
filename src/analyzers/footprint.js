/*
 * Footprint: who trades harder now, the aggressive buyers or the aggressive sellers, in the eight RUNNING candles from M1 to H4 (the app: src/data/footFeed.js), and how sure that is. Pure.
 *  - What takers bought (bv) against what they sold (v − bv), out of finished M1 candles and, in the running M5 candle, 1-second bars.
 *  - A big candle holds the trades of the small ones in it, so eight candles on one side are not eight witnesses. They are cut into stretches that share no trade: the newest candle, then what each candle that opened
 *    earlier holds more. Eight candles know as much as 2.8 separate things, their stretches as much as 7.7 (2025, mockups/footprint-mtf/).
 *  - How unusual: a lead of 50 points is nothing in a minute and very much in four hours. So each lead is measured against the usual one of a stretch as long (USUAL), and that against the last 15 hours', so that it goes
 *    with the market. The strength is all of these together, each as heavy as the others.
 *  - The word: 'BUYERS' / 'SELLERS' in three steps, 'EVEN', 'SPLIT' (M1 – M5 on one side, M30 – H4 on the other, both clearly), or 'NEW' (nearly all candles have just opened: hardly more than one or two stretches).
 *  - It is steady: the strength is a mean of the last half minute, a step once reached stays until it is well under it, and another word is said once it has been true for ten seconds.
 *  - A timeframe is TRAPPED when one side was well ahead at its own end of that candle (buyers at the top, sellers at the bottom) and price is far from there now.
 * It says who presses, and that this mostly goes on for some minutes; it says nothing of where price goes (mockups/footprint-mtf/README.md). Not a chance to win.
 */
export const ROWS = 8;
const S = 1000, MIN = 60 * S;
/** The eight timeframes, the smallest first. */
export const FRAMES = Object.freeze({ M1: MIN, M3: 3 * MIN, M5: 5 * MIN, M15: 15 * MIN, M30: 30 * MIN, H1: 60 * MIN, H2: 120 * MIN, H4: 240 * MIN });
/**
 * most: a stretch counts so many times the usual at most; steps: the strengths of one, two and three bars, back: a step stays until the strength is this much under it; split: both ends as strong as this; few: with no more stretches it is NEW;
 * calm: the strength's mean goes back about so long, wait: a new word must be true so long, tick: read so often (ms); replay: the words of so many minutes before are gone through, so that it is the same after a reload; past: so many minutes are read;
 * plain: under this many times the usual a timeframe is nothing unusual; top, stuck, far: TRAPPED: so many of the eight steps are an end, a side's lead there as a share of the whole candle, price within this share of the other end.
 */
export const FOOT = Object.freeze({ most: 2.5, steps: Object.freeze([1, 1.5, 2]), back: 0.5, split: 1, few: 2, calm: 30 * S, wait: 10 * S, tick: 5 * S, replay: 120, past: 900, plain: 0.5, top: 3, stuck: 0.06, far: 0.4 });
/** The usual lead (root mean square, as a share of what was traded) of a stretch of so many seconds: BTCUSDT, January to June 2025. */
export const USUAL = Object.freeze([[1, 0.857], [2, 0.796], [3, 0.762], [5, 0.72], [10, 0.661], [20, 0.597], [30, 0.554], [60, 0.477], [120, 0.4], [180, 0.36], [300, 0.315], [600, 0.264], [900, 0.238], [1800, 0.199], [3600, 0.166], [7200, 0.138], [10800, 0.124], [14400, 0.114]].map(Object.freeze));
const TINY = 1e-6; // (BTC: less than the smallest trade)

/** Adds one bar's ({ h, l, v, bv }) buys and sells to steps of height `step` from the price `lo` up; what lies outside them goes to none. */
export function spreadOver(b, lo, step, buy, sell) {
  if (!(b.v > 0)) return;
  const n = buy.length, sold = b.v - b.bv, high = b.h - b.l;
  if (high <= 0) { // all of it at one price
    let i = Math.floor((b.l - lo) / step);
    if (i === n && b.l <= lo + n * step * (1 + 1e-12)) i = n - 1; // the very top belongs to the last step
    if (i >= 0 && i < n) { buy[i] += b.bv; sell[i] += sold; }
    return;
  }
  for (let i = Math.max(0, Math.floor((b.l - lo) / step)); i < n && lo + i * step < b.h; i++) {
    const share = (Math.min(b.h, lo + (i + 1) * step) - Math.max(b.l, lo + i * step)) / high;
    if (share > 0) { buy[i] += share * b.bv; sell[i] += share * sold; }
  }
}

/** The usual lead of a stretch `ms` long. */
export function usualLead(ms) {
  const s = ms / S, i = USUAL.findIndex(([d]) => d >= s);
  if (i <= 0) return i ? USUAL.at(-1)[1] : USUAL[0][1];
  const [[a, u], [b, w]] = [USUAL[i - 1], USUAL[i]];
  return u + ((w - u) * Math.log(s / a)) / Math.log(b / a);
}

/** When the candles that run just before `now` opened: one of each timeframe, the smallest first. */
export const opens = (now) => Object.values(FRAMES).map((ms) => Math.floor((now - 1) / ms) * ms);

/**
 * sold(T): [traded, bought] from T until now; pace: how large leads are now against USUAL (1: as large).
 * → { n: how many stretches; S: their strength, + the buyers; small, big: that of M1 – M5 and of M30 – H4 alone; buyers: the buyers' share, 0 … 1: the mean of the stretches', one that usually swings less weighs more }
 */
export function strengthOf(sold, now, pace = 1) {
  const starts = opens(now), low = Math.min(starts[1], starts[2]), quarter = starts[3], sum = { all: 0, small: 0, big: 0 }, n = { all: 0, small: 0, big: 0 };
  let v0 = 0, b0 = 0, end = now, share = 0, weight = 0;
  for (const T of [...new Set(starts)].sort((a, b) => b - a)) { // (M3 may have opened before M5 or after it)
    const [v, bv] = sold(T), more = v - v0;
    if (more > TINY) {
      const lead = (2 * (bv - b0) - more) / more, usual = usualLead(end - T), z = lead / usual / pace, part = T >= low ? 'small' : T < quarter ? 'big' : null;
      sum.all += Math.max(-FOOT.most, Math.min(FOOT.most, z)); n.all++; share += lead / usual; weight += 1 / usual;
      if (part) { sum[part] += z; n[part]++; }
    }
    v0 = v; b0 = bv; end = T;
  }
  const of = (k) => (n[k] ? sum[k] / Math.sqrt(n[k]) : 0);
  return { n: n.all, S: of('all'), small: of('small'), big: of('big'), buyers: n.all ? 0.5 + share / weight / 2 : 0.5 };
}

/** What is said before anything was read. */
export const SILENT = Object.freeze({ S: 0, small: 0, big: 0, buyers: 0.5, step: 0, split: false, word: 'NEW', side: 0, level: 0, next: 'NEW0', age: 0 });
/** was: SILENT or what this gave before; r: strengthOf's, `ms` later. → the same with the new word ({ word, side, level: 0 … 3 }); S, small, big, buyers: calm. */
export function steady(was, r, ms) {
  if (r.n <= FOOT.few) return { ...SILENT, S: r.S, small: r.small, big: r.big, buyers: r.buyers, age: FOOT.wait };
  const a = was.word === 'NEW' ? 1 : 1 - Math.exp(-ms / FOOT.calm), [X, small, big, buyers] = ['S', 'small', 'big', 'buyers'].map((k) => was[k] + a * (r[k] - was[k])), high = Math.abs(X), way = Math.sign(X);
  let step = FOOT.steps.filter((x) => high >= x).length;
  if (Math.sign(was.step) === way) while (step < Math.abs(was.step) && high >= FOOT.steps[step] - FOOT.back) step++;
  const least = FOOT.split - (was.split ? FOOT.back : 0), split = small * big < 0 && Math.min(Math.abs(small), Math.abs(big)) >= least;
  const now = split ? { word: 'SPLIT', side: 0, level: 0 } : step ? { word: way > 0 ? 'BUYERS' : 'SELLERS', side: way, level: step } : { word: 'EVEN', side: 0, level: 0 }, next = now.word + now.level, age = next === was.next ? was.age + ms : 0;
  const said = was.word === 'NEW' || age >= FOOT.wait ? now : { word: was.word, side: was.side, level: was.level };
  return { S: X, small, big, buyers, step: way * step, split, ...said, next, age };
}

/** What was traded and bought, added up from the first of the last `past` minutes before `open` on, then second by second: → (now) → sold(T) as strengthOf wants it. */
function tape(minutes, seconds, open, end) {
  const from = open - FOOT.past * MIN, sums = (n) => [new Float64Array(n + 1), new Float64Array(n + 1)], long = sums(FOOT.past), short = sums(Math.max(0, (end - open) / S));
  for (const [[V, B], list, t0, ms] of [[long, minutes, from, MIN], [short, seconds, open, S]]) {
    for (const b of list) { const i = (b.t - t0) / ms; if (i >= 0 && i + 1 < V.length) { V[i + 1] = b.v; B[i + 1] = b.bv; } }
    for (let i = 1; i < V.length; i++) { V[i] += V[i - 1]; B[i] += B[i - 1]; }
  }
  const at = (T, k) => (T <= open ? long[k][(T - from) / MIN] : long[k][FOOT.past] + short[k][(T - open) / S]);
  return (now) => { const v = at(now, 0), b = at(now, 1); return (T) => [v - at(T, 0), b - at(T, 1)]; };
}

/** The span of what was traded: { lo, hi, v }, or null: no volume or no height. */
export function spanOf(bars) {
  let hi = -Infinity, lo = Infinity, v = 0;
  for (const b of bars ?? []) if (b.v > 0) { hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); v += b.v; }
  return v > 0 && hi > lo && Number.isFinite(hi - lo + v) ? { lo, hi, v } : null;
}

/** Who is stuck in a candle of these bars with price at c: 1 the buyers at its top, −1 the sellers at its bottom, 0 nobody (or both). */
export function stuckIn(bars, c) {
  const span = spanOf(bars); if (!span) return 0;
  const { lo, hi, v } = span, buy = new Array(ROWS).fill(0), sell = new Array(ROWS).fill(0), at = (c - lo) / (hi - lo); let top = 0, bottom = 0;
  for (const b of bars) spreadOver(b, lo, (hi - lo) / ROWS, buy, sell);
  for (let i = 0; i < FOOT.top; i++) { top += buy[ROWS - 1 - i] - sell[ROWS - 1 - i]; bottom += sell[i] - buy[i]; }
  const above = top >= FOOT.stuck * v && at <= FOOT.far, below = bottom >= FOOT.stuck * v && at >= 1 - FOOT.far;
  return above === below ? 0 : above ? 1 : -1;
}

/**
 * minutes: finished M1 candles ({ t, h, l, c, v, bv }), the last one ending at `open`, `past` minutes or more; seconds: the 1-second bars from `open` (an M15 candle's) to `end` (ms). One that is not there: nothing was traded.
 * → { word, side: 1 the buyers, −1 the sellers, 0; level: 0 … 3; small, big: the side of M1 – M5 and of M30 – H4 (1, −1, 0); buyers: the buyers' share, whole %;
 *     cells: of M1 … H4 each { id, share: the leading side's, whole %; side: 1, −1, or 0: nothing unusual; z: how unusual, in times of the usual; same: it opened together with the one before; stuck: its side is trapped } }, or null: not known.
 */
export function footprint(from) {
  const { minutes, seconds, open, end } = from ?? {};
  if (!minutes?.length || !seconds || !(end >= open) || minutes.at(-1).t !== open - MIN || minutes[0].t > open - FOOT.past * MIN) return null;
  const sold = tape(minutes, seconds, open, end), [all, bought] = sold(end)(open - FOOT.past * MIN);
  if (!(all > 0) || !Number.isFinite(bought)) return null;
  let sq = 0, n = 0;
  for (const b of minutes) if (b.v > 0 && b.t >= open - FOOT.past * MIN) { sq += ((2 * b.bv - b.v) / b.v) ** 2; n++; }
  const pace = Math.sqrt(sq / n) / usualLead(MIN) || 1, read = (now) => strengthOf(sold(now), now, pace);
  let w = SILENT;
  for (let k = FOOT.replay; k >= 0; k--) w = steady(w, read(open - k * MIN), MIN);
  for (let now = open + FOOT.tick; now <= end; now += FOOT.tick) w = steady(w, read(now), FOOT.tick);
  const starts = opens(end), c = (seconds.at(-1) ?? minutes.at(-1)).c, sum = sold(end), bars = [...minutes.slice(-FRAMES.H4 / MIN), ...seconds];
  const cells = Object.keys(FRAMES).map((id, i) => {
    const T = starts[i], [v, bv] = sum(T), lead = v > TINY ? (2 * bv - v) / v : 0, z = Math.abs(lead) / usualLead(end - T) / pace, side = z < FOOT.plain ? 0 : Math.sign(lead);
    return { id, share: Math.round(50 * (1 + Math.abs(lead))), side, z, same: i > 0 && T === starts[i - 1], stuck: side !== 0 && w.word !== 'NEW' && stuckIn(bars.filter((b) => b.t >= T), c) === side };
  });
  return { word: w.word, side: w.side, level: w.level, small: Math.sign(w.small), big: Math.sign(w.big), buyers: Math.round(100 * w.buyers), cells };
}
