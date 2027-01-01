import { rangeLean } from './rowLean.js';
import { trustOf } from './trust.js';
import { soonOf } from './trendSoon.js';
import { FIVE } from './five.js';

/*
 * The meter: which way each of the app's signals leans now, and how much. Pure. In: what the feeds say (src/main.js), what each timeframe says (src/data/timesFeed.js) and two bare numbers (raw). Out: what src/ui/meterDraw.js draws.
 *  - A signal is one number, −100 (all the way down) … +100 (all the way up); 0: it has nothing to say; null: not known. Each is read from its own engine's own words and numbers, by the plain rule beside it. The steps are reasoned, not
 *    fitted, and nothing here was tested against what price did afterwards (the owner's wish).
 *  - Seventeen say which way the market leans now: six of the table (TREND, STRUCTURE, LINE, RANGE, PATTERN, FOOTPRINT; all timeframes from M1 to H4 as one) and eleven of one number (MONEY, POWER, PLACE).
 *    Four more say by their very making the other way once price has run (RETURN). In one mean the two kinds would cancel each other out, so there are two answers: NOW and RETURN, each the plain mean of its signals that are known, one vote each.
 *  - Neither answer is a chance to win. SMC Confluence is not among the signals: it has its own place on the chart (the owner's wish). SETP, the pullback engine, and RANGE read CHoCH too, as their engines always did.
 */
export const BOXES = Object.freeze([
  { id: 'MONEY', of: ['WHAL', 'VOL', 'HITS', 'CLOS'] },
  { id: 'POWER', of: ['RSI', 'VOTE', 'SETP', 'CNDL'] },
  { id: 'PLACE', of: ['LEVL', 'BRK', 'LIQ'] },
  { id: 'RETURN', of: ['TEN', 'HEAT', '5MIN', 'DIV'] },
]);
/** The box that speaks against price's run by its very making: it has its own answer. */
export const BACK = 'RETURN';
/** The table's signals: each one vote, made of its rows' cells. */
export const TABLE = Object.freeze(['TREND', 'STRUCTURE', 'LINE', 'RANGE', 'PATTERN', 'FOOTPRINT']);
/** From here on a signal counts as leaning; the answers' own steps. */
export const COUNTS = 10, STEPS = Object.freeze({ lean: 12, strong: 35 });

const SMALL = ['M1', 'M5', 'M15'], cap = (v) => Math.max(-100, Math.min(100, Math.round(v))) || 0, known = (v) => v !== null && v !== undefined;
/** The mean of what is known; null: nothing is. */
const mean = (list) => { const k = list.filter(known); return k.length ? cap(k.reduce((s, v) => s + v, 0) / k.length) : null; };
const parts = (f) => { const p = SMALL.map((tf) => { const v = f(tf); return known(v) ? cap(v) : null; }); return { v: mean(p), p }; };

const LEVEL = { FRESH: 20, TESTED: 20, APPROACH: 35, TESTING: 50, RETEST: 60, BROKEN: 70, REJECT: 80, SWEPT: 100 };
const FLOW = { push: { light: 30, normal: 60, heavy: 100 }, dip: { weak: 80, held: 100, even: 0, strong: -60, asleep: 0 }, back: { strong: 100, quiet: 70, light: 30, soon: 50 }, now: { on: 80, less: 30 } };

