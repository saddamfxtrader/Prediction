import { TIMEFRAME_ORDER } from '../config.js';
import { sectionsFor, futuresRows, windowText } from '../ui/cards.js';
import { sectionBias, SECTION_ORDER } from './sectionBias.js';
import { frameOf } from '../ui/pipModel.js';
import { NA } from '../ui/format.js';

/*
 * The components of the M5 signal (README "M5 সিগনাল"): every directional part of the app,
 * read from what the app already shows; m5Signal.js decides (rule 4: trend following, top
 * down). This file lists those parts, reads each one's direction, groups them into families
 * (a family = the cards that measure the same thing) and gives the rule what it reads:
 * the E/I structure of each timeframe, each family's vote, the recent flow and the cautions.
 *
 * A component's direction: +1 Up (Bullish), −1 Down (Bearish), 0 Balanced, null N/A (no data;
 * `none`: a pair of counts that are both 0, no event on either side, is no evidence, not a
 * tie). A component that can never have data on a timeframe (STRUCTURAL_NA) is listed but
 * not counted. Every component is read and recorded (agreementOf().code); the weights below
 * only make the strength of a signal.
 *
 * Groups, from the most important down (the user's order):
 *   1  M15 E/I structure (external and internal CHoCH / BOS)
 *   2  M5 E/I structure
 *   3  M1 E/I structure
 *   4  every card of the ten sections and each section's Bull/Bear total, on M15, M5 and M1;
 *      the Binance Futures cards too while their switch is on
 *   5  the rest: on each timeframe the meter's bias, score zone, speed (velocity), white
 *      triangle (fast sections), Close Estimate, change from the open, the ten section squares,
 *      the two group scores (position, participation), the S/R badges and the level triangle
 *
 * Cautions (WAIT, TURN?, CONFLICT, VOL↑, EARLY) are not directions: they are gates. A caution
 * shown on any timeframe stops the signal (the meter itself says its reading is not clean).
 */

/**
 * Group weights: each group's share of the total, split evenly over its components, with one
 * cap: a component never weighs more than LOWER_CAP of a component of the group above it. So
 * the order holds both ways: every component of a higher group weighs more than any of a lower
 * one, and the groups' totals keep the order (group 5's 60 meter parts would otherwise each
 * outweigh one of group 4's ~280 cards).
 */
export const GROUP_SHARE = Object.freeze({ 1: 5, 2: 4, 3: 3, 4: 2, 5: 1 });
export const LOWER_CAP = 0.9;

/** Each counted component's weight (sums to 1), by its group: { [group]: weight of one component }. */
export function groupWeights(counts) {
  const unit = {};
  let above = Infinity;
  for (const g of Object.keys(counts).map(Number).sort((a, b) => a - b)) {
    unit[g] = Math.min(GROUP_SHARE[g] / counts[g], above * LOWER_CAP);
    above = unit[g];
  }
  const total = Object.entries(unit).reduce((t, [g, u]) => t + u * counts[g], 0);
  for (const g of Object.keys(unit)) unit[g] /= total;
  return unit;
}
export const GROUP_NAME = Object.freeze({
  1: 'M15 E/I CHoCH & BOS', 2: 'M5 E/I CHoCH & BOS', 3: 'M1 E/I CHoCH & BOS',
  4: 'Cards and section totals', 5: 'Meters, S/R badges, level triangle',
});
const EI_GROUP = Object.freeze({ M15: 1, M5: 2, M1: 3 });

/**
 * Components that can never have data on a timeframe, listed but not counted (letter x):
 * on M1 the minute counts need a finished minute inside the candle (an M1 candle is one
 * minute: structure.js minutes()), and the VWAP σ band needs more than VWAP_WARMUP = 60
 * seconds (an M1 candle has 60). The 58-day replay of rule 3 never saw them Up or Down.
 */
export const STRUCTURAL_NA = Object.freeze({
  M1: Object.freeze([
    'Rising Minutes / Falling Minutes', 'Green Minutes / Red Minutes', 'Longest Green Run / Longest Red Run',
    'Above +1σ Band / Below −1σ Band', 'Max Stretch Above / Max Stretch Below',
  ]),
});

