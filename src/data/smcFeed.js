import { world, withEth, withMinutes, minutesOf, quartersOf, smcRun, smcAt, minuteMatters, featuresOf } from '../analyzers/smcConfluence.js';
import { MS } from '../analyzers/smcContext.js';
import { boardsOf, holdLevel, readLevel } from '../analyzers/levels.js';
import { trendlineHistory, trendlineReading } from '../analyzers/trendlines.js';
import { eventAt, eventsOf } from '../analyzers/eventClock.js';
import { buildContext } from '../session/context.js';
import { mergeCandles, STRUCTURE_KEPT, STRUCTURE_AFTER_CLOSE_MS } from './structureFeed.js';
import { askJson } from './midlineFeed.js';
import { parseKline } from '../core/utils.js';
import { CONFIG } from '../config.js';

/*
 * The data of SMC Confluence (src/analyzers/smcConfluence.js).
 *  - The finished M1 and M15 candles the E / I structure feed keeps, and the M5 engine's finished ones (its context), only read. The newest M5 candle is put together from the exchange's five M1 candles, as in
 *    src/data/patternScoreFeed.js: the M5 engine's own is built from live trades and may open a cent away until it is downloaded.
 *  - Worked out once an M5 candle, when the candles that closed with the last one have all come (some seconds after the close), and once more at an M1 close only while price is in a setup's zone. Between those the last answer
 *    is read. A close is worked out in two or three short steps, half a second apart, not in one long one. Only the new close is gone through; after a reload the last 16 hours are, once, and the answer is the same.
 *  - What another feed has worked out of the very same candles is read, not worked out again (the breaks, the key level, the trendlines, the untouched pools): only its kept result. No other feed's value() is called.
 *  - Two requests of its own, both the exchange's public candles, without a key: ETHUSDT's M5 candles (SMT divergence), once an M5 candle, and BTCUSDT's daily ones (last week's and last month's high and low), when the page
 *    opens and once a day. What does not come is not known (MISSING), and the rest goes on without it.
 *  - A timeframe's candle that does not come: the last answer stays a minute, then it is not known. An error in here is this feed's alone: the chart goes on without it.
 */
export const SMC_LATE_MS = 60_000;
/** One request may take so long. */
export const SMC_ASK_MS = 10_000;
/** After a failure a source is asked again at the next candle, then ever more seldom, at least so often. */
export const SMC_LONGEST_MS = 3_600_000;
/** The steps of a close are so far apart at least: never in one turn of the app's loop, which asks twice in it (for the picture and for the sound). */
export const SMC_STEP_MS = 100;
const HALF = MS.M5 / 2;

/** Finished candles of one symbol and timeframe, asked for when one has closed: the whole of `keep` once, then only the new ones. */
export class CandleSource {
  constructor({ symbol, interval, ms, keep, ask = askJson, onChange = () => {} }) { Object.assign(this, { symbol, interval, ms, keep, ask, onChange, list: [], busy: false, failed: 0, due: 0, asked: null }); }

  /** Whether nothing more is to come for the M5 close T: the candle that closed last by then is there, or it could not be had. Asks for it when it is time, once a close. */
  settled(T, now) {
    const want = Math.floor(T / this.ms) * this.ms - this.ms; if (this.list.at(-1)?.t >= want) return true;
    if (this.busy || now < T + STRUCTURE_AFTER_CLOSE_MS) return false;
    if (this.asked === T || now < this.due) return true;
    this.asked = T; this.#load(want, now); return false;
  }

  async #load(want, now) {
    this.busy = true;
    try {
      const last = this.list.at(-1)?.t, limit = last === undefined ? this.keep + 1 : Math.min(this.keep + 1, (want - last) / this.ms + 3), path = `/api/v3/klines?symbol=${this.symbol}&interval=${this.interval}&limit=${limit}`;
      const fresh = (await this.ask(CONFIG.restHosts.map((host) => host + path), SMC_ASK_MS)).map(parseKline).filter((b) => b.t <= want); if (fresh.at(-1)?.t !== want) throw new Error('not there yet');
      this.list = mergeCandles(last !== undefined && fresh[0].t <= last + this.ms ? this.list : [], fresh, this.keep); this.failed = 0;
    } catch { this.failed++; this.due = now + Math.min(SMC_LONGEST_MS, MS.M5 * 2 ** (this.failed - 1)) - HALF; } finally { this.busy = false; this.onChange(); }
  }
}

/** The finished candles closed by T, the newest `keep`. */
const upTo = (list, ms, T, keep = STRUCTURE_KEPT) => {
  let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t + ms <= T) lo = m + 1; else hi = m; }
  return lo === list.length && lo <= keep ? list : list.slice(Math.max(0, lo - keep), lo);
};

