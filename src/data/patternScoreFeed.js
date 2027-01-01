import { FRAMES, FEWEST, READ, readFrame, patternAnswer } from '../analyzers/patternScore.js';
import { hintOf } from '../analyzers/patternShapes.js';
import { mergeCandles, STRUCTURE_AFTER_CLOSE_MS } from './structureFeed.js';
import { askJson } from './midlineFeed.js';
import { candleStart, parseKline } from '../core/utils.js';
import { CONFIG } from '../config.js';

/*
 * The data of the Pattern Engine (src/analyzers/patternScore.js).
 *  - M1 and M15: the finished candles the E / I structure feed keeps (src/data/structureFeed.js); M5: the M5 engine's (its context). Only read. The newest M5 candle is put together from the exchange's five M1 candles, as the other
 *    feeds do: the engine's own is built from live trades and may be a cent off until it is downloaded. When those M1 candles do not come in LATE_MS it is read as it is, and stays so.
 *  - M30, H1 and H4: the exchange's public candles, without a key: READ of them once, when the data is first live, then only the new ones after each close. After a failure again in RETRY_MS, then ever more seldom.
 *  - A timeframe is read once, when its candle has closed; until the next close its reading is only looked up. Between closes only the running candles' hints are worked out, once in HINT_MS at most.
 *  - It always answers: before the first candles it says what it waits for, and while the data is not live the last answer with its age. Nothing is guessed: a timeframe whose candles are missing or more than two candles old says nothing.
 */
export const LATE_MS = 15_000, RETRY_MS = 10_000, LONGEST_MS = 1_800_000, HINT_MS = 1000, ASK_MS = 10_000;
/** What is asked for here, and by which name. */
export const ASKED = Object.freeze({ M30: '30m', H1: '1h', H4: '4h' });
const TFS = Object.keys(FRAMES), cents = (p) => (Number.isFinite(p) ? Math.round(100 * p) / 100 : null);

export class PatternScoreFeed {
  /** structures: the E / I structure feed (its kept candles); now(): exchange time; ask: the network (tests); onChange: a request has come back. */
  constructor({ structures = null, now = Date.now, ask = askJson, onChange = () => {} } = {}) {
    Object.assign(this, { structures, now, ask, onChange, reads: {}, seen: {}, answer: patternAnswer({}), hints: {}, hintAt: -Infinity, minute: null, liveAt: null, price: null, broken: null });
    this.sources = Object.fromEntries(Object.keys(ASKED).map((tf) => [tf, { list: [], busy: false, failed: 0, due: 0 }]));
  }

  /**
   * live: the data is live; ctx: the M5 engine's context of its running candle, or null; running: that candle ({ t, o, h, l, c }), or null. → what the card shows, never null:
   *   { kind, dir, score, word, sub, rival, cells: [{ tf, code, dir, st, q, name, trig, out, edges, also }] (the last five: as readFrame has them, in cents; not while it waits), focus: { name, dir, st, say, trig, out, edges, back, now } (null: M5 is not known), old: null while live, else the whole minutes since it was }
   */
  value({ live = false, ctx = null, running = null } = {}) {
    const now = this.now();
    if (live) {
      this.liveAt = now; if (Number.isFinite(running?.c)) this.price = running.c;
      try { this.#ask(now); this.#read(ctx, now); this.#hint(running, now); } catch (e) { if (this.broken !== e.message) console.error('Pattern Engine', e); this.broken = e.message; } // (its own trouble alone: the chart goes on)
    }
    return this.#shown(live ? null : this.liveAt === null ? 0 : Math.max(0, Math.floor((now - this.liveAt) / 60_000)));
  }

  /** The candles nobody else keeps: each timeframe once a close. */
  #ask(now) {
    for (const [tf, interval] of Object.entries(ASKED)) {
      const S = this.sources[tf], ms = FRAMES[tf], want = candleStart(now - STRUCTURE_AFTER_CLOSE_MS, ms) - ms, last = S.list.at(-1)?.t;
      if (S.busy || last >= want || now < S.due) continue;
      const limit = last === undefined ? READ + 1 : Math.min(READ + 1, (want - last) / ms + 3), path = `/api/v3/klines?symbol=${CONFIG.symbol}&interval=${interval}&limit=${limit}`; S.busy = true;
      this.ask(CONFIG.restHosts.map((host) => host + path), ASK_MS).then((rows) => {
        const fresh = rows.map(parseKline).filter((b) => b.t <= want); if (fresh.at(-1)?.t !== want) throw new Error('not there yet');
        S.list = mergeCandles(last !== undefined && fresh[0].t <= last + ms ? S.list : [], fresh, READ); S.failed = 0;
      }).catch(() => { S.failed++; S.due = this.now() + Math.min(LONGEST_MS, RETRY_MS * 2 ** (S.failed - 1)); }).finally(() => { S.busy = false; this.onChange(); });
    }
  }

