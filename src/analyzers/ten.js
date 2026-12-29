/*
 * The ten snap-back engines: ten small questions, asked once at each M5 close, whether price has run too far and is likelier to come back in the next
 * minutes. Pure and stateless: finished candles (and what the feed brought beside them) in, for each engine its side and how near it is to speaking out.
 *   TRAP  Breakout Trap        M5 closed beyond the high or the low of the four hours before it: back
 *   M15   M15 Close Filter     that trap, at the close of an M15 candle too
 *   EXIT  Forced Exit          that trap, while the futures' open interest falls: positions were closed, not opened
 *   LADR  Break Ladder         three or more of five windows (1 h, 4 h, 1 d, 3 d, 7 d) broken the same way by this close: back
 *   BOOK  Order Book Refill    that trap, while the futures' order book fills up against the break
 *   FUSE  Snap-Back Fusion     how far the last 15 minutes ran, how far from the day's average price, and how one-sided four hours were, added up
 *   GRND  Grind Exhaustion     how one-sided the last hour's minutes were
 *   FAIR  Fair Price Stretch   how far price is from the day's average price (VWAP)
 *   AREA  Value Area Return    how far price is outside the prices where 70 % of the last 24 hours was traded
 *   HIDE  Hidden Accumulation  buyers in more of the seconds while the big money sells, or the other way round: with the many small ones
 * All ten say "back": in a strong run they stand against it, and against the trend engines. They are not ten proofs: the first five are one event, seen
 * five ways. `net` is how many more of them say up than down (minus: down). The bars are the strongest tenth of 2025 (BOOK's: of its first
 * weeks, January to March 2026); what came of them, also on days that were kept unopened, is in research/ten/README.md. Nothing here is a chance to win, and none of it is a call to enter.
 */
const M1 = 60_000, M5 = 300_000, M15 = 900_000, DAY = 86_400_000;

/** The ten in their order: the trap and what belongs to it, then the five that stand alone. */
export const TEN_KEYS = Object.freeze(['TRAP', 'M15', 'EXIT', 'LADR', 'BOOK', 'FUSE', 'GRND', 'FAIR', 'AREA', 'HIDE']);
export const TEN = Object.freeze({
  /** M5 candles: the trap's window, the ladder's five, and how many of those must be broken. */
  trap: 48, ladder: Object.freeze([12, 48, 288, 864, 2016]), rungs: 3,
  /** M5 candles a usual move is taken from; `near`: from so many usual candles away the trap's lean begins. */
  usual: 288, near: 3,
  /** The value area: the step of its prices (a share of the price) and its part of the volume. */
  step: 0.001, part: 0.7,
  /** The open interest's fall over three M5 candles, in its usual changes, and the least of those known. */
  exit: 0.5, known: 250,
  /** The order book: within this share of the price, its lean now against the average of so many closes before (at least `least` of them known), and by how much. */
  reach: 0.002, looks: 6, least: 3, book: 0.08,
  /** FUSE: what each of its three parts is measured in (its spread in 2025) and where it is cut. */
  parts: Object.freeze({ ran: 1.05, fair: 1.68, push: 0.164 }), cut: 3,
  /** HIDE: what the share of seconds and the share of dollars are measured in. */
  seconds: 0.176, money: 0.241,
  /** From here on each of the five speaks: the strongest tenth of 2025. */
  bars: Object.freeze({ FUSE: 3.78, GRND: 0.535, FAIR: 2.86, AREA: 1.89, HIDE: 2 }),
  /** So many more on one side than on the other and the answer is lit. */
  lit: 4,
});
/** The least the ten are read from: M5 candles, M1 candles (closes), and the seconds of the last three M5 candles. */
export const TEN_NEEDS = Object.freeze({ M5: 868, M1: 241, seconds: 900, interest: 292 });