/**
 * Families: the cards that measure the same thing vote together, once. Many cards ask the
 * same question (is the price above the open? Change, Time Above, From Low, Time Above VWAP,
 * Price vs Value …); counted one by one they would outvote the rest. A family's vote is the
 * side most of its components point to (+1 / −1, 0 when even or none).
 *   structure  the Market Structure section (swings, BOS / CHoCH inside the candle, legs)
 *   location   where the price is: VWAP & Value Area, Price Behavior, High & Low Behavior,
 *              Change, Close Estimate, the S/R badges and the level triangle
 *   flow       who trades: Order Flow & Absorption, Volume Intelligence, the Futures cards
 *   momentum   how fast: Momentum & Volatility, Market Pressure, Velocity, White triangle
 *   wick       rejections: Wick Intelligence
 *   book       the order book: Order Book Liquidity
 *   meter      the meter's own summary: Bias, Score, the Position and Participation groups
 * Each section's square goes with its section. The E/I structure is not a family: it is the
 * trend itself (m5Signal.js).
 */
export const FAMILIES = Object.freeze(['structure', 'location', 'flow', 'momentum', 'wick', 'book', 'meter']);
const SECTION_FAMILY = Object.freeze({
  structure: 'structure', vwap: 'location', price: 'location', levels: 'location',
  flow: 'flow', volume: 'flow', futures: 'flow', momentum: 'momentum', pressure: 'momentum',
  wick: 'wick', liquidity: 'book',
});
const METER_FAMILY = Object.freeze({
  Bias: 'meter', Score: 'meter', 'Position group': 'meter', 'Participation group': 'meter',
  Velocity: 'momentum', 'White triangle': 'momentum',
  'Close Estimate': 'location', Change: 'location', 'S/R badges': 'location', 'Level triangle': 'location',
});
/**
 * The recent flow: what the last seconds say (the cards of a short window, the score's speed
 * and the fast sections), not the whole candle so far; the next candle is nearer to them.
 */
export const RECENT = Object.freeze(['20s Momentum', '1m Momentum', 'Buying 20s / Selling 20s', 'Buying 1m / Selling 1m', 'Velocity', 'White triangle']);

/**
 * How each card row is read, in the on-screen order of sectionsFor() (the same on every
 * timeframe). 'pair' = the row's two cards are one component: the left one is the Bullish
 * side, the right one the Bearish side, and the larger bar value wins (equal = Balanced,
 * either missing = N/A). An array gives each card of the row: 'tone' = the card's own colour
 * (green Up, red Down, grey Balanced), '-' = not a direction (an amount, a time, a
 * volatility or a caution: its colour is never green or red), listed but not counted.
 */
export const CARD_KINDS = Object.freeze({
  vwap: ['--', 'pair', 'pair', 'tt', 'pair', 'pair', 'pair', 'pair', '--', 'pair', 'pair', '-', 't'],
  structure: ['pair', 'pair', 'pair', 'pair', 'pair', 't', '--', 'pair', '--', 't', 'pair', 'pair', 'pair'],
  flow: ['pair', 'pair', 't', 'pair', 'pair', 'pair', 'pair', 'pair', 'pair', 'pair', '-'],
  volume: ['t', 'pair', 't', 't', '-', '--', '--', '--', '-', 't', '-'],
  price: ['pair', 'pair', 'pair', 'pair', 'tt', 'pair', 'pair', '--', '-'],
  levels: ['pair', 'pair', 'pair', '--', 'pair'],
  pressure: ['pair', 'pair', 'pair', 'pair', 'pair', 'pair', 'pair', 't-'],
  wick: ['t', 'pair', 'pair', 'pair', 'pair', 'tt', 'tt', 't-', '--', '-'],
  momentum: ['pair', 'tt', 'tt', '--', '-', '--', '--', '--', '--'],
  liquidity: ['pair', 'pair', 'pair', 'pair', 'pair', 'pair', '--', 'pair', 'tt', 'pair', '--', 't', '-'],
});
/** The Futures rows: Perp Delta and Perp Taker Buy by colour; the liquidations as a pair (shorts liquidated = Up). */
export const FUTURES_KINDS = Object.freeze(['tt', 'liq']);

