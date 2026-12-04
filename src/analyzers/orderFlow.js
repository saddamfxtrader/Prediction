import { safeDiv } from '../core/utils.js';

/** A second is "heavy" when its volume is at least this many typical seconds. */
export const HEAVY_MULT = 5;

/**
 * How taker flow behaves second by second inside this candle (the totals are in
 * VolumeAnalyzer; this file looks at who leads each second and what price does then).
 *  lead     : +1 when taker buy > taker sell in that second, -1 when lower.
 *             Seconds with no trades or an exact tie are skipped everywhere.
 *  typical  : the pre-candle median minute volume ÷ 60 (context, scale only).
 * Every update is O(1).
 */
export class OrderFlowAnalyzer {
  constructor(openTime, open, medianMinuteVol) {
    this.openTime = openTime;
    this.typical = medianMinuteVol ? medianMinuteVol / 60 : null;
    this.prevClose = open;
    this.bars = 0;
    this.buyLed = 0; this.sellLed = 0;
    this.run = { side: 0, len: 0 }; this.maxBuyRun = 0; this.maxSellRun = 0;
    this.lastLead = 0; this.leadPairs = 0; this.sameLead = 0;
    this.heavyBuy = 0; this.heavySell = 0;
    this.maxBuy = null; this.maxSell = null;
    this.sellsAbsorbed = 0; this.buysAbsorbed = 0;
    this.buyRise = 0; this.buyDelta = 0; this.sellFall = 0; this.sellDelta = 0;
    this.upTrades = 0; this.upSec = 0; this.upVol = 0;
    this.downTrades = 0; this.downSec = 0; this.downVol = 0;
    this.minute = null; this.minutesDone = 0; this.bullDiv = 0; this.bearDiv = 0;
  }

  update(bar) {
    this.bars++;
    const move = bar.c - this.prevClose;
    this.prevClose = bar.c;
    if (move > 0) { this.upTrades += bar.n; this.upSec++; this.upVol += bar.v; }
    else if (move < 0) { this.downTrades += bar.n; this.downSec++; this.downVol += bar.v; }
    this.#minute(bar);

    if (!(bar.v > 0)) return;
    const sell = bar.v - bar.bv;
    this.maxBuy = Math.max(this.maxBuy ?? 0, bar.bv);
    this.maxSell = Math.max(this.maxSell ?? 0, sell);
    const lead = bar.bv > sell ? 1 : bar.bv < sell ? -1 : 0;
    if (!lead) return;

    if (lead > 0) {
      this.buyLed++;
      this.buyRise += Math.max(0, move);
      this.buyDelta += bar.bv - sell;
    } else {
      this.sellLed++;
      this.sellFall += Math.max(0, -move);
      this.sellDelta += sell - bar.bv;
    }
    if (this.typical) {
      if (bar.v >= HEAVY_MULT * this.typical) lead > 0 ? this.heavyBuy++ : this.heavySell++;
      // a normal-or-larger second where the aggressor lost the tick
      if (bar.v >= this.typical) {
        if (lead < 0 && move > 0) this.sellsAbsorbed++;
        if (lead > 0 && move < 0) this.buysAbsorbed++;
      }
    }
    if (this.lastLead) {
      this.leadPairs++;
      if (lead === this.lastLead) this.sameLead++;
    }
    this.lastLead = lead;
    this.run = this.run.side === lead ? { side: lead, len: this.run.len + 1 } : { side: lead, len: 1 };
    if (lead > 0) this.maxBuyRun = Math.max(this.maxBuyRun, this.run.len);
    else this.maxSellRun = Math.max(this.maxSellRun, this.run.len);
  }

  // Delta divergence on completed 1-minute blocks of this candle.
  #minute(bar) {
    const i = Math.floor((bar.t - this.openTime) / 60_000);
    if (this.minute && this.minute.i !== i) {
      const m = this.minute;
      const move = m.c - m.o;
      this.minutesDone++;
      if (move < 0 && m.delta > 0) this.bullDiv++;
      else if (move > 0 && m.delta < 0) this.bearDiv++;
      this.minute = null;
    }
    this.minute ??= { i, o: bar.o, c: bar.c, delta: 0 };
    this.minute.c = bar.c;
    this.minute.delta += 2 * bar.bv - bar.v;
  }

  snapshot() {
    const has = this.bars > 0;
    const seen = (x) => (has ? x : null);
    const typed = (x) => (has && this.typical ? x : null);
    const minutes = (x) => (this.minutesDone ? x : null);
    return {
      buyLed: seen(this.buyLed), sellLed: seen(this.sellLed),
      maxBuyRun: seen(this.maxBuyRun), maxSellRun: seen(this.maxSellRun),
      run: this.run.side ? this.run.side * this.run.len : null, // signed seconds
      heavyBuy: typed(this.heavyBuy), heavySell: typed(this.heavySell),
      maxBuy: this.maxBuy, maxSell: this.maxSell,
      sellsAbsorbed: typed(this.sellsAbsorbed), buysAbsorbed: typed(this.buysAbsorbed),
      buyPush: safeDiv(this.buyRise, this.buyDelta), // $ risen per ₿ of net taker buying
      sellPush: safeDiv(this.sellFall, this.sellDelta),
      bullDiv: minutes(this.bullDiv), bearDiv: minutes(this.bearDiv), minutesDone: this.minutesDone,
      upActivity: safeDiv(this.upTrades, this.upSec), downActivity: safeDiv(this.downTrades, this.downSec),
      upVolume: seen(this.upVol), downVolume: seen(this.downVol),
      persistence: safeDiv(this.sameLead * 100, this.leadPairs),
    };
  }
}
