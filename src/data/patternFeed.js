import { hsReading } from '../analyzers/headShoulders.js';
import { flagReading } from '../analyzers/flags.js';
import { tripleReading } from '../analyzers/triples.js';
import { triangleReading } from '../analyzers/triangles.js';
import { pennantReading } from '../analyzers/pennants.js';

/*
 * The data of the chart patterns' engines other than the double tops' (src/analyzers/headShoulders.js,
 * flags.js, triples.js, triangles.js, pennants.js), read from what the page already has: no request, no
 * connection of its own.
 *  - The histories: made of the M5 engine's finished candles once per candle in the engine's context
 *    (src/data/timeframeEngine.js), so a pattern is born, confirmed, voided, failed or finished only
 *    when a candle closes.
 *  - The running M5 candle: only the developing readings follow it.
 * One pattern on the chart at a time:
 *  - a double top / bottom goes first, as it always did (when the double tops' reading has a pattern,
 *    none of these is shown), but for the one that has become a triple top: a triple in as strong a
 *    state whose tops hold both of the double's takes its place (`over` is true then: the double is not
 *    to be drawn);
 *  - else the stronger state of the engines (confirmed, armed, developing, then finished); of the same
 *    state a pennant goes before the flag on the same pole, and then the newer goes first.
 * Each engine's last reading of the same candle is kept, so a developing mark holds until the price
 * is clearly back (no flicker on the edge); a new candle starts afresh.
 */
const READ = Object.freeze({ hs: hsReading, flag: flagReading, triple: tripleReading, triangle: triangleReading, pennant: pennantReading });

export class PatternFeed {
  constructor() {
    this.prev = {};
    this.over = false;
  }

  /**
   * The picture's pattern ({ t, a, pat }: pat a reading of one of the engines, or null), or null: none
   * (no history yet). hs, flag, triple, triangle, pennant: the engines' histories of the finished
   * candles; running: the running M5 candle ({ h, l, c }); doubles: the double tops' reading of this
   * frame (src/data/doubleFeed.js), null none.
   */
  value({ running = null, doubles = null, ...histories } = {}) {
    const got = {};
    for (const [name, read] of Object.entries(READ)) {
      const H = histories[name] ?? null;
      got[name] = H ? read(H, running, this.prev[name]?.t === H.t ? this.prev[name] : null) : null;
    }
    this.prev = got;
    this.over = false;
    const base = Object.values(got).find(Boolean);
    if (!base) return null;
    const give = (pat) => ({ t: base.t, a: base.a, pat });
    if (doubles?.pat) { // a double top / bottom is on the chart: it goes first, unless it has become this triple
      this.over = became(got.triple?.pat, doubles.pat);
      return give(this.over ? got.triple.pat : null);
    }
    return give(choose(Object.values(got).map((r) => r?.pat).filter(Boolean)));
  }
}

const RANK = Object.freeze({ confirmed: 0, armed: 1, dev: 2, done: 3, failed: 3, void: 3 });
/** The newest point of each kind of pattern, candles back. */
const NEWEST = Object.freeze({ hs: 'rs', flag: 'p2', tpl: 'p3', tri: 'x1', pen: 'x' });
/** How recent a pattern's newest event is: candles back (its end, its break, its newest point). */
const recent = (P) => Math.min(...[P.end, P.ci, P[NEWEST[P.kind]]].filter((x) => Number.isFinite(x)));

/** Whether the triple top T (or none) is what the double top D has become. */
const became = (T, D) => Boolean(T) && T.s === D.s && RANK[T.st] <= RANK[D.st] && [D.p1, D.p2].every((x) => [T.p1, T.p2, T.p3].includes(x));

/** The pattern shown of the engines' (one each, in the order above), or null. */
function choose(pats) {
  const pen = pats.find((P) => P.kind === 'pen'), twin = (P) => P.kind === 'flag' && pen && pen.st === P.st && pen.s === P.s && pen.p1 === P.p1;
  return pats.filter((P) => !twin(P)).reduce((x, y) => (!x || RANK[y.st] < RANK[x.st] || (RANK[y.st] === RANK[x.st] && recent(y) < recent(x)) ? y : x), null);
}
