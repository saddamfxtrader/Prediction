/*
 * The M15 section: every card of the old ten sections that showed a direction (Up or Down),
 * read from the candle's snapshot the way the card coloured it. Cards of an amount, a time,
 * a volatility or a caution are left out.
 *  - a pair (Bullish card | Bearish card) is one vote: the larger side wins; equal is no
 *    vote, and so is a missing side or both sides 0 (nothing happened yet);
 *  - a single card votes with its own sign (green Up, red Down); 0 or missing is no vote.
 * Up % = Up votes ÷ (Up + Down votes) × 100, the rest is Down.
 */
const finite = (x) => x != null && Number.isFinite(x);
const read = (s, path) => path.split('.').reduce((o, k) => o?.[k], s);
const sign = (x) => (finite(x) ? Math.sign(x) : null);

/** Bullish value first: +1 or −1 by the larger size, 0 when equal, null without both or when both are 0. */
export function pairVote(up, down) {
  if (!finite(up) || !finite(down)) return null;
  const a = Math.abs(up), b = Math.abs(down);
  return a === 0 && b === 0 ? null : Math.sign(a - b);
}

/** [Bullish, Bearish] pairs, as each pair of cards measured its bars. */
const PAIRS = [
  // Price Behavior
  ['price.pctAbove', 'price.pctBelow'], ['maxUpMove', 'maxDownMove'], ['price.upSpeed', 'price.downSpeed'],
  ['price.upTravel', 'price.downTravel'], ['percent.fromLow', 'percent.fromHigh'], ['price.avgUpSwing', 'price.avgDownSwing'],
  // High & Low Behavior
  ['extremes.high.newCount', 'extremes.low.newCount'], ['extremes.low.rejections', 'extremes.high.rejections'],
  ['extremes.high.touches', 'extremes.low.touches'], ['extremes.low.pullbacks', 'extremes.high.pullbacks'],
  // Wick Intelligence
  ['wick.lower', 'wick.upper'], ['wick.lowerStrength', 'wick.upperStrength'], ['wick.lowerPct', 'wick.upperPct'],
  ['wick.lateLower', 'wick.lateUpper'],
  // Volume Intelligence, Momentum
  ['volume.buyPct', 'volume.sellPct'], ['momentum.bullish', 'momentum.bearish'],
  // Market Pressure
  ['pressure.buying1m', 'pressure.selling1m'], ['pressure.buying5m', 'pressure.selling5m'],
  ['pressure.breakoutsHeld', 'pressure.breakdownsHeld'], ['pressure.lowSweeps', 'pressure.highSweeps'],
  ['pressure.breakoutAttempts', 'pressure.breakdownAttempts'], ['pressure.failedBreakdowns', 'pressure.failedBreakouts'],
  ['pressure.recoveryFromLow', 'pressure.pullbackFromHigh'],
  // Order Flow & Absorption
  ['flow.buyLed', 'flow.sellLed'], ['flow.maxBuyRun', 'flow.maxSellRun'], ['flow.heavyBuy', 'flow.heavySell'],
  ['flow.maxBuy', 'flow.maxSell'], ['flow.sellsAbsorbed', 'flow.buysAbsorbed'], ['flow.buyPush', 'flow.sellPush'],
  ['structure.bullDiv', 'structure.bearDiv'], ['flow.upActivity', 'flow.downActivity'], ['flow.upVolume', 'flow.downVolume'],
  // Order Book Liquidity
  ['liquidity.nearBid', 'liquidity.nearAsk'], ['liquidity.bidWall.qty', 'liquidity.askWall.qty'],
  ['liquidity.bidHeavy', 'liquidity.askHeavy'], ['liquidity.bidStacks', 'liquidity.askStacks'],
  ['liquidity.askPulls', 'liquidity.bidPulls'], ['liquidity.askConsumed', 'liquidity.bidConsumed'],
  ['liquidity.buyVsAsk', 'liquidity.sellVsBid'], ['liquidity.bidDensity', 'liquidity.askDensity'],
  // Market Structure
  ['structure.higherHighs', 'structure.lowerLows'], ['structure.higherLows', 'structure.lowerHighs'],
  ['structure.bosUp', 'structure.bosDown'], ['structure.failedBosDown', 'structure.failedBosUp'],
  ['structure.chochUp', 'structure.chochDown'], ['structure.avgUpLeg', 'structure.avgDownLeg'],
  ['structure.risingMinutes', 'structure.fallingMinutes'], ['structure.greenMinutes', 'structure.redMinutes'],
  ['structure.maxGreenRun', 'structure.maxRedRun'],
  // VWAP & Value Area
  ['vwap.secAbove', 'vwap.secBelow'], ['vwap.aboveBand', 'vwap.belowBand'], ['vwap.holds', 'vwap.rejects'],
  ['vwap.volAbove', 'vwap.volBelow'], ['vwap.buyingAbove', 'vwap.sellingBelow'], ['vwap.maxAbove', 'vwap.maxBelow'],
  ['vwap.aboveValue', 'vwap.belowValue'], ['vwap.pocUp', 'vwap.pocDown'],
];

