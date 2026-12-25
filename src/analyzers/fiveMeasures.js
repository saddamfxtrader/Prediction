/*
 * What the five-minute model (src/analyzers/five.js) looks at: measures of finished M1 and M15 candles, and of the M5 and H1 candles put
 * together from them. Pure and stateless. The very same code made the history the model learned from (research/five/), so what the page
 * reads is what was measured.
 * Two kinds. A signed measure has a side: in a market turned upside down it is the same number with the other sign (all prices are taken
 * as logarithms for that). A plain one has none: how much the price moves, how much is traded, the time.
 * Moves are in units of what is usual now: the root mean square of the last hour's M1 moves, times the root of the minutes.
 */
const MIN = 60_000, M15 = 900_000, HOUR = 3_600_000;
/** The candles a reading needs at least: the longest look back, and room for the averages to forget how they began. */
export const FIVE_NEEDS = Object.freeze({ M1: 990, M15: 990 });

const make = (n, f) => { const out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = f(i); return out; };
/** Sums up to and with each index, a zero first: the sum of w up to and with i is s[i + 1] − s[i + 1 − w]. */
const sums = (a) => { const s = new Float64Array(a.length + 1); for (let i = 0; i < a.length; i++) s[i + 1] = s[i] + a[i]; return s; };
const over = (s, i, w) => s[i + 1] - s[Math.max(0, i + 1 - w)];
const before = (a, i, w) => a[Math.max(0, i - w)];

function ema(a, n) {
  const k = 2 / (n + 1);
  let e = a[0];
  return make(a.length, (i) => (e += k * (a[i] - e)));
}
/** The highest (dir 1) or lowest (dir −1) of the last w values, at each index. */
function extreme(a, w, dir) {
  const out = new Float64Array(a.length), q = new Int32Array(a.length);
  let head = 0, tail = 0;
  for (let i = 0; i < a.length; i++) {
    while (tail > head && dir * a[q[tail - 1]] <= dir * a[i]) tail--;
    q[tail++] = i;
    if (q[head] <= i - w) head++;
    out[i] = a[q[head]];
  }
  return out;
}
/** RSI of n (Wilder), −50 … +50. */
function rsi(c, n) {
  let up = 0, down = 0;
  return make(c.length, (i) => {
    const d = i ? c[i] - c[i - 1] : 0;
    up += (Math.max(d, 0) - up) / n;
    down += (Math.max(-d, 0) - down) / n;
    return up + down > 0 ? (100 * up) / (up + down) - 50 : 0;
  });
}

/** Columns of candles: their open times and the logarithms of their prices, volume and takers' buys. */
function columns(list) {
  const n = list.length;
  return { n, t: make(n, (i) => list[i].t), o: make(n, (i) => Math.log(list[i].o)), h: make(n, (i) => Math.log(list[i].h)), l: make(n, (i) => Math.log(list[i].l)),
    c: make(n, (i) => Math.log(list[i].c)), v: make(n, (i) => list[i].v), b: make(n, (i) => list[i].bv) };
}
/** Whole candles of `ms` out of columns of candles of `step`; a part at either end is left out. */
function grouped(x, step, ms) {
  const k = ms / step, first = Math.ceil(x.t[0] / ms) * ms, i0 = Math.round((first - x.t[0]) / step), n = Math.max(0, Math.floor((x.n - i0) / k)), at = (i) => i0 + i * k;
  const best = (a, i, dir) => { let m = a[at(i)]; for (let j = 1; j < k; j++) if (dir * a[at(i) + j] > dir * m) m = a[at(i) + j]; return m; };
  const all = (a, i) => { let s = 0; for (let j = 0; j < k; j++) s += a[at(i) + j]; return s; };
  return { n, t: make(n, (i) => first + i * ms), o: make(n, (i) => x.o[at(i)]), h: make(n, (i) => best(x.h, i, 1)), l: make(n, (i) => best(x.l, i, -1)),
    c: make(n, (i) => x.c[at(i) + k - 1]), v: make(n, (i) => all(x.v, i)), b: make(n, (i) => all(x.b, i)) };
}

