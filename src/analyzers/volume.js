import { SETUP, SCORE, shownAt } from './rsi.js';

/*
 * The volume engine, FLOW: who pushes how hard inside the RSI engine's pullback setup (src/analyzers/rsi.js, only read). It describes
 * what the volume did and says nothing about what comes: of 4,607 rules tried none told that better than luck (README, Volume
 * Intelligence). It takes the setup's own side, never the other one, and blocks or changes nothing of the RSI line.
 *
 * Whose volume: Binance BTCUSDT spot and USD-M futures added up ('both'), or spot alone when the futures candles cannot be had ('spot').
 * One reading is always of one source, against the normal of that very source, and the picture names it.
 *
 * One unit for everything, the FORCE of a side: the volume its takers traded, in times of what is normal for one side at that hour
 * (1 = normal). Never BTC, dollars or pips.
 *   normal  of an M5 candle's volume: its hour's mean (of ln volume, 7 days of M15 candles) and how far the last 8 hours were from
 *           theirs. Only M15 candles finished before it opened
 *   side    the RSI engine's (the trend card and M5's E agree), read from its judged closes; none: no side is taken
 * The setup in parts, each read for itself: PUSH (the leg up to X, the best price) → DIP (after X) → BACK (the closing candle) → NOW
 *   push  your side's force in the leg: 'heavy' | 'normal' | 'light'
 *   dip   the other side's force against your side's in the push: 'weak' | 'even' | 'strong' | 'held' (strong, and the price hardly gave
 *         way: somebody takes it) | 'asleep' (weak, but so is the whole market: nobody is there)
 *   back  the last closed candle, when it closed your way: 'strong' (your takers outdo the other side's of the dip) | 'quiet' (it went
 *         your way while the takers went the other: resting orders took it) | 'light'
 *   now   after an entry, your side's force in the last three closes: 'less' (than half of the push's, than the other side's now, or than
 *         0.75 of normal) | 'on'
 * Every reading comes from closed candles alone and from nothing remembered: the same candles of the same source always give the same
 * words, live, read again or after a reload. The running candle is only read when the RSI line shows an entry that waits for its close.
 */
export const FLOW_MS = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000 });
const { M1, M5, M15 } = FLOW_MS, HOUR = 3_600_000;
/** week, level: M15 candles of the hour's normal and of the level; hour: M5 candles the market's state is read from; last: those of `now`. */
export const FLOW_SPAN = Object.freeze({ week: 672, level: 32, hour: 12, last: 3 });
/** Where the words change, in times: set by how often each word was said in 2021 – 2025, never by what the price did after it. */
export const FLOW_CUTS = Object.freeze({
  market: Object.freeze([0.75, 1.5]), push: Object.freeze([1, 2]), dip: Object.freeze([0.65, 1]), give: 1, back: 1, now: 0.5,
});
/** The least share of the running candle that is read. */
export const FLOW_FROM = 0.15;
/**
 * M5 closes read back from the newest (an entry stays on the picture for 3 closes), and M5 candles needed before the first of them: an
 * entry up to ENTRY_AGE closes ago, a pullback of 24 before it, a leg of 24 before that.
 */
export const FLOW_READ = 5;
const NEED = 110, ENTRY_AGE = 48;
/** M5 candles a history reads, and M15 candles that must stand before the quarter hour the first of them is in. */
export const FLOW_FIVES = FLOW_READ + NEED;
export const FLOW_FIFTEENS = FLOW_SPAN.week + FLOW_SPAN.level;

const quarterOf = (t) => Math.floor(t / M15) * M15;

/**
 * ln of the normal volume of every M15 candle of list ({ t, v }), before it opens; NaN where fewer than FLOW_FIFTEENS stand before it.
 * Every place is worked out afresh (no running sums), so it does not matter where the list starts. from: the first place wanted.
 */