  /** The finished M5 candles at the running one's opening T, or null while the last is on its way. */
  #five(ctx, now) {
    const T = ctx?.openTime, own = ctx?.closed; if (!Number.isFinite(T) || own?.at(-1)?.t !== T - FRAMES.M5) return null;
    const ones = this.structures?.state?.M1?.candles ?? []; let n = ones.length; while (n && ones[n - 1].t >= T) n--;
    const five = ones.slice(Math.max(0, n - 5), n); if (five.length < 5 || five[0].t !== T - FRAMES.M5 || five[4].t !== T - FRAMES.M1) return now >= T + LATE_MS ? own : null;
    const sum = (k) => five.reduce((q, b) => q + b[k], 0);
    return [...own.slice(-READ, -1), { ...own.at(-1), o: five[0].o, h: Math.max(...five.map((b) => b.h)), l: Math.min(...five.map((b) => b.l)), c: five[4].c, v: sum('v') }];
  }

  /** Reads the timeframes whose candle has closed since, and then what they say together. */
  #read(ctx, now) {
    const state = this.structures?.state, M5 = this.seen.M5 === ctx?.openTime - FRAMES.M5 ? null : this.#five(ctx, now), lists = { M1: state?.M1?.candles, M5, M15: state?.M15?.candles, ...Object.fromEntries(Object.keys(ASKED).map((tf) => [tf, this.sources[tf].list])) };
    let changed = false;
    for (const tf of TFS) {
      const list = lists[tf], ms = FRAMES[tf];
      if (list?.length >= FEWEST && list.at(-1).t !== this.seen[tf]) { this.seen[tf] = list.at(-1).t; this.reads[tf] = readFrame(list, ms); changed = true; }
      if (this.reads[tf] && this.reads[tf].t < candleStart(now, ms) - 2 * ms) { this.reads[tf] = null; changed = true; } // (too old to be told as now's)
    }
    if (changed) this.answer = patternAnswer(this.reads);
  }

  /** What the running candles hint at, in the timeframes without a living pattern. A bigger timeframe's running candle is put together from the finished M15 and M1 candles in it and the running M5 one. */
  #hint(running, now) {
    if (!Number.isFinite(running?.c) || Math.abs(now - this.hintAt) < HINT_MS) return;
    const c = running.c, start = candleStart(now, FRAMES.M1), was = this.minute?.t === start ? this.minute : { h: c, l: c }, quarter = candleStart(now, FRAMES.M15), { M1, M15 } = this.structures?.state ?? {};
    this.hintAt = now; this.minute = { t: start, h: Math.max(was.h, c), l: Math.min(was.l, c) }; this.hints = {};
    for (const tf of TFS) {
      const R = this.reads[tf], from = candleStart(now, FRAMES[tf]); if (!R || R.st === 'ready' || R.st === 'done' || R.t !== from - FRAMES[tf]) continue; // (or between a close and its candle)
      const inside = tf === 'M1' || tf === 'M5' ? [] : [...(M15?.candles ?? []).slice(-16).filter((b) => b.t >= from), ...(M1?.candles ?? []).slice(-15).filter((b) => b.t >= Math.max(from, quarter))], parts = [...inside, tf === 'M1' ? this.minute : running];
      const hint = hintOf(R.H, { h: Math.max(...parts.map((b) => b.h)), l: Math.min(...parts.map((b) => b.l)), c }); if (hint && (tf === 'M5' || !R.dir || hint.dir === R.dir)) this.hints[tf] = hint; // (a small cell never shows another side than the one that is counted for it)
    }
  }

  #shown(old) {
    const A = this.answer, M = this.reads.M5, now = this.price ?? M?.close, soon = this.hints.M5, share = (q) => Math.round(100 * q) / 100;
    const cells = TFS.map((tf) => {
      const R = this.reads[tf], hint = this.hints[tf]; if (!R) return { tf, code: '', dir: 0, st: 'wait', q: 0 };
      const more = { trig: hint ? null : cents(R.trig), out: hint ? null : cents(R.out), edges: R.edges?.map(cents) ?? null, also: R.also ?? null };
      return hint ? { tf, code: hint.code, dir: hint.dir, st: 'form', q: 0.3, name: hint.name, ...more } : { tf, code: R.code, dir: R.dir, st: R.st, q: share(R.q), name: R.name, ...more };
    });
    if (!M) return { kind: 'wait', dir: 0, score: null, word: A.word, sub: A.sub, rival: null, cells, focus: null, old };
    const gone = M.st !== 'ready' ? 0 : M.dir ? (M.dir * (now - M.trig) > 0 ? M.dir : 0) : now > M.edges[0] ? 1 : now < M.edges[1] ? -1 : 0; // (the running candle is through a trigger; its close is still to come)
    const say = soon ? 'FORMING' : A.kind === 'clash' ? `${A.rival} AGAINST` : gone ? 'BREAKS NOW' : M.st === 'none' ? '' : M.st === 'fail' ? 'FAILED' : !M.dir ? 'NO SIDE YET' : M.back ? 'BACK BEHIND' : M.st === 'done' ? 'CONFIRMED' : 'READY';
    const focus = { name: soon?.name ?? M.name, dir: soon ? soon.dir : M.dir, st: soon ? 'form' : M.st, say, trig: cents(M.trig), out: cents(M.out), edges: M.edges?.map(cents) ?? null, back: M.back, now: cents(now) };
    return { kind: A.kind, dir: A.dir, score: A.score, word: soon ? 'NOT YET' : A.word, sub: soon ? `M5 ${soon.code} FORMS` : A.sub, rival: A.rival, cells, focus, old };
  }

  /** The latest answer whole, with the points it is the sum of and every timeframe's reading: why it says what it says. */
  explain() { return { answer: this.answer, reads: this.reads }; }
}