const clamp = (x, most) => Math.max(-most, Math.min(most, x));
function spread(list) { let s = 0, n = 0; for (const x of list) if (Number.isFinite(x)) { s += x; n++; } const m = s / n; let q = 0; for (const x of list) if (Number.isFinite(x)) q += (x - m) ** 2; return n > 1 ? Math.sqrt(q / (n - 1)) : NaN; }
/** The candles go up to T without a gap, and there are n of them. */
const whole = (list, n, ms, T) => list?.length >= n && list.at(-1).t === T - ms && list.at(-n).t === T - n * ms;

/** ln of all the ways up over all the ways down between the last n + 1 closes. */
function push(m1, n) {
  let up = 1e-7, down = 1e-7;
  for (let i = m1.length - n; i < m1.length; i++) { const d = Math.log(m1[i].c / m1[i - 1].c); if (d > 0) up += d; else down -= d; }
  return Math.log(up / down);
}

/** How far x (ln of a price) is above (+) or below (−) the prices where most of these candles' volume was traded; each candle's volume lies evenly between its low and its high. */
export function outside(list, x) {
  const at = (p) => Math.floor(Math.log(p) / TEN.step), a = list.map((b) => at(b.l)), z = list.map((b) => at(b.h)), first = Math.min(...a), h = new Float64Array(Math.max(...z) - first + 2);
  list.forEach((b, i) => { const w = b.v / (z[i] - a[i] + 1); for (let j = a[i]; j <= z[i]; j++) h[j - first] += w; });
  let all = 0, top = 0; for (let i = 0; i < h.length; i++) { all += h[i]; if (h[i] > h[top]) top = i; }
  let lo = top, hi = top, sum = h[top];
  while (sum < TEN.part * all) { const up = h[hi + 1] ?? -1, down = lo ? h[lo - 1] : -1; if (up >= down) { hi++; sum += up; } else { lo--; sum += down; } }
  return Math.max(0, x - (first + hi + 1) * TEN.step) - Math.max(0, (first + lo) * TEN.step - x);
}

/** Of 1-second bars: in how many the takers bought more, in how many they sold more, and the dollars (net, all). */
export function secondsOf(bars) {
  const s = { up: 0, down: 0, net: 0, all: 0 };
  for (const { v, bv, c } of bars) { const n = 2 * bv - v; if (n > 0) s.up++; else if (n < 0) s.down++; s.net += n * c; s.all += v * c; }
  return s;
}

/**
 * What the ten look at, at the close T of an M5 candle; every one with + for "up from here". null: the candles are not all there.
 * m5, m1, m15: finished candles up to T, oldest first (m15 only for the ladder's longest window; its last one may be missing). seconds: secondsOf the last 15 minutes.
 * interest: the futures' open interest at the last M5 closes, T's the last. book: its order book's lean (−1 … 1) at them, the same way. What is null is not known.
 */
