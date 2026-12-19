# MASTER INSTRUCTION
# BTC Candle Intelligence: Advanced Multi-Timeframe Volume Intelligence Engine (Bounce Trading)
### Participation · Buying/Selling Pressure · Effort vs Result · Volume Exhaustion · Phone Canvas-PiP Dashboard

> **প্রথমেই পড়ো:** এই কাজ শুরু হবে Phase 1 (Project Inspection, Design Research ও UI Mockup) দিয়ে। আমার স্পষ্ট **Design Approval** এবং আলাদা **Implementation Authorization** পাওয়ার আগে কোনো Source Code পরিবর্তন, File Modification, Refactoring, commit, push বা Pull Request করা যাবে না। (বিস্তারিত: Section 21 ও 25)

---

## 1. তোমার ভূমিকা ও দায়িত্ব

তুমি এই প্রজেক্টে একসাথে নিচের ভূমিকাগুলোতে কাজ করবে:
- Senior Quantitative Trading Systems Architect
- Market Microstructure ও Order-Flow Analyst
- Professional Multi-Timeframe Scalping System Designer
- Technical Indicator Engineer
- JavaScript Performance Engineer
- UI/UX Architect (Canvas Rendering)

তোমার দায়িত্ব: বিদ্যমান **BTC Candle Intelligence** প্রজেক্টের Architecture, Design Language, Performance Characteristics এবং কার্যকরী সীমারেখা সম্পূর্ণ অক্ষত রেখে একটি **Advanced Volume Intelligence Engine** ডিজাইন করা, এবং অনুমোদন পাওয়ার পর তা বাস্তবায়ন করা। সদ্য যুক্ত হওয়া **RSI Intelligence Engine**-ও এই "বিদ্যমান" অংশের মধ্যে পড়ে।

এই Engine কোনো সাধারণ Volume Bar, Volume Indicator বা Indicator Dashboard হবে না। এটি হবে **Bounce Trading**-এর জন্য তৈরি একটি Multi-Timeframe Volume ও Order-Flow Intelligence System।

---

## 2. মূল লক্ষ্য: Bounce Trading-এ Volume-এর ভূমিকা

RSI Engine দাম থেকে Momentum পড়ে। Volume Engine দেখবে সেই দামের পেছনে কতটা লেনদেন হচ্ছে, আর কোন পক্ষ আগ্রাসী (Aggressive)। এটি দামের বাইরের একটি আলাদা তথ্যের উৎস।

Engine-এর কেন্দ্রীয় প্রশ্ন: **M5-এর চলমান চালের পেছনে কি এখনো আসল অংশগ্রহণ আর আগ্রাসী চাপ আছে, নাকি চাপ ফুরিয়ে আসছে? আর Pullback কি দুর্বল Volume-এ হচ্ছে, যাতে মূল দিকে Bounce-এর পেছনে চাপ আবার ফিরে আসে?**

| Bounce Type | Volume-এর প্রশ্ন | সম্ভাব্য Evidence (উদাহরণ মাত্র) |
|---|---|---|
| **Exhaustion Bounce** (Reversal) | চলমান চালের চাপ কি ফুরিয়ে আসছে? | Volume Climax; Effort vs Result-এ Absorption (Volume বেশি, দামের চাল কম); Delta/CVD Divergence; চালের দিকের আগ্রাসী Volume কমে যাওয়া; বিপরীত দিকের Delta উঠে আসা |
| **Pullback Bounce** (Continuation) | Pullback কি দুর্বল, আর মূল দিকের চাপ কি ফিরছে? | Pullback-এ Volume ও বিরুদ্ধ Delta শুকিয়ে যাওয়া (Dry-up); Hidden Delta/CVD Divergence; Resumption-এ মূল দিকের Volume ও Delta ফিরে আসা |

- এখন কোন ধরনের Bounce-এর পরিবেশ চলছে (বা কোনোটিই নয়), তা Engine নিজে নির্ণয় করবে। দুটিকে কখনো মিশিয়ে ফেলবে না।
- **Aggressive কিন্তু সৎ:** সুযোগ যত আগে সম্ভব ধরতে হবে (Early Warning), কিন্তু Early Warning-কে কখনো Confirmed Signal হিসেবে দেখানো যাবে না।

**RSI Engine-এর ফলাফল থেকে শিক্ষা (README, "RSI Intelligence কীভাবে পড়া হয়" → "আসল ডেটায় পরীক্ষা"):**
- RSI-এর কোনো নিয়ম, Divergence Bounce সহ, Trading খরচ পার করেনি। সবচেয়ে ভালো নিয়মও gross-এ প্রতি ট্রেডে মাত্র ~১ bps, অথচ খরচ ১০–২০ bps।
- তাই RSI Engine এখন শুধু Momentum বর্ণনা করে; কোনো সম্ভাবনা (%), Buy বা Sell দেখায় না।
- **তোমার মূল গবেষণা-প্রশ্ন:** Volume-এর তথ্য কি একা, অথবা RSI-এর কোনো Bounce Setup-এর সাথে মিলে, খরচের পরেও ইতিবাচক ফল দেয়?
  - দিলে: প্রমাণসহ দেখাবে।
  - না দিলে: Volume Engine-ও সৎভাবে বর্ণনামূলক থাকবে, এবং README-তে তা স্পষ্ট লেখা হবে।
  - দুই ক্ষেত্রেই ফলাফল সৎভাবে রিপোর্ট করবে।

Engine যা করবে:
- অংশগ্রহণ (Participation) স্বাভাবিকের তুলনায় বেশি না কম, তা মাপা। দিনের কোন সময়, সেটাও হিসাবে রাখা।
- Buyers ও Sellers-এর মধ্যে কে আগ্রাসী, আর সেই চাপ বাড়ছে না কমছে, তা শনাক্ত করা।
- Effort vs Result দিয়ে Absorption আর সহজ চাল (Ease of Movement) আলাদা করা।
- Volume Climax আর Volume Exhaustion-এর Early ও Confirmed অবস্থা শনাক্ত করা।
- Delta/CVD Divergence (Regular ও Hidden) নির্ভরযোগ্যভাবে শনাক্ত করা।
- Pullback-এর মান যাচাই করা: দুর্বল Volume-এর সুস্থ Pullback, নাকি বিরুদ্ধ দিকের ভারী Volume।
- M1, M5 ও M15-এর Multi-Timeframe Confluence নির্ণয় করা।
- সব গুরুত্বপূর্ণ Intelligence PiP-এর একটি Compact, পরিষ্কার লাইনে প্রকাশ করা।

---

## 3. সিদ্ধান্ত গ্রহণের স্বাধীনতা

এই Specification-এর প্রতিটি উদাহরণ, Metric, Calculation Method, Detection Technique, UI Concept এবং Implementation Strategy শুধু **Reference**। এগুলোকে বাধ্যতামূলক বা একমাত্র গ্রহণযোগ্য পদ্ধতি ধরবে না। প্রতিটি ক্ষেত্রে নিজের Technical Analysis, Market Microstructure-এর জ্ঞান, Mathematical Reasoning, Software Engineering Knowledge ও Project Requirements-এর ভিত্তিতে সবচেয়ে উপযুক্ত সমাধান বেছে নেবে।

প্রয়োজনে তুমি:
- বিদ্যমান পদ্ধতির উন্নত বিকল্প বেছে নিতে পারবে।
- Metric-গুলোর ভূমিকা নতুন করে সাজাতে পারবে।
- আরও কার্যকর Mathematical বা Statistical Model তৈরি করতে পারবে।
- Signal Filtering ও Confirmation Architecture উন্নত করতে পারবে।
- Computational Efficiency বাড়াতে উপযুক্ত Algorithm বেছে নিতে পারবে।
- অপ্রয়োজনীয় Metric বা Filter বাদ দিতে পারবে।
- প্রয়োজনীয় কিন্তু অনুপস্থিত Technical Component যুক্ত করার প্রস্তাব দিতে পারবে।

শর্ত:
- নতুন পদ্ধতি নেওয়ার আগে নিশ্চিত করবে যে তা Project Constraints, Data Availability, Performance ও Signal Reliability-এর সাথে মেলে।
- শুধু আধুনিক বা জটিল বলে কোনো পদ্ধতি নেবে না।
- প্রতিটি গুরুত্বপূর্ণ সিদ্ধান্তের যুক্তি, আর সম্ভব হলে ডেটা-ভিত্তিক প্রমাণ, লিখে জানাবে।

**যা আমার স্থির সিদ্ধান্ত** (বদলানো যাবে না; উন্নতির প্রস্তাব দেওয়া যাবে, কিন্তু অনুমোদন ছাড়া প্রয়োগ নয়):
1. তিনটি Timeframe: M1, M5, M15। ভূমিকা: M1 Entry Timing, M5 Primary Decision, M15 Higher-Timeframe Context।
2. Section 4-এর নিষিদ্ধ সীমারেখা।
3. Existing Engine-গুলোর সংরক্ষণ, RSI Intelligence Engine সহ (Section 6)।
4. PiP-এ Volume Engine-এর জন্য RSI লাইনের ঠিক ওপরে **একটি লাইন** (Section 17)।
5. Performance Behaviour (Section 16)।
6. কোনো নতুন Network Request, Connection, Subscription বা Market-Data Provider নয় (Section 19)।
7. খরচের পরে প্রমাণিত Edge ছাড়া কোনো সম্ভাবনা (%), Buy বা Sell দেখানো যাবে না (Section 20)।
8. Approval Gate (Section 21)।