const finite = (x) => x != null && Number.isFinite(x);
const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
const TONE_DIR = { bull: 1, bear: -1, flat: 0, warn: 0 };
const SIDE_DIR = { Bullish: 1, Bearish: -1, Balanced: 0 };
const LEAN_DIR = { bull: 1, bear: -1, even: 0 };

/** A card's own colour as a direction (null: N/A or no colour of a side). */
function toneDir(def, s) {
  let v;
  try { v = def.get(s); } catch { return null; }
  if (!v || v[0] === NA) return null;
  return TONE_DIR[v[1]] ?? null;
}

/**
 * Two values, the Bullish one first: +1 / −1 by the larger size, 0 equal, null without both;
 * both 0 (no event on either side, e.g. no failed BOS yet) is no evidence: null with `none`.
 */
function pairOf(up, down) {
  if (!finite(up) || !finite(down)) return { dir: null, conv: 0 };
  const a = Math.abs(up), b = Math.abs(down);
  if (a === 0 && b === 0) return { dir: null, conv: 0, none: true };
  return { dir: sgn(a - b), conv: a + b > 0 ? Math.abs(a - b) / (a + b) : 0 };
}

const barValue = (def, s) => { try { return def.bar?.fn(s); } catch { return null; } };
const kindsOf = (k) => (k === 'pair' || k === 'liq' ? [k] : k.split(''));

/**
 * The card components of one timeframe's snapshot (and the Futures cards when `futures` is
 * given: that timeframe's FuturesFeed.window()). With s = null every component is N/A:
 * the list (ids and order) never depends on the data.
 */
function cardComponents(tf, s, futures) {
  const out = [];
  const empty = STRUCTURAL_NA[tf] ?? [];
  const add = (id, dir, conv = 1, extra = {}) => out.push({
    id: `${tf} ${id}`, tf, group: 4, dir, conv: dir ? conv : 0,
    family: SECTION_FAMILY[extra.section] ?? null, ...extra, ...(empty.includes(id) ? { counted: false, structural: true } : {}),
  });
  for (const sec of sectionsFor(tf)) {
    const kinds = CARD_KINDS[sec.id];
    sec.rows.forEach((row, i) => {
      const k = kindsOf(kinds[i]);
      if (k[0] === 'pair') {
        const [up, down] = row;
        const p = s ? pairOf(barValue(up, s), barValue(down, s)) : { dir: null, conv: 0 };
        add(`${up.label} / ${down.label}`, p.dir, p.conv, { section: sec.id, ...(p.none ? { none: true } : {}) });
        return;
      }
      row.forEach((def, j) => { if (k[j] === 't') add(def.label, s ? toneDir(def, s) : null, 1, { section: sec.id }); });
    });
    let b = null;
    try { b = s ? sectionBias(sec.id, s) : null; } catch { b = null; }
    add(`${sec.title} total`, b ? sgn(b.bull - b.bear) : null, b ? Math.abs(b.bull - b.bear) / 100 : 0, { section: sec.id });
  }
  const rows = futuresRows(windowText(tf));
  const on = Boolean(futures?.on);
  const fs = s && on ? { ...s, futures } : null;
  rows.forEach((row, i) => {
    const k = kindsOf(FUTURES_KINDS[i]);
    if (k[0] === 'liq') {
      const [longs, shorts] = row;
      const p = fs && futures.hasData ? pairOf(futures.liqShort, futures.liqLong) : { dir: null, conv: 0 };
      add(`${shorts.label} / ${longs.label}`, p.dir, p.conv, { section: 'futures', optional: true, counted: on, ...(p.none ? { none: true } : {}) });
      return;
    }
    row.forEach((def, j) => { if (k[j] === 't') add(def.label, fs ? toneDir(def, fs) : null, 1, { section: 'futures', optional: true, counted: on }); });
  });
  return out;
}

