/*
 * The market score: everything the app's engines say at one moment put together into three whole numbers, Bull %, Bear % and Neutral %, 100 in all.
 * Pure and stateless: the engines' words in (src/data/marketScoreFeed.js gathers them, all of closed candles), the numbers and their ledger out.
 *
 * It describes, it does not foretell: the numbers are the weight of the evidence now, never a chance to win and never a signal. That M5's three
 * lines and the trend card agree has been measured: a five-minute bet with them was right 46.3 % of the time (research/paper/README.md).
 *
 * Every engine's word becomes a piece of evidence of one family:
 *   d      its side and how plainly: +1 all bull … −1 all bear, 0 none
 *   r      how far it can be relied on now: clear or not, new or old, 0 … 1
 *   state  READY    it was read; without a side (d 0) it speaks for Neutral
 *          SILENT   an engine of events (MOMENTUM, VOLUME, PATTERN) with nothing to say now: it speaks for nobody, not for Neutral either
 *          MISSING  not known: left out, and the coverage falls
 *   u      the discount of an event another piece of evidence already tells
 * With m = family × share × u, over the READY ones:
 *   B = Σ m·r·max(d, 0)    S = Σ m·r·max(−d, 0)    N = Σ m·(1 − r·|d|)    D = B + S + eta·N + K
 *   Bull = 100·B / D and Bear = 100·S / D, each rounded by itself; Neutral is what is left of 100.
 * So a fight (both sides high) and a quiet market (Neutral high) never look alike; what is unclear goes to Neutral and is not lost; and the same market
 * upside down gives exactly the same numbers with Bull and Bear changed over. Because of K no side ever passes 91.
 *
 * With a main trend (facts.main, the one DIP has: src/analyzers/dip.js) a small move against it is a pullback, not the other side's strength: what M1, M5
 * and M5's patterns say against it goes to Neutral, and `back` tells how many of Neutral's points that is. M15, H1, the Structure Score (one number of three
 * timeframes), the key level, FLOW, RSI, DIP and the five-minute call count against it as ever. Without a main trend nothing is different.
 * The main trend and a pullback are what is there now, not a call to enter: what came of entering on them is in research/pullback/README.md.
 *
 * The weights are a judgement, not a measurement. Two things were set from how the engines speak on real candles, never from what the price did
 * next: the Structure Score's full scale (`full`: it leaves 50 by more than 30 in one minute of ten at the most), and `lit`.
 */
const freeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o); };

/** Every number of the score. */
export const MARKET = freeze({
  eta: 0.5, K: 0.1,
  /** Under this share of the weights known: no numbers. */
  coverage: 0.8,
  /** The same event told again (u). */
  same: 0.5,
  /** Which number stands out (litOf): the biggest, `clear` before the next; none in a fight: Bull and Bear both `fight` or more and less than `clear` apart. */
  lit: { clear: 5, fight: 25 },
  family: { TREND: 0.28, STRUCTURE: 0.24, LOCATION: 0.16, MOMENTUM: 0.18, VOLUME: 0.08, PATTERN: 0.06 },
  /** The depths' sides added up; r by the phase of the deepest one that has a side; `fast`: see marketEvidence; `hour`: the least r of H1's two averages. */
  trend: { share: { M1: 0.18, M5: 0.4, M15: 0.32, H1: 0.1 }, depth: { micro: 0.2, middle: 0.3, main: 0.5 }, phase: { weakening: 0.7, ending: 0.4 }, fast: 0.5, hour: 0.2 },
  /** The score's side is whole at 50 ± full; `step`: r by its strength. A break: its scope, its kind (`whipsaw`: CHoCH after CHoCH), half its age's part gone after `half` candles, never under `stands`: a structure stands until it is broken. */
  structure: { score: 0.5, full: 30, step: [0, 0.6, 0.8, 1], share: { M1: 0.1, M5: 0.22, M15: 0.18 }, scope: { E: 0.6, I: 0.4 }, BOS: 1, CHoCH: 0.6, whipsaw: 0.4, half: { I: 12, E: 30 }, stands: 0.6 },
  range: { share: { M1: 0.08, M5: 0.2, M15: 0.12 }, failed: 0.5, half: 12 },
  line: { share: { M1: 0.07, M5: 0.175, M15: 0.105 }, holds: 0.4, touch: { forming: 0.4, active: 0.8, strong: 1 }, unsure: 0.6, half: 12 },
  /** `far`: ATRs from the level at which it says nothing any more. */
  key: { share: 0.25, say: { BROKEN: 0.8, RETEST: 0.8, SWEPT: 1, REJECT: 1, TESTING: 0.6, APPROACH: 0.4, TESTED: 0.3, FRESH: 0.3 }, far: 3 },
  momentum: { share: { RSI: 0.3, DIP: 0.25, FIVE: 0.45 }, rsi: { setup: 0.6, entry: 0.9 }, dip: { plain: 0.7, strong: 0.9 }, five: [0.3, 0.6, 0.9] },
  /** The volume's words, for the side of the RSI setup it speaks of. */
  flow: { push: { heavy: 0.8, normal: 0.3, light: 0 }, dip: { weak: 0.6, held: 0.4, even: 0, asleep: 0, strong: -0.6 }, back: { strong: 0.8, quiet: 0.3, light: 0 }, now: { on: 0.5, less: -0.3 }, r: { both: 0.8, spot: 0.6 } },
  pattern: { confirmed: 1, fresh: 0.7, armed: 0.4, done: 0.4, failed: -0.5, half: 12 },
  /** What has no side of its own: r of the breakouts in a QUIET or SLOW market, of everything in a WILD one, of the trend's and the momentum's evidence on DON'T CHASE's side. */
  calm: 0.7, wild: 0.8, chase: 0.6,
  /** With a main trend: whose words against it are a pullback's (a timeframe's, a family's); what is left of the other families' r on DON'T CHASE's side; and from
      how many points of Neutral a pullback is said to run. */
  main: { pullback: ['M1', 'M5', 'PATTERN'], late: 0.8, shown: 5 },
});