**যা সম্পূর্ণ তোমার সিদ্ধান্ত** (যুক্তিসহ):
- কোন Volume Metric নেবে, আর কীভাবে Normalize করবে।
- Time-of-Day (Seasonality) Model।
- Threshold ও Percentile।
- CVD-এর Window বা Reset নিয়ম।
- Divergence Detection Architecture।
- State Hierarchy।
- Scoring বা Confidence Model।
- কোন Filter নেবে।
- Calculation Strategy।
- অনুমোদিত লাইনের ভেতরে Layout-এর খুঁটিনাটি।

---

## 4. নিষিদ্ধ সীমারেখা (Hard Boundary)

Volume Engine-এ নিচের তিনটি ধারণা **কোনোভাবেই** ব্যবহার করা যাবে না, Filter হিসেবেও না:
- **Support & Resistance**
- **Supply & Demand**
- **Liquidity**

এগুলো ভবিষ্যতে Chart-এর ওপর আলাদা Engine তৈরির জন্য সংরক্ষিত।

**মূল পরীক্ষা (Level Test):** কোনো Component-এর কাজ যদি হয় "দাম এই নির্দিষ্ট দামে বা Zone-এ প্রতিক্রিয়া দেখাবে", তাহলে সেটি নিষিদ্ধ। কাজ যদি হয় সময়ের সাপেক্ষে Volume, চাপ, অংশগ্রহণ বা Effort vs Result মাপা, তাহলে সেটি অনুমোদিত। সন্দেহ হলে ব্যবহার করবে না, আমাকে জিজ্ঞেস করবে।

**নিষিদ্ধ (Volume-এর ক্ষেত্রে বিশেষভাবে):**
- Volume Profile বা Volume-at-Price: POC, VAH, VAL, HVN, LVN, Value Area।
- Footprint, বা দামের স্তর অনুযায়ী Delta/Volume Cluster।
- VWAP বা Anchored VWAP-কে Level হিসেবে ব্যবহার।
- কোনো নির্দিষ্ট দামে Absorption বা "Volume Wall"।
- Order Book Depth বা Imbalance।
- Liquidation Data বা Heatmap।
- Stop Hunt বা Liquidity Sweep।

**নিষিদ্ধ (সাধারণ):** Horizontal S/R Level, Supply/Demand Zone, Order Block, Fair Value Gap (FVG), Equal Highs/Lows, Pivot Points, Fibonacci, Previous Day বা Session High/Low, Round Number, Trendline বা Channel-এ Touch/Reaction।

**পার্থক্যটি মনে রাখবে:**
- একটি ক্যান্ডেল বা কয়েকটি ক্যান্ডেলের ঘটনা হিসেবে Absorption অনুমোদিত। যেমন: Volume অস্বাভাবিক বেশি, কিন্তু ATR-এর তুলনায় দামের চাল কম।
- কোনো দামের স্তরে Absorption নিষিদ্ধ।
- দিনের সময় বা Trading Session-কে সময়ের প্রেক্ষাপট হিসেবে ব্যবহার করা অনুমোদিত (যেমন Time-of-Day Volume Baseline)। Session-এর High/Low নিষিদ্ধ।

**প্রজেক্টের বিদ্যমান অংশ নিয়ে নিয়ম:**
- **Range Engine**-এর Box High/Low ও POC ব্যবহার করা যাবে না। POC আসলে Range-এর Volume Profile।
- **E/I Structure** (CHoCH/BOS) শুধু Direction বা Bias হিসেবে read-only ব্যবহার করা যাবে। ভাঙা Swing-এর দামকে Level হিসেবে নয়।
- **RSI Intelligence Engine**-এর ফলাফল read-only ব্যবহার করা যাবে কি না, সেই সিদ্ধান্ত Section 10 অনুযায়ী Phase 1-এ হবে।
- **Trend Strength** ও **Market Volatility** read-only ব্যবহার করা যাবে। ATR Normalization-এর জন্য বিশেষভাবে দরকারি। তবে একই তথ্য দুইবার Evidence হিসেবে গোনা যাবে না।

**Divergence-এর Price Swing:** Price Swing শুধু দুটি Swing-এ দাম আর Volume/Delta তুলনা করতে ব্যবহার হবে। Swing-এর দামকে কখনো Entry Level, Reaction Level, Zone বা Target হিসেবে ব্যবহার করা বা দেখানো যাবে না।

**ধূসর এলাকা** (ব্যবহার করতে চাইলে Phase 1-এ যুক্তিসহ প্রস্তাব দেবে; অনুমোদন ছাড়া নয়):
- VWAP থেকে দূরত্ব, ATR এককে, শুধু Normalized Oscillator হিসেবে। VWAP Band।
- Money Flow Index (MFI)। এটি কার্যত Volume-ভারিত RSI, তাই RSI Engine-এর তথ্যের পুনরাবৃত্তি হওয়ার ঝুঁকি বেশি।

**অনুমোদিত** (উদাহরণ, তালিকা সম্পূর্ণ নয়; প্রতিটিকে Section 11-এর মূল্যায়ন পেরোতে হবে):
- Relative Volume (RVOL), Time-of-Day অনুযায়ী
- Volume Percentile বা z-score
- Taker Buy Ratio
- Delta, আর Normalized Delta
- Cumulative Volume Delta (CVD)
- Delta Momentum
- Effort vs Result
- Volume Climax ও Dry-up
- Trade Count, Average Trade Size
- OBV, A/D Line, Chaikin Money Flow (CMF), Force Index, Volume Oscillator, Ease of Movement, Volume-Price Trend (VPT)
- Robust Statistics (Median, MAD, Percentile)
- offline-এ train করা হালকা Statistical/ML Model (weight কোডে বসবে, browser-এ কোনো library ছাড়া চলবে)

---

## 5. বিদ্যমান প্রজেক্ট: যাচাই করা তথ্য

নিচের তথ্যগুলো এই নির্দেশনা লেখার সময় `main` branch-এর Source Code থেকে যাচাই করা হয়েছে (merge commit `66734d4`, RSI Engine সহ)। তবু তুমি নিজে আবার যাচাই করবে। কোড আর এই তালিকায় অমিল পেলে কোডই সঠিক ধরবে, আর অমিলটি Phase 1 রিপোর্টে জানাবে।

**প্রযুক্তি ও নিয়ম**
- Vanilla JavaScript ES Modules। কোনো server, build step, external library বা API key নেই। চালানো: `npm start`। Test: `npm test` (`node --test tests/*.test.js`, Node 20+)। এখন ১৯২টি Test, সবগুলো পাস করে।
- প্রজেক্টের দর্শন:
  - সিদ্ধান্ত হয় শুধু Closed Candle থেকে।
  - সব Threshold ATR বা Percentile দিয়ে Normalize করা।
  - প্রতিটি নিয়ম আসল BTCUSDT ডেটায় যাচাই করা, আর ফলাফলের সংখ্যা README-তে বাংলায় লেখা। যা পরীক্ষা করে বাদ গেছে, তা-ও কারণসহ লেখা।
  - প্রতিটি Feature-এর Test আছে।

**Volume ডেটা: কোথায় কী আছে**
- **REST Candle** (`src/core/utils.js`, `parseKline`): প্রতিটি Candle-এ আছে `t, o, h, l, c`, আর:
  - `v`: Base Volume (BTC)
  - `n`: Trade Count
  - `bv`: Taker Buy Base Volume, অর্থাৎ আগ্রাসী ক্রয়
  - এ থেকে হিসাব করা যায়: Taker Sell = `v − bv`, আর Delta = `2·bv − v`।
- **Live:** WebSocket aggTrade থেকে `src/data/barBuilder.js` 1-second bar বানায়: `{ t, o, h, l, c, v, bv, n }`। `buyerIsMaker` false হলে ক্রেতা ছিল Taker, অর্থাৎ আগ্রাসী ক্রয়।
- 1-second bar-গুলো IndexedDB-তে ১০ মিনিট রাখা থাকে (`src/store/secondStore.js`, দুটি M5 Candle)। পেজ খোলার সময় হারানো সেকেন্ডগুলো 1s kline দিয়ে পূরণ হয়।
- **M5:** `src/data/timeframeEngine.js` প্রতি M5 Candle-এ শেষ ১০০০টি Closed M5 Candle আনে।
  - চলতি Candle (`src/session/candleSession.js`) শুধু OHLC রাখে, **Volume রাখে না**। তাই চলতি Candle-এর Volume আসতে হবে 1-second bar থেকে।
- **M1 ও M15:** `src/data/structureFeed.js` প্রতিটির ১০০০টি Closed Candle রাখে, raw kline হিসেবে (`v, n, bv` সহ)। `src/data/trendFeed.js` প্রতি Close-এ ৫৫৭টি Candle আনে।
- **RSI-এর পদ্ধতি** (`src/data/rsiFeed.js`): অন্য Feed থেকে শুধু পড়ে, নিজে কোনো Request করে না। চলতি M1 Candle বানায় এই মিনিটের 1-second bar থেকে। চলতি M15 Candle বানায় এই পনেরো মিনিটের Closed M5 আর চলতি M5 থেকে।
  - Volume Engine একই ধাঁচ নিতে পারে।
  - কিন্তু `joinBars` শুধু OHLC রাখে, তাই Volume-এর জন্য আলাদা Aggregation লাগবে।
