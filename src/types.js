/*
 * The shapes the analysis passes around, written down once (JSDoc, no build step). An editor
 * that understands JSDoc (VS Code does) shows these on hover and warns on a misspelt field;
 * `import('./types.js').Snapshot` names one from any file. A field that is null means
 * "no data yet" and is shown as N/A, never as an invented 0 or 50/50.
 *
 * Who writes what:
 *   Bar, Book         src/data/ (exchange 1s bars and top-20 books)
 *   Snapshot          CandleSession.snapshot() (src/session/candleSession.js), one per draw
 *   Consensus         consensus() (src/engine/consensus.js), inside the snapshot
 *   MeterModel        masterBias() / MeterState.update() (src/engine/), what the meter draws
 *   PipFrame          frameOf() (src/ui/pipModel.js), one cell of the floating window
 */

/**
 * One second of trades (an exchange 1s kline, or built from aggTrades).
 * @typedef {object} Bar
 * @property {number} t   open time of the second, ms (UTC)
 * @property {number} o
 * @property {number} h
 * @property {number} l
 * @property {number} c
 * @property {number} v   volume, ₿
 * @property {number} bv  taker buy volume, ₿ (taker sell = v − bv)
 * @property {number} n   number of trades
 */

/**
 * The top-20 order book (parseDepth()).
 * @typedef {object} Book
 * @property {Array<[number, number]>} bids  [price, size ₿], best first
 * @property {Array<[number, number]>} asks
 */

/**
 * A price level (src/session/levels.js): one the candle watches, or one of the Levels list.
 * @typedef {object} Level
 * @property {number} price
 * @property {string} label  "Yesterday High", "London High", "H4 Open", "Equal Lows ×2 H1" …
 * @property {string} [kind]  'swing', 'day', 'session', 'htf', 'tf', 'week', 'month' …
 * @property {string} [tf]    the timeframe it belongs to: 'M1', 'M5', 'M15', 'H1', 'H4', 'H8' (Levels list; H8 / H4 / H1 are level sources only)
 * @property {string} [role]  what it is, for its importance (src/session/levelStrength.js)
 * @property {string} [same]  the moment it is measured from: one per moment is counted
 */

/**
 * One row of the Levels list: levels close together, scored (src/session/levelStrength.js).
 * @typedef {object} LevelZone
 * @property {number} price   importance-weighted price of its levels
 * @property {number} lo
 * @property {number} hi
 * @property {string} label   its levels' labels, the most important first
 * @property {Level[]} members
 * @property {string[]} tfs   timeframes with a level here, smallest first ('M15' … 'D', 'W', 'MN')
 * @property {boolean} mtf    two or more timeframes: multi-timeframe confluence
 * @property {string[]} kinds 'range', 'swing', 'vwap', 'profile', 'open', 'round'
 * @property {{importance: number, timeframes: number, kinds: number, reaction: number, volume: number}} parts
 * @property {number} score   0–100, the sum of the parts
 * @property {{min: number, key: string, name: string}} strength  Very Strong … Very Weak
 * @property {object} reactions  held / broken tests in the last ~2 days (reactionsAt)
 * @property {?number} volumeRatio  volume here ÷ average
 * @property {number} dist    price − the price now
 * @property {boolean} [nearest]
 */

/**
 * The Close Estimate: similar past candles at the same point, weighted by how close their z
 * was (src/engine/probability.js estimate()). ok = false below the minimum effective count.
 * @typedef {object} CloseEstimate
 * @property {boolean} ok
 * @property {number} [up]      P(close > open): Binance Up/Down "Up"
 * @property {number} [down]    1 − up
 * @property {number} [bull]    closes beyond the neutral band upward (the older three-way split)
 * @property {number} [bear]
 * @property {number} [neutral]
 * @property {number} n         effective number of past candles (Kish)
 * @property {number} [margin]  half-width of the 95% range of `up`
 */

/**
 * One section row of the Master Meter (consensus()).
 * @typedef {object} SectionRow
 * @property {string} id         'vwap', 'structure', 'flow', 'volume', 'price', 'levels', 'pressure', 'wick', 'momentum', 'liquidity'
 * @property {number} weight     meter weight (the ten add to 100)
 * @property {?number} bull      bull share 0–100 of its factors; null = no data
 * @property {?number} points    signed contribution to the score
 * @property {?('bull'|'bear'|'even')} lean
 */

/**
 * @typedef {object} Consensus
 * @property {boolean} ready
 * @property {?number} net       −100 … +100
 * @property {?string} side      'Bullish' | 'Bearish' | 'Balanced'
 * @property {number} coverage   % of the meter weight with data
 * @property {{bull:number, even:number, bear:number}} lean  weight shares, adding to 100
 * @property {SectionRow[]} rows
 * @property {{bull:number, bear:number, even:number, total:number}} sections
 * @property {?{position:?{net:number, side:string}, participation:?{net:number, side:string}}} groups
 *   the two groups (Position: VWAP, Structure, Price; Participation: the other seven), each on its own scale
 * @property {?{net:number, side:string}} fast  the fast sections (the small triangle, TURN?)
 * @property {?string} regime     TREND / RANGE / EXPANSION (RANGE needs a larger score for a side)
 * @property {?{delta:number, windowSec:number}} velocity  the score's change over one short window
 *   (added by CandleSession.snapshot())
 */