export function flowNormals(list, from = 0) {
  const n = list.length, hour = Uint8Array.from(list, (b) => Math.floor(b.t / HOUR) % 24), logs = new Float64Array(n);
  list.forEach((b, j) => { logs[j] = b.v > 0 ? Math.log(b.v) : j ? logs[j - 1] : 0; }); // nobody traded (the exchange stood still): as the one before
  const over = new Float64Array(n).fill(NaN), out = new Float64Array(n).fill(NaN), first = Math.max(FLOW_FIFTEENS, from);
  const usual = (j) => {
    let s = 0, c = 0;
    for (let q = j - 1; q >= Math.max(0, j - FLOW_SPAN.week); q--) if (hour[q] === hour[j]) { s += logs[q]; c++; }
    return c ? s / c : NaN;
  };
  for (let j = Math.max(24 * 4, first - FLOW_SPAN.level); j < n; j++) {
    const p = usual(j);
    over[j] = logs[j] - p;
    if (j < first) continue;
    let s = 0;
    for (let q = j - FLOW_SPAN.level; q < j; q++) s += over[q];
    out[j] = p + s / FLOW_SPAN.level;
  }
  return out;
}

/** The official M5 candles { t, o, h, l, c, v, bv } of whole groups of five M1 candles. */
export function m5FromM1(m1) {
  const out = [];
  for (let i = 0; i + 4 < m1.length;) {
    const t = m1[i].t;
    if (t % M5 || m1[i + 4].t !== t + 4 * M1) { i++; continue; }
    const g = m1.slice(i, i + 5), sum = (k) => g.reduce((s, b) => s + b[k], 0);
    out.push({ t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g[4].c, v: sum('v'), bv: sum('bv') });
    i += 5;
  }
  return out;
}

/** The spot candles with the futures' volumes added (byT: Map of open time → { v, bv }, without a hole); those before and after it left out. */
const withFutures = (list, byT) => {
  const out = [];
  for (const b of list) { const f = byT.get(b.t); if (f) out.push({ ...b, v: b.v + f.v, bv: b.bv + f.bv }); }
  return out;
};

/**
 * Both sides' forces at every M5 candle: { t, o, h, l, c, all (volume in times of normal), buy, sell (the takers', in times of one side's
 * normal), d (−1 … 1) }; NaN where the normal is not known. m15: finished candles of the same source, oldest first; the running quarter
 * hour's normal comes from those before it. from: the first M5 candle's open time wanted.
 */
export function flowForces(five, m15, from = -Infinity) {
  const end = m15.at(-1)?.t, open = five.length ? quarterOf(five.at(-1).t) : NaN, list = open === end + M15 ? [...m15, { t: open, v: 0 }] : m15;
  const place = new Map(list.map((b, j) => [b.t, j])), logs = flowNormals(list, place.get(quarterOf(from)) ?? 0);
  return five.map(({ t, o, h, l, c, v, bv }) => {
    const j = place.get(quarterOf(t)), all = j === undefined || !(v >= 0) ? NaN : (3 * v) / Math.exp(logs[j]), d = v > 0 ? (2 * bv - v) / v : 0;
    return { t, o, h, l, c, all, buy: all * (1 + d), sell: all * (1 - d), d };
  });
}

/** An M5 candle's normal volume in the quarter hour opening at t, from the M15 candles finished before it; null when it is not known. */
export function flowNormalAt(m15, t) {
  const list = m15.filter((b) => b.t < t);
  if (list.at(-1)?.t !== t - M15) return null;
  const x = flowNormals([...list, { t, v: 0 }], list.length)[list.length];
  return Number.isFinite(x) ? Math.exp(x) / 3 : null;
}

/**
 * The memory every close was judged with, out of the RSI engine's own rows (judge in src/analyzers/rsi.js): { dir, x (the place of X), e
 * (of the direction's last entry, or −1) }, null without one. The same steps as judge's: a side starts it, a new best price renews it for
 * the closes after, a side that turned, a dip too deep or too long ends it.
 */
