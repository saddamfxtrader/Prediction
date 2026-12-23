/*
 * The new FLOW as a prototype: who pushes how hard inside the pullback setup of the RSI engine (src/analyzers/rsi.js, only read). It describes what the volume did, and says nothing about what
 * comes: no rule of ours that did was more than luck (README.md). Runs in node and in a page; the code that src/analyzers/volume.js would become.
 *
 * One unit for everything, the FORCE of a side: the volume its takers traded, in times of what is normal for one side at that hour (1 = normal). Never BTC, dollars or pips.
 *   normal   the volume of an M5 candle: its hour's mean (of ln volume, 7 days of M15) and how far the last 8 hours were from theirs. Only M15 candles finished before it opened
 *   side     the RSI engine's (trend card and M5 E agree), read from its judged closes; none: nobody is taken a side for
 * The setup in parts, each read for itself: PUSH (the leg up to X, the best price) → DIP (after X) → BACK (the closing candle) → NOW (after an entry)
 *   push  your side's force in the leg: 'heavy' | 'normal' | 'light'
 *   dip   the other side's force against your side's in the push: 'weak' | 'even' | 'strong' | 'held' (strong, and the price hardly gave way: somebody takes it) | 'asleep' (weak, but the whole market is: nobody there)
 *   back  the last closed candle, when it closed on your side: 'strong' (your takers outdo the other side's of the dip) | 'quiet' (it rose while the takers sold: bought with resting orders) | 'light'; null: it did not close your way
 *   now   after an entry: your side's force in the last three closes: 'less' (than half of the push's, than the other side's now, or than 0.75 of normal) | 'on'
 * Every reading comes from closed candles alone and from nothing remembered, so the same candles always give the same words: no repaint, the same after a reload.
 */
import { SETUP, SCORE, shownAt } from '../../../src/analyzers/rsi.js';

const M1 = 60_000, M5 = 300_000, M15 = 900_000, HOUR = 3_600_000;
/** week, level: M15 candles of the hour's normal and of the level; hour: M5 candles the market's state is read from; last: of `now`. */
export const SPAN = Object.freeze({ week: 672, level: 32, hour: 12, last: 3 });
/** Where the words change, in times (tools/words.mjs: set by how often each word is said in the learning years, never by what came after). */
export const CUTS = Object.freeze({ market: [0.75, 1.5], push: [1, 2], dip: [0.65, 1], give: 1, back: 1, now: 0.5 });

/** ln of the normal volume of an M15 candle, before it opens; every place worked out afresh (no running sums), so it does not matter where the list starts. list: { t, v }; from: the first place wanted. */
export function normals(list, from = 0) {
  const n = list.length, logs = new Float64Array(n), hour = Uint8Array.from(list, (b) => Math.floor(b.t / HOUR) % 24); list.forEach((b, j) => { logs[j] = b.v > 0 ? Math.log(b.v) : j ? logs[j - 1] : 0; }); // a candle nobody traded in (the exchange stood still): as the one before it
  const ex = new Float64Array(n).fill(NaN), prof = (j) => {
    const h = hour[j]; let s = 0, c = 0;
    for (let q = j - 1; q >= Math.max(0, j - SPAN.week); q--) if (hour[q] === h) { s += logs[q]; c++; }
    return c ? s / c : NaN;
  };
  const out = new Float64Array(n).fill(NaN), first = Math.max(SPAN.week, from);
  for (let j = Math.max(24 * 4, first - SPAN.level); j < n; j++) { const p = prof(j); ex[j] = logs[j] - p; if (j >= first) { let s = 0; for (let q = j - SPAN.level; q < j; q++) s += ex[q]; out[j] = p + s / SPAN.level; } }
  return out;
}

/** M5 candles of whole groups of five M1 candles, { t, o, h, l, c, v, bv }, which are the official ones. */
export function fives(m1) {
  const out = [];
  for (let i = 0; i + 4 < m1.length;) {
    const t = m1[i].t; if (t % M5 || m1[i + 4].t !== t + 4 * M1) { i++; continue; }
    const g = m1.slice(i, i + 5); i += 5;
    out.push({ t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g[4].c, v: g.reduce((s, b) => s + b.v, 0), bv: g.reduce((s, b) => s + b.bv, 0) });
  }
  return out;
}

