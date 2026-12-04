/*
 * Short text summary, shown beside each section title, of the cards that are NOT
 * part of the Bull/Bear total. Display only: it never feeds sectionBias.
 * sectionBrief(id, snapshot) => two rows of items [label, value, tone]; tone: bull | bear | flat.
 * Units are never added or averaged together.
 */
import { NA, duration } from './format.js';

const finite = (x) => x != null && Number.isFinite(x);
const fmt = (x, d = 0) => {
  if (!finite(x)) return NA;
  const r = Number(x.toFixed(d)); // round first: never "-0"
  return (r === 0 ? 0 : r).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
};
const sgn = (x, d = 0) => (finite(x) ? `${x > 0 && Number(x.toFixed(d)) !== 0 ? '+' : ''}${fmt(x, d)}` : NA);
const unitIf = (text, unit) => (text === NA ? NA : `${text}${unit}`);
/** Colour only when the direction is clear: positive = bullish. */
const dir = (x) => (!finite(x) || x === 0 ? 'flat' : x > 0 ? 'bull' : 'bear');
const diff = (a, b) => (finite(a) && finite(b) ? a - b : null);
const item = (label, value, tone = 'flat') => [label, value, tone];

const BUILDERS = {
  price: ({ price: p, high, low, elapsedSec }) => [
    [
      item('Acc▲', sgn(p.upAccel), dir(p.upAccel)),
      // rising downward speed is bearish
      item('▼', sgn(p.downAccel), dir(finite(p.downAccel) ? -p.downAccel : null)),
      item('X', fmt(p.crossCount)),
    ],
    [
      item('Rng', elapsedSec ? `$${fmt(high - low)}` : NA),
      item('@O', elapsedSec ? duration(p.secAt) : NA),
    ],
  ],

  // Touches are omitted: touches = new highs/lows + retests.
  levels: ({ extremes: { high: h, low: l }, elapsedSec }) => {
    const pair = (a, b) => (elapsedSec ? `H${fmt(a)} L${fmt(b)}` : NA);
    return [
      [item('Rt', pair(h.retests, l.retests))],
      // more bounces off the low than pullbacks off the high is bullish
      [item('Step', pair(h.pullbacks, l.pullbacks), elapsedSec ? dir(l.pullbacks - h.pullbacks) : 'flat')],
    ];
  },

  // Dominance = colour of W%; Forming Now = the ↑ mark. Body/Range and Wick/Body are omitted.
  wick: ({ wick: w, elapsedSec }) => {
    const growing = (side) => (w.forming?.startsWith(side) ? '↑' : '');
    const pair = (lo, up) => (elapsedSec ? `L${lo} U${up}` : NA);
    const dominance = !elapsedSec ? 'flat' : w.dominance === 'Lower' ? 'bull' : w.dominance === 'Upper' ? 'bear' : 'flat';
    return [
      [
        item('W%', pair(`${fmt(w.lowerPct)}${growing('Lower')}`, `${fmt(w.upperPct)}${growing('Upper')}`), dominance),
        item('Rej', pair(fmt(w.lowerStrength), fmt(w.upperStrength)), dir(elapsedSec ? diff(w.lowerStrength, w.upperStrength) : null)),
      ],
      [
        item('GA', finite(w.lowerAccel) ? `L${sgn(w.lowerAccel)} U${sgn(w.upperAccel)}` : NA, dir(diff(w.lowerAccel, w.upperAccel))),
        item('BΔ', sgn(w.bodyGrowth)),
      ],
    ];
  },

  // Delta and Buy/Sell Ratio repeat Taker Buy/Sell; Avg/Minute repeats Total Volume and Pace.
  volume: ({ volume: v, elapsedSec }) => {
    const minute = (m) => (m ? `${fmt(m.v, 1)}@${m.i + 1}` : NA);
    return [
      [
        item('CVD', unitIf(sgn(v.dayCvd), '₿'), dir(v.dayCvd)),
        item('V', elapsedSec ? `${fmt(v.total)}₿` : NA),
        item('P', unitIf(fmt(elapsedSec ? v.relative : null, 1), '×')),
        item('VA', unitIf(sgn(v.accelPct), '%')),
        item('Sp', elapsedSec ? fmt(v.spikes) : NA),
      ],
      [
        item('Hi', minute(v.highestMinute)),
        item('Lo', minute(v.lowestMinute)),
        item('POC', fmt(v.poc)),
        item('Top5', unitIf(fmt(v.concentrationPct), '%')),
      ],
    ];
  },

  momentum: ({ momentum: m, volatility: v }) => {
    // expansion and compression are the two sides of one number
    const change = finite(v.expansionPct) ? v.expansionPct - v.compressionPct : null;
    const regime = { Expanding: 'Exp', Contracting: 'Con', Normal: 'Nor' }[v.regime] ?? '';
    const vsAverage = finite(v.range5mVsAvg) ? ` ${fmt(v.range5mVsAvg, 1)}×` : '';
    return [
      [
        // 30s, 1m and 5m momentum, in that order, all in σ
        item('M', sgn(m.m30, 1), dir(m.m30)),
        item('', sgn(m.m60, 1), dir(m.m60)),
        item('', unitIf(sgn(m.m300, 1), 'σ'), dir(m.m300)),
        item('A', sgn(m.accel, 1), dir(m.accel)),
        item('S', sgn(m.spikeNow, 1), dir(m.spikeNow)),
        item('G', fmt(v.expansionRate)),
        item('E', unitIf(fmt(v.consistency), '%')),
      ],
      [
        item('V', finite(v.short) ? `${fmt(v.short, 1)}/${fmt(v.medium, 1)}×${regime}` : NA),
        item('RΔ', unitIf(sgn(change), '%')),
        item('R5m', finite(v.range5m) ? `$${fmt(v.range5m)}${vsAverage}` : NA),
        item('Δ1s', finite(v.avgMovePerSec) ? `$${fmt(v.avgMovePerSec, 1)}` : NA),
      ],
    ];
  },

  // Selling 1m is omitted: it is always 100 − Buying 1m.
  pressure: ({ pressure: p }) => [
    [item('Buy1m', unitIf(fmt(p.buying1m), '%'), dir(finite(p.buying1m) ? Math.round(p.buying1m) - 50 : null))],
    [item('Rej/Mom', fmt(p.rejectionToMomentum, 2))],
  ],
};

export const BRIEF_IDS = Object.keys(BUILDERS);
export const sectionBrief = (id, snapshot) => BUILDERS[id](snapshot);