export function tenMeasures({ T, m5, m1, m15 = null, seconds = null, interest = null, book = null }) {
  if (!whole(m5, TEN_NEEDS.M5, M5, T) || !whole(m1, TEN_NEEDS.M1, M1, T)) return null;
  const n = m5.length, last = m5[n - 1], x = Math.log(last.c), ln = (i) => Math.log(m5[i].c), moves = (k) => Array.from({ length: TEN.usual }, (_, i) => ln(n - 1 - i) - ln(n - 1 - i - k));
  // the windows end where the last candle opened
  const ends = (k) => { let hi = -Infinity, lo = Infinity; const from = Math.max(0, n - 1 - k), t0 = T - M5 - k * M5; for (let i = from; i < n - 1; i++) { hi = Math.max(hi, m5[i].h); lo = Math.min(lo, m5[i].l); }
    if (m5[from].t > t0) { if (!m15?.length || m15[0].t > t0) return null; for (const b of m15) if (b.t >= t0 && b.t < m5[from].t) { hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); } } return { hi, lo }; };
  const beyond = (w) => (w ? (last.c > w.hi ? -1 : last.c < w.lo ? 1 : 0) : 0), W = ends(TEN.trap), side = beyond(W);
  let range = 0; for (let i = n - TEN.trap; i < n; i++) range += Math.log(m5[i].h / m5[i].l) / TEN.trap;
  const up = Math.log(W.hi / last.c) / range, down = Math.log(last.c / W.lo) / range, near = side || (up < down ? -1 : 1) * clamp(Math.max(0, 1 - Math.min(up, down) / TEN.near), 0.95);
  // the day's average price, of the UTC day the last candle opened in
  let pv = 0, v = 0; for (let i = n - 1, d = Math.floor(last.t / DAY) * DAY; i >= 0 && m5[i].t >= d; i--) { pv += (m5[i].v * (m5[i].h + m5[i].l + m5[i].c)) / 3; v += m5[i].v; }
  const s15 = spread(moves(3)), out = { side, near, quarter: T % M15 === 0, rungs: TEN.ladder.reduce((s, k) => s + beyond(ends(k)), 0),
    ran: -(x - ln(n - 4)) / s15, fair: v > 0 ? -(x - Math.log(pv / v)) / (2 * s15) : 0, push1: -push(m1, 60), push4: -push(m1, 240), area: -outside(m5.slice(-TEN.usual), x) / spread(moves(12)), hide: null, exit: null, book: null };
  if (seconds && seconds.up + seconds.down > 0 && seconds.all > 0) out.hide = (seconds.up - seconds.down) / (seconds.up + seconds.down) / TEN.seconds - seconds.net / seconds.all / TEN.money;
  if (interest?.length >= TEN_NEEDS.interest) {
    const L = interest.slice(-TEN_NEEDS.interest).map((q) => (q > 0 ? Math.log(q) : NaN)), d = L.slice(3).map((q, i) => q - L[i]).slice(-TEN.usual);
    if (d.filter(Number.isFinite).length >= TEN.known && Number.isFinite(d.at(-1))) { const s = spread(d); if (s > 0) out.exit = d.at(-1) / s; }
  }
  if (book?.length) { const b = book.slice(-TEN.looks - 1, -1).filter(Number.isFinite); if (Number.isFinite(book.at(-1)) && b.length >= TEN.least) out.book = book.at(-1) - b.reduce((s, q) => s + q, 0) / b.length; }
  return out;
}

/** The ten of those measures: { KEY: { on: −1, 0 or 1, lean: −1 … 1, how near it is to speaking } or null: not known }, and net. */
export function tenOf(m) {
  if (!m) return null;
  const { side, near } = m, P = TEN.parts, cut = (x, u) => clamp(x / u, TEN.cut), of = (x, bar) => (Number.isFinite(x) ? { on: Math.abs(x) >= bar ? Math.sign(x) : 0, lean: clamp(x / bar, 1) } : null);
  // a trap with something beside it: as near as the farther of the two
  const with_ = (yes, share) => ({ on: yes ? side : 0, lean: yes ? side : Math.sign(near) * Math.min(Math.abs(near), Math.max(0, Math.min(0.95, share))) });
  const out = {
    TRAP: { on: side, lean: near }, M15: m.quarter ? { on: side, lean: near } : { on: 0, lean: 0 },
    EXIT: m.exit === null ? null : with_(side !== 0 && m.exit < -TEN.exit, -m.exit / TEN.exit),
    LADR: { on: Math.abs(m.rungs) >= TEN.rungs ? Math.sign(m.rungs) : 0, lean: clamp(m.rungs / TEN.rungs, 1) },
    BOOK: m.book === null ? null : with_(side !== 0 && m.book * side > TEN.book, (m.book * Math.sign(near)) / TEN.book),
    FUSE: of(cut(m.ran, P.ran) + cut(m.fair, P.fair) + cut(m.push4, P.push), TEN.bars.FUSE), GRND: of(m.push1, TEN.bars.GRND), FAIR: of(m.fair, TEN.bars.FAIR), AREA: of(m.area, TEN.bars.AREA),
    HIDE: m.hide === null ? null : of(m.hide, TEN.bars.HIDE),
  };
  return { engines: out, net: TEN_KEYS.reduce((s, k) => s + (out[k]?.on ?? 0), 0) };
}
