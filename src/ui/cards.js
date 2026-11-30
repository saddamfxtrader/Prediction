import { num, signed, usd, pct, btc, duration, tone, NA } from './format.js';

/*
 * Card definitions. `rows` is the exact on-screen order: [left, right] pairs, or [card] = full row.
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
const times = (x) => (x == null ? NA : `${num(x, 2)}×`);
const sg = (x) => signed(x, 2, 'σ');

export const SECTIONS = [
  { id: 'price', title: 'Price Behavior', rows: [
    [card('Vs Open', 'swap', (s) => t(signed(s.price.diff, 2), tone(s.price.diff), `${signed(s.percent.change, 3, '%')} from open`))],
    [
      card('Time Above', 'clock', (s) => t(pct(s.price.pctAbove), 'bull', s.price.pctAbove == null ? '' : `${duration(s.price.secAbove)} above open`), { subIcon: 'percent', ...pctBar((s) => s.price.pctAbove) }),
      card('Time Below', 'clock', (s) => t(pct(s.price.pctBelow), 'bear', s.price.pctBelow == null ? '' : `${duration(s.price.secBelow)} below open`), { subIcon: 'percent', ...pctBar((s) => s.price.pctBelow) }),
    ],
    [
      card('Max Up Move', 'arrowUp', (s) => t(usd(s.maxUpMove), 'bull', `${pct(s.percent.maxUp, 3)} above open`), share((s) => s.maxUpMove)),
      card('Max Down Move', 'arrowDown', (s) => t(usd(s.maxDownMove), 'bear', `${pct(Math.abs(s.percent.maxDown), 3)} below open`), share((s) => s.maxDownMove)),
    ],
    [
      card('Up Speed', 'speedUp', (s) => t(usd(s.price.upSpeed, 1), 'bull', '$/min, last 60s'), { subIcon: 'clock', ...share((s) => s.price.upSpeed) }),
      card('Down Speed', 'speedDown', (s) => t(usd(s.price.downSpeed, 1), 'bear', '$/min, last 60s'), { subIcon: 'clock', ...share((s) => s.price.downSpeed) }),
    ],
    [
      card('Up Travel', 'trendUp', (s) => t(usd(s.price.upTravel, 0), 'bull', 'sum of 1s rises'), share((s) => s.price.upTravel)),
      card('Down Travel', 'trendDown', (s) => t(usd(s.price.downTravel, 0), 'bear', 'sum of 1s falls'), share((s) => s.price.downTravel)),
    ],
    [
      card('Up Acceleration', 'bolt', (s) => t(signed(s.price.upAccel, 1), tone(s.price.upAccel), 'vs prior 60s'), { subIcon: 'clock', ...share((s) => s.price.upAccel) }),
      card('Down Acceleration', 'bolt', (s) => t(signed(s.price.downAccel, 1), tone(s.price.downAccel == null ? null : -s.price.downAccel), 'vs prior 60s'), { subIcon: 'clock', ...share((s) => s.price.downAccel) }),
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
    [card('Time At Open', 'flat', (s) => t(duration(s.price.secAt), 'flat', 'seconds closed exactly at open'), { subIcon: 'clock' })],
  ] },

  { id: 'levels', title: 'High & Low Behavior', rows: [
    [
      card('New Highs', 'peak', (s) => t(num(s.extremes.high.newCount, 0), 'bull', 'breakout episodes'), share((s) => s.extremes.high.newCount)),
      card('New Lows', 'trough', (s) => t(num(s.extremes.low.newCount, 0), 'bear', 'breakdown episodes'), share((s) => s.extremes.low.newCount)),
    ],
    [
      card('Low Rejections', 'bounceUp', (s) => t(num(s.extremes.low.rejections, 0), 'bull', 'strong move away'), share((s) => s.extremes.low.rejections)),
      card('High Rejections', 'bounceDown', (s) => t(num(s.extremes.high.rejections, 0), 'bear', 'strong move away'), share((s) => s.extremes.high.rejections)),
    ],
    [
      card('High Touches', 'touch', (s) => t(num(s.extremes.high.touches, 0), 'bull', 'separate visits'), share((s) => s.extremes.high.touches)),
      card('Low Touches', 'touch', (s) => t(num(s.extremes.low.touches, 0), 'bear', 'separate visits'), share((s) => s.extremes.low.touches)),
    ],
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
    [card('Dominance', 'scale', (s) => t(s.wick.dominance, side(s.wick.dominance), 'larger wick side'), { kind: 'badge' })],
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
      card('Lower Growth', 'wickDown', (s) => t(signed(s.wick.lowerGrowth, 1), tone(s.wick.lowerGrowth), '$/min, last 60s'), { subIcon: 'clock', ...share((s) => s.wick.lowerGrowth) }),
      card('Upper Growth', 'wickUp', (s) => t(signed(s.wick.upperGrowth, 1), tone(s.wick.upperGrowth == null ? null : -s.wick.upperGrowth), '$/min, last 60s'), { subIcon: 'clock', ...share((s) => s.wick.upperGrowth) }),
    ],
    [
      card('Lower Growth Accel', 'bolt', (s) => t(signed(s.wick.lowerAccel, 1), tone(s.wick.lowerAccel), 'vs prior 60s'), { subIcon: 'clock', ...share((s) => s.wick.lowerAccel) }),
      card('Upper Growth Accel', 'bolt', (s) => t(signed(s.wick.upperAccel, 1), tone(s.wick.upperAccel == null ? null : -s.wick.upperAccel), 'vs prior 60s'), { subIcon: 'clock', ...share((s) => s.wick.upperAccel) }),
    ],
    [
      card('Body', 'body', (s) => t(usd(s.wick.body), tone(s.current - s.open), `${pct(s.percent.body, 3)} of open`)),
      card('Body / Range', 'percent', (s) => t(pct(s.wick.bodyPct), 'info', 'share of range'), pctBar((s) => s.wick.bodyPct)),
    ],
    [
      card('Body Growth', 'body', (s) => t(signed(s.wick.bodyGrowth, 1), 'info', '$/min, last 60s'), { subIcon: 'clock' }),
      card('Wick / Body', 'scale', (s) => t(num(s.wick.wickToBody, 2), 'info', 'both wicks ÷ body')),
    ],
    [card('Forming Now', 'wave', (s) => t(s.wick.forming, 'flat', 'live estimate, not a forecast'), { kind: 'text' })],
  ] },

  { id: 'volume', title: 'Volume Intelligence', rows: [
    [card('Volume Delta', 'scale', (s) => t(signed(s.volume.delta, 1, ' ₿'), tone(s.volume.delta), s.volume.deltaPct == null ? '' : `${signed(s.volume.deltaPct, 1, '%')} of total volume`), pctBar((s) => s.volume.deltaPct))],
    [
      card('Taker Buy', 'buy', (s) => t(btc(s.volume.buy), 'bull', s.volume.buyPct == null ? '' : `${pct(s.volume.buyPct)} of volume`), pctBar((s) => s.volume.buyPct)),
      card('Taker Sell', 'sell', (s) => t(btc(s.volume.sell), 'bear', s.volume.sellPct == null ? '' : `${pct(s.volume.sellPct)} of volume`), pctBar((s) => s.volume.sellPct)),
    ],
    [card('CVD (UTC day)', 'pulse', (s) => t(signed(s.volume.dayCvd, 0, ' ₿'), tone(s.volume.dayCvd), 'cumulative delta since 00:00 UTC'))],
    [
      card('Buy/Sell Ratio', 'scale', (s) => t(num(s.volume.imbalance, 2), tone(s.volume.imbalance == null ? null : s.volume.imbalance - 1), 'taker buy ÷ sell')),
      card('Spikes', 'bolt', (s) => t(num(s.volume.spikes, 0), s.volume.spikes ? 'warn' : 'flat', 'minutes ≥3× median')),
    ],
    [
      card('Total Volume', 'volume', (s) => t(btc(s.volume.total), 'info', `${num(s.volume.trades, 0)} trades`)),
      card('Pace vs Normal', 'gauge', (s) => t(times(s.volume.relative), 'info', 'vs prior 60m median')),
    ],
    [
      card('Volume Accel', 'bolt', (s) => t(signed(s.volume.accelPct, 0, '%'), 'info', '60s vs prior 60s'), { subIcon: 'clock' }),
      card('Avg / Minute', 'volume', (s) => t(btc(s.volume.avgPerMinute, 2), 'info', 'this candle')),
    ],
    [
      card('Busiest Minute', 'arrowUp', (s) => t(btc(s.volume.highestMinute?.v), 'info', minute(s.volume.highestMinute)), share((s) => s.volume.highestMinute?.v)),
      card('Quietest Minute', 'arrowDown', (s) => t(btc(s.volume.lowestMinute?.v, 2), 'info', minute(s.volume.lowestMinute)), share((s) => s.volume.lowestMinute?.v)),
    ],
    [
      card('Top Price Level', 'target', (s) => t(usd(s.volume.poc, 0), 'info', `$${s.volume.priceBin} price bucket`)),
      card('Concentration', 'layers', (s) => t(pct(s.volume.concentrationPct), 'info', 'volume in top 5 levels'), pctBar((s) => s.volume.concentrationPct)),
    ],
  ] },

  { id: 'momentum', title: 'Momentum & Volatility', rows: [
    [
      card('Bull Momentum', 'trendUp', (s) => t(num(s.momentum.bullish, 0), 'bull', 'score 0–100'), pctBar((s) => s.momentum.bullish)),
      card('Bear Momentum', 'trendDown', (s) => t(num(s.momentum.bearish, 0), 'bear', 'score 0–100'), pctBar((s) => s.momentum.bearish)),
    ],
    [
      card('1m Momentum', 'pulse', (s) => t(sg(s.momentum.m60), tone(s.momentum.m60), 'last 1 minute'), { subIcon: 'clock', ...sigma((s) => s.momentum.m60) }),
      card('5m Momentum', 'pulse', (s) => t(sg(s.momentum.m300), tone(s.momentum.m300), 'last 5 minutes'), { subIcon: 'clock', ...sigma((s) => s.momentum.m300) }),
    ],
    [
      card('30s Momentum', 'pulse', (s) => t(sg(s.momentum.m30), tone(s.momentum.m30), 'last 30 seconds'), { subIcon: 'clock', ...sigma((s) => s.momentum.m30) }),
      card('Momentum Accel', 'bolt', (s) => t(sg(s.momentum.accel), tone(s.momentum.accel), s.momentum.phase ?? ''), sigma((s) => s.momentum.accel)),
    ],
    [
      card('10s Shock', 'bolt', (s) => t(signed(s.momentum.spikeNow, 1, 'σ'), Math.abs(s.momentum.spikeNow) >= 4 ? 'warn' : 'flat', '≥4σ = spike or drop'), sigma((s) => s.momentum.spikeNow)),
      card('Regime', 'wave', (s) => t(s.volatility.regime ?? NA, 'warn', 'volatility state'), { kind: 'badge' }),
    ],
    [
      card('Short Volatility', 'wave', (s) => t(times(s.volatility.short), 'info', '60s vs baseline')),
      card('5m Volatility', 'wave', (s) => t(times(s.volatility.medium), 'info', '5m vs baseline')),
    ],
    [
      card('Range Expansion', 'expand', (s) => t(pct(s.volatility.expansionPct, 0), 'warn', '5m vs prior 5m'), pctBar((s) => s.volatility.expansionPct)),
      card('Range Compression', 'compress', (s) => t(pct(s.volatility.compressionPct, 0), 'info', '5m vs prior 5m'), pctBar((s) => s.volatility.compressionPct)),
    ],
    [
      card('5m Range', 'range', (s) => t(usd(s.volatility.range5m, 0), 'info', s.volatility.range5mVsAvg == null ? '' : `${num(s.volatility.range5mVsAvg)}× average`)),
      card('Candle Growth', 'expand', (s) => t(usd(s.volatility.expansionRate, 1), 'info', '$/min of range')),
    ],
    [
      card('Consistency', 'target', (s) => t(pct(s.volatility.consistency, 0), 'info', '100% = one-way move'), pctBar((s) => s.volatility.consistency)),
      card('Avg 1s Move', 'pulse', (s) => t(usd(s.volatility.avgMovePerSec), 'info', 'last 60s'), { subIcon: 'clock' }),
    ],
  ] },

  { id: 'pressure', title: 'Market Pressure', rows: [
    [
      card('Buying 1m', 'buy', (s) => t(pct(s.pressure.buying1m), 'bull', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.buying1m) }),
      card('Selling 1m', 'sell', (s) => t(pct(s.pressure.selling1m), 'bear', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.selling1m) }),
    ],
    [
      card('Buying 5m', 'buy', (s) => t(pct(s.pressure.buying5m), 'bull', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.buying5m) }),
      card('Selling 5m', 'sell', (s) => t(pct(s.pressure.selling5m), 'bear', 'taker share'), { subIcon: 'percent', ...pctBar((s) => s.pressure.selling5m) }),
    ],
    [
      card('Breakout Attempts', 'breakUp', (s) => t(num(s.pressure.breakoutAttempts, 0), 'bull', s.pressure.prevHigh == null ? '' : `above ${usd(s.pressure.prevHigh, 0)}`), share((s) => s.pressure.breakoutAttempts)),
      card('Breakdown Attempts', 'breakDown', (s) => t(num(s.pressure.breakdownAttempts, 0), 'bear', s.pressure.prevLow == null ? '' : `below ${usd(s.pressure.prevLow, 0)}`), share((s) => s.pressure.breakdownAttempts)),
    ],
    [
      card('Failed Breakdowns', 'failed', (s) => t(num(s.pressure.failedBreakdowns, 0), 'bull', 'price came back inside'), share((s) => s.pressure.failedBreakdowns)),
      card('Failed Breakouts', 'failed', (s) => t(num(s.pressure.failedBreakouts, 0), 'bear', 'price came back inside'), share((s) => s.pressure.failedBreakouts)),
    ],
    [
      card('Recovery From Low', 'bounceUp', (s) => t(pct(s.pressure.recoveryFromLow, 0), 'bull', 'of candle range'), pctBar((s) => s.pressure.recoveryFromLow)),
      card('Pullback From High', 'bounceDown', (s) => t(pct(s.pressure.pullbackFromHigh, 0), 'bear', 'of candle range'), pctBar((s) => s.pressure.pullbackFromHigh)),
    ],
    [
      card('Book Imbalance', 'book', (s) => t(signed(s.pressure.bookImbalance, 0, '%'), tone(s.pressure.bookImbalance), 'top 20, can be spoofed'), pctBar((s) => s.pressure.bookImbalance)),
      card('Rejection / Momentum', 'scale', (s) => t(num(s.pressure.rejectionToMomentum, 2), 'info', 'rejection vs 5m move')),
    ],
  ] },
];