/** Single cards coloured by their value's sign; '-' = a value that is Bearish when it grows. */
const SIGNS = [
  'price.upAccel', '-price.downAccel',
  'wick.lowerGrowth', '-wick.upperGrowth', 'wick.lowerAccel', '-wick.upperAccel',
  'volume.delta', 'volume.dayCvd',
  'momentum.m60', 'momentum.m300', 'momentum.m30', 'momentum.accel',
  'pressure.bookImbalance', 'flow.run',
  'liquidity.bidChange', '-liquidity.askChange', 'liquidity.topLean',
  'structure.activeLeg', 'vwap.position', 'vwap.slope',
];

/** Single cards that show a word: its direction; any other word is Balanced (no vote). */
const WORDS = [
  ['wick.dominance', { Lower: 1, Upper: -1 }],
  ['volume.effort', { bull: 1, bear: -1 }],
  ['structure.trend', { Uptrend: 1, Downtrend: -1 }],
  ['vwap.valuePosition', { 'Above value': 1, 'Below value': -1 }],
];

/** Every vote of a snapshot: +1 Up, −1 Down, 0 or null no vote. Always the same length. */
export function votesOf(s) {
  const ratio = read(s, 'volume.imbalance');
  return [
    ...PAIRS.map(([up, down]) => pairVote(read(s, up), read(s, down))),
    ...SIGNS.map((p) => (p[0] === '-' ? sign(-read(s, p.slice(1))) : sign(read(s, p)))),
    ...WORDS.map(([p, dir]) => { const w = read(s, p); return w == null ? null : dir[w] ?? 0; }),
    finite(read(s, 'wick.body')) ? sign(s.current - s.open) : null, // Body: green above the open
    finite(ratio) ? sign(ratio - 1) : null,                          // Buy/Sell Ratio: more buying than selling
  ];
}

/** { up, down, pct }: the Up and Down votes and the Up share in whole % (null without votes). */
export function sectionOf(s) {
  const v = s ? votesOf(s) : [];
  const up = v.filter((x) => x === 1).length, down = v.filter((x) => x === -1).length;
  return { up, down, pct: up + down ? Math.round((up / (up + down)) * 100) : null };
}

/** "M15 ▲ 62% ▕██████░░░░▏ 38% ▼"; "--%" without votes. */
export function sectionLine({ pct } = {}, label = 'M15') {
  const on = pct != null, fill = on ? Math.round(pct / 10) : 0;
  return `${label} ▲ ${on ? pct : '--'}% ▕${'█'.repeat(fill)}${'░'.repeat(10 - fill)}▏ ${on ? 100 - pct : '--'}% ▼`;
}