/**
 * The forces of both sides at every M5 candle: { t, o, h, l, c, all (volume in times of normal), buy, sell (takers', in times of one side's normal), d }; NaN where the normal is not known.
 * m15: finished candles; the running quarter hour's normal comes from those before it. from: the first M5 candle's open time wanted.
 */
export function forces(five, m15, from = -Infinity) {
  const q = (t) => Math.floor(t / M15) * M15, end = m15.at(-1)?.t, open = five.length ? q(five.at(-1).t) : NaN, list = open === end + M15 ? [...m15, { t: open, v: 0 }] : m15;
  const place = new Map(list.map((b, j) => [b.t, j])), logs = normals(list, place.get(q(from)) ?? 0);
  return five.map((b) => {
    const j = place.get(q(b.t)), all = j === undefined || !(b.v >= 0) ? NaN : (3 * b.v) / Math.exp(logs[j]), d = b.v > 0 ? (2 * b.bv - b.v) / b.v : 0;
    return { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, all, buy: all * (1 + d), sell: all * (1 - d), d };
  });
}
/** ln of the normal volume of the M15 candle opening at t (finished or not) from the finished ones before it; NaN when the one before it is missing. */
export const normalAt = (m15, t) => { const list = m15.filter((b) => b.t < t); return list.at(-1)?.t === t - M15 ? normals([...list, { t, v: 0 }], list.length)[list.length] : NaN; };

/**
 * The memory every close was judged with, out of the RSI engine's own rows (src/analyzers/rsi.js judge): { dir, x (the place of X), e (of the direction's last entry, or −1) }, null without one.
 * The same steps as judge's: a side starts it, a new best price renews it for the closes after, a turned side, a dip too deep or too long ends it.
 */
export function memories(bars, rows) {
  const out = []; let m = null; // m: what the next close starts from
  rows.forEach((r, i) => {
    const b = bars[i], best = (d) => (d > 0 ? b.h : -b.l), agreed = r.side && r.side === r.E ? r.side : 0, start = (dir, e = -1) => ({ dir, x: i, X: best(dir), e });
    if (r.state === null) m = null;
    else if (!m || r.E !== m.dir || r.side === -m.dir) m = agreed ? start(agreed) : null;
    else if (r.depth > SETUP.deep || i - m.x > SETUP.long) { m = null; out.push(agreed ? start(agreed) : null); return; } // forgotten; the next close starts anew, this one is read as if it did
    else {
      const now = r.state === 'entry' ? { ...m, e: i } : m;
      out.push(now); m = best(m.dir) > m.X ? start(m.dir, now.e) : now; return;
    }
    out.push(m);
  });
  return out;
}

const mean = (F, a, b, f) => { let s = 0, n = 0; for (let i = a; i <= b; i++) { const v = f(F[i]); if (!Number.isFinite(v)) return NaN; s += v; n++; } return n ? s / n : NaN; };
const step = (x, [lo, hi], words) => (!Number.isFinite(x) ? null : x < lo ? words[0] : x > hi ? words[2] : words[1]);

/**
 * The reading at close i. F: forces; row: the RSI engine's row of that very close; m: its memory; atr: M5's there. Raw numbers in `n` (for the bench; the picture gets whole numbers and words only).
 *   { t, state (the RSI row's), dir, market, push, dip, back, now, n }
 */