export function flowMemories(bars, rows) {
  const out = [];
  let m = null; // what the next close starts from
  rows.forEach((r, i) => {
    const b = bars[i], best = (d) => (d > 0 ? b.h : -b.l), agreed = r.side && r.side === r.E ? r.side : 0;
    const start = (dir, e = -1) => ({ dir, x: i, X: best(dir), e });
    if (r.state === null) m = null;
    else if (!m || r.E !== m.dir || r.side === -m.dir) m = agreed ? start(agreed) : null;
    else if (r.depth > SETUP.deep || i - m.x > SETUP.long) { // forgotten: the next close starts anew, this one is read as if it did
      m = null;
      out.push(agreed ? start(agreed) : null);
      return;
    } else {
      const now = r.state === 'entry' ? { ...m, e: i } : m;
      out.push(now);
      m = best(m.dir) > m.X ? start(m.dir, now.e) : now;
      return;
    }
    out.push(m);
  });
  return out;
}

const mean = (F, a, b, f) => {
  let s = 0;
  for (let i = a; i <= b; i++) s += f(F[i]);
  return b >= a ? s / (b - a + 1) : NaN;
};
const step = (x, [lo, hi], words) => (!Number.isFinite(x) ? null : x < lo ? words[0] : x > hi ? words[2] : words[1]);

/**
 * The reading at close i: { t, state (the RSI row's), dir, market, push, dip, back, now (words or null), n (its raw numbers) }.
 * F: the forces; row: the RSI engine's row of that very close; m: its memory (flowMemories).
 */
export function flowAt(F, i, row, m) {
  const n = {}, out = { t: F[i].t, state: row.state, dir: row.dir, market: null, push: null, dip: null, back: null, now: null, n };
  n.market = mean(F, Math.max(0, i - FLOW_SPAN.hour + 1), i, (f) => f.all);
  out.market = step(n.market, FLOW_CUTS.market, ['quiet', 'normal', 'busy']);
  if (!m || !row.dir || row.dir !== m.dir) return out;
  const s = m.dir, x = m.x, you = (f) => (s > 0 ? f.buy : f.sell), them = (f) => (s > 0 ? f.sell : f.buy);
  const low = (f) => (s > 0 ? f.l : -f.h), high = (f) => (s > 0 ? f.h : -f.l);
  // the push: from the candle after the leg's far end up to X
  let g = x;
  for (let j = Math.max(0, x - SCORE.leg); j <= x; j++) if (low(F[j]) < low(F[g])) g = j;
  if (g === x) g = Math.max(0, x - 1);
  const from = Math.min(g + 1, x);
  n.push = mean(F, from, x, you);
  n.pushThem = mean(F, from, x, them);
  out.push = step(n.push, FLOW_CUTS.push, ['light', 'normal', 'heavy']);
  // the dip: after X, without the closing candle when it closed your way
  const mine = s * (F[i].c - F[i].o) > 0, end = mine && i > x + 1 ? i - 1 : i;
  if (i > x) {
    n.them = mean(F, x + 1, end, them);
    n.dipYou = mean(F, x + 1, end, you);
    n.dip = n.them / n.push;
    n.whole = mean(F, x + 1, i, them);
    let deep = Infinity, spent = 0, gave = 0;
    for (let j = x + 1; j <= end; j++) { deep = Math.min(deep, low(F[j])); spent += them(F[j]); }
    for (let j = from; j <= x; j++) gave += you(F[j]);
    n.give = ((high(F[x]) - deep) / spent) / ((high(F[x]) - low(F[g])) / gave); // what a unit of their force took from the price, against what one of yours gave it
    const w = step(n.dip, FLOW_CUTS.dip, ['weak', 'even', 'strong']);
    out.dip = w === 'strong' && n.give < FLOW_CUTS.give ? 'held' : w === 'weak' && out.market === 'quiet' ? 'asleep' : w;
    if (mine) {
      n.backYou = you(F[i]);
      n.backThem = them(F[i]);
      n.back = n.backYou / n.them;
      n.d = s * F[i].d;
      out.back = !Number.isFinite(n.back) ? null : n.d < 0 ? 'quiet' : n.back >= FLOW_CUTS.back ? 'strong' : 'light';
    }
  }
  if (m.e >= 0 && (row.state === 'running' || row.state === 'weak')) {
    const a = Math.max(m.e + 1, i - FLOW_SPAN.last + 1);
    n.nowYou = mean(F, a, i, you);
    n.nowThem = mean(F, a, i, them);
    n.now = n.nowYou / n.push;
    const less = n.now < FLOW_CUTS.now || n.nowYou < n.nowThem || n.nowYou < FLOW_CUTS.market[0];
    out.now = !Number.isFinite(n.now) ? null : less ? 'less' : 'on';
  }
  return out;
}