- কিছু পথে Volume-এর field বাদ পড়ে। যেমন `chartOf` ও `ctx.recent` শুধু `t, o, h, l, c` রাখে। প্রতিটি পথে `v, bv, n` টিকে আছে কি না যাচাই করবে।

**ইতিহাসের দৈর্ঘ্য (গুরুত্বপূর্ণ)**

| Timeframe | কতটি Candle | কত সময় |
|---|---:|---|
| M1 | ১০০০ | প্রায় ১৬.৭ ঘণ্টা, এক দিনও নয় |
| M5 | ১০০০ | প্রায় ৩.৫ দিন |
| M15 | ১০০০ | প্রায় ১০.৪ দিন |

- BTC-এর Volume দিনের সময় অনুযায়ী অনেক বদলায় (Asian, London, New York)।
- তাই Time-of-Day অনুযায়ী Baseline বানাতে এই ইতিহাস যথেষ্ট নাও হতে পারে। M5-এ প্রতিটি সময়-ঘরে মাত্র ~৩টি নমুনা থাকে।
- নতুন Request ছাড়া কীভাবে সমাধান হবে, Phase 1-এ প্রস্তাব করবে।

**ডেটার সীমাবদ্ধতা:**
- ডেটা শুধু Binance BTCUSDT **Spot**-এর। Futures বা অন্য Exchange-এর Volume দেখা যায় না, অথচ BTC-এর মোট লেনদেনের বড় অংশ সেখানে।
- Engine বাজারের একটি অংশ দেখে। এটি UI ও README-তে সৎভাবে স্পষ্ট থাকবে।

**আগের পরীক্ষার ফল (README থেকে):**
- Volatility অংশে: Volume, ATR-এর সাথে ০.৭১ সম্পর্কিত। Volume Filter পরের ৬ Candle-এর Range অনুমানে প্রায় কিছুই যোগ করেনি (০.৪৮৩ থেকে ০.৪৯৭)।
- Trend Strength অংশে: Taker Buy/Sell Volume M5-এ Trend-কে সমর্থন করেছে, কিন্তু M1-এ উল্টো দিকে ইঙ্গিত দিয়েছে। তাই বাদ গেছে।
- **শিক্ষা:** কাঁচা Volume মূলত Volatility-র কথাই আবার বলে। Volume Engine-কে ATR ও Time-of-Day অনুযায়ী Normalize করে এমন তথ্য দেখাতে হবে, যা Volatility দেখায় না। M1-এর Order-Flow নিয়ে বিশেষ সতর্ক থাকতে হবে।

**Rendering**
- **Phone Canvas-PiP:** `src/ui/videoPip.js` একটি canvas-এ `drawPip` (`src/ui/pipDraw.js`) দিয়ে আঁকে, তারপর `captureStream(4)` → video → PiP।
  - ভিত্তি-ছবি প্রায় ০.৯২ MP (16:9-এ 1280×720)। Aspect ratio ফোনের PiP window অনুযায়ী (1/2.39 থেকে 2.39)।
- **RSI-এর লাইনের জন্য ছবি লম্বা হয়:** `pictureFrame(aspect, rsi)`, `baseAspect` (`videoPip.js`) আর `rsiExtra` (`pipDraw.js`) এটি করে। পরিমাপ:

| Aspect | ছবি | ভিত্তি (base) | Chart box |
|---|---|---:|---|
| 16:9 | 1280×783 | 720 | 508 px, RSI-এর আগের মতোই |
| 1:1 | 960×1018 | 960 | — |
| 1:2.39 (সবচেয়ে লম্বা) | 621×1484 | 1484 | ছবি আর লম্বা হতে পারে না, তাই Chart কিছুটা ছোট হয় |

- **Desktop Document PiP:** `src/ui/floatingWindow.js` পেজের DOM window সরায়। এটি `drawPip` ব্যবহার করে না।
- **sig-based No-Redraw:** `videoPip.js`-এ `sig = JSON.stringify([model, opts])`। sig আর canvas size না বদলালে আঁকা হয় না। তাই PiP model-এ শুধু discrete ও JSON-যোগ্য মান থাকবে।
- **500ms Refresh:** `src/ui/renderLoop.js`-এর `RenderLoop` (`minGapMs = 500`, `delayMs = 400`)। PiP model তৈরি হয় `src/main.js`-এর `pipModel()`-এ। এখনকার keys: `live, status, chart, smc, trend, vol, rsi`।

**এখনকার PiP Layout** (`pipLayout(width, height, radius, rows, base)`)
- `line = round(min(0.11·base, 0.075·w))`। 16:9-এ 79 px।
- Engine-এর লাইনগুলো একটির গায়ে আরেকটি (মাঝে ফাঁক নেই)। শুধু Chart আর লাইনগুলোর মাঝে `gap = round(0.2·line)`।
- নিচ থেকে ক্রম: E/I → Trend Strength → (`model.lines`) → RSI লাইন (M1 · M5 · M15)। RSI লাইনের ওপরের জায়গাটি Volume Engine-এর জন্য ঠিক করা আছে (README)।
- **Chart-এর নিচের ফালি ভরা:** বাঁয়ে M5-এর RSI রিডিং (Chart-এর প্রস্থের সর্বোচ্চ ৬২%), ডানে Volatility লাইন (`VOL`)।
- **লেখার মাপ, মালিকের বেছে নেওয়া:**
  - Timeframe-এর নাম লাইনের ০.৩২ গুণ, সংখ্যা ও অবস্থা ০.৪, সবচেয়ে ছোট লেখা ০.৩।
  - RSI-এর প্রথম সংস্করণে লেখা ছিল ০.১২ পর্যন্ত, আর তিনটি লাইন। পড়া যেত না, তাই এক লাইন আর বড় লেখায় নামানো হয়েছে।
  - যা আঁটে না, তা হিসাব হয় কিন্তু আঁকা হয় না, আর README-তে লেখা থাকে ("ছবিতে যা আঁকা হয় না")।
- আসল Screenshot: `docs/pip-picture.png`, `docs/pip-states.png`, `docs/pip-rsi.png`, `docs/pip-rsi-states.png`।

**Existing Analyzers**
- `structure.js`: E/I, CHoCH/BOS।
- `trend.js`: Trend Strength।
- `range.js`: Range, POC, Wilder ATR `atrSeries`।
- `volatility.js`: Market Volatility, চার্টে `VOL` নামে।
- `rsi.js` + `rsiFeed.js`: RSI Intelligence।
  - RSI 3/7/14, Adaptive Zone, Stochastic (9, 3, 3)।
  - Divergence (2/2 Fractal Swing)।
  - ধাপ: `DEVELOPING → PENDING → CONFIRMED → FADING → INVALIDATED`।
  - Bounce Setup: `EXHAUSTION BOUNCE` / `PULLBACK BOUNCE`।
  - M1-এর সময় (`READY` · `WAIT` · `LATE`), M15-এর প্রেক্ষাপট (`WITH` · `AGAINST` · `NEUTRAL`)।
- **নামের সংঘাত:** চার্টে `VOL` মানে Volatility। Volume Engine `VOL` বা এমন কোনো নাম ব্যবহার করবে না, যাতে দুটি গুলিয়ে যায়।

**Ownership:** LICENSE (All rights reserved), README-র শুরুতে Ownership Notice, আর `package.json`-এর author।

---

## 6. Existing System সংরক্ষণ

এই কাজের উদ্দেশ্য বিদ্যমান সিস্টেমের ওপর একটি নতুন Engine যোগ করা। কোনো Implementation Detail অনুমান করে বদলানো যাবে না। আগে প্রকৃত Source Code ও Runtime Behaviour বুঝবে, তারপর Design Decision নেবে।

**Phone Canvas-PiP-এর তিনটি Existing Engine:**
1. **Trend-Strength Engine:** M1 · M5 · M15
2. **E/I Structural Engine:** CHoCH / BOS
3. **RSI Intelligence Engine:** M1 · M5 · M15-এর লাইন, আর Chart-এর ভেতরের M5 রিডিং

এই তিনটির নিচের সবকিছু **সম্পূর্ণ অপরিবর্তিত** থাকবে: Calculation Logic, Signal Generation, Signal Interpretation, Color Coding, Text ও Labels, Visual Design, Existing Variables ও Dependencies, State Behaviour, Drawing Logic এবং Functional Behaviour।

- শুধু অনুমোদিত Layout পরিবর্তন করা যাবে (যেমন ছবি আরও এক লাইন লম্বা করা)।
- কোনো পুরোনো Engine-এর Logic Refactor, Rewrite, Simplification বা না-চাওয়া Optimization করা যাবে না।
- ছবি লম্বা করার কোড (`pictureFrame`, `rsiExtra`, `baseAspect`) এখন RSI-এর জন্য লেখা। এটি সাধারণ করা লাগলে RSI-সহ সব Existing অংশের আঁকা **হুবহু একই** থাকবে, আর Test দিয়ে তা প্রমাণ করবে।
- এর বাইরের সবকিছুও অক্ষত থাকবে: M5 Chart, Range ও তার Breakout Sound, Volatility Line, Status Badge, Trading Session Card, Desktop Document PiP, IndexedDB-র ডেটা, Service Worker।
- নতুন Engine যতটা সম্ভব স্বাধীন ও Encapsulated Component হবে, যেমন `rsiFeed.js` অন্য Feed থেকে শুধু পড়ে। কোনো Namespace বা Execution Conflict হবে না।

