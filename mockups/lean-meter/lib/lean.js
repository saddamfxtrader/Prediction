/*
 * The Lean Meter: which way each of the app's signals leans now, and how much. Pure; a mockup's rule, not in the app.
 * In: the picture's model (src/main.js pipModel, only read) and two numbers the app has but does not show (raw: the five-minute model's sum, the Overheat's). Out: 20 signals, each −100 (all the way down) … +100 (all the way up),
 * 0: it has nothing to say, null: not known; and three that have no side.
 *  - Every signal is read from its own engine's own words and numbers, by the plain rule beside it. The steps are reasoned, not fitted, and nothing here was tested against what price did afterwards (the owner's wish).
 *  - Left out: the trendlines and I / E CHoCH and BOS with the Structure Score made of them (they stay on the chart as they are), and everything of DIP and DON'T CHASE (src/analyzers/dip.js): the five-minute model is read by
 *    its bare number, before the feed lets DIP stop it. The RSI's and the volume's lines call their second step DIP; that is a pullback's depth, another thing, and it is not named here.
 *  - Two answers, each the plain mean of its signals that are known, one vote each: NOW (sixteen signals: which way the market leans) and RETURN (the four that by their making say the other way once price has run). In one
 *    mean the two would cancel each other out. Neither is a chance to win.
 */
import { rangeLean } from '../../../src/analyzers/rowLean.js';
import { FIVE } from '../../../src/analyzers/five.js';

export const GROUPS = Object.freeze([
  { id: 'TREND', of: ['TRND', 'RNGE', 'RSI', 'VOTE'] },
  { id: 'MONEY', of: ['FOOT', 'WHAL', 'VOL', 'HITS'] },
  { id: 'PLACE', of: ['LEVL', 'BRK', 'LIQ', 'CLOS'] },
  { id: 'SHAPE', of: ['PATT', 'CNDL', 'SETP', 'SMC'] },
  { id: 'RETURN', of: ['TEN', 'HEAT', '5MIN', 'DIV'] },
]);
/** The group that speaks against price's run by its very making: it has its own answer, or it would only cancel the others out. */
export const BACK = 'RETURN';
/** What each short name stands for, in Bangla: the app's own signal. */
export const NAMES = Object.freeze({
  TRND: 'ট্রেন্ড কার্ড (M15, M5, M1)', RNGE: 'RANGE সারি: দাম ঘরের কোথায়', RSI: 'RSI 3, 7, 14', VOTE: 'BUY / SELL কার্ড, ২৬ ইন্ডিকেটর',
  FOOT: 'Footprint: কে চাপ দিচ্ছে', WHAL: 'Whale: বড় ট্রেডার', VOL: 'ভলিউম ইঞ্জিন', HITS: 'Key Level-এ ধাক্কা (ABSORBED)',
  LEVL: 'Key Level: নিচে না ওপরে', BRK: 'ভাঙন: FAKE না HELD', LIQ: 'Liquidity (BSL / SSL %)', CLOS: 'ক্যান্ডেল কোন দিকে বন্ধ হবে, %',
  PATT: 'Pattern Engine-এর স্কোর', CNDL: 'Engulfing, Pin bar, Star', SETP: 'RSI পুলব্যাক সেটআপ', SMC: 'SMC Confluence',
  TEN: 'দশ ইঞ্জিনের যোগফল', HEAT: 'Overheat', '5MIN': '৫ মিনিটের কল', DIV: 'Divergence (M15, M5, M1)',
});
/** From here on a signal counts as leaning; the answer's own steps. */
export const COUNTS = 10, STEPS = Object.freeze({ lean: 12, strong: 35 });

const TFS = ['M15', 'M5', 'M1'], cap = (v) => Math.max(-100, Math.min(100, Math.round(v))) || 0, known = (v) => v !== null && v !== undefined;
/** The mean of the timeframes that are known; null: none is. */
const mean = (list) => { const k = list.filter(known); return k.length ? cap(k.reduce((s, v) => s + v, 0) / k.length) : null; };
const parts = (f) => { const p = TFS.map((tf) => { const v = f(tf); return known(v) ? cap(v) : null; }); return { v: mean(p), p }; };