const hole = ({ t, o, h, l, c }) => ({ t, o, h, l, c, all: NaN, buy: NaN, sell: NaN, d: 0 });

/**
 * Worked out once per new candle. m1, m15: the finished spot candles the E / I feed keeps ({ t, o, h, l, c, v, bv }, oldest first); P: the
 * RSI engine's judged closes (src/data/rsiFeed.js last.judged), only read; futures: { five, high } (Maps of open time → { v, bv } of the
 * finished M5 and M15 futures candles) to read both markets added up, null: spot alone.
 * → { P, src ('both' | 'spot'), t (the newest close whose volume is here, or null), rows (the readings of the newest FLOW_READ closes, the
 *   last one P's newest; null: its volume is not here), next: { open, normal (an M5 candle's volume, or null) }: what the running candle is
 *   read on from }, or null without candles
 */
export function flowHistory({ m1, m15, P, futures = null } = {}) {
  if (!P?.rows?.length || !m1?.length || !m15?.length) return null;
  const bars = P.H.bars, n = bars.length, i0 = Math.max(0, n - FLOW_FIVES), src = futures ? 'both' : 'spot';
  let five = m5FromM1(m1.filter((b) => b.t >= bars[i0].t)), high = m15;
  if (futures) {
    five = withFutures(five, futures.five);
    high = withFutures(m15, futures.high);
  }
  const known = new Map(five.map((b) => [b.t, b])), place = new Map(bars.slice(i0).map((b, k) => [b.t, i0 + k])), F = bars.map(hole);
  const have = bars.slice(i0).filter((b) => known.has(b.t)).map((b) => known.get(b.t));
  for (const f of flowForces(have, high, bars[i0].t)) F[place.get(f.t)] = f;
  const mem = flowMemories(bars, P.rows), rows = [];
  for (let i = Math.max(0, n - FLOW_READ); i < n; i++) {
    if (!Number.isFinite(F[i].all)) { rows.push(null); continue; }
    const r = flowAt(F, i, P.rows[i], mem[i]), e = mem[i]?.e ?? -1;
    if (r.now && i - e <= ENTRY_AGE) { // its entry's dip and return stay on the line, as they were then
      const q = flowAt(F, e, P.rows[e], mem[e]);
      r.entry = { dip: [q.n.dipYou, q.n.them], back: [q.n.backYou, q.n.backThem] };
    }
    r.src = src;
    rows.push(r);
  }
  const open = bars[n - 1].t + M5;
  return { P, src, t: have.at(-1)?.t ?? null, rows, next: { open, normal: flowNormalAt(high, quarterOf(open)) } };
}

/**
 * The running candle so far, of one or both markets: { v, bv, share (of its five minutes) }, or null while one of them is not known.
 * parts: [{ v, bv, share }, …], each with its own share (they do not arrive in the same second): added up as if all stood at the least one.
 */
export function flowPace(parts) {
  if (!Array.isArray(parts) || !parts.length || !parts.every((p) => p && p.v >= 0 && p.bv >= 0 && p.share > 0)) return null;
  const share = Math.min(1, ...parts.map((p) => p.share)), sum = (k) => parts.reduce((s, p) => s + (p[k] * share) / p.share, 0);
  return { v: sum('v'), bv: sum('bv'), share };
}