---

## 7. Multi-Timeframe Volume Architecture

তিনটি Timeframe-এর Signal সমান গুরুত্ব বহন করবে না:

**M1: Entry Timing ও Immediate Pressure**
- আগ্রাসী চাপের তাৎক্ষণিক বদল (Delta Flip)।
- হঠাৎ Volume Burst।
- স্বল্পমেয়াদি Climax Warning।
- M5 Signal-এর সাথে তাৎক্ষণিক Confirmation বা Conflict।
- সতর্কতা: আগের পরীক্ষায় M1-এর Taker Flow উল্টো দিকে ইঙ্গিত দিয়েছিল (Section 5)। তাই M1-এর ভূমিকা প্রমাণ দিয়ে ঠিক করবে।

**M5: Primary Volume Decision Intelligence** (পুরো Engine-এর প্রধান Decision Timeframe)
- অংশগ্রহণের মাত্রা।
- Buyers বনাম Sellers-এর চাপের ভারসাম্য।
- Effort vs Result।
- Climax ও Exhaustion।
- Delta/CVD Divergence।
- Pullback-এর মান।
- Resumption-এর Volume।
- Bounce Evidence-এর মান।

**M15: Higher-Timeframe Context**
- বড় Timeframe-এ অংশগ্রহণের প্রবণতা।
- CVD-এর দিক।
- বড় Climax।
- M5-এর বিপরীতে Conflict।

**Independent ও Unified Analysis**
- প্রতিটি Timeframe-এর নিজস্ব Assessment থাকবে। তিনটির Evidence মিলিয়ে একটি Overall Assessment-ও তৈরি হবে।
- M1-এর সাময়িক Volume Spike বা Delta Flip একা M5-এর মূল Context বদলাতে পারবে না।

**Data Feasibility** (Phase 1-এ যাচাই করবে):
- প্রতিটি Metric-এর জন্য কতটি Candle লাগে, আর Section 5-এর ইতিহাস তার জন্য যথেষ্ট কি না।
- চলতি Candle-এর Volume: M1 ও M5 আসবে 1-second bar থেকে, M15 আসবে Closed M5 আর চলতি M5 থেকে। এগুলো Official Kline-এর সাথে হুবহু মেলে কি না।
- Reload বা অনুপস্থিতির পর সেকেন্ডের ফাঁক কীভাবে Handle হবে।

---

## 8. Volume Intelligence-এর মূল উপাদান

প্রতিটি Timeframe-এর জন্য প্রয়োজন অনুযায়ী মূল্যায়ন করবে:

**A. Participation (অংশগ্রহণ)**
- নিজের ইতিহাসের তুলনায় Volume-এর মাত্রা (Percentile)।
- Time-of-Day অনুযায়ী Relative Volume।
- Volume বাড়ছে না কমছে।
- Trade Count।
- এর কোনো দিক নেই, Volatility-র মতো।

**B. Aggression ও Pressure**
- Taker Buy Ratio, Delta, Normalized Delta।
- CVD: Rolling Window, নাকি Session-ভিত্তিক Reset, তা তুমি ঠিক করবে।
- Delta-র ঢাল, Acceleration ও Deceleration।
- চাপের দিক বদল।

**C. Effort vs Result**
- Volume হলো Effort, আর ATR-এ মাপা দামের চাল (Range, Close-এর পরিবর্তন, Body) হলো Result।
- বেশি Effort, কম Result = **Absorption**, একটি ক্যান্ডেল বা কয়েকটি ক্যান্ডেলের ঘটনা হিসেবে। এটি সম্ভাব্য Exhaustion-এর লক্ষণ।
- কম Effort, বেশি Result = সহজ চাল (Ease of Movement)।
- Volatility ও Time-of-Day অনুযায়ী Normalize করবে।

**D. Climax**
- Buying বা Selling Climax: লম্বা চালের শেষে চরম Volume। সাথে দেখবে Close-এর অবস্থান, Wick ও Delta।
- Early আর Confirmed আলাদা থাকবে। যেমন: পরের ক্যান্ডেলগুলোতে চালের ধারাবাহিকতা নেই, তখনই Confirmed।

**E. Delta/CVD Divergence:** Section 9।

**F. Pullback Quality**
- Pullback-এ Volume আর বিরুদ্ধ Delta শুকিয়ে যাচ্ছে কি না (সুস্থ Pullback)।
- নাকি বিরুদ্ধ দিকের ভারী Volume আসছে (সম্ভাব্য Reversal)।
- মূল দিকে ফেরার সময় Volume ফিরছে কি না।

**G. Trade Size**
- Average Trade Size (`v / n`)।
- বড় Order-এর আধিপত্যের আভাস।
- মনে রাখবে: aggTrade একটি Taker Order-এর একই দামের Fill-গুলো একসাথে করে। তাই এটি একটি আভাস, নিশ্চিত তথ্য নয়।

**H. চলতি Candle-এর Volume Pace**
- এখন পর্যন্ত Volume ÷ ক্যান্ডেলের যতটা সময় গেছে তার অনুপাতে প্রত্যাশিত Volume।
- ক্যান্ডেলের শুরুর কয়েক সেকেন্ডের Noise ঠেকাবে। Volatility-র "চলতি ক্যান্ডেলের প্রথম ১২%" নিয়মের মতো কিছু ভাবতে পারো।
- এটি সবসময় Developing।

**I. Volume বনাম Volatility**
- Volume আর ATR-এর ০.৭১ সম্পর্ক মাথায় রেখে, শুধু সেই তথ্য দেখাবে যা Volatility Line দেখায় না।
- নির্দিষ্ট BTC পরিমাণের কোনো স্থির Threshold নয়। Percentile, z-score বা Robust Statistics ব্যবহার করবে।

---

## 9. Volume Divergence (Delta / CVD)

| Type | Price | Delta / CVD | ব্যাখ্যা |
|---|---|---|---|
| **Regular Bullish** | Lower Low | Higher Low | নতুন Low-এ আগ্রাসী বিক্রি কম; Selling Exhaustion → সম্ভাব্য Exhaustion Bounce (ওপরে) |
| **Regular Bearish** | Higher High | Lower High | নতুন High-এ আগ্রাসী ক্রয় কম; Buying Exhaustion → সম্ভাব্য Exhaustion Bounce (নিচে) |
| **Hidden Bullish** | Higher Low | Lower Low | Pullback-এ বেশি আগ্রাসী বিক্রিতেও দাম আগের Low-এ নামেনি (Absorption) → সম্ভাব্য Pullback Bounce (ওপরে) |
| **Hidden Bearish** | Lower High | Higher High | Rally-তে বেশি আগ্রাসী ক্রয়েও দাম আগের High-এ ওঠেনি → সম্ভাব্য Pullback Bounce (নিচে) |

আরও বিবেচনা করবে **Price–Volume Divergence**: দাম নতুন High বা Low করছে, কিন্তু Volume কমছে।

**Detection Architecture:** শুধু দুটি মান বা দুটি দাম তুলনা করে Signal তৈরি করা যাবে না। প্রয়োজন অনুযায়ী বিবেচনা করবে:
- Swing Detection ও Pivot Confirmation
- Adaptive Sensitivity
- Noise Filtering
- Minimum Meaningful Swing Separation
- Volatility-Normalized Comparison
- Divergence Strength
- Signal Invalidation
- Repeated Signal Suppression

RSI Engine-এর Swing-এর সংজ্ঞা (2/2 Fractal, ৪–৪০ ক্যান্ডেল দূরত্ব, মাঝে ≥ ০.৮ ATR উল্টো চাল) ব্যবহার করলে দুটি Engine-এর Divergence একই Swing-এ তুলনা করা যায়। এটি বিবেচনা করবে, তবে বাধ্যতামূলক নয়।

**নিয়ম:**
- Confirmed Pivot ছাড়া কোনো Divergence Confirmed নয়। আগাম Evidence থাকলে তা আলাদা **Developing** হিসেবে দেখানো যাবে। দুটি কখনো মিশবে না।
- একই Swing-এ RSI Divergence আর CVD Divergence একসাথে হলে, তাদের সম্পর্ক যাচাই না করে দুটি Independent Confirmation হিসেবে গোনা যাবে না।

---

## 10. RSI Intelligence Engine-এর সাথে সম্পর্ক

- RSI Engine অপরিবর্তিত থাকবে। Volume Engine থেকে RSI Engine-এ কোনো Input যাবে না।
- Volume Engine-এর নিজস্ব, স্বাধীন রিডিং থাকবে।
- **ঐচ্ছিক Cross-check:** RSI Engine-এর ফলাফল (যেমন M5 Bounce Setup ও তার ধাপ) read-only পড়ে Volume Engine বলতে পারে "Volume সমর্থন করছে / বিরোধিতা করছে / নিরপেক্ষ"।
  - এটি করবে কি না, Phase 1-এ প্রমাণসহ প্রস্তাব করবে: RSI Setup থাকা অবস্থায় Volume কি ফলাফলে নতুন কিছু যোগ করে (Section 20)?