/** The E/I rows of one timeframe: the latest break (trend) of each; the grey older BOS is not counted. */
function structureComponents(tf, s) {
  return ['external', 'internal'].map((key) => {
    const x = s?.structure?.[key];
    const trend = x?.trend === 1 || x?.trend === -1 ? x.trend : null;
    // both arrows that way (a CHoCH and a later BOS): the trend turned and went on
    const both = trend != null && x.choch === trend && x.bos === trend;
    return { id: `${tf} ${key === 'external' ? 'E' : 'I'} structure`, tf, group: EI_GROUP[tf], dir: trend, conv: trend ? (both ? 1 : 0.5) : 0 };
  });
}

/**
 * The meter parts of one timeframe, read as the floating window shows them (pipModel
 * frameOf), and its cautions. frame: { snap, model, sr, level (LevelTracker's, with net), progress, live }.
 */
function meterComponents(tf, frame) {
  const m = frame?.model ?? null, s = frame?.snap ?? null;
  const f = frameOf({
    id: tf, label: tf, model: m, live: frame?.live,
    snap: s ? { open: s.open, current: s.current, regime: s.volatility?.regime ?? null } : null,
    progress: frame?.progress ?? null, sr: s ? frame?.sr ?? null : null, level: s ? frame?.level ?? null : null,
  });
  const out = [];
  const add = (id, dir, conv = 1) => {
    const sq = id.match(/^(\w+) square$/);
    out.push({ id: `${tf} ${id}`, tf, group: 5, dir, conv: dir ? conv : 0, family: sq ? SECTION_FAMILY[sq[1]] : METER_FAMILY[id] ?? null });
  };
  add('Bias', f.ready ? SIDE_DIR[f.side] ?? null : null);
  add('Score', TONE_DIR[f.scoreTone] ?? null, finite(f.net) ? Math.min(1, Math.abs(f.net) / 100) : 0);
  add('Velocity', f.vel ? TONE_DIR[f.vel.tone] ?? null : null);
  add('White triangle', f.pointer ? TONE_DIR[f.pointer.tone] ?? null : null);
  add('Close Estimate', f.close ? (f.closeLead === 'up' ? 1 : f.closeLead === 'down' ? -1 : 0) : null,
    f.close ? Math.abs(f.close.up - f.close.down) : 0);
  add('Change', TONE_DIR[f.changeTone] ?? null);
  const rows = m?.rows ?? [];
  for (const id of SECTION_ORDER) add(`${id} square`, LEAN_DIR[rows.find((r) => r.id === id)?.lean] ?? null);
  for (const key of ['position', 'participation']) {
    const g = f.ready ? m.groups?.[key] : null;
    add(`${key[0].toUpperCase()}${key.slice(1)} group`, g ? SIDE_DIR[g.side] ?? null : null);
  }
  const sup = f.sr.support?.score, res = f.sr.resistance?.score;
  add('S/R badges', finite(sup) && finite(res) ? sgn(sup - res) : null, finite(sup) && finite(res) && sup + res > 0 ? Math.abs(sup - res) / (sup + res) : 0);
  const net = f.level?.net;
  add('Level triangle', finite(net) ? sgn(Math.round(net)) : null, finite(net) ? Math.min(1, Math.abs(net) / 100) : 0);
  // the cautions of the meter, each on its own (the window shows only the first)
  const ready = Boolean(m?.ready);
  const gates = [
    { id: `${tf} WAIT`, tf, on: !ready },
    { id: `${tf} TURN?`, tf, on: ready && Boolean(m.turning) },
    { id: `${tf} CONFLICT`, tf, on: ready && Boolean(m.conflict) },
    { id: `${tf} VOL↑`, tf, on: ready && Boolean(m.volUp ?? s?.volatility?.regime === 'Expanding') },
    { id: `${tf} EARLY`, tf, on: ready && Boolean(m.early) },
  ];
  return { list: out, gates };
}

