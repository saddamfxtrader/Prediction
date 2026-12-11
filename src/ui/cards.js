import { num, signed, usd, pct, btc, duration, tone, NA } from './format.js';
import { MIN_BOOK_COVERAGE, SECTION_ORDER } from '../engine/sectionBias.js';
import { timeframe } from '../config.js';
import { shortDuration, longDuration } from '../core/utils.js';

/*
 * Card definitions. `rows` is the exact on-screen order: [left, right] pairs, or [card] = full row.
 * A row made with detail([...]) goes into the section's folded "Details" part: cards that
 * repeat another card's number in another form, or show a part of it (nothing changes in
 * any total). FUTURES_ROWS are the perp cards under Order Flow (shown only, not in a total).
 * get(snapshot) => [value, tone, subtitle]
 * bar: how the progress bar length is derived (omitted = the card has no bar)
 *   pct(fn)   the value is already a 0–100 percentage or score
 *   share(fn) own magnitude ÷ (own + partner magnitude) of the opposite pair
 *   sigma(fn) momentum in σ, full at 3σ
 */
const t = (v, k = 'info', sub = '') => [v, k, sub];
const card = (label, icon, get, extra = {}) => ({ label, icon, get, ...extra });
const pctBar = (fn) => ({ bar: { type: 'pct', fn } });
const share = (fn) => ({ bar: { type: 'share', fn } });
const sigma = (fn) => ({ bar: { type: 'sigma', fn } });
/** A row for the section's folded Details part. */
const detail = (row) => Object.assign(row, { detail: true });

const finite = (x) => x != null && Number.isFinite(x);
const unit = (x) => Math.min(1, Math.max(0, x));

/** Fill ratio 0..1, or null when there is no data to draw. */
export function barRatio(def, partner, s) {
  if (!def.bar) return null;
  const own = def.bar.fn(s);
  if (!finite(own)) return null;
  if (def.bar.type === 'pct') return unit(Math.abs(own) / 100);
  if (def.bar.type === 'sigma') return unit(Math.abs(own) / 3);
  const other = partner?.bar?.fn(s);
  if (!finite(other)) return null;
  const total = Math.abs(own) + Math.abs(other);
  return total ? Math.abs(own) / total : 0;
}

const minute = (m) => (m ? `minute ${m.i + 1}` : '');
const side = (d) => (d === 'Upper' ? 'bear' : d === 'Lower' ? 'bull' : 'flat');
const times = (x) => (num(x, 2) === NA ? NA : `${num(x, 2)}×`);
const sg = (x) => signed(x, 2, 'σ');
const count = (x) => num(x, 0);
const secs = (x) => duration(x);
/** "$123/₿" style value with a unit suffix, N/A without data. */
const withUnit = (text, u) => (text === NA ? NA : `${text}${u}`);
const signedUsd = (x, d = 0) => { const v = signed(x, d); return v === NA ? NA : v.replace(/^([+-]?)/, '$1$'); };
const minutes = (x) => withUnit(num(x, 0), ' min');
const RUN_SIDE = (x) => (x > 0 ? 'Buy' : 'Sell');
const REGIME_TONE = { TREND: 'info', RANGE: 'flat', EXPANSION: 'warn' };
/** "$1.2M", "$350K", "$900": liquidations in dollars. */
const usdShort = (x) => {
  if (!finite(x)) return NA;
  if (x >= 1e6) return `$${num(x / 1e6, 1)}M`;
  if (x >= 1e3) return `$${num(x / 1e3, 0)}K`;
  return usd(x, 0);
};

/** The volume the heavy / spike / pace cards compare with (TimeframeEngine: the larger one). */
export function baseText(s, w) {
  const b = s.volume?.base;
  if (b?.used === 'sameHour') return 'vs same hours, last 14 days';
  return `vs prior ${w.base} median`;
}

/** Effort vs Result: what the recent taker delta bought in price, against the earlier part. */
function effortCard(s, w) {
  const e = s.volume?.effort;
  if (!e) return t(NA, 'info', `needs ${w.longWords} twice`);
  const move = signed(e.recentMove, 0);
  return t(e.label, e.tone, `last ${w.long}: ${signed(e.recentDelta, 1, ' ₿')} → ${move === NA ? NA : move.replace(/^([+-]?)/, '$1$')}`);
}

/** Absorption subtitle: what is being absorbed right now, else what was confirmed. */
const absorbSub = (s, side) => {
  const now = s.flow.absorbing;
  if (now === side || now === 'both') return side === 'sells' ? 'heavy selling held at a level: waiting' : 'heavy buying held at a level: waiting';
  return side === 'sells' ? 'heavy selling held at a level, then up' : 'heavy buying held at a level, then down';
};

/** A futures card: N/A with the reason while the feed is off or has no data yet. */
const fut = (s, fn) => {
  const f = s.futures;
  if (!f?.on) return t(NA, 'info', 'off · switch on above');
  if (!f.hasData) return t(NA, 'info', f.connected ? 'waiting for perp trades' : 'connecting to fstream.binance.com');
  return fn(f);
};

/**
 * Binance Futures (BTCUSDT perpetual) under Order Flow: shown only, never in a total.
 * snapshot.futures: FuturesFeed.window() of this candle (src/data/futures.js).
 */