/**
 * What the app's own engines say at an M5 close T, of these candles: { level(T), lines(T), news(T) }. kept: { level(T), lines(T) }, what is worked out already for a close (undefined: it is not); done: a Map, what was asked before.
 * undefined: too few candles to say anything.
 */
export function enginesOf({ m1, m5, m15 }, { kept = {}, done = new Map() } = {}) {
  const once = (what, T, make) => { const key = `${what}:${T}`; if (!done.has(key)) { const x = kept[what]?.(T); done.set(key, x === undefined ? make() : x); } return done.get(key); };
  return {
    level: (T) => once('level', T, () => {
      const one = upTo(m1, MS.M1, T), quarter = upTo(m15, MS.M15, T); if (one.length < 300 || quarter.length < 200) return undefined;
      const held = holdLevel(boardsOf({ m1: one, m15: quarter, ranges: buildContext({ openTime: T, candles: upTo(m5, MS.M5, T) }).range?.ranges ?? [] })); return held ? readLevel(held.level, held.board, null, null) : null;
    }),
    lines: (T) => once('lines', T, () => { const five = upTo(m5, MS.M5, T); return five.length < 60 ? undefined : trendlineReading(trendlineHistory(five), null); }),
    news: (T) => Boolean(eventAt(T, eventsOf(T))?.hot),
  };
}

/** What the picture shows of an answer: rounded and few, the same object until a close changes it. */
export function shownOf(a) {
  const { signal, full, stage, late, end, born, side, model, bull, bear, passed, matched, total, waits, veto, price, invalid, target, t1, tf } = a, whole = (p) => (p === null ? null : Math.round(100 * p) / 100);
  return Object.freeze({ signal, full, stage, late, end, born, side, model, bull, bear, passed, matched, total, waits, veto, tf, price: whole(price), invalid: whole(invalid), target: whole(target), t1: whole(t1), layers: a.layers.map(({ name, state }) => ({ name, state })),
    poi: a.poi && { kind: a.poi.kind, tf: a.poi.tf, side: a.poi.side, lo: whole(a.poi.lo), hi: whole(a.poi.hi), state: a.poi.state, born: a.poi.born }, sweep: a.sweep && { t: a.sweep.t, side: a.sweep.side }, place: Number.isFinite(a.place) ? Math.round(100 * a.place) : null });
}

export class SmcFeed {
  /** structures: the E / I structure feed (its kept candles); scores, levels, liquidity: the feeds whose kept results are read when they are of the same candles; now(): exchange time; ask: the network (tests); onChange: a request has come back. */
  constructor({ structures = null, scores = null, levels = null, liquidity = null, now = Date.now, ask = askJson, onChange = () => {} } = {}) {
    Object.assign(this, { structures, scores, levels, liquidity, now });
    this.eth = new CandleSource({ symbol: 'ETHUSDT', interval: '5m', ms: MS.M5, keep: STRUCTURE_KEPT, ask, onChange });
    this.days = new CandleSource({ symbol: CONFIG.symbol, interval: '1d', ms: MS.D1, keep: 62, ask, onChange });
    this.done = new Map(); this.quarters = null; this.stepAt = -Infinity; this.half = null; this.run = null; this.last = null; this.broken = null;
  }

  /** live: the data is live; ctx: the M5 engine's context of its running candle, or null. → what the picture shows (shownOf), or null: not known, or not live. */
  value({ live = false, ctx = null } = {}) {
    const now = this.now(), T5 = ctx?.openTime; if (!live || !Number.isFinite(T5)) return null;
    const eth = this.eth.settled(T5, now), days = this.days.settled(T5, now);
    if (this.broken !== T5) {
      try { if (this.last?.T5 !== T5) this.#five(T5, ctx, { eth, days, now }); else this.#one(T5); } catch (e) { this.broken = T5; this.run = this.last = this.half = null; console.error('SMC Confluence', e); }
    }
    return this.last && now < this.#until() ? this.last.shown : null;
  }

  /** How long the last answer stands: a minute after the candle that would change it has closed. */
  #until() { const { T5, T, wake } = this.last; return (wake ? T + MS.M1 : T5 + MS.M5) + SMC_LATE_MS; }

  /** The candles as they were at the close T5, or null while one of these is not there. */
  #at(T5, ctx) {
    const { M1, M15 } = this.structures?.state ?? {}, m1 = M1?.candles, m15 = M15?.candles, own = ctx.closed, t = T5 - MS.M5; if (!m1?.length || !m15?.length || !own?.length) return null;
    const five = upTo(m1, MS.M1, T5, 5), quarter = Math.floor(T5 / MS.M15) * MS.M15 - MS.M15; if (five.length < 5 || five[0].t !== t || five[4].t !== T5 - MS.M1 || m15.at(-1).t !== quarter || own.at(-1).t !== t) return null;
    const sum = (k) => five.reduce((a, b) => a + b[k], 0), whole = { t, o: five[0].o, h: Math.max(...five.map((b) => b.h)), l: Math.min(...five.map((b) => b.l)), c: five[4].c, v: sum('v'), bv: sum('bv') }, mine = own.at(-1);
    return { m1, m15, m5: ['o', 'h', 'l', 'c'].every((k) => whole[k] === mine[k]) && Math.abs(whole.v - mine.v) <= 1e-6 * whole.v ? own : [...own.slice(0, -1), whole] };
  }