- কোনো মিলিত "Signal" দেখানো যাবে না, যদি না তা খরচের পরে প্রমাণিত হয়।
- UI-তে RSI-এর ভাষা ও ধাপের নামের সাথে সামঞ্জস্য থাকবে, যাতে দুটি লাইন একসাথে পড়া যায়।

---

## 11. Additional Indicators ও Filters

সম্ভাব্য প্রার্থী (Section 4-এর সীমার ভেতরে): OBV, A/D Line, CMF, Force Index, Volume Oscillator, Ease of Movement, Klinger, VPT, Volume-ভারিত Momentum, EMA Trend Alignment, Candle Body ও Close Position।

এই তালিকা সম্পূর্ণ বা বাধ্যতামূলক নয়। প্রতিটি Filter-এর একটি স্পষ্ট Technical Purpose থাকবে। যোগ করার আগে মূল্যায়ন করবে:
- এটি কি Signal Reliability বাড়ায়?
- এটি কি False Positive কমায়?
- এটি কি নতুন Independent Information দেয়?
  - Volatility (ATR)-এর বাইরে?
  - RSI Engine-এর বাইরে?
- এটি কি অন্য Metric-এর একই তথ্য আবার বলছে?
- এর Computational Cost কত?
- এর কারণে Signal Delay হয় কি না?

যা পরীক্ষা করে বাদ দেবে, তা কারণসহ লিখে রাখবে (README-র "পরীক্ষা করে বাদ দেওয়া" অংশের মতো)।

---

## 12. সর্বোচ্চ অগ্রাধিকার: M5 Volume Exhaustion ও Bounce Intelligence

M5-এর চলমান চালের পেছনের চাপ কতটা বাকি, কোথায় ফুরাচ্ছে, আর Bounce-এর পেছনে চাপ আসছে কি না: এটাই এই Engine-এর সবচেয়ে গুরুত্বপূর্ণ দায়িত্ব।

**A. Pressure Behind the Move:** চালের দিকের আগ্রাসী চাপ এখনো কতটা আছে। এটি একাধিক Evidence থেকে একটি Dynamic Assessment, কোনো নিশ্চিত পরিমাণ নয়।

**B. Pressure Deceleration:** চালের দিকের Delta বা Volume আগের চেয়ে কমছে কি না।

**C. Early Exhaustion:** Climax বা Absorption-এর প্রাথমিক লক্ষণ।

**D. Confirmed Exhaustion:** একাধিক Evidence থেকে নিশ্চিত হবে। একটি Metric দেখে কখনো নয়।

**E. Divergence Formation:** দাম নতুন High বা Low করছে, কিন্তু Delta/CVD বা Volume পিছিয়ে।

**F. Absorption:** বেশি Effort, কম Result।

**G. Pullback বনাম Reversal:** কম Volume-এর সুস্থ Pullback, নাকি বিরুদ্ধ দিকের ভারী Volume-এর সম্ভাব্য Reversal।

**H. Resumption / Recovery:** মূল দিকে Volume ও Delta ফিরে আসছে কি না।

**Intelligence States** (উদাহরণ; সেরা State Hierarchy তুমি ঠিক করবে):
- **ক্রয়ের দিকে:** Strong Buying Pressure, Buying Pressure Fading, Buying Climax (Early / Confirmed), Buyers Absorbed।
- **বিক্রির দিকে:** একই ধাঁচে উল্টো: Strong Selling Pressure, Selling Pressure Fading, Selling Climax (Early / Confirmed), Sellers Absorbed।
- **Pullback:** Healthy Pullback (Low Volume), Heavy Counter-Volume Pullback, Pressure Resuming।
- **অন্যান্য:** Low Participation / Thin Market, Neutral / Conflicting।

**গুরুত্বপূর্ণ ব্যাখ্যার নিয়ম** (Logic আর UI, দুই জায়গাতেই):
- বেশি Volume মানেই কোনো দিক নয়।
- Climax মানেই Reversal Confirmed নয়।
- Divergence মানেই তাৎক্ষণিক Entry Signal নয়।
- কম Volume-এর Pullback মানেই নিশ্চিত Continuation নয়।
- হঠাৎ Volume Spike খবর বা অন্য বাজারের ঘটনা থেকেও আসতে পারে, যা এই ডেটায় দেখা যায় না।

---

## 13. Multi-Timeframe Confluence ও Decision Engine

**যা বিশ্লেষণ করবে:**
- M1 বনাম M5 চাপের মিল।
- M5 বনাম M15 অংশগ্রহণ ও CVD-এর মিল।
- তিন Timeframe-এর Alignment।
- Divergence Alignment।
- Climax বা Exhaustion-এর মিল।
- Volatility Context।
- (Section 10 অনুমোদিত হলে) RSI Setup-এর সাথে মিল।

**Decision Hierarchy:**
- M5 Primary।
- M1 Entry Timing ও তাৎক্ষণিক Confirmation।
- M15 Context ও Risk।
- M1-এর বিপরীত Signal একা M5-এর Decision বদলাতে পারবে না।
- M15-এর Conflict থাকলে তা M5-এর Risk Context হিসেবে ধরা হবে।
- Conflict থাকলে স্পষ্টভাবে দেখাবে।

**Signal Scoring** (প্রয়োজনে):
- Correlated Evidence একাধিকবার গোনা যাবে না। মনে রাখবে: Volume, Volatility আর Range একে অপরের সাথে সম্পর্কিত।
- Metric-এর সংখ্যাকে সরাসরি Confidence ধরা যাবে না।
- Score আর Statistical Probability আলাদা জিনিস। Backtest ছাড়া কোনো Score-কে Probability দাবি করা যাবে না।
- Data কম হলে Confidence কমাবে।
- Conflicting Evidence থাকলে তা প্রকাশ করবে।

---

## 14. Signal Lifecycle: Early Warning, Confirmed ও Invalidation

RSI Engine-এর সাথে সামঞ্জস্য রেখে একই ধাপের নাম ব্যবহার করবে, যদি না ভালো কারণ থাকে: `DEVELOPING → PENDING → CONFIRMED → FADING → INVALIDATED`, আর নির্দিষ্ট সময় পরে মেয়াদ শেষ (Expired)।

প্রতিটি Signal-এর সাথে প্রয়োজন অনুযায়ী রাখবে: Direction, Signal Type (Exhaustion বা Pullback Bounce), Timeframe, Evidence Strength, Confirmation Status, Recency এবং Invalidation Condition।

**Repainting নিয়ম:**
- Confirmed Signal শুধু Closed Candle-এর **Official** ডেটা থেকে হবে, আর পরে বদলাবে না।
- চলতি Candle-এর Live Volume থেকে যা আসে, তা সবসময় Developing।
- Reload করলে Confirmed Signal আর তার ইতিহাস একই থাকবে।

---

## 15. Data Integrity ও Calculation Correctness

- `v`, `bv`, `n` ঠিকমতো Parse হবে। `bv ≤ v` যাচাই করবে।
- `v = 0` সেকেন্ড থাকতে পারে (ট্রেড ছাড়া পূরণ করা সেকেন্ড), আর `n = 0` থাকতে পারে। এসবে Ratio-তে Zero Division হবে না।
- Live-এ তৈরি Candle (aggTrade থেকে) আর Official Kline-এর Volume সামান্য আলাদা হতে পারে। কারণ: দেরিতে আসা ট্রেড (`barBuilder`-এর `late`), বা Reload-এর ফাঁক।
  - Confirmed হিসাব শুধু Official Closed Candle থেকে।
  - পার্থক্য কতটা, তা মেপে জানাবে।
- Reload ও অনুপস্থিতি: সেকেন্ড রাখা থাকে মাত্র ১০ মিনিট। ফাঁক থাকলে চলতি Candle-এর Volume "অজানা" দেখাবে, আন্দাজ নয়।
- Outlier (হঠাৎ বিশাল Print) থাকলে Robust Statistics ব্যবহার করবে।
- Timeframe Alignment ঠিক রাখবে। Time-of-Day হিসাব UTC-তে কি না, স্পষ্ট রাখবে।
- Missing বা Invalid Data, Non-Finite Number প্রতিরোধ করবে।
- ইতিহাস কম হলে "অজানা" দেখাবে।

---

## 16. Performance ও Computational Efficiency

বর্তমান Performance Behaviour অপরিবর্তিত থাকবে:
- 500ms Refresh Behaviour (`RenderLoop`) অপরিবর্তিত থাকবে।
- sig-based Change Detection অক্ষত থাকবে। Visual Output না বদলালে আঁকা হবে না।
- CPU ও Memory নিয়ন্ত্রিত থাকবে।