export const futuresRows = (w) => [
  [
    card('Perp Delta', 'scale', (s) => fut(s, (f) => t(signed(f.delta, 1, ' ₿'), tone(f.delta),
      `last ${w.long} ${signed(f.recentDelta, 1, ' ₿')} · spot ${signed(s.volume?.delta, 1, ' ₿')}`))),
    card('Perp Taker Buy', 'buy', (s) => fut(s, (f) => t(pct(f.buyShare), f.buyShare > 50 ? 'bull' : f.buyShare < 50 ? 'bear' : 'flat', 'of perp volume, this candle')),
      pctBar((s) => (s.futures?.on && s.futures.hasData ? s.futures.buyShare : null))),
  ],
  [
    card('Longs Liquidated', 'sell', (s) => fut(s, (f) => t(usdShort(f.liqLong), f.liqLong > f.liqShort ? 'bear' : 'info', `forced sells · ${f.burst ? 'burst in the last minute' : 'this candle, at least'}`))),
    card('Shorts Liquidated', 'buy', (s) => fut(s, (f) => t(usdShort(f.liqShort), f.liqShort > f.liqLong ? 'bull' : 'info', `forced buys · ${f.burst ? 'burst in the last minute' : 'this candle, at least'}`))),
  ],
];
const TREND_TONE = { Uptrend: 'bull', Downtrend: 'bear' };
const VALUE_TONE = { 'Above value': 'bull', 'Below value': 'bear' };

/**
 * Window names of a timeframe for the card texts. M15: short 15s, mid 30s, long 3m, base
 * 60m (the minutes before the open used as "normal").
 * Order book cards always say 60s: the liquidity windows do not change with the timeframe.
 */
export function windowText(tfIn) {
  const tf = timeframe(tfIn);
  const { short, mid, long } = tf.windows;
  return {
    short: shortDuration(short), mid: shortDuration(mid), long: shortDuration(long),
    midS: mid <= 60 ? `${mid}s` : shortDuration(mid),
    shortWords: longDuration(short), midWords: longDuration(mid), longWords: longDuration(long),
    base: `${tf.contextMinutes}m`,
  };
}