const LEVEL = { FRESH: 20, TESTED: 20, APPROACH: 35, TESTING: 50, RETEST: 60, BROKEN: 70, REJECT: 80, SWEPT: 100 };
const FLOW = { push: { light: 30, normal: 60, heavy: 100 }, dip: { weak: 80, held: 100, even: 0, strong: -60, asleep: 0 }, back: { strong: 100, quiet: 70, light: 30, soon: 50 }, now: { on: 80, less: 30 } };

const RULES = {
  // the trend engine's chance that Main really goes up, less the one that it goes down
  TRND: (m) => (m.trend ? parts((tf) => { const x = m.trend[tf]?.main; return x ? 100 * (x.up - x.down) : null; }) : null),
  // where price stands in the newest range's box, softer the longer ago it broke (src/analyzers/rowLean.js; M5's by the same rule)
  RNGE: (m) => parts((tf) => { const b = tf === 'M5' ? five(m) : m.rowLean?.range?.[tf]; return known(b) ? 2 * (b - 50) : null; }),
  // the mean of RSI 3, 7 and 14, from 50
  RSI: (m) => (m.rsi?.r ? { v: cap(2 * (m.rsi.r.reduce((s, x) => s + x, 0) / 3 - 50)) } : null),
  // the pullback engine's side, a quarter for each of its four questions that is answered yes
  SETP: (m) => { const x = m.rsi; if (!x) return null; if (x.state === 'cancelled') return { v: 0 }; const d = x.dir || x.side; if (!d) return { v: 0 }; if (['entry', 'setup', 'running', 'weak'].includes(x.state)) return { v: 100 * d }; return { v: 25 * d * ((x.side && x.side === x.E ? 1 : 0) + (x.state === 'pullback' ? 1 : 0) + (x.power ? 1 : 0) + (x.candle ? 1 : 0)) }; },
  // of the Midline's indicators that vote, how many more say BUY
  VOTE: (m) => { const { buy, sell } = m.midline ?? {}; return known(buy) && known(sell) ? { v: buy + sell ? cap((100 * (buy - sell)) / (buy + sell)) : 0 } : null; },
  // who presses in the eight running candles: a third for each of the plate's bars
  FOOT: (m) => (m.foot && m.foot.word !== 'WAIT' ? { v: cap((100 * m.foot.side * (m.foot.level ?? 0)) / 3) } : null),
  // the big traders' share, from 50; all the way at 75
  WHAL: (m) => (m.whale ? { v: cap(4 * m.whale.side * (m.whale.share - 50)) } : null),
  // the volume engine's word, on its setup's side; no setup: nothing to say
  VOL: (m) => { const x = m.flow; if (!x || x.kind === 'none' || x.kind === 'wait') return null; return { v: (x.dir || 0) * (FLOW[x.kind]?.[x.word] ?? 0) }; },
  // what came at the key level: held, to the level's own side; through it, to the other; as loud as what came
  HITS: (m) => (m.absorb ? parts((tf) => { const x = m.absorb[tf]; if (!x) return 0; const f = Math.min(100, 50 * x.force); return x.word === 'THROUGH' ? -x.side * Math.max(50, f) : x.word === 'UNSURE' ? 0 : x.side * f; }) : { v: 0, p: [0, 0, 0] }),
  // the five-minute model's bare number; all the way at its STRONG
  '5MIN': (m, raw) => (known(raw?.five) ? { v: cap((100 * raw.five) / FIVE.strong) } : null),
  // a level under price holds it up, one over it holds it down: by its state, and its importance
  LEVL: (m) => { const x = m.level; if (x === undefined) return null; if (!x) return { v: 0 }; return { v: cap((x.d < 0 ? 1 : -1) * LEVEL[x.st] * (0.4 + 0.2 * x.str)) }; },
  // the last break of a key level: HELD its way, FAKE the other way, in between by its closes
  BRK: (m) => { const x = m.breaks?.[0]; if (!x) return { v: 0 }; return { v: x.word === 'FAKE' ? -100 * x.side : x.word === 'HELD' ? 100 * x.side : cap((100 * x.side * (x.n + 1)) / 7) }; },
  // the chance which liquidity comes first, and which side the candle closes on, from 50
  LIQ: (m) => { const x = m.liquidity; return x === null || x === undefined ? { v: 0 } : { v: cap(2 * x.side * (x.pct - 50)) }; },
  CLOS: (m) => { const x = m.odds; return x === null || x === undefined ? { v: 0 } : { v: cap(2 * x.side * (x.pct - 50)) }; },
  // SMC Confluence's Bullish % less its Bearish %; a signal of its own: all the way
  SMC: (m) => { const x = m.smcSignal; if (!x) return null; return { v: /BUY/.test(x.signal) ? 100 : /SELL/.test(x.signal) ? -100 : cap(x.bull - x.bear) }; },
  // the Pattern Engine's score; without one the mean of its six timeframes
  PATT: (m) => { const x = m.patternScore; if (!x?.cells?.length) return null; return { v: x.kind === 'side' && known(x.score) ? x.dir * x.score : cap((100 * x.cells.reduce((s, q) => s + q.dir * (q.q || 0), 0)) / x.cells.length) }; },
  // the newest engulfing candle, pin bar or star: fades in its twelve candles, nothing once it failed
  CNDL: (m) => { const x = m.engulfing?.pat; return { v: x && x.st !== 'failed' ? cap(100 * x.s * Math.max(0.1, 1 - x.at / 12)) : 0 }; },
  // the divergence's own %, half while it is unsure
  DIV: (m) => (m.divRows ? parts((tf) => { const x = m.divRows[tf]; return x === null || x === undefined ? null : x.d ? x.d * x.pct * (x.sure ? 1 : 0.5) : 0; }) : null),
  // how many more of the ten say one side; all the way at four, where the app fills it
  TEN: (m) => (known(m.ten?.net) ? { v: cap(25 * m.ten.net) } : null),
  // against the run, all the way when it is hot
  HEAT: (m, raw) => (known(raw?.heat) ? { v: cap(-100 * raw.heat) } : null),
};