/**
 * Every component and caution at one moment.
 * view: { frames: { M15, M5, M1: { snap, model, sr, level, progress, live } }, futures: { on, M15, M5, M1 (windows) } }
 * skip: optional set of component ids not to count (the replay: parts it cannot rebuild).
 * Returns { components: [...], gates: [...] } in a fixed order (componentIds()).
 */
export function componentsOf(view = {}) {
  const components = [], gates = [];
  for (const tf of TIMEFRAME_ORDER) components.push(...structureComponents(tf, view.frames?.[tf]?.snap ?? null));
  for (const tf of TIMEFRAME_ORDER) {
    const fr = view.frames?.[tf] ?? null;
    components.push(...cardComponents(tf, fr?.snap ?? null, view.futures?.on ? { on: true, ...(view.futures[tf] ?? {}) } : null));
  }
  for (const tf of TIMEFRAME_ORDER) {
    const r = meterComponents(tf, view.frames?.[tf] ?? null);
    components.push(...r.list);
    gates.push(...r.gates);
  }
  return { components, gates };
}

/** The ids of every component, in the order of agreementOf().code (the Futures ones included). */
let idCache = null;
export function componentIds() {
  idCache ??= Object.freeze(componentsOf({ futures: { on: true } }).components.map((c) => c.id));
  return idCache;
}
/** The ids of the cautions, in the order of agreementOf().gateCode. */
export function gateIds() {
  return componentsOf({}).gates.map((g) => g.id);
}

/** One letter per component in agreementOf().code (none: a pair of counts both 0, no event). */
export const CODE = Object.freeze({ up: 'U', down: 'D', balanced: 'B', na: 'N', none: 'O', off: 'x' });
const letter = (c) => (c.counted === false ? CODE.off : c.dir === 1 ? CODE.up : c.dir === -1 ? CODE.down : c.dir === 0 ? CODE.balanced : c.none ? CODE.none : CODE.na);

/**
 * The reading of every component at one moment. components/gates: componentsOf(). skip: ids
 * not counted (the replay: parts it cannot rebuild).
 * Returns {
 *   side: 'Up' | 'Down' | null (the side with more weight),
 *   all: every counted component on that side and no caution on,
 *   pct: weighted share on that side, 0–100 (100 only when every component is on it),
 *   strength: weighted mean of how clearly each component on that side leans (0–100),
 *   counts: { total, up, down, balanced, na, none, gates }, against / balanced / missing / gatesOn: ids,
 *   code: one letter per component (CODE), gateCode: '1' / '0' per caution,
 *   and what rule 4 reads (m5Signal.js), per timeframe:
 *   ei: { M15: { E, I }, … } (the latest break of each structure: +1, −1 or null),
 *   families: { M15: { structure: { up, down, vote }, … }, … } (vote: +1, −1 or 0),
 *   recent: { M15: { up, down, net }, … } (the RECENT components),
 *   cautions: { M15: [caution ids on], … }
 * }.
 */