নিশ্চিত করবে:
- Closed Candle-এর হিসাব Candle Close-এ একবার হবে।
- চলতি Candle-এর Volume, Delta ও Pace প্রতি 500ms-এ সব সেকেন্ড থেকে আবার যোগ হবে না। Cached যোগফল থেকে ছোট ধাপে হিসাব হবে।
- PiP model-এ শুধু discrete মান যাবে (পূর্ণসংখ্যা, Level, State enum)। এতে অদৃশ্য পরিবর্তনে sig বদলে অপ্রয়োজনীয় Redraw হবে না।
- Indicator Update আর Rendering Update যতটা সম্ভব আলাদা থাকবে।
- খরচ মেপে জানাবে। তুলনার জন্য RSI-এর খরচ: ইতিহাসের অংশ প্রতি Candle-এ ~২ ms, চলতি অংশ প্রতি আধা সেকেন্ডে ০.০১ ms-এর কম।

---

## 17. PiP Layout

- Volume Engine পাবে **একটি লাইন**, RSI লাইনের ঠিক ওপরে।
- Engine-গুলোর লাইনের মাঝে ফাঁক **0px**। Chart আর লাইনগুলোর মাঝের ফাঁক আগের মতো।
- নতুন লাইনের জন্য ছবি আরও এক লাইন লম্বা হবে, RSI-এর মতোই, যাতে Chart box (16:9-এ 508 px) আর নিচের লাইনগুলো আগের মাপে থাকে।
  - সবচেয়ে লম্বা Aspect-এ (1:2.39) ছবি আর লম্বা হতে পারে না। সেখানে Chart কতটা ছোট হবে, প্রকৃত Pixel হিসাবে দেখাবে।
- লেখার মাপ Trend ও RSI লাইনের মতো: নাম ০.৩২, সংখ্যা ও অবস্থা ০.৪, সবচেয়ে ছোট ০.৩ লাইন। জায়গা কম হলে পুরো লাইন একসাথে ছোট হবে।
- **M5-এর Volume রিডিং কোথায় যাবে:** Chart-এর নিচের ফালি এখন ভরা (বাঁয়ে RSI রিডিং, ডানে `VOL`)। তাই M5-এর রিডিং Volume লাইনের ভেতরেই আঁটাতে হবে। অন্য কোনো উপায়ে (যেমন Chart-এর অন্য কোণে) রাখতে চাইলে প্রস্তাব দেবে। কোনো ক্যান্ডেল ঢাকা পড়বে না।
- যা এক লাইনে আঁটে না, তা হিসাব হবে কিন্তু আঁকা হবে না, আর README-তে লেখা থাকবে।
- সব Aspect Ratio-তে Layout কাজ করবে। কোনো Existing লাইনে Text Clipping, Overlapping বা Visibility সমস্যা হবে না।

---

## 18. Dashboard UI (Volume লাইন)

**এক নজরে যা বোঝা যাবে:**
- M5-এ কে আগ্রাসী (Buyers না Sellers), আর কতটা।
- অংশগ্রহণ স্বাভাবিকের তুলনায় কেমন।
- চাপ বাড়ছে না কমছে।
- Climax, Absorption বা Exhaustion-এর অবস্থা ও ধাপ।
- Divergence আছে কি না।
- Pullback-এর মান।
- M1 ও M15-এর সংক্ষিপ্ত অবস্থা।

M5 সবচেয়ে চোখে পড়বে। Conflicting Evidence লুকানো হবে না। অতিরিক্ত লেখা আর Redundant Value এড়াবে।

**Color ও Visual Language:**
- দিকনির্দেশক তথ্য (চাপ, Delta): RSI লাইনের মতো সবুজ (Buyers) / লাল (Sellers) (`COLORS.bull` / `COLORS.bear`)।
- অ্যাম্বার = Exhaustion, Climax বা দুর্বল হওয়া। ধূসর = নিরপেক্ষ বা অজানা।
- **দিকহীন তথ্যে (Participation বা RVOL) সবুজ বা লাল নয়।** আবার Volatility-র ঠান্ডা থেকে উষ্ণ রঙের সাথেও মিলবে না, যাতে `VOL` লাইনের সাথে গুলিয়ে না যায়। আলাদা একটি পরিষ্কার পদ্ধতি প্রস্তাব করবে।
- শুধু রঙে নয়; আকার বা চিহ্নেও বোঝাবে, যাতে রঙ-অন্ধ চোখেও পড়া যায়। চিহ্ন ফন্টের অক্ষর নয়, Canvas-এ আঁকা হবে।
- Developing আর Confirmed আলাদা দেখাবে। RSI-এর রীতি: Developing হলে ড্যাশ বর্ডার, Confirmed হলে টানা বর্ডার।
- লেবেল `VOL` নয়। আলাদা একটি ছোট নাম প্রস্তাব করবে।
- জানা না থাকলে `––` বা `NO DATA`, RSI-এর মতো।
- খরচের পরে প্রমাণিত Edge ছাড়া কোনো %, Buy বা Sell নয়।

**ঐচ্ছিক প্রস্তাব:** Confirmed Volume Climax বা Bounce-এর জন্য আলাদা Sound Alert প্রস্তাব করতে পারো (Range Breakout-এর সুর থেকে আলাদা)। এটি Scope-এর বাইরে, তাই অনুমোদন ছাড়া নয়।

---

## 19. Development Constraints ও File Scope

**কঠোর নিষেধ (App Runtime):**
- কোনো নতুন Build Step, External Library বা API Key নয়।
- কোনো নতুন Network Request, Connection বা Market-Data Subscription নয়। যেমন Futures-এর Open Interest, Funding, Liquidation, বা Order Book Stream: কিছুই নয়।
- কোনো নতুন Market-Data Provider নয়।
- Desktop Document PiP-এ কোনো পরিবর্তন নয়।

সব হিসাব হবে Existing Data Flow-এ আগে থেকে আসা ডেটা থেকে: REST kline-এর `v, n, bv`, আর aggTrade-এর 1-second bar।

**File Scope:**
- Phase 1-এ ন্যূনতম File তালিকা প্রস্তাব করবে, প্রতিটির কারণসহ। RSI-এর অভিজ্ঞতা অনুযায়ী সম্ভাব্য তালিকা:
  - নতুন `src/analyzers/volume.js`।
  - নতুন `src/data/volumeFeed.js`: অন্য Feed থেকে শুধু পড়বে, `rsiFeed.js`-এর মতো।
  - `src/main.js`-এ কয়েক লাইন।
  - `src/ui/pipDraw.js`: Volume লাইন।
  - `src/ui/videoPip.js`: ছবি আরও এক লাইন লম্বা করা।
  - নতুন `tests/volume.test.js`।
  - README-তে নতুন অংশ।
  - `docs/`-এ Screenshot।
- তালিকার প্রতিটি File-এর পরিবর্তনে আমার অনুমোদন লাগবে।
- Existing Engine ও Data Layer-এর File-এ Logic পরিবর্তন কোনো অবস্থাতেই নয়, শুধু read-only ব্যবহার। এই File-গুলো: `rsi.js`, `rsiFeed.js`, `trend.js`, `structure.js`, `range.js`, `volatility.js`, `trendFeed.js`, `structureFeed.js`, `timeframeEngine.js`, `barBuilder.js`, `secondStore.js`।
  - Volume-এর জন্য এগুলোতে কোনো ছোট পরিবর্তন অপরিহার্য হলে (যেমন একটি read-only accessor), তা আলাদা করে কারণসহ অনুমোদন নেবে।

**Research ও Validation-এর ডেটা:**
- উপরের Network নিষেধ App Runtime-এর জন্য।
- Backtest-এর জন্য Development Environment-এ Binance-এর public Historical klines নামানো যাবে (API key ছাড়া; 1m kline-এও `v, n, bv` থাকে)।
- এর Script ও Data App-এর অংশ হবে না, আর অনুমোদন ছাড়া Repository-তে commit হবে না।

---

## 20. Validation ও Backtesting

RSI Engine-এর পরীক্ষার পদ্ধতি অনুসরণ করবে, যাতে দুটি Engine-এর ফল সরাসরি তুলনা করা যায় (README → "আসল ডেটায় পরীক্ষা"):

**ডেটা:**
- Binance BTCUSDT Spot-এর 1 মিনিটের Candle, দুই ভাগে:
  - **Hold-out:** ২০২৫-০৬-০১ → ২০২৫-১১-৩০ (১৮৩ দিন)।
  - **Development:** ২০২৫-১২-০১ → ২০২৬-১২-১৬ (৩৮১ দিন)।
- Hold-out-এ কোনো মান খুঁজে বসানো (optimize) যাবে না।
- প্রতিটি মাস আলাদা করে দেখবে (Walk-forward)।

**মাপ (মূল সংজ্ঞা):**
- Signal-এর Candle-এর Close-এ ঢুকবে। ৩০ মিনিটের (৬টি M5) মধ্যে আগে কোনটি ছোঁয়, তা দেখবে: +১ ATR, নাকি −১ ATR।
- 1 মিনিটের Candle-এর পথ ধরে মাপবে। একই মিনিটে দুটোই ছুঁলে ক্ষতি ধরবে। সময় শেষ হলে তখনকার দামে বের হবে।
- খরচ ০ · ১০ · ২০ bps ধরে হিসাব করবে।
- 95% Confidence Interval, প্রতি ট্রেডে gross ও net bps, আর দিনে কয়টি Signal: সবই জানাবে।
- এর চেয়ে ভালো সংজ্ঞা প্রস্তাব করতে পারো, তবে তুলনার জন্য মূল সংজ্ঞার ফলও দেবে।

