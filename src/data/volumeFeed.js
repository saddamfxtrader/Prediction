import { FLOW_MS, FLOW_READ, flowHistory, flowModel, flowPace } from '../analyzers/volume.js';
import { candleStart } from '../core/utils.js';

/*
 * The volume engine's data (src/analyzers/volume.js). Only reads the other feeds, never changes them.
 *  - Spot: the finished M1 and M15 candles the E / I structure feed keeps (src/data/structureFeed.js); M5 is made of whole groups of five
 *    M1 candles, which add up to the official M5 candle exactly.
 *  - Futures: the finished M5 and M15 volumes of src/data/futuresFeed.js, added to the spot's.
 *  - The side and the setup: the RSI engine's judged closes and its line's own model (src/data/rsiFeed.js), so both lines speak of the same
 *    close. The candles are read once per new one; each half second only the picture's words are made of them.
 *  - The running M5 candle, only while the RSI line shows an entry that waits for its close: the kept 1-second bars
 *    (src/store/secondStore.js), each second once, and the futures' running candle.
 *
 * Which source a close is read from is settled once, when it is first shown, and stays: a word that was said is never said otherwise
 * later. Both markets when the futures' candles are here; if only the newest is still on its way the line waits for it, FLOW_FUTURES_MS at
 * most; without them spot alone. The next close may be read from the other source; the picture always names the one it is.
 */
const { M5 } = FLOW_MS;
/** The running candle's volume must be known up to this close to now. */
export const FLOW_SECONDS_LAG_MS = 6000;
/** How long after a close its futures candle is waited for. */
export const FLOW_FUTURES_MS = 20_000;
/** Closes whose source is remembered. */
const SETTLED = 4 * FLOW_READ;

export class VolumeFeed {
  /** structures: the E / I structure feed (its kept candles); seconds: the kept 1-second bars; futures: src/data/futuresFeed.js, or null. */
  constructor({ structures, seconds = null, futures = null }) {
    Object.assign(this, { structures, seconds, futures });
    this.read = { spot: null, both: null }; // the last history of each source, with what it was made of
    this.sources = new Map(); // a close's open time → 'both' | 'spot'
    this.running = null;
  }

  /** The history of one source, worked out once per new candle of it or of the RSI engine's. */
  #read(src, P) {
    const m1 = this.structures?.state?.M1, m15 = this.structures?.state?.M15, F = src === 'both' ? this.futures : null;
    if (m1?.last == null || m15?.last == null) return null;
    const of = [P, m1.candles, m15.candles, F?.five, F?.high], was = this.read[src];
    if (was && of.every((x, k) => x === was.of[k])) return was.H;
    const H = flowHistory({ m1: m1.candles, m15: m15.candles, P, futures: F && { five: F.five, high: F.high } });
    this.read[src] = { of, H };
    return H;
  }

  /** The source of the newest close T: 'both', 'spot', or null (its futures candle is on its way). Once known it is kept, for the closes before it that have none yet too. */
  #settle(T, P, now) {
    const F = this.futures;
    let src = this.sources.get(T);
    if (src) return src;
    if (F?.five.has(T) && this.#read('both', P)?.rows.at(-1)) src = 'both';
    else if (F?.loading || (F?.last === T - M5 && now < T + M5 + FLOW_FUTURES_MS)) return null;
    else src = 'spot';
    for (const { t } of P.rows.slice(-FLOW_READ)) if (!this.sources.has(t)) this.sources.set(t, src);
    if (this.sources.size > SETTLED) this.sources = new Map([...this.sources].slice(-SETTLED));
    return src;
  }

  /** What the picture is made of: the newest closes, each read from its own source. */
  #history(P, now) {
    const spot = this.#read('spot', P), rows = P.rows, T = rows.at(-1).t, F = this.futures;
    if (!spot) return null;
    const hoped = F && (F.loading || F.last >= T - M5) ? 'both' : 'spot';
    if (!spot.rows.at(-1) || P.waiting) return { ...spot, src: this.sources.get(T) ?? hoped };
    const src = this.#settle(T, P, now);
    if (!src) return { ...spot, src: hoped, late: 'FUT' };
    const from = rows.slice(-spot.rows.length).map((r) => this.sources.get(r.t)), H = src === 'both' ? this.#read('both', P) : spot;
    if (from.every((x) => x === src)) return H;
    const other = src === 'both' ? spot : this.#read('both', P);
    return { ...H, rows: from.map((x, k) => (x === src ? H : other)?.rows[k] ?? null) };
  }

  /** The running M5 candle's spot volume so far, out of the kept seconds: { v, bv, to (the end of the seconds added) }, carried on from the last call. */
  #seconds(open, now) {
    let R = this.running;
    if (R?.open !== open) R = this.running = { open, to: open, v: 0, bv: 0 };
    const bars = this.seconds?.bars;
    while (bars && R.to + 1000 <= now) {
      const b = bars.get(R.to);
      if (!b) break;
      if (!b.empty) { R.v += b.v > 0 ? b.v : 0; R.bv += b.bv > 0 ? b.bv : 0; }
      R.to += 1000;
    }
    return R;
  }

  /** The running candle opening at `open` so far (flowPace) of the source src, or null: not known up to now. */
  pace(now, open, src) {
    if (candleStart(now, M5) !== open) return null;
    const S = this.#seconds(open, now), F = src === 'both' ? this.futures?.running : null, parts = [{ ...S, at: S.to }];
    if (src === 'both') parts.push(F?.t === open ? F : null);
    return flowPace(parts.map((p) => (p && p.at >= now - FLOW_SECONDS_LAG_MS ? { v: p.v, bv: p.bv, share: (p.at - open) / M5 } : null)));
  }

  /**
   * The picture's volume values (flowModel); null without a clock. now: the market's clock; judged: the RSI engine's judged closes
   * (src/data/rsiFeed.js last.judged) or null; rsi: its line's model or null.
   */
  value({ now, judged = null, rsi = null } = {}) {
    if (!Number.isFinite(now)) return null;
    const H = judged?.rows?.length ? this.#history(judged, now) : null;
    return flowModel(H, rsi, H && rsi?.dev && rsi.state === 'entry' ? this.pace(now, H.next.open, H.src) : null);
  }
}
