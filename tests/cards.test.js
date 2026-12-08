import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, barRatio } from '../src/ui/cards.js';
import { ICON_NAMES } from '../src/ui/icons.js';
import { CandleSession } from '../src/session/candleSession.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import { CONFIG } from '../src/config.js';

const ORDER = {
  vwap: 'Candle VWAP,VWAP σ Band/Time Above VWAP,Time Below VWAP/Above +1σ Band,Below −1σ Band/VWAP Distance,VWAP Slope/VWAP Holds,VWAP Rejections/Volume Above VWAP,Volume Below VWAP/Buying Above VWAP,Selling Below VWAP/Max Stretch Above,Max Stretch Below/Value Area High,Value Area Low/Time Above Value,Time Below Value/POC Shifts Up,POC Shifts Down/VWAP Crosses/Price vs Value',
  structure: 'Higher Highs,Lower Lows/Higher Lows,Lower Highs/Bullish BOS,Bearish BOS/Failed Bearish BOS,Failed Bullish BOS/Bullish CHoCH,Bearish CHoCH/Structure/Above Swing Low,Below Swing High/Avg Up Leg,Avg Down Leg/Pullback Depth,Bounce Depth/Active Leg/Rising Minutes,Falling Minutes/Green Minutes,Red Minutes/Longest Green Run,Longest Red Run',
  flow: 'Buy-Led Seconds,Sell-Led Seconds/Longest Buy Run,Longest Sell Run/Current Run/Heavy Buy Seconds,Heavy Sell Seconds/Biggest Buy Second,Biggest Sell Second/Sells Absorbed,Buys Absorbed/Buy Push,Sell Push/Bullish Divergence,Bearish Divergence/Up-Tick Activity,Down-Tick Activity/Up-Tick Volume,Down-Tick Volume/Flow Persistence',
  volume: 'Volume Delta/Taker Buy,Taker Sell/Effort vs Result/CVD (UTC day)/Spikes/Total Volume,Pace vs Normal/Volume Accel,Avg / Minute/Busiest Minute,Quietest Minute/Concentration/Buy/Sell Ratio/Top Price Level',
  price: 'Time Above,Time Below/Max Up Move,Max Down Move/Up Speed,Down Speed/Up Travel,Down Travel/Up Acceleration,Down Acceleration/From Low,From High/Avg Up Swing,Avg Down Swing/Open Crosses,Range/Time At Open',
  levels: 'New Highs,New Lows/Low Rejections,High Rejections/High Touches,Low Touches/High Retests,Low Retests/Bounces Off Low,Pullbacks Off High',
  pressure: 'Buying 1m,Selling 1m/Buying 5m,Selling 5m/Breakouts Held,Breakdowns Held/Low Sweeps,High Sweeps/Breakout Attempts,Breakdown Attempts/Failed Breakdowns,Failed Breakouts/Recovery From Low,Pullback From High/Book Imbalance,Rejection / Momentum',
  wick: 'Dominance/Lower Wick,Upper Wick/Lower Reject Strength,Upper Reject Strength/Lower / Range,Upper / Range/Late Low Rejections,Late High Rejections/Lower Growth,Upper Growth/Lower Growth Accel,Upper Growth Accel/Body,Body / Range/Body Growth,Wick / Body/Forming Now',
  momentum: 'Bull Momentum,Bear Momentum/1m Momentum,5m Momentum/30s Momentum,Momentum Accel/10s Shock,Regime/Market Regime/Short Volatility,5m Volatility/Range Expansion,Range Compression/5m Range,Candle Growth/Consistency,Avg 1s Move',
  liquidity: 'Near Bid Depth,Near Ask Depth/Bid Wall,Ask Wall/Bid-Heavy Time,Ask-Heavy Time/Bid Stacks,Ask Stacks/Ask Pulls,Bid Pulls/Asks Consumed,Bids Consumed/Bid Spoofs,Ask Spoofs/Buying vs Ask,Selling vs Bid/Bid Depth Change,Ask Depth Change/Bid Density,Ask Density/Avg Spread,Widest Spread/Top-of-Book Lean/Book Coverage',
};
const all = SECTIONS.flatMap((s) => s.rows.flat());
const find = (label) => {
  for (const s of SECTIONS) for (const row of s.rows) {
    const i = row.findIndex((c) => c.label === label);
    if (i >= 0) return [row[i], row[1 - i]];
  }
};
const ratio = (label, snapshot) => barRatio(...find(label), snapshot);

