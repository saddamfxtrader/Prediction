import { LANES, STRETCH, stateOf, stretchHistory, stretchNow } from '../analyzers/stretch.js';
import { M1_MS } from '../analyzers/levels.js';
import { runningBar } from './divergenceFeed.js';

/*
 * The data of the four Stretch Channels (src/analyzers/stretch.js), for src/ui/stretchDraw.js.
 *  - Read from what the page already has: the M5 engine's finished candles, the M1 ones the E / I structure feed keeps (src/data/structureFeed.js) and the kept seconds of the running candles.
 *  - Its own request: the M1 candles before those, once after the page opens and again only after a gap (STRETCH_OLDER, two requests of 1000), from the same address. HEAT needs 961 M1 candles before every close it is told at, and that feed
 *    keeps 999: without them the channels AVG and HEAT would begin only a few candles ago. Until they have come, or when they do not, those begin later and nothing else changes.
 *  - Worked out once per M5 candle, when the M1 candle that closed with it has come too (a second or two): until then the candle that just closed is still told as the running one. What is final is the same after a reload.
 *  - What goes with the price (the value now, how far price is from a level, a divergence that develops) is told rounded, as it is shown, so a picture that says the same is not painted again.
 */
/** So many M1 candles before the kept ones are asked for; so many are kept in all. */
export const STRETCH_OLDER = 2000, STRETCH_KEPT = 3000;
/** A request that failed is made again after this. */
export const STRETCH_RETRY_MS = 60_000;
/** The M1 candle of an M5 close is waited for so long. */
export const STRETCH_LATE_MS = 20_000;
const M5 = 300_000, round = (x, n = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n || 0 : null); // (never −0)

/** How high a value's column is, with its side's sign: 0 normal, 0.3 caution, 0.6 at Extreme and up to 1 at twice that; null: not known. */
export function heightOf(lane, v) {
  if (!Number.isFinite(v)) return null;
  const s = stateOf(lane, v), k = Math.abs(s);
  return k ? round(Math.sign(s) * (k < 2 ? 0.3 : 0.6 + 0.4 * Math.min(1, Math.abs(v) / lane.extreme - 1))) : 0;
}

export class StretchFeed {
  /** structures: the E / I structure feed (its kept M1 candles); seconds: the store of 1-second bars; ask(from, to): the exchange's M1 candles; now(): exchange time; onChange: the older ones have come. */
  constructor({ structures = null, seconds = null, ask = null, now = Date.now, onChange = () => {} } = {}) {
    Object.assign(this, { structures, seconds, ask, now, onChange, seen: null, m1: [], older: 'none', due: 0, H: null, closed: null, from: null });
  }

  /** The M1 candles: the kept ones after those before them, without a gap. */
  #minutes() {
    const list = this.structures?.state?.M1?.candles ?? [];
    if (!list.length || list === this.seen) return this.m1;
    this.seen = list;
    const last = this.m1.at(-1)?.t, k = last === undefined ? -1 : list.findIndex((b) => b.t === last);
    if (k >= 0) { if (k < list.length - 1) this.m1 = [...this.m1, ...list.slice(k + 1)].slice(-STRETCH_KEPT); } else { this.m1 = list; this.older = 'none'; this.due = 0; }
    return this.m1;
  }

  /** The ones before them, asked for once. */
  async #ask() {
    if (!this.ask || this.older !== 'none' || !this.m1.length || this.now() < this.due) return;
    this.older = 'asked';
    const first = this.m1[0].t;
    try {
      const rows = (await this.ask(first - STRETCH_OLDER * M1_MS, first)).filter((b) => b.t < first);
      if (this.m1[0]?.t !== first) { this.older = 'none'; return; } // (a gap meanwhile: the kept ones are others now)
      let k = rows.length; while (k > 0 && rows[k - 1].t === first - (rows.length - k + 1) * M1_MS) k--; // (only those that join them)
      if (!rows.length || k === rows.length) throw new Error('they do not join');
      this.m1 = [...rows.slice(k), ...this.m1]; this.older = 'there'; this.closed = null; this.onChange();
    } catch { this.older = 'none'; this.due = this.now() + STRETCH_RETRY_MS; }
  }

  /** What the finished candles say, worked out anew when there is a new M5 candle or the older M1 ones have come. */
  #history(closed) {
    const m1 = this.#minutes(); this.#ask();
    if (!closed?.length || this.closed === closed) return this.H;
    const t = closed.at(-1).t, H = stretchHistory(closed, m1, { late: this.now() >= t + M5 + STRETCH_LATE_MS });
    if (H) { this.H = H; this.closed = closed; this.told = null; } else if (this.H && this.H.t < t - M5) this.H = null; // (an older one than the last but one: nothing)
    return this.H;
  }

  /**
   * closed: the M5 engine's finished candles, or null while they are being fetched (the last ones stay); price: now; live: the data is live. → null: nothing is known yet, else { t: the running candle's open time (the first one that is not told as closed),
   * lanes: [{ id, h: heightOf each finished candle, the newest last (null: not known), v: the value now as it is shown (RSI: 0 … 100), now: its column's height, up, mid, down: how far (%) price is from those levels (null: not known, or very far),
   * spells: [{ side, t0, t1, x, peak, times: how many times its Extreme, ended, after }], divs: [{ d, i, j, st }] (i, j: open times), gone: [{ t, side }] }] }.
   */
  value({ closed = null, price = null, live = false } = {}) {
    const H = this.#history(closed);
    if (!H) return null;
    const open = H.t + M5, now = this.now(), m1 = this.m1, bars = this.seconds?.bars, last = m1.at(-1)?.t;
    const run1 = live && last !== undefined ? runningBar({ m1, bars, open: last + M1_MS, ms: M1_MS, now }) : null, run5 = live ? runningBar({ m1, bars, open, ms: M5, now }) : null;
    const N = stretchNow(H, { m1, run1, run5, price: live ? price : null });
    this.told ??= LANES.map((lane, k) => { const L = H.lanes[k], at = (i) => H.C[i].t; return { h: L.x.map((v) => heightOf(lane, v)), spells: L.spells.map(({ v, ...s }) => ({ ...s, times: round(Math.abs(v) / lane.extreme, 1) })), divs: new Map(), gone: L.gone, at }; });
    return { t: open, lanes: LANES.map((lane, k) => {
      const T = this.told[k], n = N[lane.id], name = (q) => ({ d: q.d, i: T.at(q.i), j: q.j < H.C.length ? T.at(q.j) : open, st: q.st });
      return { id: lane.id, h: T.h, v: n.v === null ? null : round(n.v + lane.middle, lane.digits), now: heightOf(lane, n.v ?? NaN), up: round(n.up), mid: round(n.mid), down: round(n.down), spells: T.spells, divs: n.divs.map(name), gone: T.gone };
    }) };
  }
}

/** The same with its newest n candles alone, for the floating window (what lies before them is not drawn there). */
export function recentStretch(m, n) {
  if (!m) return m;
  const from = m.t - n * M5;
  return { t: m.t, lanes: m.lanes.map((l) => ({ ...l, h: l.h.slice(-n), spells: l.spells.filter((s) => s.t1 >= from), divs: l.divs.filter((q) => q.j >= from) })) };
}
export { LANES, STRETCH };