/** The signals of one number: → { v, p: its M1, M5 and M15 (or none) }, null: not known. m: the feeds' values by the names src/main.js gives them; raw: { five, heat }. */
const RULES = {
  // the big traders' share, from 50; all the way at 75
  WHAL: (m) => (m.whale ? { v: cap(4 * m.whale.side * (m.whale.share - 50)) } : null),
  // the volume engine's word, on its setup's side; no setup: nothing to say
  VOL: (m) => { const x = m.flow; if (!x || x.kind === 'none' || x.kind === 'wait') return null; return { v: (x.dir || 0) * (FLOW[x.kind]?.[x.word] ?? 0) }; },
  // what came at the key level: held, to the level's own side; through it, to the other; as loud as what came
  HITS: (m) => (m.absorb ? parts((tf) => { const x = m.absorb[tf]; if (!x) return 0; const f = Math.min(100, 50 * x.force); return x.word === 'THROUGH' ? -x.side * Math.max(50, f) : x.word === 'UNSURE' ? 0 : x.side * f; }) : { v: 0, p: [0, 0, 0] }),
  // the chance which side the candle closes on, from 50
  CLOS: (m) => (known(m.odds) ? { v: cap(2 * m.odds.side * (m.odds.pct - 50)) } : { v: 0 }),
  // the mean of RSI 3, 7 and 14, from 50
  RSI: (m) => (m.rsi?.r ? { v: cap(2 * (m.rsi.r.reduce((s, x) => s + x, 0) / 3 - 50)) } : null),
  // of the Midline's indicators that vote, how many more say BUY
  VOTE: (m) => { const { buy, sell } = m.midline ?? {}; return known(buy) && known(sell) ? { v: buy + sell ? cap((100 * (buy - sell)) / (buy + sell)) : 0 } : null; },
  // the pullback engine's side, a quarter for each of its four questions that is answered yes
  SETP: (m) => {
    const x = m.rsi, d = x?.dir || x?.side || 0; if (!x) return null; if (!d || x.state === 'cancelled') return { v: 0 };
    return { v: ['entry', 'setup', 'running', 'weak'].includes(x.state) ? 100 * d : 25 * d * ((x.side && x.side === x.E ? 1 : 0) + (x.state === 'pullback' ? 1 : 0) + (x.power ? 1 : 0) + (x.candle ? 1 : 0)) };
  },
  // the newest engulfing candle, pin bar or star: fades in its twelve candles, nothing once it failed
  CNDL: (m) => { const x = m.engulfing?.pat; return { v: x && x.st !== 'failed' ? cap(100 * x.s * Math.max(0.1, 1 - x.at / 12)) : 0 }; },
  // a level under price holds it up, one over it holds it down: by its state, and its importance
  LEVL: (m) => { const x = m.level; if (x === undefined) return null; return { v: x ? cap((x.d < 0 ? 1 : -1) * LEVEL[x.st] * (0.4 + 0.2 * x.str)) : 0 }; },
  // the last break of a key level: HELD its way, FAKE the other way, in between by its closes
  BRK: (m) => { const x = m.breaks?.[0]; if (!x) return { v: 0 }; return { v: x.word === 'FAKE' ? -100 * x.side : x.word === 'HELD' ? 100 * x.side : cap((100 * x.side * (x.n + 1)) / 7) }; },
  // the chance which liquidity comes first, from 50
  LIQ: (m) => (known(m.liquidity) ? { v: cap(2 * m.liquidity.side * (m.liquidity.pct - 50)) } : { v: 0 }),
  // how many more of the ten say one side; all the way at four
  TEN: (m) => (known(m.ten?.net) ? { v: cap(25 * m.ten.net) } : null),
  // against the run, all the way when it is hot
  HEAT: (m, raw) => (known(raw?.heat) ? { v: cap(-100 * raw.heat) } : null),
  // the five-minute model's bare number; all the way at its STRONG
  '5MIN': (m, raw) => (known(raw?.five) ? { v: cap((100 * raw.five) / FIVE.strong) } : null),
  // the divergence's own %, half while it is unsure
  DIV: (m) => (m.divRows ? parts((tf) => { const x = m.divRows[tf]; return known(x) ? (x.d ? x.d * x.pct * (x.sure ? 1 : 0.5) : 0) : null; }) : null),
};

/** The newest break of a structure (structureOf's internal or external): { dir, kind: 'BOS' (it confirms the direction) or 'CHoCH' (the turn is not confirmed yet), age: candles ago, whip: it came right after another CHoCH }, or null: none, or not known. */
export function breakOf(x) {
  const side = (d) => (d === 1 || d === -1 ? d : 0), choch = side(x?.choch), bos = side(x?.bos), age = (n) => (Number.isFinite(n) && n >= 0 ? Math.min(99, Math.round(n)) : null);
  if (!choch) return bos ? { dir: bos, kind: 'BOS', age: age(x.bosAge), whip: false } : null;
  const sure = bos === choch && !(Number.isFinite(x.bosT) && Number.isFinite(x.chochT) && x.bosT < x.chochT);
  return { dir: choch, kind: sure ? 'BOS' : 'CHoCH', age: age(sure ? x.bosAge : x.chochAge), whip: !sure && x.run >= 2 };
}