export function readAt(F, i, row, m, atr) {
  const out = { t: F[i].t, state: row.state, dir: row.dir, market: null, push: null, dip: null, back: null, now: null, n: {} }, n = out.n;
  n.market = mean(F, Math.max(0, i - SPAN.hour + 1), i, (f) => f.all); out.market = step(n.market, CUTS.market, ['quiet', 'normal', 'busy']);
  if (!m || !row.dir || row.dir !== m.dir) return out;
  const s = m.dir, you = (f) => (s > 0 ? f.buy : f.sell), them = (f) => (s > 0 ? f.sell : f.buy), x = m.x, low = (f) => (s > 0 ? f.l : -f.h), high = (f) => (s > 0 ? f.h : -f.l);
  let g = x; for (let j = Math.max(0, x - SCORE.leg); j <= x; j++) if (low(F[j]) < low(F[g])) g = j;
  if (g === x) g = Math.max(0, x - 1);
  const legA = Math.min(g + 1, x); n.push = mean(F, legA, x, you); n.pushThem = mean(F, legA, x, them); out.push = step(n.push, CUTS.push, ['light', 'normal', 'heavy']);
  const mine = s * (F[i].c - F[i].o) > 0, end = mine && i > x + 1 ? i - 1 : i; // the dip without the closing candle when it closed your way
  if (i > x) {
    let deep = Infinity; for (let j = x + 1; j <= end; j++) deep = Math.min(deep, low(F[j]));
    n.them = mean(F, x + 1, end, them); n.dipYou = mean(F, x + 1, end, you); n.dip = n.them / n.push;
    const leg = high(F[x]) - low(F[g]), units = (a, b, f) => { let q = 0; for (let j = a; j <= b; j++) q += f(F[j]); return q; };
    n.give = ((high(F[x]) - deep) / units(x + 1, end, them)) / (leg / units(legA, x, you)); // what a unit of their force took from the price, against what one of yours gave it
    n.whole = mean(F, x + 1, i, them);
    const w = step(n.dip, CUTS.dip, ['weak', 'even', 'strong']); out.dip = w === 'strong' && n.give < CUTS.give ? 'held' : w === 'weak' && out.market === 'quiet' ? 'asleep' : w;
    if (mine) { n.backYou = you(F[i]); n.backThem = them(F[i]); n.back = n.backYou / n.them; n.d = s * F[i].d; out.back = !Number.isFinite(n.back) ? null : n.d < 0 ? 'quiet' : n.back >= CUTS.back ? 'strong' : 'light'; }
  }
  if (m.e >= 0 && (row.state === 'running' || row.state === 'weak')) { const a = Math.max(m.e + 1, i - SPAN.last + 1); n.nowYou = mean(F, a, i, you); n.nowThem = mean(F, a, i, them); n.now = n.nowYou / n.push; out.now = !Number.isFinite(n.now) ? null : n.now < CUTS.now || n.nowYou < n.nowThem || n.nowYou < CUTS.market[0] ? 'less' : 'on'; }
  return out;
}

/* ---------- from the app's own candles (what src/data/volumeFeed.js would hand over) ---------- */

/** M5 closes read back from the newest (an entry stays on the picture for 3 closes), and M5 candles needed before them: an entry up to 48 closes ago, a pullback of 24 before it, a leg of 24 before that. */
const READ = 5, NEED = 110;
const hole = (b) => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, all: NaN, buy: NaN, sell: NaN, d: 0 });

/**
 * Once per new candle. m1, m15: the finished candles the E / I feed keeps ({ t, o, h, l, c, v, bv }); P: the RSI engine's judged closes (src/data/rsiFeed.js last.judged), only read.
 * → { P, t (the newest close whose volume is here), rows (the readings of the newest READ closes, the last one P's newest; null: its volume is not here), next: what the running candle is read on from }
 */
export function forceHistory({ m1, m15, P }) {
  if (!P?.rows?.length || !m1?.length || !m15?.length) return null;
  const bars = P.H.bars, n = bars.length, i0 = Math.max(0, n - READ - NEED), byT = new Map(fives(m1.filter((b) => b.t >= bars[i0].t)).map((b) => [b.t, b]));
  const have = bars.slice(i0).filter((b) => byT.has(b.t)).map((b) => byT.get(b.t)), F = bars.map(hole); let k = i0;
  for (const f of forces(have, m15, bars[i0].t)) { while (bars[k].t !== f.t) k++; F[k] = f; }
  const mem = memories(bars, P.rows), rows = []; for (let i = Math.max(0, n - READ); i < n; i++) {
    if (!Number.isFinite(F[i].all)) { rows.push(null); continue; }
    const r = readAt(F, i, P.rows[i], mem[i], P.H.atr[i]), e = mem[i]?.e ?? -1;
    if (r.now && i - e <= 48) { const q = readAt(F, e, P.rows[e], mem[e], P.H.atr[e]); r.entry = { back: q.back, you: q.n.backYou, them: q.n.backThem, dip: [q.n.dipYou, q.n.them] }; } // its entry's dip and return stay on the line, as they were then
    rows.push(r);
  }
  const open = bars[n - 1].t + M5, normal = normalAt(m15, Math.floor(open / M15) * M15);
  return { P, t: have.at(-1)?.t ?? null, rows, next: { open, normal: Number.isFinite(normal) ? Math.exp(normal) / 3 : null } };
}

