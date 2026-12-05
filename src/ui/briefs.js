/*
 * Short text summary, shown beside each section title, of the cards that are NOT
 * part of the Bull/Bear total. Display only: it never feeds sectionBias.
 * sectionBrief(id, snapshot) => two rows of items [label, value, tone]; tone: bull | bear | flat.
 * Units are never added or averaged together.
 */
import { NA, duration } from './format.js';
import { windowText } from './cards.js';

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

  momentum: ({ momentum: m, volatility: v, timeframe }) => {
    const w = windowText(timeframe);
    // expansion and compression are the two sides of one number
    const change = finite(v.expansionPct) ? v.expansionPct - v.compressionPct : null;
    const regime = { Expanding: 'Exp', Contracting: 'Con', Normal: 'Nor' }[v.regime] ?? '';
    const vsAverage = finite(v.range5mVsAvg) ? ` ${fmt(v.range5mVsAvg, 1)}×` : '';
    return [
      [
        // short, mid and long momentum (30s, 1m and 5m on H1), in that order, all in σ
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
        item(`R${w.long}`, finite(v.range5m) ? `$${fmt(v.range5m)}${vsAverage}` : NA),
        item('Δ1s', finite(v.avgMovePerSec) ? `$${fmt(v.avgMovePerSec, 1)}` : NA),
      ],
    ];
  },

  // Selling 1m is omitted: it is always 100 − Buying 1m (mid window: 1m on H1).
  pressure: ({ pressure: p, timeframe }) => [
    [item(`Buy${windowText(timeframe).mid}`, unitIf(fmt(p.buying1m), '%'), dir(finite(p.buying1m) ? Math.round(p.buying1m) - 50 : null))],
    [item('Rej/Mom', fmt(p.rejectionToMomentum, 2))],
  ],

  // In the total: led seconds, heavy seconds, absorption, push, divergence, tick volume.
  flow: ({ flow: f }) => {
    const both = (a, b) => finite(a) && finite(b);
    return [
      [
        item('Run', both(f.maxBuyRun, f.maxSellRun) ? `B${fmt(f.maxBuyRun)}s S${fmt(f.maxSellRun)}s` : NA, dir(diff(f.maxBuyRun, f.maxSellRun))),
        item('Now', finite(f.run) ? `${f.run > 0 ? 'B' : 'S'}${fmt(Math.abs(f.run))}s` : NA, dir(f.run)),
        item('Big', both(f.maxBuy, f.maxSell) ? `B${fmt(f.maxBuy, 2)} S${fmt(f.maxSell, 2)}₿` : NA, dir(diff(f.maxBuy, f.maxSell))),
      ],
      [
        item('Act', both(f.upActivity, f.downActivity) ? `↑${fmt(f.upActivity, 1)} ↓${fmt(f.downActivity, 1)}/s` : NA, dir(diff(f.upActivity, f.downActivity))),
        item('Pers', unitIf(fmt(f.persistence), '%')),
      ],
    ];
  },

  // In the total: near depth, heavy time, stacks, pulls, flow vs depth, top-of-book lean.
  liquidity: ({ liquidity: q }) => {
    const both = (a, b) => finite(a) && finite(b);
    return [
      [
        item('Wall', both(q.bidWall?.qty, q.askWall?.qty) ? `B${fmt(q.bidWall.qty, 1)} A${fmt(q.askWall.qty, 1)}₿` : NA, dir(diff(q.bidWall?.qty, q.askWall?.qty))),
        // falling asks are bullish, so the colour compares bid change with ask change
        item('DΔ', both(q.bidChange, q.askChange) ? `B${sgn(q.bidChange)}% A${sgn(q.askChange)}%` : NA, dir(diff(q.bidChange, q.askChange))),
        item('Dens', both(q.bidDensity, q.askDensity) ? `B${fmt(q.bidDensity, 1)} A${fmt(q.askDensity, 1)}` : NA, dir(diff(q.bidDensity, q.askDensity))),
      ],
      [
        item('Sprd', both(q.avgSpread, q.maxSpread) ? `$${fmt(q.avgSpread, 2)}/${fmt(q.maxSpread, 2)}` : NA),
        item('Cov', q.samples ? duration(q.samples) : NA),
      ],
    ];
  },

  // In the total: HH/LL, HL/LH, BOS, CHoCH, rising/falling and green/red minutes.
  structure: ({ structure: x }) => {
    const both = (a, b) => finite(a) && finite(b);
    const trend = { Uptrend: 'Up', Downtrend: 'Down', Range: 'Range', Forming: 'Forming' }[x.trend] ?? NA;
    return [
      [
        item('St', trend, x.trend === 'Uptrend' ? 'bull' : x.trend === 'Downtrend' ? 'bear' : 'flat'),
        item('Leg', finite(x.activeLeg) ? `${sgn(x.activeLeg)}$` : NA, dir(x.activeLeg)),
        item('Sw', both(x.fromSwingLow, x.toSwingHigh) ? `L${fmt(x.fromSwingLow)} H${fmt(x.toSwingHigh)}` : NA),
      ],
      [
        item('T', both(x.avgUpLeg, x.avgDownLeg) ? `U${duration(x.avgUpLeg)} D${duration(x.avgDownLeg)}` : NA),
        item('Pb/Bn', both(x.pullbackDepth, x.bounceDepth) ? `${fmt(x.pullbackDepth)}/${fmt(x.bounceDepth)}%` : NA),
        item('Run', both(x.maxGreenRun, x.maxRedRun) ? `G${fmt(x.maxGreenRun)} R${fmt(x.maxRedRun)}m` : NA, dir(diff(x.maxGreenRun, x.maxRedRun))),
      ],
    ];
  },

  // In the total: time above/below VWAP and ±1σ, distance, holds/rejections, volume, value time, POC shifts.
  vwap: ({ vwap: w }) => {
    const both = (a, b) => finite(a) && finite(b);
    const value = { 'Above value': ['Above', 'bull'], 'Below value': ['Below', 'bear'], 'Inside value': ['Inside', 'flat'] }[w.valuePosition];
    return [
      [
        item('VWAP', finite(w.vwap) ? `$${fmt(w.vwap)}` : NA),
        item('σ', finite(w.band) ? `$${fmt(w.band, 1)}` : NA),
        item('Sl', unitIf(sgn(w.slope, 1), '$/m'), dir(w.slope)),
        item('X', fmt(w.crosses)),
      ],
      [
        item('VA', both(w.vah, w.val) ? `${fmt(w.val)}–${fmt(w.vah)}` : NA),
        item('Val', value?.[0] ?? NA, value?.[1] ?? 'flat'),
        item('B↑S↓', both(w.buyingAbove, w.sellingBelow) ? `${fmt(w.buyingAbove)}/${fmt(w.sellingBelow)}%` : NA, dir(diff(w.buyingAbove, w.sellingBelow))),
        item('Str', both(w.maxAbove, w.maxBelow) ? `↑${fmt(w.maxAbove, 1)} ↓${fmt(w.maxBelow, 1)}σ` : NA, dir(diff(w.maxAbove, w.maxBelow))),
      ],
    ];
  },
};

export const BRIEF_IDS = Object.keys(BUILDERS);
export const sectionBrief = (id, snapshot) => BUILDERS[id](snapshot);
