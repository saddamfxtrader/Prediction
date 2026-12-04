import { CONFIG } from '../config.js';

export const EVENT_LABELS = {
  OPEN: 'Candle Opened', CLOSE: 'Candle Closed',
  CROSS_ABOVE: 'Crossed Above Open', CROSS_BELOW: 'Crossed Below Open',
  NEW_HIGH: 'New High Created', NEW_LOW: 'New Low Created',
  HIGH_RETEST: 'High Retested', LOW_RETEST: 'Low Retested',
  HIGH_REJECT: 'Bearish Rejection', LOW_REJECT: 'Bullish Rejection',
  PRICE_SPIKE: 'Sudden Bullish Move', PRICE_DROP: 'Sudden Bearish Move',
  VOLUME_SPIKE: 'Volume Spike', MOMENTUM_SHIFT: 'Momentum Shift',
  UPPER_WICK: 'Upper Wick Expansion', LOWER_WICK: 'Lower Wick Expansion',
  BREAKOUT: 'Breakout Attempt', BREAKOUT_FAILED: 'Failed Breakout',
  BREAKDOWN: 'Breakdown Attempt', BREAKDOWN_FAILED: 'Failed Breakdown',
  RECOVERY: 'Bullish Recovery',
};

/** Timeline with per-type cooldown so noisy conditions don't flood it. */
export class EventTimeline {
  constructor() {
    this.items = [];
    this.lastByType = {};
  }

  add(type, time, price, side = 0, detail = '') {
    const cooldown = /^(NEW_|CROSS_)/.test(type) ? 30_000 : /RETEST|REJECT/.test(type) ? 20_000 : 0;
    if (cooldown && time - (this.lastByType[type] ?? -Infinity) < cooldown) return false;
    this.lastByType[type] = time;
    this.items.push({ type, time, price, side, detail });
    if (this.items.length > CONFIG.eventLimit) this.items.splice(1, 1); // keep OPEN
    return true;
  }
}