**তুলনা:**
- Baseline: Random Entry, আর RSI 14 30/70।
- RSI Engine-এর Setup (`EXHAUSTION BOUNCE`, `PULLBACK BOUNCE`) একা, বনাম Volume-এর শর্ত যোগ করে। এতে Volume-এর বাড়তি মূল্য (Incremental Value) বোঝা যাবে।
- শুধু Volume-ভিত্তিক নিয়ম।
- Volatility-র প্রভাব আলাদা করে দেখবে, যেমন ATR-এর মাত্রা নিয়ন্ত্রণ করে। এতে বোঝা যাবে Volume নতুন কিছু বলছে কি না।
- Time-of-Day বা Session অনুযায়ী ফল আলাদা কি না দেখবে।

**রিপোর্টিং নিয়ম:**
- কোনো নিয়ম খরচ পার না করলে তা স্পষ্টভাবে বলবে। তখন Engine RSI-এর মতো বর্ণনামূলক থাকবে, আর README-তে তা লেখা হবে।
- Overfitting-এর ঝুঁকি জানাবে।
- Historical Result আর Live Performance আলাদা জিনিস। Unit Test পাস করলেই Signal Reliability প্রমাণ হয় না।

---

## 21. Development Workflow ও Approval Gate

### PHASE 1: Project Inspection ও Design Research (কোনো Code Modification নয়)

প্রথমে Repository পর্যালোচনা করে বুঝবে:
1. Project Architecture, আর RSI Engine কীভাবে যুক্ত হয়েছে।
2. Phone Canvas-PiP, `pipDraw.js`, আর ছবি লম্বা করার কোড।
3. Market-Data Flow, আর প্রতিটি পথে Volume field (`v, bv, n`) টিকে থাকে কি না।
4. প্রতিটি Timeframe-এর ইতিহাস, আর চলতি Candle-এর Volume কোথা থেকে আসবে।
5. State Management, sig-based Change Detection, 500ms Refresh।
6. তিনটি Existing Engine-এর Drawing ও Dependency।
7. সব Aspect Ratio-তে PiP-এর মাপ।
8. Data Sufficiency, Performance Constraint ও Integration Risk।

এরপর **৩–৫টি পৃথক UI Mockup** তৈরি করবে, এক লাইনের সীমার ভেতরে।
- Mockup বানানোর Script বা ছবি Repository-র বাইরে (Scratch Folder-এ) থাকবে। Repository-র কোনো File বদলানো বা commit করা যাবে না।
- Mockup হবে আসল Resolution-এ: কমপক্ষে 16:9 আর একটি লম্বা Aspect।
- Existing অংশ (Chart, তিনটি Engine) আঁকবে আসল `drawPip` দিয়ে, বা আসল Screenshot থেকে। কল্পিত Design-কে Original বলে দেখানো যাবে না।

প্রতিটি Mockup-এ দেখাবে:
1. Volume লাইনের অবস্থান, আর Chart-এর প্রকৃত Pixel মাপ।
2. M1, M5 ও M15-এর বিন্যাস।
3. M5-এর রিডিং কোথায় ও কীভাবে।
4. Participation, চাপের দিক ও শক্তি।
5. চাপ বাড়া বা কমা।
6. Climax, Absorption ও Exhaustion।
7. Delta/CVD Divergence।
8. Pullback-এর মান।
9. Developing বনাম Confirmed।
10. Multi-Timeframe Confluence।
11. নিচের তিনটি Existing Engine, অপরিবর্তিত।
12. কয়েকটি ভিন্ন অবস্থা (যেমন Strong Buying, Selling Climax, Healthy Pullback, Unknown)।

**Mockup Comparison:** প্রতিটি Design-এর সুবিধা ও সীমাবদ্ধতা ব্যাখ্যা করবে, এই মাপকাঠিতে:
- Information Density
- Readability (লেখার মাপ)
- Visual Hierarchy
- M5 Decision Speed
- RSI লাইনের সাথে একসাথে পড়ার সুবিধা
- Divergence ও Exhaustion Visibility
- Layout Efficiency
- Canvas Feasibility

**Professional Recommendation:** একটি সেরা Design ও Best Combination বেছে নেবে, কারণসহ।

**Phase 1-এ যে সংঘাত ও সিদ্ধান্তগুলোর সমাধান প্রস্তাব করবে** (আমি Phase 2-এ সিদ্ধান্ত নেব):
1. দ্বিতীয় Engine লাইনের জন্য ছবি লম্বা করা: RSI-নির্দিষ্ট কোড (`pictureFrame`, `rsiExtra`, `baseAspect`) সাধারণ করবে, নাকি আলাদা যোগ করবে। দুই ক্ষেত্রেই RSI-এর আঁকা হুবহু থাকবে। সবচেয়ে লম্বা Aspect-এ Chart কতটা ছোট হবে।
2. M5-এর Volume রিডিংয়ের জায়গা (Chart-এর নিচের ফালি ভরা)।
3. চলতি Candle-এর Volume 1-second bar থেকে বানানো। যে পথে Volume field বাদ পড়ে, তার সমাধান।
4. সীমিত ইতিহাসে Time-of-Day Baseline (M1 ১৬.৭ ঘণ্টা, M5 ৩.৫ দিন), নতুন Request ছাড়া।
5. Volume ও Volatility-র মিল (০.৭১), আর RSI-এর সাথে মিল: কীভাবে নতুন তথ্য আলাদা করবে।
6. `VOL` নামের সংঘাত, আর দিকহীন তথ্যের রঙ।
7. Spot-only ডেটার সীমাবদ্ধতা কীভাবে জানাবে।
8. RSI Engine-এর ফলাফল read-only পড়বে কি না (Section 10)।
9. ধূসর এলাকার কোনো Metric চাইলে তার প্রস্তাব (Section 4)।

### PHASE 2: Design Review ও User Approval

সব Mockup আমাকে দেবে। আমি:
- পছন্দের Design বেছে নেব।
- পরিবর্তন চাইতে পারব।
- একাধিক Mockup-এর Component মিশিয়ে নতুন Design ঠিক করতে পারব।
- Final Layout অনুমোদন করব।

আমার স্পষ্ট অনুমোদন ছাড়া পরের Phase শুরু হবে না। নীরবতা, সাধারণ সম্মতি বা Mockup নিয়ে আলোচনাকে Approval ধরা যাবে না।

### PHASE 3: Implementation Authorization

Design Approval পাওয়ার পরও Implementation শুরুর আগে আলাদা করে বাস্তবায়নের অনুমতি নেবে। শুধু অনুমোদিত Design ও Scope অনুযায়ী কাজ করবে। নতুন কোনো Scope, Dependency বা File Modification লাগলে আগে অনুমতি চাইবে।

### PHASE 4: Implementation

অনুমোদনের পর:
1. Volume Intelligence Engine যোগ করবে (অনুমোদিত File-গুলোতে)।
2. Approved PiP Layout বাস্তবায়ন করবে: RSI লাইনের ওপরে একটি লাইন, ফাঁক 0px, ছবি এক লাইন লম্বা।
3. Participation, Pressure, Effort vs Result, Climax, Divergence ও Pullback Quality-র হিসাব যোগ করবে।
4. M5 Volume Exhaustion ও Bounce Intelligence যোগ করবে।
5. Multi-Timeframe Confluence যোগ করবে।
6. Developing ও Confirmed আলাদা রাখবে।
7. Approved Dashboard UI বাস্তবায়ন করবে।
8. sig-based No-Redraw Architecture সংরক্ষণ করবে।
9. README-তে প্রজেক্টের রীতিতে বাংলায় নতুন অংশ লিখবে: কী মাপা হয়, কীভাবে, পরীক্ষার ফল, আর কী আঁকা হয় না।

প্রকৃত Data Structure ও Runtime Behaviour অনুযায়ী Implementation মানিয়ে নিতে পারবে, কিন্তু অনুমোদিত Requirement বদলাতে পারবে না।

### PHASE 5: Testing ও Validation

Implementation শেষ হলেই কাজ সম্পন্ন বলা যাবে না। Test লিখবে প্রজেক্টের রীতিতে (`node --test`, `tests/` ফোল্ডারে)।

**A. Calculation Tests**
- প্রতিটি Timeframe-এর Volume, Delta, CVD, Taker Ratio ও Trade Count হাতে হিসাব করা মানের সাথে মেলে।
- চলতি M1/M5-এর Volume (1-second bar থেকে) আর M15-এর Volume (M5 থেকে) Official Kline-এর যোগফলের সাথে মেলে।
- Percentile, RVOL ও Effort vs Result।
- `v = 0`, `n = 0`, `bv > v`-এর মতো Invalid Data, আর অপর্যাপ্ত ইতিহাস।

**B. Divergence Tests**
- Regular ও Hidden, Bullish ও Bearish।
- Confirmed ও Developing Pivot।
- Invalidation।
- Noise Filtering।
- Repeated Signal Suppression।

**C. Volume Intelligence Tests**
- Strong Pressure।
- Pressure Fading।
- Climax (Early / Confirmed)।
- Absorption।
- Healthy Pullback ও Heavy Pullback।
- Resumption।
- Low Participation।
- Pressure Flip।