const tenths = (x) => (Number.isFinite(x) && x >= 0 ? Math.min(999, Math.round(10 * x)) : null);
const pair = (you, them) => (Number.isFinite(you) && Number.isFinite(them) ? [tenths(you), tenths(them)] : null);
const NO_PARTS = Object.freeze({ push: null, dip: null, back: null, now: null });

/**
 * The picture's words and whole numbers (src/ui/pipDraw.js flowOf). H: flowHistory; R: the RSI line's own model (rsiModel), so that both
 * lines always speak of the same close; run: the running candle so far (flowPace) or null.
 * → { kind, word, src, dir, dev (only so far), ago (closes since the entry), wait ('M1' | 'M15' | 'FUT' | null), push, dip, back, now: [your
 *     side's, the other's] force in tenths, or null }
 *   kind: 'none' (no data) · 'wait' (that close's volume, or its M15 candle, is not here yet) · 'market' (no side, or the setup is over) ·
 *         'push' · 'dip' · 'back' · 'now'
 */
export function flowModel(H, R = null, run = null) {
  const blank = { kind: 'none', word: null, src: H?.src ?? 'spot', dir: 0, dev: false, ago: 0, wait: null, ...NO_PARTS };
  if (!H?.P) return blank;
  const last = H.rows.at(-1), waits = (what) => ({ ...blank, kind: 'wait', wait: what, dir: R?.dir ?? 0 });
  if (!last) return H.t === H.P.rows.at(-1).t - M5 ? waits('M1') : blank;
  if (H.P.waiting) return H.P.waiting > 1 ? blank : waits('M15');
  if (H.late) return waits(H.late); // src/data/volumeFeed.js: the futures candle of this close is on its way
  // what RSI says only for the running candle ("if it closes") changes nothing here but an entry's: its return is read so far
  const S = !R ? { state: 'none', dir: 0, ago: 0 } : R.dev && R.state !== 'entry' ? shownAt(H.P.rows) : R;
  const dev = Boolean(R?.dev) && S.state === 'entry', r = S.state === 'entry' && !dev && S.ago ? H.rows.at(-1 - S.ago) : last, n = r?.n;
  if (!r) return blank;
  const say = (kind, word, more) => (word ? { ...blank, src: r.src, dir: S.dir, kind, word, ...more } : blank);
  if (!S.dir || S.state === 'none' || S.state === 'cancelled') return say('market', last.market, { dir: 0 });
  const push = pair(n.push, n.pushThem), dip = pair(n.dipYou, n.them), back = pair(n.backYou, n.backThem);
  if (S.state === 'waiting') return say('push', r.push, { push });
  if (S.state === 'pullback' || S.state === 'setup') return say('dip', r.dip, { push, dip, back });
  if (dev) return say('back', ...returnSoFar(H, S.dir, run, { push, dip }));
  if (S.state === 'entry') return say('back', r.back, { ago: S.ago, push, dip, back });
  return say('now', r.now, { push, dip: pair(...(r.entry?.dip ?? [])), back: pair(...(r.entry?.back ?? [])), now: pair(n.nowYou, n.nowThem) });
}

/** An entry that waits for its close: the return's word and forces, were the running candle to go on like this; 'soon' while too little of it is known. */
function returnSoFar(H, dir, run, parts) {
  const all = run?.share >= FLOW_FROM && H.next.normal && run.v > 0 ? run.v / (H.next.normal * run.share) : NaN;
  const d = run?.v > 0 ? (dir * (2 * run.bv - run.v)) / run.v : 0, you = all * (1 + d), them = all * (1 - d);
  const dip = H.rows.at(-1)?.n.whole ?? NaN; // the other side's force in all of the dip: the running candle is the return
  const word = !Number.isFinite(all) || !Number.isFinite(dip) ? 'soon' : d < 0 ? 'quiet' : you / dip >= FLOW_CUTS.back ? 'strong' : 'light';
  return [word, { ...parts, dev: true, back: pair(you, them) }];
}

/* Not used by the app: mockups/trendlines/lib/sim.js makes one of these for the volume engine of its time. */
export class FlowBaselines {}