/** The measures every timeframe has: emit(name, signed, values at each of its candles). */
function candleMeasures(x, tf, emit) {
  const { n, o, h, l, c, v, b } = x, move = make(n, (i) => (i ? c[i] - c[i - 1] : 0)), sq = sums(move.map((d) => d * d)), usual = make(n, (i) => Math.sqrt(over(sq, i, 20) / Math.min(20, i + 1)) + 1e-7);
  for (const w of [2, 3, 7, 14]) emit(`${tf} rsi${w}`, true, rsi(c, w));
  emit(`${tf} band20`, true, make(n, (i) => {
    if (i < 19) return 0;
    let m = 0, d = 0;
    for (let j = i - 19; j <= i; j++) m += (c[j] - c[i]) / 20;
    for (let j = i - 19; j <= i; j++) d += (c[j] - c[i] - m) ** 2 / 20;
    return -m / (Math.sqrt(d) + 0.1 * usual[i]);
  }));
  for (const w of [5, 14, 48]) {
    const hi = extreme(h, w, 1), lo = extreme(l, w, -1);
    emit(`${tf} place${w}`, true, make(n, (i) => (hi[i] > lo[i] ? (c[i] - lo[i]) / (hi[i] - lo[i]) - 0.5 : 0)));
  }
  const e9 = ema(c, 9), e12 = ema(c, 12), e21 = ema(c, 21), e26 = ema(c, 26), macd = make(n, (i) => e12[i] - e26[i]), sig = ema(macd, 9);
  emit(`${tf} from ema21`, true, make(n, (i) => (c[i] - e21[i]) / usual[i]));
  emit(`${tf} ema 9-21`, true, make(n, (i) => (e9[i] - e21[i]) / usual[i]));
  emit(`${tf} macd`, true, make(n, (i) => (macd[i] - sig[i]) / usual[i]));
  emit(`${tf} body`, true, make(n, (i) => (c[i] - o[i]) / usual[i]));
  emit(`${tf} close in candle`, true, make(n, (i) => (h[i] > l[i] ? (c[i] - l[i]) / (h[i] - l[i]) - 0.5 : 0)));
  emit(`${tf} wicks`, true, make(n, (i) => (Math.min(o[i], c[i]) - l[i] - (h[i] - Math.max(o[i], c[i]))) / usual[i]));
  let run = 0;
  emit(`${tf} run`, true, make(n, (i) => { const s = Math.sign(c[i] - o[i]); run = s && Math.sign(run) === s ? run + s : s; return run; }));
  emit(`${tf} move3`, true, make(n, (i) => (c[i] - before(c, i, 3)) / usual[i]));
  const sv = sums(v), sb = sums(b);
  emit(`${tf} takers3`, true, make(n, (i) => { const a = over(sv, i, 3); return a > 0 ? (2 * over(sb, i, 3) - a) / a : 0; }));
  emit(`${tf} range`, false, make(n, (i) => (h[i] - l[i]) / usual[i]));
  emit(`${tf} volume`, false, make(n, (i) => Math.log((v[i] + 1e-6) / (over(sv, i, 20) / Math.min(20, i + 1) + 1e-6))));
}

/**
 * Every measure at the close of every M1 candle. m1, m15: finished candles { t, o, h, l, c, v, bv }, oldest first, without a gap.
 * emit(name, signed, values): values[i] belongs to m1[i], known at its close; a timeframe's own ones are those of its last candle
 * finished by then (0 before there is one).
 */