/**
 * Everything known about the running candle at one moment. Every analyzer adds its own
 * object (fields as in that analyzer's snapshot()); the meter reads them through
 * src/engine/sectionBias.js FACTORS and the cards through src/ui/cards.js.
 * @typedef {object} Snapshot
 * @property {string} timeframe       'M15' | 'M5' | 'M1'
 * @property {number} candleSec
 * @property {number} openTime        ms
 * @property {number} closeTime       ms (openTime + length − 1)
 * @property {number} open
 * @property {number} current
 * @property {number} high
 * @property {number} low
 * @property {number} elapsedSec      seconds of data in this candle
 * @property {number} coverage        % of the elapsed seconds with a bar
 * @property {?number} expectedMove   $ a normal candle of this length moves
 * @property {number} maxUpMove       high − open
 * @property {number} maxDownMove     open − low
 * @property {object} price           PriceBehaviorAnalyzer: secAbove, secBelow, upSpeed, upTravel, avgUpSwing …
 * @property {{high:object, low:object}} extremes  HighLowTracker: value, touches, retests, newCount, rejections …
 * @property {object} wick            WickAnalyzer: upper, lower, range, lateUpper, lateLower …
 * @property {object} momentum        MomentumAnalyzer: m30, m60, m300 (σ), blend, bullish, bearish (0–100), phase …
 * @property {object} volume          VolumeAnalyzer: total, buyPct, deltaPct, dayCvd, spikes, effort, base …
 * @property {object} volatility      VolatilityAnalyzer: regime ('Expanding' …), range5mVsAvg …
 * @property {object} percent         change, maxUp, maxDown, range, body, wicks: % of the open
 * @property {object} pressure        PressureAnalyzer: buying1m, buying5m, breakoutsHeld, lowSweeps …
 * @property {object} flow            OrderFlowAnalyzer: buyLed, heavyBuy, sellsAbsorbed, buyPush, bullDiv …
 * @property {object} liquidity       LiquidityAnalyzer: nearBid, bidWall, bidStacks, askPulls, topLean, coverage …
 * @property {object} structure       StructureAnalyzer: higherHighs, bosUp, chochUp, swingHigh, bullDiv …,
 *                                    internal / external: { trend, bos, choch } (SMC, display only)
 * @property {object} vwap            VwapAnalyzer: vwap, band, vah, val, poc, position, secAbove …
 * @property {Level[]} levels         the context levels this candle watches
 * @property {object} scales          the pseudo-amounts of sectionBias versus()
 * @property {{tag:?('TREND'|'RANGE'|'EXPANSION')}} regime
 * @property {Consensus} consensus
 * @property {?number} z              (log) distance from the open in remaining sigmas
 * @property {?number} closeRange     $ of a normal (1σ) move from now to the close
 * @property {CloseEstimate} probability
 */

/**
 * What the Master Meter draws (masterBias()), also read by the floating window.
 * @typedef {object} MeterModel
 * @property {boolean} ready
 * @property {boolean} early          early in the candle: low reliability (a soft flag)
 * @property {?string} side           'Bullish' | 'Bearish' | 'Balanced', with hysteresis
 * @property {?number} net
 * @property {?{close:?number}} bull  bull.close = P(Up)
 * @property {?{close:?number}} bear  bear.close = P(Down)
 * @property {?number} closeN         effective count behind the Close Estimate (few = "~")
 * @property {?number} closeRange     $ of a normal move to the close ("±$310")
 * @property {?{net:number, side:string}} pointer  the small triangle (fast sections)
 * @property {boolean} turning        TURN?: the fast sections against the side, held one short window
 * @property {boolean} conflict       CONFLICT: the side against the Close Estimate (other side ≥ 55%)
 * @property {boolean} volUp          VOL↑: volatility expanding against the side or both ways
 * @property {?string} regime         TREND / RANGE / EXPANSION
 * @property {?{n:number, total:number, weight:number}} agree
 * @property {?{bull:number, even:number, bear:number}} lean
 * @property {?object} groups         as Consensus.groups
 * @property {SectionRow[]} rows
 * @property {string} caution         the caution line ('' = none)
 */

/**
 * One cell of the floating window (frameOf()): short texts and numbers, nothing to compute.
 * @typedef {object} PipFrame
 * @property {string} id
 * @property {boolean} live
 * @property {boolean} ready
 * @property {?string} side
 * @property {string} bias            'BULLISH' | 'BEARISH' | 'BALANCED' | 'WAIT'
 * @property {string} score           "+38"
 * @property {?{text:string, tone:string}} vel
 * @property {?{text:string, tone:string, soft?:boolean, why:string}} flag
 * @property {?{down:number, up:number}} close
 * @property {string} down            "DN 37%" (the two add to 100)
 * @property {string} up              "UP 63%"
 * @property {?('up'|'down')} closeLead
 * @property {boolean} closeRough     few similar candles: "~" and a faded bar
 * @property {string} change          "+$33"
 * @property {string} risk            "±$99" ('' without one)
 * @property {?number} progress       0–1 (the bar at the top; no time-left text any more)
 * @property {boolean} late           the last 10% of the candle
 * @property {string[]} dots          section tones, Position group first
 * @property {number} dotSplit        how many dots are in the Position group
 * @property {{key:('E'|'I'), choch:(-1|0|1), bos:(-1|0|1), bosOld:boolean}[]} smc  smcOf(): External then Internal
 *                                    structure of the timeframe's own candles (large / small swings), the last
 *                                    CHoCH and BOS of each (1 up, -1 down, 0 none yet)
 * @property {{support:?{score:number, key:?string}, resistance:?{score:number, key:?string}}} sr
 *                                    srOf(): the nearest shown support / resistance score (null = "—")
 * @property {?{net:number, toSupport:number, toResistance:number}} level  srPosition(): the coloured
 *                                    level triangle, +100 at the support (S end) … −100 at the resistance
 *                                    (R end), as the dashboard's LevelTracker holds and smooths it;
 *                                    null = no level on one side (not drawn)
 */

export {};