const allSections = (w) => [
  { id: 'price', title: 'Price Behavior', rows: [

    [
      card('Time Above', 'clock', (s) => t(pct(s.price.pctAbove), 'bull', s.price.pctAbove == null ? '' : `${duration(s.price.secAbove)} above open`), { subIcon: 'percent', ...pctBar((s) => s.price.pctAbove) }),
      card('Time Below', 'clock', (s) => t(pct(s.price.pctBelow), 'bear', s.price.pctBelow == null ? '' : `${duration(s.price.secBelow)} below open`), { subIcon: 'percent', ...pctBar((s) => s.price.pctBelow) }),
    ],
    [
      card('Max Up Move', 'arrowUp', (s) => t(usd(s.maxUpMove), 'bull', `${pct(s.percent.maxUp, 3)} above open`), share((s) => s.maxUpMove)),
      card('Max Down Move', 'arrowDown', (s) => t(usd(s.maxDownMove), 'bear', `${pct(Math.abs(s.percent.maxDown), 3)} below open`), share((s) => s.maxDownMove)),
    ],
    [
      card('Up Speed', 'speedUp', (s) => t(usd(s.price.upSpeed, 1), 'bull', `$/min, last ${w.midS}`), { subIcon: 'clock', ...share((s) => s.price.upSpeed) }),
      card('Down Speed', 'speedDown', (s) => t(usd(s.price.downSpeed, 1), 'bear', `$/min, last ${w.midS}`), { subIcon: 'clock', ...share((s) => s.price.downSpeed) }),
    ],
    [
      card('Up Travel', 'trendUp', (s) => t(usd(s.price.upTravel, 0), 'bull', 'sum of 1s rises'), share((s) => s.price.upTravel)),
      card('Down Travel', 'trendDown', (s) => t(usd(s.price.downTravel, 0), 'bear', 'sum of 1s falls'), share((s) => s.price.downTravel)),
    ],
    [
      card('Up Acceleration', 'bolt', (s) => t(signed(s.price.upAccel, 1), tone(s.price.upAccel), `vs prior ${w.midS}`), { subIcon: 'clock', ...share((s) => s.price.upAccel) }),
      card('Down Acceleration', 'bolt', (s) => t(signed(s.price.downAccel, 1), tone(s.price.downAccel == null ? null : -s.price.downAccel), `vs prior ${w.midS}`), { subIcon: 'clock', ...share((s) => s.price.downAccel) }),
    ],
    [
      card('From Low', 'bounceUp', (s) => t(signed(s.percent.fromLow, 3, '%'), 'bull', 'distance from low'), share((s) => s.percent.fromLow)),
      card('From High', 'bounceDown', (s) => t(pct(s.percent.fromHigh, 3), 'bear', 'distance from high'), share((s) => s.percent.fromHigh)),
    ],
    [
      card('Avg Up Swing', 'trendUp', (s) => t(usd(s.price.avgUpSwing, 1), 'bull', 'per completed swing'), share((s) => s.price.avgUpSwing)),
      card('Avg Down Swing', 'trendDown', (s) => t(usd(s.price.avgDownSwing, 1), 'bear', 'per completed swing'), share((s) => s.price.avgDownSwing)),
    ],
    [
      card('Open Crosses', 'swap', (s) => t(num(s.price.crossCount, 0), 'info', 'beyond tolerance band')),
      card('Range', 'range', (s) => t(usd(s.high - s.low), 'info', `${pct(s.percent.range, 3)} of open`)),
    ],
    detail([card('Time At Open', 'flat', (s) => t(duration(s.price.secAt), 'flat', 'seconds closed exactly at open'), { subIcon: 'clock' })]),
  ] },

  { id: 'levels', title: 'High & Low Behavior', rows: [
    [
      card('New Highs', 'peak', (s) => t(num(s.extremes.high.newCount, 0), 'bull', 'breakout episodes'), share((s) => s.extremes.high.newCount)),
      card('New Lows', 'trough', (s) => t(num(s.extremes.low.newCount, 0), 'bear', 'breakdown episodes'), share((s) => s.extremes.low.newCount)),
    ],
    [
      card('Low Rejections', 'bounceUp', (s) => t(num(s.extremes.low.rejections, 0), 'bull', 'strong move away, not broken since'), share((s) => s.extremes.low.rejections)),
      card('High Rejections', 'bounceDown', (s) => t(num(s.extremes.high.rejections, 0), 'bear', 'strong move away, not broken since'), share((s) => s.extremes.high.rejections)),
    ],
    detail([
      card('High Touches', 'touch', (s) => t(num(s.extremes.high.touches, 0), 'bull', 'separate visits'), share((s) => s.extremes.high.touches)),
      card('Low Touches', 'touch', (s) => t(num(s.extremes.low.touches, 0), 'bear', 'separate visits'), share((s) => s.extremes.low.touches)),
    ]),
    [
      card('High Retests', 'retest', (s) => t(num(s.extremes.high.retests, 0), 'info', 'return without new high'), share((s) => s.extremes.high.retests)),
      card('Low Retests', 'retest', (s) => t(num(s.extremes.low.retests, 0), 'info', 'return without new low'), share((s) => s.extremes.low.retests)),
    ],
    [
      card('Bounces Off Low', 'arrowUp', (s) => t(num(s.extremes.low.pullbacks, 0), 'bull', 'small step back'), share((s) => s.extremes.low.pullbacks)),
      card('Pullbacks Off High', 'arrowDown', (s) => t(num(s.extremes.high.pullbacks, 0), 'bear', 'small step back'), share((s) => s.extremes.high.pullbacks)),
    ],
  ] },

  { id: 'wick', title: 'Wick Intelligence', rows: [
    [card('Dominance', 'scale', (s) => t(s.wick.dominance ?? NA, side(s.wick.dominance), 'larger wick side'), { kind: 'badge' })],
    [
      card('Lower Wick', 'wickDown', (s) => t(usd(s.wick.lower), 'bull', `${pct(s.percent.lowerWick, 3)} of open`), share((s) => s.wick.lower)),
      card('Upper Wick', 'wickUp', (s) => t(usd(s.wick.upper), 'bear', `${pct(s.percent.upperWick, 3)} of open`), share((s) => s.wick.upper)),
    ],
    [
      card('Lower Reject Strength', 'shield', (s) => t(num(s.wick.lowerStrength, 0), 'bull', 'score 0–100 vs ATR'), pctBar((s) => s.wick.lowerStrength)),
      card('Upper Reject Strength', 'shield', (s) => t(num(s.wick.upperStrength, 0), 'bear', 'score 0–100 vs ATR'), pctBar((s) => s.wick.upperStrength)),
    ],
    [
      card('Lower / Range', 'percent', (s) => t(pct(s.wick.lowerPct), 'bull', 'share of range'), pctBar((s) => s.wick.lowerPct)),
      card('Upper / Range', 'percent', (s) => t(pct(s.wick.upperPct), 'bear', 'share of range'), pctBar((s) => s.wick.upperPct)),
    ],
    [
      card('Late Low Rejections', 'bounceUp', (s) => t(count(s.wick.lateLower), 'bull', s.wick.lateLower == null ? 'counted in the last 20% of the candle' : 'late: broke the low, back in on volume'), share((s) => s.wick.lateLower)),
      card('Late High Rejections', 'bounceDown', (s) => t(count(s.wick.lateUpper), 'bear', s.wick.lateUpper == null ? 'counted in the last 20% of the candle' : 'late: broke the high, back in on volume'), share((s) => s.wick.lateUpper)),
    ],
    detail([
      card('Lower Growth', 'wickDown', (s) => t(signed(s.wick.lowerGrowth, 1), tone(s.wick.lowerGrowth), `$/min, last ${w.midS}`), { subIcon: 'clock', ...share((s) => s.wick.lowerGrowth) }),
      card('Upper Growth', 'wickUp', (s) => t(signed(s.wick.upperGrowth, 1), tone(s.wick.upperGrowth == null ? null : -s.wick.upperGrowth), `$/min, last ${w.midS}`), { subIcon: 'clock', ...share((s) => s.wick.upperGrowth) }),
    ]),
    detail([
      card('Lower Growth Accel', 'bolt', (s) => t(signed(s.wick.lowerAccel, 1), tone(s.wick.lowerAccel), `vs prior ${w.midS}`), { subIcon: 'clock', ...share((s) => s.wick.lowerAccel) }),
      card('Upper Growth Accel', 'bolt', (s) => t(signed(s.wick.upperAccel, 1), tone(s.wick.upperAccel == null ? null : -s.wick.upperAccel), `vs prior ${w.midS}`), { subIcon: 'clock', ...share((s) => s.wick.upperAccel) }),
    ]),
    detail([
      card('Body', 'body', (s) => t(usd(s.wick.body), tone(s.current - s.open), `${pct(s.percent.body, 3)} of open`)),
      card('Body / Range', 'percent', (s) => t(pct(s.wick.bodyPct), 'info', 'share of range'), pctBar((s) => s.wick.bodyPct)),
    ]),
    [
      card('Body Growth', 'body', (s) => t(signed(s.wick.bodyGrowth, 1), 'info', `$/min, last ${w.midS}`), { subIcon: 'clock' }),
      card('Wick / Body', 'scale', (s) => t(num(s.wick.wickToBody, 2), 'info', 'both wicks ÷ body')),
    ],
    [card('Forming Now', 'wave', (s) => t(s.wick.forming ?? NA, 'flat', 'live estimate, not a forecast'), { kind: 'text' })],
  ] },

  { id: 'volume', title: 'Volume Intelligence', rows: [
    [card('Volume Delta', 'scale', (s) => t(signed(s.volume.delta, 1, ' ₿'), tone(s.volume.delta), s.volume.deltaPct == null ? '' : `${signed(s.volume.deltaPct, 1, '%')} of total volume`), pctBar((s) => s.volume.deltaPct))],
    [
      card('Taker Buy', 'buy', (s) => t(btc(s.volume.buy), 'bull', s.volume.buyPct == null ? '' : `${pct(s.volume.buyPct)} of volume`), pctBar((s) => s.volume.buyPct)),
      card('Taker Sell', 'sell', (s) => t(btc(s.volume.sell), 'bear', s.volume.sellPct == null ? '' : `${pct(s.volume.sellPct)} of volume`), pctBar((s) => s.volume.sellPct)),
    ],
    [card('Effort vs Result', 'scale', (s) => effortCard(s, w), { kind: 'badge' })],
    [card('CVD (UTC day)', 'pulse', (s) => t(signed(s.volume.dayCvd, 0, ' ₿'), tone(s.volume.dayCvd), 'cumulative delta since 00:00 UTC'))],
    [card('Spikes', 'bolt', (s) => t(num(s.volume.spikes, 0), s.volume.spikes ? 'warn' : 'flat', `minutes ≥3× normal (${baseText(s, w).replace(/^vs /, '')})`))],
    [
      card('Total Volume', 'volume', (s) => t(btc(s.volume.total), 'info', `${num(s.volume.trades, 0)} trades`)),
      card('Pace vs Normal', 'gauge', (s) => t(times(s.volume.relative), 'info', baseText(s, w))),
    ],
    [
      card('Volume Accel', 'bolt', (s) => t(signed(s.volume.accelPct, 0, '%'), 'info', `${w.midS} vs prior ${w.midS}`), { subIcon: 'clock' }),
      card('Avg / Minute', 'volume', (s) => t(btc(s.volume.avgPerMinute, 2), 'info', 'this candle')),
    ],
    [
      card('Busiest Minute', 'arrowUp', (s) => t(btc(s.volume.highestMinute?.v), 'info', minute(s.volume.highestMinute)), share((s) => s.volume.highestMinute?.v)),
      card('Quietest Minute', 'arrowDown', (s) => t(btc(s.volume.lowestMinute?.v, 2), 'info', minute(s.volume.lowestMinute)), share((s) => s.volume.lowestMinute?.v)),
    ],
    [card('Concentration', 'layers', (s) => t(pct(s.volume.concentrationPct), 'info', 'volume in top 5 levels'), pctBar((s) => s.volume.concentrationPct))],
    detail([card('Buy/Sell Ratio', 'scale', (s) => t(num(s.volume.imbalance, 2), tone(s.volume.imbalance == null ? null : s.volume.imbalance - 1), 'taker buy ÷ sell'))]),
    detail([card('Top Price Level', 'target', (s) => t(usd(s.volume.poc, 0), 'info', `$${s.volume.priceBin} price bucket`))]),
  ] },

  { id: 'momentum', title: 'Momentum & Volatility', rows: [
    [
      card('Bull Momentum', 'trendUp', (s) => t(num(s.momentum.bullish, 0), 'bull', 'score 0–100'), pctBar((s) => s.momentum.bullish)),
      card('Bear Momentum', 'trendDown', (s) => t(num(s.momentum.bearish, 0), 'bear', 'score 0–100'), pctBar((s) => s.momentum.bearish)),
    ],
    [
      card(`${w.mid} Momentum`, 'pulse', (s) => t(sg(s.momentum.m60), tone(s.momentum.m60), `last ${w.midWords}`), { subIcon: 'clock', ...sigma((s) => s.momentum.m60) }),
      card(`${w.long} Momentum`, 'pulse', (s) => t(sg(s.momentum.m300), tone(s.momentum.m300), `last ${w.longWords}`), { subIcon: 'clock', ...sigma((s) => s.momentum.m300) }),
    ],
    [
      card(`${w.short} Momentum`, 'pulse', (s) => t(sg(s.momentum.m30), tone(s.momentum.m30), `last ${w.shortWords}`), { subIcon: 'clock', ...sigma((s) => s.momentum.m30) }),
      card('Momentum Accel', 'bolt', (s) => t(sg(s.momentum.accel), tone(s.momentum.accel), s.momentum.phase ?? ''), sigma((s) => s.momentum.accel)),
    ],
    [
      card('10s Shock', 'bolt', (s) => t(signed(s.momentum.spikeNow, 1, 'σ'), Math.abs(s.momentum.spikeNow) >= 4 ? 'warn' : 'flat', '≥4σ = spike or drop'), sigma((s) => s.momentum.spikeNow)),
      card('Regime', 'wave', (s) => t(s.volatility.regime ?? NA, 'warn', 'volatility state'), { kind: 'badge' }),
    ],
    [card('Market Regime', 'wave', (s) => t(s.regime?.tag ?? NA, REGIME_TONE[s.regime?.tag] ?? 'flat', 'trend / range / expansion · shown, not in the total'), { kind: 'badge' })],
    [
      card('Short Volatility', 'wave', (s) => t(times(s.volatility.short), 'info', `${w.midS} vs baseline`)),
      card(`${w.long} Volatility`, 'wave', (s) => t(times(s.volatility.medium), 'info', `${w.long} vs baseline`)),
    ],
    detail([
      card('Range Expansion', 'expand', (s) => t(pct(s.volatility.expansionPct, 0), 'warn', `${w.long} vs prior ${w.long}`), pctBar((s) => s.volatility.expansionPct)),
      card('Range Compression', 'compress', (s) => t(pct(s.volatility.compressionPct, 0), 'info', `${w.long} vs prior ${w.long}`), pctBar((s) => s.volatility.compressionPct)),
    ]),
    [
      card(`${w.long} Range`, 'range', (s) => t(usd(s.volatility.range5m, 0), 'info', s.volatility.range5mVsAvg == null ? '' : `${num(s.volatility.range5mVsAvg)}× average`)),
      card('Candle Growth', 'expand', (s) => t(usd(s.volatility.expansionRate, 1), 'info', '$/min of range')),
    ],
    [
      card('Consistency', 'target', (s) => t(pct(s.volatility.consistency, 0), 'info', '100% = one-way move'), pctBar((s) => s.volatility.consistency)),
      card('Avg 1s Move', 'pulse', (s) => t(usd(s.volatility.avgMovePerSec), 'info', `last ${w.midS}`), { subIcon: 'clock' }),
    ],
  ] },

  { id: 'pressure', title: 'Market Pressure', rows: [
    [
      card(`Buying ${w.mid}`, 'buy', (s) => t(pct(s.pressure.buying1m), 'bull', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.buying1m) }),
      card(`Selling ${w.mid}`, 'sell', (s) => t(pct(s.pressure.selling1m), 'bear', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.selling1m) }),
    ],
    [
      card(`Buying ${w.long}`, 'buy', (s) => t(pct(s.pressure.buying5m), 'bull', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.buying5m) }),
      card(`Selling ${w.long}`, 'sell', (s) => t(pct(s.pressure.selling5m), 'bear', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.selling5m) }),
    ],
    [
      card('Breakouts Held', 'breakUp', (s) => t(count(s.pressure.breakoutsHeld), 'bull', `beyond a high or level, held ${w.mid}`), share((s) => s.pressure.breakoutsHeld)),
      card('Breakdowns Held', 'breakDown', (s) => t(count(s.pressure.breakdownsHeld), 'bear', `beyond a low or level, held ${w.mid}`), share((s) => s.pressure.breakdownsHeld)),
    ],
    [
      card('Low Sweeps', 'bounceUp', (s) => t(count(s.pressure.lowSweeps), 'bull', 'broke a low, back inside fast'), share((s) => s.pressure.lowSweeps)),
      card('High Sweeps', 'bounceDown', (s) => t(count(s.pressure.highSweeps), 'bear', 'broke a high, back inside fast'), share((s) => s.pressure.highSweeps)),
    ],
    detail([
      card('Breakout Attempts', 'breakUp', (s) => t(num(s.pressure.breakoutAttempts, 0), 'bull', s.pressure.prevHigh == null ? '' : `above ${usd(s.pressure.prevHigh, 0)}`), share((s) => s.pressure.breakoutAttempts)),
      card('Breakdown Attempts', 'breakDown', (s) => t(num(s.pressure.breakdownAttempts, 0), 'bear', s.pressure.prevLow == null ? '' : `below ${usd(s.pressure.prevLow, 0)}`), share((s) => s.pressure.breakdownAttempts)),
    ]),
    detail([
      card('Failed Breakdowns', 'failed', (s) => t(num(s.pressure.failedBreakdowns, 0), 'bull', 'price came back inside'), share((s) => s.pressure.failedBreakdowns)),
      card('Failed Breakouts', 'failed', (s) => t(num(s.pressure.failedBreakouts, 0), 'bear', 'price came back inside'), share((s) => s.pressure.failedBreakouts)),
    ]),
    detail([
      card('Recovery From Low', 'bounceUp', (s) => t(pct(s.pressure.recoveryFromLow, 0), 'bull', 'of candle range'), pctBar((s) => s.pressure.recoveryFromLow)),
      card('Pullback From High', 'bounceDown', (s) => t(pct(s.pressure.pullbackFromHigh, 0), 'bear', 'of candle range'), pctBar((s) => s.pressure.pullbackFromHigh)),
    ]),
    [
      card('Book Imbalance', 'book', (s) => t(signed(s.pressure.bookImbalance, 0, '%'), tone(s.pressure.bookImbalance), 'top 20, can be spoofed'), pctBar((s) => s.pressure.bookImbalance)),
      card('Rejection / Momentum', 'scale', (s) => t(num(s.pressure.rejectionToMomentum, 2), 'info', `rejection vs ${w.long} move`)),
    ],
  ] },
  { id: 'flow', title: 'Order Flow & Absorption', rows: [
    [
      card('Buy-Led Seconds', 'buy', (s) => t(count(s.flow.buyLed), 'bull', 'taker buy > sell that second'), share((s) => s.flow.buyLed)),
      card('Sell-Led Seconds', 'sell', (s) => t(count(s.flow.sellLed), 'bear', 'taker sell > buy that second'), share((s) => s.flow.sellLed)),
    ],
    [
      card('Longest Buy Run', 'trendUp', (s) => t(secs(s.flow.maxBuyRun), 'bull', 'buy-led seconds in a row'), { subIcon: 'clock', ...share((s) => s.flow.maxBuyRun) }),
      card('Longest Sell Run', 'trendDown', (s) => t(secs(s.flow.maxSellRun), 'bear', 'sell-led seconds in a row'), { subIcon: 'clock', ...share((s) => s.flow.maxSellRun) }),
    ],
    [card('Current Run', 'swap', (s) => t(s.flow.run == null ? NA : `${RUN_SIDE(s.flow.run)} ${secs(Math.abs(s.flow.run))}`, tone(s.flow.run), 'side leading the latest seconds'), { subIcon: 'clock' })],
    [
      card('Heavy Buy Seconds', 'bolt', (s) => t(count(s.flow.heavyBuy), 'bull', 'buy-led, ≥5× typical 1s volume'), share((s) => s.flow.heavyBuy)),
      card('Heavy Sell Seconds', 'bolt', (s) => t(count(s.flow.heavySell), 'bear', 'sell-led, ≥5× typical 1s volume'), share((s) => s.flow.heavySell)),
    ],
    [
      card('Biggest Buy Second', 'arrowUp', (s) => t(btc(s.flow.maxBuy, 2), 'bull', 'largest taker buy in 1s'), share((s) => s.flow.maxBuy)),
      card('Biggest Sell Second', 'arrowDown', (s) => t(btc(s.flow.maxSell, 2), 'bear', 'largest taker sell in 1s'), share((s) => s.flow.maxSell)),
    ],
    [
      card('Sells Absorbed', 'magnet', (s) => t(count(s.flow.sellsAbsorbed), 'bull', absorbSub(s, 'sells')), share((s) => s.flow.sellsAbsorbed)),
      card('Buys Absorbed', 'magnet', (s) => t(count(s.flow.buysAbsorbed), 'bear', absorbSub(s, 'buys')), share((s) => s.flow.buysAbsorbed)),
    ],
    [
      card('Buy Push', 'speedUp', (s) => t(withUnit(usd(s.flow.buyPush, 0), '/₿'), 'bull', 'rise per ₿ of net taker buying'), share((s) => s.flow.buyPush)),
      card('Sell Push', 'speedDown', (s) => t(withUnit(usd(s.flow.sellPush, 0), '/₿'), 'bear', 'fall per ₿ of net taker selling'), share((s) => s.flow.sellPush)),
    ],
    [
      card('Bullish Divergence', 'bounceUp', (s) => t(count(s.flow.bullDiv), 'bull', 'swings: lower low, CVD higher'), share((s) => s.flow.bullDiv)),
      card('Bearish Divergence', 'bounceDown', (s) => t(count(s.flow.bearDiv), 'bear', 'swings: higher high, CVD lower'), share((s) => s.flow.bearDiv)),
    ],
    [
      card('Up-Tick Activity', 'pulse', (s) => t(withUnit(num(s.flow.upActivity, 1), ' /s'), 'bull', 'trades per rising second'), share((s) => s.flow.upActivity)),
      card('Down-Tick Activity', 'pulse', (s) => t(withUnit(num(s.flow.downActivity, 1), ' /s'), 'bear', 'trades per falling second'), share((s) => s.flow.downActivity)),
    ],
    [
      card('Up-Tick Volume', 'volume', (s) => t(btc(s.flow.upVolume), 'bull', 'traded in rising seconds'), share((s) => s.flow.upVolume)),
      card('Down-Tick Volume', 'volume', (s) => t(btc(s.flow.downVolume), 'bear', 'traded in falling seconds'), share((s) => s.flow.downVolume)),
    ],
    [card('Flow Persistence', 'retest', (s) => t(pct(s.flow.persistence, 0), 'info', 'same side leads the next second'), pctBar((s) => s.flow.persistence))],
  ] },

  { id: 'liquidity', title: 'Order Book Liquidity', rows: [
    [
      card('Near Bid Depth', 'droplet', (s) => t(btc(s.liquidity.nearBid), 'bull', 'top 5 bid levels'), share((s) => s.liquidity.nearBid)),
      card('Near Ask Depth', 'droplet', (s) => t(btc(s.liquidity.nearAsk), 'bear', 'top 5 ask levels'), share((s) => s.liquidity.nearAsk)),
    ],
    [
      card('Bid Wall', 'layers', (s) => t(btc(s.liquidity.bidWall?.qty), 'bull', s.liquidity.bidWall ? `largest bid at ${usd(s.liquidity.bidWall.price, 0)}` : ''), share((s) => s.liquidity.bidWall?.qty)),
      card('Ask Wall', 'layers', (s) => t(btc(s.liquidity.askWall?.qty), 'bear', s.liquidity.askWall ? `largest ask at ${usd(s.liquidity.askWall.price, 0)}` : ''), share((s) => s.liquidity.askWall?.qty)),
    ],
    [
      card('Bid-Heavy Time', 'clock', (s) => t(secs(s.liquidity.bidHeavy), 'bull', 'top-20 bids > asks'), share((s) => s.liquidity.bidHeavy)),
      card('Ask-Heavy Time', 'clock', (s) => t(secs(s.liquidity.askHeavy), 'bear', 'top-20 asks > bids'), share((s) => s.liquidity.askHeavy)),
    ],
    [
      card('Bid Stacks', 'stairsUp', (s) => t(count(s.liquidity.bidStacks), 'bull', 'top-5 bids +30% in one update'), share((s) => s.liquidity.bidStacks)),
      card('Ask Stacks', 'stairsDown', (s) => t(count(s.liquidity.askStacks), 'bear', 'top-5 asks +30% in one update'), share((s) => s.liquidity.askStacks)),
    ],
    [
      card('Ask Pulls', 'failed', (s) => t(count(s.liquidity.askPulls), 'bull', 'top-5 asks −30%, not traded'), share((s) => s.liquidity.askPulls)),
      card('Bid Pulls', 'failed', (s) => t(count(s.liquidity.bidPulls), 'bear', 'top-5 bids −30%, not traded'), share((s) => s.liquidity.bidPulls)),
    ],
    [
      card('Asks Consumed', 'buy', (s) => t(count(s.liquidity.askConsumed), 'bull', 'top-5 asks taken by buyers'), share((s) => s.liquidity.askConsumed)),
      card('Bids Consumed', 'sell', (s) => t(count(s.liquidity.bidConsumed), 'bear', 'top-5 bids taken by sellers'), share((s) => s.liquidity.bidConsumed)),
    ],
    [
      card('Bid Spoofs', 'failed', (s) => t(count(s.liquidity.bidSpoofs), 'info', 'bid wall gone within 3 updates, not counted')),
      card('Ask Spoofs', 'failed', (s) => t(count(s.liquidity.askSpoofs), 'info', 'ask wall gone within 3 updates, not counted')),
    ],
    [
      card('Buying vs Ask', 'buy', (s) => t(times(s.liquidity.buyVsAsk), 'bull', '60s taker buy ÷ near ask'), share((s) => s.liquidity.buyVsAsk)),
      card('Selling vs Bid', 'sell', (s) => t(times(s.liquidity.sellVsBid), 'bear', '60s taker sell ÷ near bid'), share((s) => s.liquidity.sellVsBid)),
    ],
    [
      card('Bid Depth Change', 'trendUp', (s) => t(signed(s.liquidity.bidChange, 1, '%'), tone(s.liquidity.bidChange), 'top 20 vs 60s ago'), { subIcon: 'clock', ...share((s) => s.liquidity.bidChange) }),
      card('Ask Depth Change', 'trendDown', (s) => t(signed(s.liquidity.askChange, 1, '%'), tone(s.liquidity.askChange == null ? null : -s.liquidity.askChange), 'top 20 vs 60s ago'), { subIcon: 'clock', ...share((s) => s.liquidity.askChange) }),
    ],
    [
      card('Bid Density', 'book', (s) => t(btc(s.liquidity.bidDensity, 2), 'bull', 'per $10 of the top-20 bids'), share((s) => s.liquidity.bidDensity)),
      card('Ask Density', 'book', (s) => t(btc(s.liquidity.askDensity, 2), 'bear', 'per $10 of the top-20 asks'), share((s) => s.liquidity.askDensity)),
    ],
    [
      card('Avg Spread', 'range', (s) => t(usd(s.liquidity.avgSpread, 2), 'info', 'best ask − best bid, mean')),
      card('Widest Spread', 'expand', (s) => t(usd(s.liquidity.maxSpread, 2), 'info', 'this candle')),
    ],
    [card('Top-of-Book Lean', 'scale', (s) => t(signed(s.liquidity.topLean, 0, '%'), tone(s.liquidity.topLean), 'best bid size vs best ask size'), pctBar((s) => s.liquidity.topLean))],
    [card('Book Coverage', 'gauge', (s) => {
      const c = s.liquidity.coverage;
      if (!s.liquidity.samples || c == null) return t(NA, 'info', 'book updates seen this candle');
      const counted = c >= MIN_BOOK_COVERAGE;
      return t(secs(s.liquidity.samples), counted ? 'info' : 'warn',
        `${pct(c, 0)} of candle · ${counted ? 'in totals' : `in totals from ${MIN_BOOK_COVERAGE}%`}`);
    }, { subIcon: 'clock' })],
  ] },

  { id: 'structure', title: 'Market Structure', rows: [
    [
      card('Higher Highs', 'stairsUp', (s) => t(count(s.structure.higherHighs), 'bull', 'swing high above the last one'), share((s) => s.structure.higherHighs)),
      card('Lower Lows', 'stairsDown', (s) => t(count(s.structure.lowerLows), 'bear', 'swing low below the last one'), share((s) => s.structure.lowerLows)),
    ],
    [
      card('Higher Lows', 'stairsUp', (s) => t(count(s.structure.higherLows), 'bull', 'swing low above the last one'), share((s) => s.structure.higherLows)),
      card('Lower Highs', 'stairsDown', (s) => t(count(s.structure.lowerHighs), 'bear', 'swing high below the last one'), share((s) => s.structure.lowerHighs)),
    ],
    [
      card('Bullish BOS', 'breakUp', (s) => t(count(s.structure.bosUp), 'bull', `above the last swing high, held ${w.mid}`), share((s) => s.structure.bosUp)),
      card('Bearish BOS', 'breakDown', (s) => t(count(s.structure.bosDown), 'bear', `below the last swing low, held ${w.mid}`), share((s) => s.structure.bosDown)),
    ],
    [
      card('Failed Bearish BOS', 'bounceUp', (s) => t(count(s.structure.failedBosDown), 'bull', 'broke a swing low, back above'), share((s) => s.structure.failedBosDown)),
      card('Failed Bullish BOS', 'bounceDown', (s) => t(count(s.structure.failedBosUp), 'bear', 'broke a swing high, back below'), share((s) => s.structure.failedBosUp)),
    ],
    [
      card('Bullish CHoCH', 'swap', (s) => t(count(s.structure.chochUp), 'bull', 'first upside break after a downside one'), share((s) => s.structure.chochUp)),
      card('Bearish CHoCH', 'swap', (s) => t(count(s.structure.chochDown), 'bear', 'first downside break after an upside one'), share((s) => s.structure.chochDown)),
    ],
    [card('Structure', 'wave', (s) => t(s.structure.trend ?? NA, TREND_TONE[s.structure.trend] ?? 'flat', 'last swing high and low'), { kind: 'badge' })],
    [
      card('Above Swing Low', 'bounceUp', (s) => t(signedUsd(s.structure.fromSwingLow), 'info', 'price − last swing low')),
      card('Below Swing High', 'bounceDown', (s) => t(signedUsd(s.structure.toSwingHigh), 'info', 'last swing high − price')),
    ],
    [
      card('Avg Up Leg', 'trendUp', (s) => t(secs(s.structure.avgUpLeg), 'bull', 'time per completed up leg'), { subIcon: 'clock', ...share((s) => s.structure.avgUpLeg) }),
      card('Avg Down Leg', 'trendDown', (s) => t(secs(s.structure.avgDownLeg), 'bear', 'time per completed down leg'), { subIcon: 'clock', ...share((s) => s.structure.avgDownLeg) }),
    ],
    [
      card('Pullback Depth', 'percent', (s) => t(pct(s.structure.pullbackDepth, 0), 'info', 'down leg ÷ prior up leg'), pctBar((s) => s.structure.pullbackDepth)),
      card('Bounce Depth', 'percent', (s) => t(pct(s.structure.bounceDepth, 0), 'info', 'up leg ÷ prior down leg'), pctBar((s) => s.structure.bounceDepth)),
    ],
    [card('Active Leg', 'pulse', (s) => t(signedUsd(s.structure.activeLeg), tone(s.structure.activeLeg), s.structure.activeLegSec == null ? 'from the last swing point' : `from the last swing point, ${secs(s.structure.activeLegSec)}`), { subIcon: 'clock' })],
    [
      card('Rising Minutes', 'arrowUp', (s) => t(count(s.structure.risingMinutes), 'bull', 'higher high and higher low'), share((s) => s.structure.risingMinutes)),
      card('Falling Minutes', 'arrowDown', (s) => t(count(s.structure.fallingMinutes), 'bear', 'lower high and lower low'), share((s) => s.structure.fallingMinutes)),
    ],
    [
      card('Green Minutes', 'body', (s) => t(count(s.structure.greenMinutes), 'bull', 'minute closed above its open'), share((s) => s.structure.greenMinutes)),
      card('Red Minutes', 'body', (s) => t(count(s.structure.redMinutes), 'bear', 'minute closed below its open'), share((s) => s.structure.redMinutes)),
    ],
    [
      card('Longest Green Run', 'trendUp', (s) => t(minutes(s.structure.maxGreenRun), 'bull', 'green minutes in a row'), share((s) => s.structure.maxGreenRun)),
      card('Longest Red Run', 'trendDown', (s) => t(minutes(s.structure.maxRedRun), 'bear', 'red minutes in a row'), share((s) => s.structure.maxRedRun)),
    ],
  ] },

  { id: 'vwap', title: 'VWAP & Value Area', rows: [
    [
      card('Candle VWAP', 'target', (s) => t(usd(s.vwap.vwap), 'info', 'volume-weighted average price')),
      card('VWAP σ Band', 'range', (s) => t(usd(s.vwap.band), 'info', 'volume-weighted 1σ')),
    ],
    [
      card('Time Above VWAP', 'clock', (s) => t(secs(s.vwap.secAbove), 'bull', 'seconds closed above'), share((s) => s.vwap.secAbove)),
      card('Time Below VWAP', 'clock', (s) => t(secs(s.vwap.secBelow), 'bear', 'seconds closed below'), share((s) => s.vwap.secBelow)),
    ],
    [
      card('Above +1σ Band', 'breakUp', (s) => t(secs(s.vwap.aboveBand), 'bull', 'seconds closed beyond +1σ'), { subIcon: 'clock', ...share((s) => s.vwap.aboveBand) }),
      card('Below −1σ Band', 'breakDown', (s) => t(secs(s.vwap.belowBand), 'bear', 'seconds closed beyond −1σ'), { subIcon: 'clock', ...share((s) => s.vwap.belowBand) }),
    ],
    [
      card('VWAP Distance', 'scale', (s) => t(sg(s.vwap.position), tone(s.vwap.position), 'price vs VWAP, in VWAP σ'), sigma((s) => s.vwap.position)),
      card('VWAP Slope', 'speedUp', (s) => t(signedUsd(s.vwap.slope, 1), tone(s.vwap.slope), `$/min, last ${w.longWords}`), { subIcon: 'clock' }),
    ],
    [
      card('VWAP Holds', 'bounceUp', (s) => t(count(s.vwap.holds), 'bull', 'touched from above, bounced'), share((s) => s.vwap.holds)),
      card('VWAP Rejections', 'bounceDown', (s) => t(count(s.vwap.rejects), 'bear', 'touched from below, dropped'), share((s) => s.vwap.rejects)),
    ],
    [
      card('Volume Above VWAP', 'volume', (s) => t(btc(s.vwap.volAbove), 'bull', 'traded while above'), share((s) => s.vwap.volAbove)),
      card('Volume Below VWAP', 'volume', (s) => t(btc(s.vwap.volBelow), 'bear', 'traded while below'), share((s) => s.vwap.volBelow)),
    ],
    [
      card('Buying Above VWAP', 'buy', (s) => t(pct(s.vwap.buyingAbove), 'bull', 'taker buy share while above'), pctBar((s) => s.vwap.buyingAbove)),
      card('Selling Below VWAP', 'sell', (s) => t(pct(s.vwap.sellingBelow), 'bear', 'taker sell share while below'), pctBar((s) => s.vwap.sellingBelow)),
    ],
    [
      card('Max Stretch Above', 'expand', (s) => t(withUnit(num(s.vwap.maxAbove, 1), 'σ'), 'bull', 'furthest close above VWAP'), sigma((s) => s.vwap.maxAbove)),
      card('Max Stretch Below', 'compress', (s) => t(withUnit(num(s.vwap.maxBelow, 1), 'σ'), 'bear', 'furthest close below VWAP'), sigma((s) => s.vwap.maxBelow)),
    ],
    [
      card('Value Area High', 'peak', (s) => t(usd(s.vwap.vah, 0), 'info', 'top of the 70% volume zone')),
      card('Value Area Low', 'trough', (s) => t(usd(s.vwap.val, 0), 'info', 'bottom of the 70% volume zone')),
    ],
    [
      card('Time Above Value', 'arrowUp', (s) => t(secs(s.vwap.aboveValue), 'bull', 'seconds closed above VAH'), { subIcon: 'clock', ...share((s) => s.vwap.aboveValue) }),
      card('Time Below Value', 'arrowDown', (s) => t(secs(s.vwap.belowValue), 'bear', 'seconds closed below VAL'), { subIcon: 'clock', ...share((s) => s.vwap.belowValue) }),
    ],
    [
      card('POC Shifts Up', 'stairsUp', (s) => t(count(s.vwap.pocUp), 'bull', 'top price level moved higher'), share((s) => s.vwap.pocUp)),
      card('POC Shifts Down', 'stairsDown', (s) => t(count(s.vwap.pocDown), 'bear', 'top price level moved lower'), share((s) => s.vwap.pocDown)),
    ],
    [card('VWAP Crosses', 'swap', (s) => t(count(s.vwap.crosses), 'info', 'beyond tolerance band'))],
    [card('Price vs Value', 'layers', (s) => t(s.vwap.valuePosition ?? NA, VALUE_TONE[s.vwap.valuePosition] ?? 'flat', 'live price vs value area'), { kind: 'badge' })],
  ] },
];

/**
 * Dashboard order = SECTION_ORDER (src/engine/sectionBias.js, the same on every timeframe),
 * so the sections that move the needle most are at the top. Every timeframe uses the
 * same order (same layout on every dashboard); only the window names in the texts change.
 */
const cache = new Map();
export function sectionsFor(tfIn) {
  const tf = timeframe(tfIn);
  if (!cache.has(tf.id)) {
    const all = allSections(windowText(tf));
    cache.set(tf.id, SECTION_ORDER.map((id) => all.find((x) => x.id === id)));
  }
  return cache.get(tf.id);
}

/** The sections with M15's window names (the default timeframe; each dashboard builds its own: sectionsFor). */
export const SECTIONS = sectionsFor('M15');