const TFS = ['M1', 'M5', 'M15'];
const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
/** What is left of something `age` candles old: a half after `half`. */
const fade = (age, half, least = 0) => Math.max(least, 0.5 ** (Math.max(0, age ?? 0) / half));

/** Which of the three stands out: 'bull', 'bear', 'neutral', or null (too close to say, or a fight). */
export function litOf({ bull, bear, neutral }, P = MARKET) {
  if (![bull, bear, neutral].every(Number.isFinite)) return null;
  const { clear, fight } = P.lit, [a, b] = Object.entries({ bull, bear, neutral }).sort((x, y) => y[1] - x[1]);
  if (a[1] - b[1] < clear || (Math.min(bull, bear) >= fight && Math.abs(bull - bear) < clear)) return null;
  return a[0];
}

/**
 * The evidence added up: { bull, bear, neutral (whole numbers, 100 in all; null: too little is known), lit, back, coverage, B, S, N, D, ledger }.
 * evidence: [{ family, name, share, d, r, state, u, back }]; the ledger is the same list with each one's m and what it gave: b, s, n.
 * back: how many of Neutral's points are a pullback's (withMain).
 */
export function marketPercents(evidence, P = MARKET) {
  let B = 0, S = 0, N = 0, all = 0, known = 0, back = 0;
  const ledger = evidence.map((x) => {
    const m = P.family[x.family] * x.share, row = { ...x, m, b: 0, s: 0, n: 0 };
    all += m;
    if (x.state === 'MISSING') return row;
    known += m;
    if (x.state === 'SILENT') return row;
    row.m = m * (x.u ?? 1);
    const d = clip(x.d, -1, 1), r = clip(x.r, 0, 1);
    row.b = row.m * r * Math.max(d, 0);
    row.s = row.m * r * Math.max(-d, 0);
    row.n = row.m * (1 - r * Math.abs(d));
    B += row.b; S += row.s; N += row.n; back += row.m * (x.back ?? 0);
    return row;
  });
  const coverage = all ? known / all : 0, D = B + S + P.eta * N + P.K, out = { bull: null, bear: null, neutral: null, lit: null, back: 0, coverage, B, S, N, D, ledger };
  if (coverage < P.coverage - 1e-9) return out;
  out.bull = Math.round((100 * B) / D);
  out.bear = Math.round((100 * S) / D);
  out.neutral = 100 - out.bull - out.bear;
  out.lit = litOf(out, P);
  out.back = (100 * P.eta * back) / D;
  return out;
}

