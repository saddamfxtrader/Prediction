import { hsReading } from '../analyzers/headShoulders.js';
import { flagReading } from '../analyzers/flags.js';

/*
 * The head & shoulders and flag engines' data (src/analyzers/headShoulders.js, src/analyzers/flags.js),
 * read from what the page already has: no request, no connection of its own.
 *  - The histories: hsHistory and flagHistory of the M5 engine's finished candles, made once per
 *    candle in the engine's context (src/data/timeframeEngine.js), so a pattern is born, confirmed,
 *    voided, failed or finished only when a candle closes.
 *  - The running M5 candle: only the developing readings follow it.
 * One pattern on the chart at a time: a double top / bottom goes first, as it always did (when the
 * double tops' reading has a pattern, none of these is shown); else the stronger state of the two
 * engines (confirmed, armed, developing, then finished), and of the same state the newer.
 * Each engine's last reading of the same candle is kept, so a developing mark holds until the price
 * is clearly back (no flicker on the edge); a new candle starts afresh.
 */
export class PatternFeed {
  constructor() {
    this.prevHs = null;
    this.prevFlag = null;
  }

  /**
   * The picture's head & shoulders or flag ({ t, a, pat }: pat a reading of hsReading or
   * flagReading, or null), or null: none (no history yet). hs, flag: the engines' histories of the
   * finished candles; running: the running M5 candle ({ h, l, c }); doubles: the double tops'
   * reading of this frame (src/data/doubleFeed.js), null none.
   */
  value({ hs = null, flag = null, running = null, doubles = null } = {}) {
    const a = hs ? hsReading(hs, running, this.prevHs?.t === hs.t ? this.prevHs : null) : null;
    const b = flag ? flagReading(flag, running, this.prevFlag?.t === flag.t ? this.prevFlag : null) : null;
    this.prevHs = a;
    this.prevFlag = b;
    const base = a ?? b;
    if (!base) return null;
    if (doubles?.pat) return { t: base.t, a: base.a, pat: null }; // a double top / bottom is on the chart: it goes first
    return { t: base.t, a: base.a, pat: choose(a?.pat ?? null, b?.pat ?? null) };
  }
}

const RANK = Object.freeze({ confirmed: 0, armed: 1, dev: 2, done: 3, failed: 3, void: 3 });
/** How recent a pattern's newest event is: candles back (its end, its break, its newest point). */
const recent = (P) => Math.min(...[P.end, P.ci, P.kind === 'hs' ? P.rs : P.p2].filter((x) => Number.isFinite(x)));

/** The pattern shown of a head & shoulders x and a flag y (either may be null). */
function choose(x, y) {
  if (!x || !y) return x ?? y;
  if (RANK[x.st] !== RANK[y.st]) return RANK[x.st] < RANK[y.st] ? x : y;
  return recent(y) < recent(x) ? y : x;
}