/** The shapes that only M5's own engines draw on the chart, by the Pattern Engine's codes (a triangle: by its form). */
const SHAPES = Object.freeze({ dbl: 'DBL', tpl: 'TPL', hs: 'H&S', flag: 'FLAG', pen: 'PENN', eng: 'ENG', pin: 'PIN', star: 'STAR', in: 'INS' }), ALIVE = Object.freeze(['form', 'ready', 'done']);
/** They as { code, dir, st }, the first first (a double, a triple, a head & shoulders: s +1 is the top; a triangle and an inside bar: no side). */
function shapesOf(m) {
  return [[m.doubles?.pat, 'dbl'], [m.patterns?.pat], [m.engulfing?.pat], [m.inside?.pat]].filter(([p]) => p && !['failed', 'void'].includes(p.st))
    .map(([p, own]) => { const kind = own ?? p.kind; return { code: kind === 'tri' ? (['rise', 'fall'].includes(p.form) ? 'WDG' : 'TRI') : SHAPES[kind], dir: ['dbl', 'tpl', 'hs'].includes(kind) ? -p.s : ['tri', 'in'].includes(kind) ? 0 : p.s, st: 'done' }; }).filter((x) => x.code);
}
/**
 * What is told of a timeframe's pattern P beside its code: { name, yes (the price that confirms it), no (the one that ends it), over: price is beyond the first now, edges ([upper, lower]: what one without a side waits for),
 * also: a second pattern { code, dir, st } or null }; null: there is none. shapes: M5's own (shapesOf), which come before the engine's second; price: the price now.
 */
function detailOf(P, shapes, price) {
  const is = P && ALIVE.includes(P.st), other = (x) => x.code !== P.code || (x.dir !== 0 && x.dir !== P.dir), own = is ? shapes.find(other) : shapes[0]; if (!is && !own) return null;
  const at = (p) => (is && Number.isFinite(p) ? Math.round(p) : null), yes = at(P?.trig), no = at(P?.out), pair = yes !== null && no !== null, two = is && !pair && P.edges?.every(Number.isFinite) ? P.edges.map(Math.round) : null, also = is ? own ?? P.also ?? null : own;
  return { name: is ? P.name ?? P.code : null, yes: pair ? yes : null, no: pair ? no : null, over: pair && P.dir !== 0 && (Number.isFinite(price) ? P.dir * (price - P.trig) > 0 : P.st === 'done'), edges: two, also: also && { code: also.code, dir: also.dir, st: also.st } };
}

/** A timeframe's column: its cells, and how each of the table's signals leans there (−100 … +100, null: not known). shapes, price: detailOf's. */
function column({ id }, t, pattern, foot, shapes = [], price = null) {
  const depths = ['micro', 'middle', 'main'], T = t?.trend, trend = Object.fromEntries(depths.map((d) => [d, T ? trustOf(T[d]) : null])), soon = id === 'M5' && T ? soonOf(T.main) : null; // (the next 30 minutes: only M5's was learnt)
  const P = pattern ?? t?.pattern ?? null, patt = P && P.st !== 'wait' ? { code: P.code, dir: P.dir, st: P.st } : null, F = foot ?? null, two = (pct) => (known(pct) ? 2 * (pct - 50) : null);
  const leans = {
    TREND: T ? mean(depths.map((d) => (Number.isFinite(T[d]?.up) ? 100 * (T[d].up - T[d].down) : null))) : null, STRUCTURE: two(t?.score), LINE: two(t?.line), RANGE: two(t?.range),
    PATTERN: patt ? cap(100 * P.dir * (P.q || 0)) : null, FOOTPRINT: F ? cap(F.side * Math.min(100, 60 * F.z)) : null, // (z: how many times the usual; at 1.7 times the column was at its brightest)
  };
  return {
    id, v: mean(TABLE.map((k) => leans[k])), leans, trend, soon: soon && { side: soon.side, p: soon.p }, I: breakOf(t?.structure?.internal), E: breakOf(t?.structure?.external), score: t?.score ?? null, line: t?.line ?? null, range: t?.range ?? null,
    pattern: patt, detail: detailOf(P, shapes, price), foot: F && { share: F.share, side: F.side, stuck: F.stuck },
  };
}

