import { FlowBaselines, FLOW_MS, flowHistory, flowModel, flowPace } from '../analyzers/volume.js';
import { candleStart } from '../core/utils.js';

/*
 * The volume engine's data (src/analyzers/volume.js), read from what the page already has: no
 * request, no connection of its own. Only reads the other feeds, never changes them.
 *  - M5, M1 and M15: the finished official candles the E / I structure feed keeps
 *    (src/data/structureFeed.js, with their volume, taker buy volume and trade count). M5 is made of
 *    whole groups of five M1 candles, which add up to the official M5 candle exactly. The history
 *    is computed again only when a new candle arrives there (once a minute).
 *  - The running M5 candle's volume, for its pace: added up from the kept 1-second bars
 *    (src/store/secondStore.js), each second once (a kept second is complete and is not changed);
 *    every frame only the seconds since the last one are added. A second not known yet stops the
 *    sum there; while it is more than FLOW_SECONDS_LAG_MS behind, the pace is unknown and the last
 *    finished candle's RVOL is shown instead. The running candle is never a confirmed reading.
 * A timeframe whose finished candles are more than two candles old is unknown (as the E / I line).
 */
const { M1, M5, M15 } = FLOW_MS;
/** The kept 1-second bars must reach this close to now to give the running candle's pace (as the RSI engine's running M1). */
export const FLOW_SECONDS_LAG_MS = 6000;

export class VolumeFeed {
  /** structures: the E / I structure feed (its kept candles); seconds: the kept 1-second bars (src/store/secondStore.js). */
  constructor({ structures, seconds }) {
    this.structures = structures;
    this.seconds = seconds;
    this.baselines = new FlowBaselines();
    this.cache = null;
    this.running = null;
  }

  /** Whether a timeframe's newest finished candle is at most two candles old. */
  #fresh(id, ms, now) {
    const s = this.structures?.state?.[id];
    return s?.last != null && s.last >= candleStart(now, ms) - 2 * ms;
  }

  /** The history from the structure feed's M1 and M15 candles, computed once per newest finished pair. */
  #history() {
    const m1 = this.structures?.state?.M1, m15 = this.structures?.state?.M15;
    if (m1?.last == null || m15?.last == null) return null;
    const key = `${m1.last}|${m15.last}`;
    if (this.cache?.key !== key) this.cache = { key, H: flowHistory({ m1: m1.candles, m15: m15.candles, baselines: this.baselines }) };
    return this.cache.H;
  }

  /**
   * The running M5 candle's volume so far: { v, to } (to: the end of the seconds added), carried
   * on from the last call; restarted at a new candle.
   */
  #runningVolume(open, now) {
    let R = this.running;
    if (!R || R.open !== open) R = this.running = { open, to: open, v: 0 };
    const bars = this.seconds?.bars;
    if (!bars) return R;
    while (R.to + 1000 <= now) {
      const b = bars.get(R.to);
      if (!b) break;
      if (!b.empty) R.v += Number.isFinite(b.v) && b.v > 0 ? b.v : 0;
      R.to += 1000;
    }
    return R;
  }

  /** The running M5 candle's pace (flowPace), or null: too early in it, the seconds not known, no baseline. */
  pace(now, H) {
    const open = candleStart(now, M5);
    const R = this.#runningVolume(open, now);
    if (!H || R.to < now - FLOW_SECONDS_LAG_MS) return null;
    return flowPace(R.v, H.expected(open, M5), (R.to - open) / M5);
  }

  /** The picture's volume values (flowModel); null when unknown. now: the market's clock. */
  value({ now } = {}) {
    if (!Number.isFinite(now)) return null;
    let H = this.#history();
    if (H && H.t < candleStart(now, M5) - 2 * M5) H = null;
    const pace = this.pace(now, H);
    return flowModel(H, { pace, fresh: { M1: this.#fresh('M1', M1, now), M15: this.#fresh('M15', M15, now) } });
  }
}
