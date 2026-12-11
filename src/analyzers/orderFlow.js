import { safeDiv } from '../core/utils.js';

/** A second is "heavy" when its volume is at least this many typical seconds. */
export const HEAVY_MULT = 5;
/**
 * Absorption: over one short window (15 s on M15) the aggressor side alone traded at least this
 * many typical windows of total volume, and outnumbered the other side ABSORB_SIDE to 1.
 */
export const ABSORB_MULT = 2;
export const ABSORB_SIDE = 1.5;

/**
 * How taker flow behaves second by second inside this candle (the totals are in
 * VolumeAnalyzer; this file looks at who leads each second and what price does then).
 *  lead     : +1 when taker buy > taker sell in that second, -1 when lower.
 *             Seconds with no trades or an exact tie are skipped everywhere.
 *  typical  : the pre-candle median minute volume ÷ 60 (context, scale only).
 *  absorbed : effort without result, at a level, then confirmed (one rule for the whole app:
 *             an attack that does not move price means the passive side is winning):
 *              1. over one short window the aggressor side traded ABSORB_MULT× the typical
 *                 volume of that window and outnumbered the other side, yet the close moved no
 *                 more than `touchTol` (an attack that got nowhere, a move of 0 included);
 *              2. it happened at a level: `near(price)` (the candle's high/low, its value area,
 *                 the previous candle's high/low, swings, day and session levels);
 *              3. price then moved `rejectDist` the passive side's way (confirmed). Moving
 *                 `rejectDist` the attacker's way instead, or one long window passing, drops it.
 *             Sells absorbed = bullish, buys absorbed = bearish.
 * Delta divergence is measured at swings (StructureAnalyzer), not here.
 * Every update is O(1).
 */
export class OrderFlowAnalyzer {
  constructor(openTime, open, medianMinuteVol, { short = 30, long = 300, touchTol = 12, rejectDist = 80 } = {}) {
    this.openTime = openTime;
    this.typical = medianMinuteVol ? medianMinuteVol / 60 : null;
    this.short = short; this.longMs = long * 1000;
    this.touchTol = touchTol; this.rejectDist = rejectDist;
    this.win = []; this.winBuy = 0; this.winSell = 0; // the last `short` seconds: [close, buy, sell]
    this.pending = { 1: null, '-1': null }; // side +1: sells being absorbed (bullish), -1: buys
    this.lastCandidate = { 1: -Infinity, '-1': -Infinity };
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
  }

  /** near(price): true when price is at a level (the session passes it). */
  update(bar, near = null) {
    this.bars++;
    const move = bar.c - this.prevClose;
    this.prevClose = bar.c;
    if (move > 0) { this.upTrades += bar.n; this.upSec++; this.upVol += bar.v; }
    else if (move < 0) { this.downTrades += bar.n; this.downSec++; this.downVol += bar.v; }
    this.#absorption(bar, near);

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
    if (this.typical && bar.v >= HEAVY_MULT * this.typical) lead > 0 ? this.heavyBuy++ : this.heavySell++;
    if (this.lastLead) {
      this.leadPairs++;
      if (lead === this.lastLead) this.sameLead++;
    }
    this.lastLead = lead;
    this.run = this.run.side === lead ? { side: lead, len: this.run.len + 1 } : { side: lead, len: 1 };
    if (lead > 0) this.maxBuyRun = Math.max(this.maxBuyRun, this.run.len);
    else this.maxSellRun = Math.max(this.maxSellRun, this.run.len);
  }

  /** Effort without result at a level, then confirmed (see the class comment). */
  #absorption(bar, near) {
    const sell = Math.max(0, (bar.v || 0) - (bar.bv || 0)), buy = bar.bv || 0;
    this.win.push([bar.c, buy, sell]);
    this.winBuy += buy; this.winSell += sell;
    if (this.win.length > this.short + 1) {
      const [, b, s] = this.win.shift();
      this.winBuy -= b; this.winSell -= s;
    }
    // pending ones: confirmed by the passive side's move, dropped by the attacker's or by time
    for (const side of [1, -1]) {
      const p = this.pending[side];
      if (!p) continue;
      const d = (bar.c - p.price) * side;
      if (d >= this.rejectDist) { side > 0 ? this.sellsAbsorbed++ : this.buysAbsorbed++; this.pending[side] = null; }
      else if (d <= -this.rejectDist || bar.t - p.t > this.longMs) this.pending[side] = null;
    }
    if (!this.typical || this.win.length <= this.short) return;
    const heavy = ABSORB_MULT * this.typical * this.short;
    const moved = Math.abs(bar.c - this.win[0][0]);
    if (moved > this.touchTol || !(near?.(bar.c) ?? false)) return;
    const attack = { 1: this.winSell, '-1': this.winBuy }, other = { 1: this.winBuy, '-1': this.winSell };
    for (const side of [1, -1]) {
      if (this.pending[side] || bar.t - this.lastCandidate[side] < this.short * 1000) continue;
      if (attack[side] >= heavy && attack[side] >= ABSORB_SIDE * other[side]) {
        this.pending[side] = { price: bar.c, t: bar.t };
        this.lastCandidate[side] = bar.t;
      }
    }
  }

  snapshot() {
    const has = this.bars > 0;
    const seen = (x) => (has ? x : null);
    const typed = (x) => (has && this.typical ? x : null);
    return {
      buyLed: seen(this.buyLed), sellLed: seen(this.sellLed),
      maxBuyRun: seen(this.maxBuyRun), maxSellRun: seen(this.maxSellRun),
      run: this.run.side ? this.run.side * this.run.len : null, // signed seconds
      heavyBuy: typed(this.heavyBuy), heavySell: typed(this.heavySell),
      maxBuy: this.maxBuy, maxSell: this.maxSell,
      sellsAbsorbed: typed(this.sellsAbsorbed), buysAbsorbed: typed(this.buysAbsorbed),
      buyPush: safeDiv(this.buyRise, this.buyDelta), // $ risen per ₿ of net taker buying
      sellPush: safeDiv(this.sellFall, this.sellDelta),
      // waiting for the confirming move: 'sells' being absorbed, 'buys', 'both' or null
      absorbing: this.pending[1] && this.pending[-1] ? 'both' : this.pending[1] ? 'sells' : this.pending[-1] ? 'buys' : null,
      upActivity: safeDiv(this.upTrades, this.upSec), downActivity: safeDiv(this.downTrades, this.downSec),
      upVolume: seen(this.upVol), downVolume: seen(this.downVol),
      persistence: safeDiv(this.sameLead * 100, this.leadPairs),
    };
  }
}