export function fiveMeasures(m1, m15, emit) {
  const a = columns(m1), q = columns(m15), five = grouped(a, MIN, 300_000), hour = grouped(q, M15, HOUR), { n, t, o, h, l, c, v, b } = a;
  const T = (i) => t[i] + MIN, last = (x, ms) => (i) => Math.floor(T(i) / ms) - 1 - Math.round(x.t[0] / ms);
  const spread = (x, ms) => { const at = last(x, ms); return (name, signed, values) => emit(name, signed, make(n, (i) => values[at(i)] ?? 0)); };
  candleMeasures(a, 'M1', emit);
  candleMeasures(five, 'M5', spread(five, 300_000));
  candleMeasures(q, 'M15', spread(q, M15));
  candleMeasures(hour, 'H1', spread(hour, HOUR));

  const move = make(n, (i) => (i ? c[i] - c[i - 1] : 0)), sq = sums(move.map((d) => d * d)), way = sums(move.map(Math.abs)), rms = (i, w) => Math.sqrt(over(sq, i, w) / Math.min(w, i + 1)) + 1e-7;
  const unit = make(n, (i) => rms(i, 60));
  const day = sums(make(q.n, (i) => (i ? (q.c[i] - q.c[i - 1]) ** 2 : 0))), at15 = last(q, M15), dayRms = (i) => Math.sqrt(over(day, Math.max(0, at15(i)), 96) / 96 / 15) + 1e-7;
  emit('usual move', false, make(n, (i) => Math.log(unit[i])));
  emit('move 5m / 1h', false, make(n, (i) => rms(i, 5) / unit[i]));
  emit('move 15m / 4h', false, make(n, (i) => rms(i, 15) / rms(i, 240)));
  emit('move 1h / 1d', false, make(n, (i) => unit[i] / dayRms(i)));
  for (const w of [1, 2, 3, 5, 10, 15, 30, 60, 120, 240, 480]) emit(`moved ${w}`, true, make(n, (i) => (c[i] - before(c, i, w)) / unit[i] / Math.sqrt(w)));
  for (const w of [48, 96, 288]) emit(`moved ${15 * w}`, true, make(n, (i) => { const j = at15(i); return j < w ? 0 : (c[i] - q.c[j - w]) / unit[i] / Math.sqrt(15 * w); }));
  const sv = sums(v), sb = sums(b), sp = sums(make(n, (i) => v[i] * ((h[i] + l[i] + c[i]) / 3)));
  for (const w of [1, 5, 15, 60, 240]) emit(`takers ${w}`, true, make(n, (i) => { const x = over(sv, i, w); return x > 0 ? (2 * over(sb, i, w) - x) / x : 0; }));
  for (const w of [1, 5, 15, 60]) emit(`volume ${w}`, false, make(n, (i) => Math.log((over(sv, i, w) / w + 1e-6) / (over(sv, i, 240) / 240 + 1e-6))));
  for (const w of [5, 30, 240, 720]) emit(`from average ${w}`, true, make(n, (i) => {
    let x = over(sv, i, w), y = x > 0 ? c[i] - over(sp, i, w) / x : 0;
    if (w <= 30) { x = y = 0; for (let j = Math.max(0, i + 1 - w); j <= i; j++) { x += v[j]; y += v[j] * (c[i] - (h[j] + l[j] + c[j]) / 3); } y = x > 0 ? y / x : 0; } // few candles: added up one by one, exact
    return y / unit[i] / Math.sqrt(w);
  }));
  for (const w of [5, 15, 60, 240, 720]) {
    const hi = extreme(h, w, 1), lo = extreme(l, w, -1);
    emit(`place ${w}`, true, make(n, (i) => (hi[i] > lo[i] ? (c[i] - lo[i]) / (hi[i] - lo[i]) - 0.5 : 0)));
    emit(`range ${w}`, false, make(n, (i) => (hi[i] - lo[i]) / unit[i] / Math.sqrt(w)));
  }
  for (const w of [10, 30, 100]) { const e = ema(c, w); emit(`from ema ${w}`, true, make(n, (i) => (c[i] - e[i]) / unit[i] / Math.sqrt(w))); }
  for (const w of [20, 96]) { const e = ema(q.c, w); emit(`from ema ${15 * w}`, true, make(n, (i) => (c[i] - (e[at15(i)] ?? c[i])) / unit[i] / Math.sqrt(15 * w))); }
  for (const w of [5, 15]) emit(`straight ${w}`, true, make(n, (i) => (c[i] - before(c, i, w)) / (over(way, i, w) + 1e-7)));
  // the running candle of M5, M15 and H1 at this close (0 when it has just begun)
  for (const w of [5, 15, 60]) emit(`running ${w}`, true, make(n, (i) => { const k = Math.round((T(i) % (w * MIN)) / MIN); return k && i >= k - 1 ? (c[i] - o[i - k + 1]) / unit[i] / Math.sqrt(w) : 0; }));
  emit('in M15', false, make(n, (i) => Math.round((T(i) % M15) / MIN)));
  emit('in H1', false, make(n, (i) => Math.round((T(i) % HOUR) / MIN)));
  emit('hour', false, make(n, (i) => Math.floor((T(i) % 86_400_000) / HOUR)));
  emit('weekday', false, make(n, (i) => (Math.floor(T(i) / 86_400_000) + 3) % 7));
}