test('185 cards in the required order and pairing, 19 of them folded in Details', () => {
  // dashboard order = H1 Master Meter weight order (heaviest first); the weights are
  // measured (tools/apply-weights.mjs), so the order is checked, not hard-coded
  assert.deepEqual(SECTIONS.map((s) => s.id), SECTION_ORDER);
  assert.deepEqual([...SECTION_ORDER].sort(), ['flow', 'levels', 'liquidity', 'momentum', 'pressure', 'price', 'structure', 'volume', 'vwap', 'wick'].sort());
  const w = SECTION_ORDER.map((id) => CONFIG.meter.weights[id]);
  for (let i = 1; i < w.length; i++) assert.ok(w[i] <= w[i - 1], 'heaviest first');
  const count = Object.fromEntries(SECTIONS.map((s) => [s.id, s.rows.flat().length]));
  assert.deepEqual(count, { vwap: 24, structure: 24, flow: 20, volume: 15, price: 17, levels: 10, pressure: 16, wick: 18, momentum: 17, liquidity: 24 });
  assert.equal(all.length, 185);
  // Details: cards that repeat another card's number in another form, folded in each section
  const details = Object.fromEntries(SECTIONS.map((s) => [s.id, s.rows.filter((r) => r.detail).map((r) => r.map((c) => c.label).join()).join('/')]));
  assert.deepEqual(details, {
    vwap: '', structure: '', flow: '', liquidity: '',
    volume: 'Buy/Sell Ratio/Top Price Level',
    price: 'Time At Open',
    levels: 'High Touches,Low Touches',
    pressure: 'Breakout Attempts,Breakdown Attempts/Failed Breakdowns,Failed Breakouts/Recovery From Low,Pullback From High',
    wick: 'Lower Growth,Upper Growth/Lower Growth Accel,Upper Growth Accel/Body,Body / Range',
    momentum: 'Range Expansion,Range Compression',
  });
  assert.equal(SECTIONS.flatMap((s) => s.rows.filter((r) => r.detail)).flat().length, 19);
  // pairs keep the bull side on the left, so every directional pair is [bull, bear]
  for (const s of SECTIONS.filter((x) => ['flow', 'liquidity', 'structure', 'vwap'].includes(x.id))) for (const row of s.rows) {
    assert.ok(row.length === 1 || row.length === 2, s.id);
    if (row.length === 2 && row[0].bar?.type === 'share') assert.ok(row[1].bar?.type === 'share', row[0].label);
  }
  for (const s of SECTIONS) assert.equal(s.rows.map((r) => r.map((c) => c.label).join()).join('/'), ORDER[s.id], s.id);
  for (const c of all) {
    assert.ok(ICON_NAMES.includes(c.icon), c.icon);
    if (c.subIcon) assert.ok(ICON_NAMES.includes(c.subIcon), c.subIcon);
  }
});

test('bar rules: percentage, pair share, sigma, zero and N/A', () => {
  assert.equal(ratio('Time Below', { price: { pctBelow: 98.1 } }), 0.981);
  const speed = { price: { upSpeed: 0.6, downSpeed: 18.8 } };
  assert.ok(Math.abs(ratio('Up Speed', speed) - 0.6 / 19.4) < 1e-12);
  assert.ok(Math.abs(ratio('Up Speed', speed) + ratio('Down Speed', speed) - 1) < 1e-12);
  assert.equal(ratio('1m Momentum', { momentum: { m60: -1.5 } }), 0.5);
  assert.equal(ratio('1m Momentum', { momentum: { m60: 9 } }), 1);
  assert.equal(ratio('Volume Delta', { volume: { deltaPct: -25 } }), 0.25);
  assert.equal(ratio('Up Speed', { price: { upSpeed: 0, downSpeed: 0 } }), 0);
  assert.equal(ratio('Up Speed', { price: { upSpeed: null, downSpeed: null } }), null);
  assert.equal(ratio('Range', {}), null); // no logical maximum, no bar
});

test('with no data every card renders N/A or a real zero, never an invented bar', () => {
  const ctx = { atr1h: null, sigma1s: null, sigma5m: null, avgRange5m: null, medianMinuteVol: null, prevHigh: null, prevLow: null, priorDayDelta: null };
  const snapshot = new CandleSession(0, 100_000, ctx).snapshot();
  for (const section of SECTIONS) for (const row of section.rows) row.forEach((def, i) => {
    const [value, , sub] = def.get(snapshot);
    assert.doesNotMatch(`${value} ${sub}`, /undefined|NaN|null|Infinity/, def.label);
    const r = barRatio(def, row[1 - i], snapshot);
    if (value === 'N/A') assert.ok(!r, def.label);
  });
});