/** The plain mean of some signals and how many lean each way: { v (null: none is known), side, strong, up, down, still }. */
export function answer(list) {
  const has = list.filter(known), v = mean(has), up = has.filter((x) => x >= COUNTS).length, down = has.filter((x) => x <= -COUNTS).length;
  return { v, side: v === null || Math.abs(v) < STEPS.lean ? 0 : Math.sign(v), strong: v !== null && Math.abs(v) >= STEPS.strong, up, down, still: has.length - up - down };
}

/**
 * m: what the feeds say, by the names src/main.js gives them; times: TimesFeed's value; raw: { five: the five-minute model's sum, heat: how hot the run is }, null: not known. →
 *   { live, now, back: answer()'s, boxes: { WHAL: { v, p }, … }, table: { TREND: v, … }, times: [column()'s, M1 first], key: the key level { price, st, side: +1 under price, touch: % or null } or null,
 *     patterns: { up, down }: on how many timeframes there is a pattern to that side (null: not live), vol: as it came (how restless), move: ± % in 15 minutes, event: { name, m } or null }
 * Not live: nothing is known.
 */
export function leanMeter(m, times = {}, raw = {}) {
  const live = m?.live === true, cells = (tf) => m.patternScore?.cells?.find((c) => c.tf === tf) ?? null, foot = (tf) => (m.foot && m.foot.word !== 'WAIT' ? m.foot.cells?.find((c) => c.id === tf) ?? null : null);
  const cols = ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4'].map((id) => (live ? column({ id }, times[id], cells(id), foot(id), id === 'M5' ? shapesOf(m) : [], m.patternScore?.focus?.now ?? null) : column({ id }, null, null, null)));
  const boxes = Object.fromEntries(BOXES.flatMap((b) => b.of).map((id) => { const x = live ? RULES[id](m, raw) : null; return [id, { v: x ? x.v : null, p: x?.p ?? null }]; }));
  const table = Object.fromEntries(TABLE.map((k) => [k, mean(cols.map((c) => c.leans[k]))])), P = m?.patternScore, F = m?.foot;
  if (live) {
    if (P?.kind === 'side' && known(P.score)) table.PATTERN = cap(P.dir * P.score); // (the Pattern Engine's own answer, when it has one)
    table.FOOTPRINT = F && F.word !== 'WAIT' ? cap((100 * F.side * (F.level ?? 0)) / 3) : null; // (a third for each of its plate's three bars)
  }
  const many = (d) => cols.filter((c) => ALIVE.includes(c.pattern?.st) && c.pattern.dir === d).length;
  const said = [...Object.values(table), ...BOXES.filter((b) => b.id !== BACK).flatMap((b) => b.of.map((id) => boxes[id].v))], L = live ? m.level : null;
  return {
    live, now: answer(said), back: answer(BOXES.find((b) => b.id === BACK).of.map((id) => boxes[id].v)), boxes, table, times: cols.map(({ leans, ...c }) => c),
    key: L ? { price: Math.round(L.price), st: L.st, side: L.d < 0 ? 1 : -1, touch: known(m.touch) ? m.touch : null } : null,
    patterns: live ? { up: many(1), down: many(-1) } : null, vol: live ? m.vol ?? null : null, move: live && m.move ? Math.round((1000 * m.move.far) / m.move.p) / 10 : null, event: live && m.event ? { name: m.event.name, m: m.event.m } : null,
  };
}