const tenths = (x) => (Number.isFinite(x) && x >= 0 ? Math.min(999, Math.round(10 * x)) : null);
const pair = (you, them) => (Number.isFinite(you) && Number.isFinite(them) ? [tenths(you), tenths(them)] : null);
/** The least share of the running candle that is read. */
export const FROM = 0.15;

/**
 * Every half second: the picture's words and whole numbers. H: forceHistory; R: the RSI line's own model (rsiModel), so both lines always speak of the same close; run: the running candle so far
 * { v, bv, share (of its five minutes) } or null. → { kind, word, dir, dev, ago, wait, push, dip, back, now: [your side's, the other's] force in tenths or null, words (each part's own), market (tenths) }
 *   kind: 'none' (no data) · 'wait' (that close's volume, or its M15 candle, is not here yet) · 'market' (no side, or the setup is over) · 'push' · 'dip' · 'back' · 'now'
 */
export function forceModel(H, R, run = null) {
  const blank = { kind: 'none', word: null, dir: 0, dev: false, ago: 0, wait: null, push: null, dip: null, back: null, now: null, market: null, words: { push: null, dip: null, back: null, now: null } };
  if (!H) return blank;
  const newest = H.P.rows.length - 1, last = H.rows.at(-1), T = H.P.rows[newest].t;
  if (!last) return H.t === T - M5 ? { ...blank, kind: 'wait', wait: 'M1', dir: R?.dir ?? 0 } : blank;
  if (H.P.waiting > 0) return { ...blank, kind: H.P.waiting > 1 ? 'none' : 'wait', wait: 'M15', dir: R?.dir ?? 0 };
  // what RSI says only for the running candle ("if it closes") changes nothing here but an entry's: its return is read so far
  const S = !R ? { state: 'none', dir: 0, ago: 0 } : R.dev && R.state !== 'entry' ? shownAt(H.P.rows) : R, dev = Boolean(R?.dev) && S.state === 'entry', r = S.state === 'entry' && !dev && S.ago ? H.rows.at(-1 - S.ago) : last, n = r?.n;
  if (!r) return blank;
  const out = { ...blank, dir: S.dir, market: tenths(last.n.market), push: pair(n.push, n.pushThem), dip: pair(n.dipYou, n.them), back: pair(n.backYou, n.backThem), now: pair(n.nowYou, n.nowThem), words: { push: r.push, dip: r.dip, back: r.back, now: r.now } }, say = (kind, word, more = {}) => (word ? { ...out, kind, word, ...more } : blank);
  if (!S.dir || S.state === 'none' || S.state === 'cancelled') return { ...say('market', last.market), dir: 0, push: null, dip: null, back: null, now: null };
  if (S.state === 'waiting') return say('push', r.push, { dip: null, back: null, now: null });
  if (S.state === 'pullback') return say('dip', r.dip, { now: null });
  if (S.state === 'entry' && !dev) return say('back', r.back, { ago: S.ago, now: null });
  if (S.state === 'entry') { // the running candle, were it to go on like this
    const all = run && run.share >= FROM && H.next.normal && run.v > 0 ? run.v / (H.next.normal * run.share) : NaN, d = run?.v > 0 ? (S.dir * (2 * run.bv - run.v)) / run.v : 0, you = all * (1 + d), them = all * (1 - d);
    const W = wholeDip(H), word = !Number.isFinite(all) || !Number.isFinite(W) ? 'soon' : d < 0 ? 'quiet' : you / W >= CUTS.back ? 'strong' : 'light';
    return { ...say('back', word, { dev: true, now: null }), back: pair(you, them), words: { ...out.words, back: word === 'soon' ? null : word, now: null } };
  }
  return say('now', r.now, { dip: pair(...(r.entry?.dip ?? [])), back: pair(r.entry?.you, r.entry?.them), words: { ...out.words, back: r.entry?.back ?? null } });
}
/** The other side's force in the dip up to the newest close, all of it (the running candle is the return). */
const wholeDip = (H) => H.rows.at(-1)?.n.whole ?? NaN;