/**
 * The engines' words as evidence. facts (src/data/marketScoreFeed.js marketFacts), +1 always bull and −1 bear:
 *   main    the main trend: +1, −1, 0 none                                             fast: the trend card says FAST CHANGE
 *   trend   { M1, M5, M15 }: { micro, middle, main }, each { side, phase }, or null    hour: H1's EMA 9 over its EMA 21, in ordinary hours' moves, or null
 *   score   { bull (exact %), step (1 – 3) } or null
 *   breaks  { M1, M5, M15 }: the newest break of E and of I: [{ scope, kind, side, age, run }]
 *   range   { M1, M5, M15 }: { runs, out: { side, age, failed } or null }              lines: { … }: [{ side (its own), st, age (of its break), sure }]
 *   key     { role, st, d (ATR), str } or null      rsi { state, side } or null: not known      dip { side, kind, strong } or null      five { side, grade } or null
 *   flow    { kind, word, side, src } or null: not known      patterns [{ name, side, st, why, age }]      vol 0 – 5 or null
 * Ages in candles of their own timeframe, 0 the newest finished one.
 */
export function marketEvidence(f, P = MARKET) {
  const out = [], events = [], chase = f.dip?.kind === 'chase' ? f.dip.side : 0, calm = f.vol != null && f.vol <= 1 ? P.calm : 1;
  const put = (family, name, share, d, r) => { out.push({ family, name, share, d: d || 0, r: clip(r, 0, 1), state: 'READY', u: 1 }); };
  const none = (family, name, share, state = 'SILENT') => { out.push({ family, name, share, d: 0, r: 0, state, u: 1 }); };
  const event = (name, age, side) => { if (side) events.push({ name, age, side }); }; // of M5: the candle it happened on

  const T = P.trend;
  for (const tf of TFS) {
    const R = f.trend[tf], name = `Trend ${tf}`;
    if (!R) { none('TREND', name, T.share[tf], 'MISSING'); continue; }
    const d = Object.entries(T.depth).reduce((s, [k, w]) => s + w * R[k].side, 0), lead = [R.main, R.middle, R.micro].find((x) => x.side) ?? R.main;
    // a FAST CHANGE: M5's own Main says it already (it is `ending`); what else still holds with the side Main had counts half
    const late = tf !== 'M5' && f.fast && Math.sign(d) === f.trend.M5?.main.side;
    put('TREND', name, T.share[tf], d, (T.phase[lead.phase] ?? 1) * (late ? T.fast : 1));
  }
  if (f.hour == null) none('TREND', 'EMA H1', T.share.H1, 'MISSING');
  else put('TREND', 'EMA H1', T.share.H1, Math.sign(f.hour), clip(Math.abs(f.hour), T.hour, 1));

  const S = P.structure;
  if (!f.score) none('STRUCTURE', 'Structure Score', S.score, 'MISSING');
  else put('STRUCTURE', 'Structure Score', S.score, clip((f.score.bull - 50) / S.full, -1, 1), S.step[f.score.step]);
  for (const tf of TFS) {
    const name = `CHoCH / BOS ${tf}`, list = f.breaks[tf]; let d = 0, r = 0;
    for (const x of list) {
      const w = S.scope[x.scope] * (x.run >= 2 ? S.whipsaw : S[x.kind]) * fade(x.age, S.half[x.scope], S.stands);
      d += x.side * w;
      r += w;
    }
    put('STRUCTURE', name, S.share[tf], r ? d / r : 0, r);
    const last = list.reduce((a, b) => (!a || b.age < a.age ? b : a), null);
    if (tf === 'M5' && last) event(name, last.age, last.side);
  }

  for (const tf of TFS) {
    const name = `Range ${tf}`, { runs, out: o } = f.range[tf];
    if (runs || !o) { put('LOCATION', name, P.range.share[tf], 0, 1); continue; }
    const d = o.failed ? -P.range.failed * o.side : o.side;
    put('LOCATION', name, P.range.share[tf], d, fade(o.age, P.range.half) * calm);
    if (tf === 'M5') event(name, o.age, Math.sign(d));
  }
  for (const tf of TFS) { // a line that holds speaks for its own side, a broken one for the other
    const name = `Trendline ${tf}`; let d = 0;
    for (const l of f.lines[tf]) {
      if (P.line.touch[l.st]) { d += P.line.holds * l.side * P.line.touch[l.st]; continue; }
      d -= l.side * fade(l.age, P.line.half) * (l.sure ? 1 : P.line.unsure) * calm;
      if (tf === 'M5') event(name, l.age, -l.side);
    }
    put('LOCATION', name, P.line.share[tf], clip(d, -1, 1), 1);
  }
  if (!f.key) put('LOCATION', 'Key Level', P.key.share, 0, 1);
  else put('LOCATION', 'Key Level', P.key.share, ({ SUP: 1, RES: -1 }[f.key.role] ?? 0) * (P.key.say[f.key.st] ?? 0), (f.key.str / 3) * clip(1 - Math.abs(f.key.d) / P.key.far, 0, 1));

  const M = P.momentum;
  if (M.rsi[f.rsi?.state]) put('MOMENTUM', 'RSI Pullback', M.share.RSI, f.rsi.side, M.rsi[f.rsi.state]);
  else none('MOMENTUM', 'RSI Pullback', M.share.RSI, f.rsi ? 'SILENT' : 'MISSING');
  if (f.dip?.kind === 'dip') put('MOMENTUM', 'DIP', M.share.DIP, f.dip.side, f.dip.strong ? M.dip.strong : M.dip.plain);
  else none('MOMENTUM', 'DIP', M.share.DIP);
  if (f.five) put('MOMENTUM', '5 MIN', M.share.FIVE, f.five.side, M.five[f.five.grade]);
  else none('MOMENTUM', '5 MIN', M.share.FIVE);

  const words = P.flow[f.flow?.kind];
  if (words && f.flow.side) put('VOLUME', 'FLOW', 1, f.flow.side * (words[f.flow.word] ?? 0), P.flow.r[f.flow.src]);
  else none('VOLUME', 'FLOW', 1, f.flow ? 'SILENT' : 'MISSING');

  // the patterns there are share the family's weight: the plainest first, each next one half of the one before
  const G = P.pattern, found = f.patterns.filter((x) => G[x.st] && (x.st !== 'done' || x.why === 'hit')).map((x) => ({ ...x, d: x.side * G[x.st], r: fade(x.age, G.half) }))
    .sort((a, b) => Math.abs(b.d * b.r) - Math.abs(a.d * a.r)), whole = found.reduce((s, _, i) => s + 0.5 ** i, 0);
  if (!found.length) none('PATTERN', 'Patterns', 1);
  found.forEach((x, i) => { put('PATTERN', x.name, 0.5 ** i / whole, x.d, x.r); if (x.st === 'confirmed') event(x.name, x.age, x.side); });

  for (const x of out) {
    if (chase && Math.sign(x.d) === chase && (x.family === 'TREND' || x.family === 'MOMENTUM')) x.r *= P.chase; // what it takes goes to Neutral, never to the other side
    if (f.vol === 5) x.r *= P.wild;
  }
  // one event, one count: broken on the same M5 candle to the same side, the heaviest counts whole and the others half
  const piece = (e) => out.find((x) => x.name === e.name), weight = (x) => P.family[x.family] * x.share * x.r * Math.abs(x.d);
  const first = new Map();
  for (const e of events) { const k = `${e.age}|${e.side}`, was = first.get(k); if (!was || weight(piece(e)) > weight(was)) first.set(k, piece(e)); }
  for (const e of events) { const x = piece(e); if (first.get(`${e.age}|${e.side}`) !== x) x.u = P.same; }
  return f.main ? withMain(out, f, P) : out;
}

/** The evidence seen with the main trend: what is a pullback's goes to Neutral (x.back: how much of the piece that is); in DON'T CHASE all that speaks with the trend is lowered. */
function withMain(list, f, P) {
  const G = f.main, small = (k) => P.main.pullback.includes(k), chase = f.dip?.kind === 'chase' && f.dip.side === G;
  for (const x of list) {
    if (x.state !== 'READY' || !x.d) continue;
    if (Math.sign(x.d) === G) { if (chase && x.family !== 'TREND' && x.family !== 'MOMENTUM') x.r *= P.main.late; continue; } // (those two have P.chase already)
    if (small(x.family) || small(x.name.split(' ').at(-1))) { x.back = x.r * Math.abs(x.d); x.r = 0; }
  }
  return list;
}

/** The score of the engines' words: marketPercents of their evidence, with the main trend it was seen with and whether a pullback runs in it. */
export function marketScore(facts, P = MARKET) {
  const s = marketPercents(marketEvidence(facts, P), P), main = s.bull === null ? 0 : facts.main ?? 0;
  return { ...s, main, pullback: main !== 0 && s.back >= P.main.shown };
}