export function agreementOf({ components = [], gates = [] } = {}, { skip = null } = {}) {
  const counted = components.filter((c) => c.counted !== false && !skip?.has(c.id));
  const n = {};
  for (const c of counted) n[c.group] = (n[c.group] ?? 0) + 1;
  const unit = groupWeights(n);
  const w = (c) => unit[c.group];
  let up = 0, down = 0;
  for (const c of counted) { if (c.dir === 1) up += w(c); else if (c.dir === -1) down += w(c); }
  const dir = up > down ? 1 : down > up ? -1 : 0;
  const side = dir === 1 ? 'Up' : dir === -1 ? 'Down' : null;
  const against = [], balanced = [], missing = [];
  let strength = 0;
  for (const c of counted) {
    if (c.dir === null || c.dir === undefined) missing.push(c.id);
    else if (c.dir === 0) balanced.push(c.id);
    else if (c.dir !== dir) against.push(c.id);
    else strength += w(c) * Math.max(0, Math.min(1, c.conv ?? 1));
  }
  const gatesOn = gates.filter((g) => g.on).map((g) => g.id);
  const every = dir !== 0 && counted.length > 0 && !against.length && !balanced.length && !missing.length;
  const share = Math.max(up, down);
  return {
    side,
    all: every && !gatesOn.length,
    pct: every ? 100 : Math.min(99, Math.floor(share * 100)),
    strength: side ? Math.round(strength * 100) : null,
    counts: {
      total: counted.length,
      up: counted.filter((c) => c.dir === 1).length,
      down: counted.filter((c) => c.dir === -1).length,
      balanced: balanced.length, na: missing.length, none: counted.filter((c) => c.none).length, gates: gatesOn.length,
    },
    against, balanced, missing, gatesOn,
    code: components.map((c) => (skip?.has(c.id) ? CODE.off : letter(c))).join(''),
    gateCode: gates.map((g) => (g.on ? '1' : '0')).join(''),
    ...byTimeframe(components, counted, gates),
  };
}

const vote = (up, down) => (up > down ? 1 : down > up ? -1 : 0);
const dirLetter = (d) => (d === 1 ? CODE.up : d === -1 ? CODE.down : d === 0 ? CODE.balanced : CODE.na);

/** The E/I structures in the order of eiCode(): M15 E, M15 I, M5 E, M5 I, M1 E, M1 I. */
export const EI_IDS = Object.freeze(TIMEFRAME_ORDER.flatMap((tf) => [`${tf} E`, `${tf} I`]));
/** The families of every timeframe in the order of familyCode(): M15 structure … M1 meter. */
export const FAMILY_IDS = Object.freeze(TIMEFRAME_ORDER.flatMap((tf) => FAMILIES.map((f) => `${tf} ${f}`)));
/** One letter per E/I structure (EI_IDS): U / D, N = no break yet; null without a reading. */
export const eiCode = (a) => (a?.ei ? TIMEFRAME_ORDER.map((tf) => dirLetter(a.ei[tf]?.E) + dirLetter(a.ei[tf]?.I)).join('') : null);
/** One letter per family vote (FAMILY_IDS): U / D, B = even or no evidence; null without a reading. */
export const familyCode = (a) => (a?.families ? TIMEFRAME_ORDER.map((tf) => FAMILIES.map((f) => dirLetter(a.families[tf]?.[f]?.vote ?? 0)).join('')).join('') : null);

/** What rule 4 reads, per timeframe (agreementOf). */
function byTimeframe(components, counted, gates) {
  const ei = {}, families = {}, recent = {}, cautions = {};
  for (const tf of TIMEFRAME_ORDER) {
    const dirOf = (id) => {
      const c = components.find((x) => x.id === id);
      return c?.dir === 1 || c?.dir === -1 ? c.dir : null;
    };
    ei[tf] = { E: dirOf(`${tf} E structure`), I: dirOf(`${tf} I structure`) };
    families[tf] = Object.fromEntries(FAMILIES.map((f) => [f, { up: 0, down: 0, vote: 0 }]));
    recent[tf] = { up: 0, down: 0, net: 0 };
    cautions[tf] = gates.filter((g) => g.tf === tf && g.on).map((g) => g.id);
  }
  const recentIds = new Set(TIMEFRAME_ORDER.flatMap((tf) => RECENT.map((n) => `${tf} ${n}`)));
  for (const c of counted) {
    if (c.dir !== 1 && c.dir !== -1) continue;
    const key = c.dir === 1 ? 'up' : 'down';
    if (c.family && families[c.tf]?.[c.family]) families[c.tf][c.family][key]++;
    if (recentIds.has(c.id)) recent[c.tf][key]++;
  }
  for (const tf of TIMEFRAME_ORDER) {
    for (const f of FAMILIES) families[tf][f].vote = vote(families[tf][f].up, families[tf][f].down);
    recent[tf].net = recent[tf].up - recent[tf].down;
  }
  return { ei, families, recent, cautions };
}