**D. Multi-Timeframe Tests**
- M1/M5 ও M5/M15 Agreement।
- Full Alignment।
- Conflict।
- Entry Timing Context।

**E. Regression Tests**
- পুরো Existing Test Suite (`npm test`, এখন ১৯২টি) পাস করবে।
- Trend-Strength, E/I ও RSI Engine অপরিবর্তিত। RSI-এর আঁকা হুবহু একই থাকবে, Test দিয়ে প্রমাণসহ।
- Chart-এর মাপ অনুমোদিত সিদ্ধান্ত অনুযায়ী।
- কোনো নতুন Network Request নেই।
- 500ms Refresh, sig-based No-Redraw, Canvas-PiP ও Desktop Document PiP অক্ষত।
- LICENSE ও Ownership Notice অক্ষত।
- কোনো Existing Test মুছে, skip করে বা দুর্বল করে পাস করানো যাবে না। অনুমোদিত Layout পরিবর্তনের কারণে কোনো Assertion বদলালে তা কারণসহ আলাদা করে জানাবে।

**F. Performance Tests**
- CPU ও Memory।
- Calculation ও Rendering Cost।
- Unnecessary Recalculation।
- No-Redraw Behaviour।
- Long-Running Stability।

**G. Signal Validation:** Section 20 অনুযায়ী।

### PHASE 6: Final Review ও Pull Request

সব প্রয়োজনীয় Test সফল হওয়ার পর:
- Final Code Review করবে।
- Changed File যাচাই করবে, এবং নিশ্চিত করবে যে সবগুলো অনুমোদিত Scope-এর ভেতরে।
- কোনো Regression হয়নি, নিশ্চিত করবে।
- Performance যাচাই করবে।
- Final Pull Request (PR) তৈরি করবে।

PR-এ স্পষ্ট করে লিখবে:
1. নতুন Feature।
2. Layout পরিবর্তন, Pixel মাপসহ।
3. Volume Metric-গুলো কীভাবে হিসাব হয়।
4. Divergence Detection কীভাবে কাজ করে।
5. Exhaustion, Climax ও Bounce কীভাবে নির্ণয় হয়।
6. Multi-Timeframe Confluence কীভাবে কাজ করে।
7. RSI Engine-এর সাথে সম্পর্ক (যদি অনুমোদিত হয়)।
8. Test-এর ফল: কোনটি সফল, কোনটি ব্যর্থ।
9. Backtest-এর ফল, RSI-এর সাথে তুলনা, আর তার সীমাবদ্ধতা।
10. Performance Impact।
11. Known Limitations, Spot-only ডেটা সহ।

বাস্তবে PR তৈরি করা সম্ভব না হলে PR তৈরি হয়েছে বলে দাবি করবে না।

---

## 22. License, Copyright ও Ownership

- LICENSE ফাইল অপরিবর্তিত থাকবে।
- সব Copyright ও Ownership Notice অক্ষত থাকবে: README-র শুরুর Notice আর `package.json`-এর author সহ।
- কোনো Ownership তথ্য পরিবর্তন, অপসারণ, স্থানান্তর বা পুনর্লিখন করা যাবে না।

---

## 23. Failure Handling ও Completion Criteria

গুরুত্বপূর্ণ কোনো Requirement পূরণ না হলে কাজ সম্পূর্ণ ঘোষণা করা যাবে না। বিশেষ করে যদি:
- কোনো Existing Engine বদলে যায়, বা RSI-এর আঁকা বদলে যায়।
- Chart-এর মাপ অনুমোদিত সিদ্ধান্তের বাইরে বদলায়।
- 500ms Refresh বা sig-based No-Redraw নষ্ট হয়।
- Volume-এর হিসাব ভুল হয়, বা Official Kline-এর সাথে না মেলে।
- Developing ও Confirmed মিশে যায়।
- নতুন কোনো Network Request ঢোকে।
- Section 4-এর নিষিদ্ধ কোনো ধারণা ঢুকে পড়ে।
- UI Layout ভেঙে যায়, বা লেখা পড়ার মতো না থাকে।
- Performance উল্লেখযোগ্যভাবে খারাপ হয়।
- কোনো Regression Test ব্যর্থ হয়।

এমন হলে Root Cause বিশ্লেষণ করবে, আর যে Requirement পূরণ হয়নি তা স্পষ্টভাবে জানাবে। কোনো Test চালানো না গেলে তাকে Passed দেখাবে না। অসম্পূর্ণ কাজকে Complete বা Production-Ready বলবে না।

---

## 24. Final Success Definition

Project সফল হবে তখনই, যখন:
1. Volume Intelligence Engine সফলভাবে যোগ হয়েছে, M1 · M5 · M15-এ।
2. Participation, Pressure (Delta/CVD) ও Effort vs Result নির্ভরযোগ্যভাবে হিসাব হয়, আর Official Kline-এর সাথে মেলে।
3. Climax, Absorption ও Exhaustion-এর Early ও Confirmed অবস্থা আলাদা।
4. চার ধরনের Delta/CVD Divergence নির্ভরযোগ্যভাবে শনাক্ত হয়।
5. Pullback-এর মান (সুস্থ বনাম ভারী) আর Resumption আলাদা করা যায়।
6. Exhaustion Bounce আর Pullback Bounce-এর Volume Evidence আলাদা।
7. Multi-Timeframe Confluence সঠিকভাবে কাজ করে।
8. Volume Engine Volatility-র বাইরে নতুন তথ্য দেখায়, আর `VOL`-এর সাথে গুলিয়ে যায় না।
9. RSI লাইনের ওপরে একটি পরিষ্কার, পড়ার মতো লাইন। Chart-এর মাপ অনুমোদিত সিদ্ধান্ত অনুযায়ী।
10. Trend-Strength, E/I ও RSI Engine অপরিবর্তিত।
11. Data Flow অক্ষত; কোনো নতুন Request নেই।
12. 500ms Refresh ও sig-based No-Redraw অক্ষত।
13. CPU, Memory ও Rendering Performance নিয়ন্ত্রিত।
14. Section 4-এর কোনো নিষিদ্ধ ধারণা ব্যবহার হয়নি।
15. সব Regression ও Validation Test সফল।
16. Backtest-এর ফল সৎভাবে, RSI-এর সাথে তুলনাসহ রিপোর্ট করা হয়েছে।
17. README-তে বাংলায় নতুন অংশ আছে।
18. অনুমোদিত Scope-এর বাইরে কোনো পরিবর্তন নেই।
19. Final Implementation-এর জন্য যথাযথ PR তৈরি হয়েছে।

---

## 25. এখনই যা করবে (Immediate Execution Instruction)

এই Master Instruction পাওয়ার পর সরাসরি Code Modification শুরু করবে না। প্রথমে Phase 1 সম্পন্ন করবে:
1. Repository ও Existing Implementation পর্যালোচনা করবে। RSI Engine কীভাবে যুক্ত হয়েছে, তা বিশেষভাবে দেখবে।
2. Section 5-এর তথ্য যাচাই করবে।
3. Volume ডেটার Availability, ইতিহাসের দৈর্ঘ্য ও Feasibility যাচাই করবে।
4. ৩–৫টি পৃথক UI Mockup তৈরি করবে।
5. প্রতিটি Mockup-এর Technical ও UI/UX Analysis দেবে।
6. একটি Professional Recommendation ও Best Design Combination প্রস্তাব করবে।
7. Technical Architecture Proposal দেবে: Metric, Normalization, Time-of-Day Model, State Model, Signal Lifecycle, ন্যূনতম File তালিকা।
8. Risk, Constraint আর Section 21-এর সংঘাতগুলোর সমাধান-প্রস্তাব দেবে।
9. Backtest-এর পরিকল্পনা দেবে (Section 20)।

**Phase 1-এর Deliverable শুধু:**
- Existing System Analysis
- ৩–৫টি UI Mockup
- Mockup Comparison
- Best Design Recommendation
- Technical Architecture Proposal
- Implementation Feasibility ও Risk Analysis
- Validation Plan

তারপর আমার Design Approval-এর জন্য অপেক্ষা করবে।

**আমার স্পষ্ট Design Approval এবং Implementation Authorization পাওয়ার আগে কোনো Source Code পরিবর্তন, File Modification, Refactoring, Implementation, commit বা Pull Request করবে না।**

Repository বা Source Code Access না থাকলে তা স্পষ্টভাবে জানাবে এবং প্রয়োজনীয় File বা Screenshot চাইবে। বিদ্যমান Implementation না দেখে সে সম্পর্কে কোনো কাল্পনিক দাবি করবে না।

**সর্বোচ্চ অগ্রাধিকার:** Existing BTC Candle Intelligence System-এর সম্পূর্ণ Integrity রক্ষা করে একটি নির্ভরযোগ্য, Computationally Efficient, সৎভাবে যাচাই করা এবং Visually Intelligent Multi-Timeframe **Volume Intelligence Engine** তৈরি করা, যা Bounce Trading-এ RSI Engine-এর পাশে দামের বাইরের আলাদা তথ্য যোগ করবে। প্রতিটি প্রযুক্তিগত সিদ্ধান্তে সেরা সমাধান বেছে নেবে, কিন্তু User Approval ও Project Constraints কখনো অতিক্রম করবে না।