/** The Bullish % of the M5 chart's own newest range, or null: none. */
function five(m) {
  const list = m.chart?.candles ?? [], r = m.chart?.ranges?.at(-1), last = list.at(-1);
  if (!r || !last) return null;
  const k = r.out ? list.filter((b) => b.t > r.out.t).length : 0;
  return rangeLean({ run: r.out ? null : r, out: r.out ? { k } : null, live: 0 }, { hi: r.hi, lo: r.lo }, last.c);
}

const VOLS = ['QUIET', 'SLOW', 'NORMAL', 'ACTIVE', 'VOLATILE', 'WILD'];
/** The plain mean of some signals and how many lean each way: { v, side, strong, up, down, still, known }; v null: none is known. */
export function answer(list) {
  const has = list.filter((s) => s.v !== null), v = has.length ? cap(has.reduce((s, x) => s + x.v, 0) / has.length) : null, up = has.filter((s) => s.v >= COUNTS).length, down = has.filter((s) => s.v <= -COUNTS).length;
  return { v, side: v === null || Math.abs(v) < STEPS.lean ? 0 : Math.sign(v), strong: v !== null && Math.abs(v) >= STEPS.strong, up, down, still: has.length - up - down, known: has.length };
}
/** → { live, all: [{ id, group, v, p: [M15, M5, M1] or null }], now, back: answers, groups: { id: answer }, vol, move: ± % in 15 minutes, event }. */
export function leanMeter(m, raw = {}) {
  const live = m.live === true, all = GROUPS.flatMap((g) => g.of.map((id) => { const x = live ? RULES[id](m, raw) : null; return { id, group: g.id, v: x ? x.v : null, p: x?.p ?? null }; }));
  return { live, all, now: answer(all.filter((s) => s.group !== BACK)), back: answer(all.filter((s) => s.group === BACK)), groups: Object.fromEntries(GROUPS.map((g) => [g.id, answer(all.filter((s) => s.group === g.id))])),
    vol: live && m.vol ? VOLS[m.vol.level] ?? null : null, move: live && m.move ? (100 * m.move.far) / m.move.p : null, event: live ? m.event ?? null : null };
}