  /** What the other feeds keep of these very candles, looked up when it is asked for. */
  #kept(T5, ctx, { m1, m5, m15 }) {
    const history = (tf, list) => (this.scores?.histories?.[tf]?.list === list ? this.scores.histories[tf].history : undefined);
    return {
      histories: { M1: history('M1', m1), M5: history('M5', m5), M15: history('M15', m15) },
      pools: (T) => { const L = this.liquidity?.last; return T === T5 && L?.open === T5 && L.m15 === m15 && L.m5 === m5 ? L.pools : undefined; },
      level: (T) => { const K = this.levels?.cache; return T !== T5 || K?.closeT !== T5 || !K.key.startsWith(`${T5}|${m15.at(-1).t}|`) ? undefined : K.held ? readLevel(K.held.level, K.held.board, null, null) : null; },
      lines: (T) => (T === T5 && ctx.tl && m5 === ctx.closed ? trendlineReading(ctx.tl, null) : undefined),
    };
  }

  /**
   * The M5 close T5, in short steps, one in a turn of the app's loop: what only the M15 candles say (after an M15 close), everything the candles hold, and then the answer. The first two are mostly done while ETH's candle is on its way.
   * eth, days: nothing more is to come of that request.
   */
  #five(T5, ctx, { eth, days, now }) {
    if (Math.abs(now - this.stepAt) < SMC_STEP_MS) return;
    if (this.half?.T5 !== T5) {
      const lists = this.#at(T5, ctx); if (!lists || !days) return;
      const { histories, pools, ...kept } = this.#kept(T5, ctx, lists); this.stepAt = now;
      if (this.quarters?.list !== lists.m15) { this.quarters = quartersOf(lists.m15, histories.M15); return; }
      this.done = new Map([...this.done].filter(([key]) => +key.split(':')[1] > T5 - MS.D1));
      this.half = { T5, W: world({ ...lists, days: this.days.list.length ? this.days.list : null, histories, quarters: this.quarters, pools, ...enginesOf(lists, { kept, done: this.done }) }) }; return;
    }
    if (!eth) return;
    const { W } = this.half; this.half = null; this.#say(withEth(W, this.eth.list), T5, T5); this.#one(T5); // (a page opened in the middle of the candle: the M1 closes since)
  }

  /** The M1 closes since the last answer, while they can change it. */
  #one(T5) {
    const m1 = this.structures.state.M1.candles, T = Math.min(m1.at(-1).t + MS.M1, T5 + MS.M5 - MS.M1); if (!this.last.wake || T <= this.last.T) return;
    const kept = this.scores?.histories?.M1; this.#say(this.last.W.m1 === m1 ? this.last.W : withMinutes(this.last.W, minutesOf(m1, kept?.list === m1 ? kept.history : null)), T5, T);
  }

  #say(W, T5, T) {
    this.run = smcRun(W, T, this.run); const answer = smcAt(W, T, this.run);
    this.last = { T5, T, W, answer, shown: answer && shownOf(answer), wake: Boolean(this.run) && minuteMatters(this.run, T) };
  }

  /** The signal that is NEW, as it was last given or raised: { setup, side, grade, t: the close it was }, or null. For the sound (src/ui/sound.js), which plays it in that close's first minute only. */
  news() { const a = this.last?.answer, step = a?.steps?.at(-1); return step && a.stage === 'NEW' ? { setup: a.setup, side: a.side, grade: step.grade, t: step.t } : null; }

  /** The latest answer whole, with every condition and layer: why it says what it says. null before the first. */
  explain() { return this.last?.answer ?? null; }

  /** Every feature of Smart Money Concepts at the last M5 close (smcConfluence.js FEATURES), for the list on the page: worked out when it is asked for, once an answer. null: nothing is known. */
  features() { const L = this.last; if (!L?.answer) return null; return (L.features ??= featuresOf(L.W, L.T5, L.answer)); }
}
