import { doubleReading } from '../analyzers/doubles.js';

/*
 * The double top / bottom engine's data (src/analyzers/doubles.js), read from what the page already
 * has: no request, no connection of its own.
 *  - The history: doubleHistory of the M5 engine's finished candles, made once per candle in the
 *    engine's context (src/data/timeframeEngine.js, the same download the chart's candles come
 *    from), so a pattern is born, confirmed, voided, failed or finished only when a candle closes.
 *  - The running M5 candle: only the developing reading (a second top forming, the neckline giving
 *    way now, the tops given way now, back inside now, the move reached now) follows it.
 * The last reading of the same candle is kept, so a developing mark holds until the price is
 * clearly back (no flicker on the edge); a new candle starts afresh.
 */
export class DoubleFeed {
  constructor() {
    this.prev = null;
  }

  /**
   * The picture's double top / bottom (doubleReading: { t, a, pat }), or null: none (no history yet,
   * as before the engine's context of the running candle arrived). history: the engine's history of
   * the finished candles (doubleHistory); running: the running M5 candle ({ h, l, c }).
   */
  value({ history = null, running = null } = {}) {
    if (!history) {
      this.prev = null;
      return null;
    }
    const reading = doubleReading(history, running, this.prev?.t === history.t ? this.prev : null);
    this.prev = reading;
    return reading;
  }
}
