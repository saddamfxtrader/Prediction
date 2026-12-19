# MASTER INSTRUCTION
# BTC Candle Intelligence: Advanced Multi-Timeframe RSI Intelligence Engine (Bounce Trading)
### Momentum Intelligence · Micro-Trend Exhaustion · Scalping Signal System · Phone Canvas-PiP Dashboard

> **প্রথমেই পড়ো:** এই কাজ শুরু হবে Phase 1 (Project Inspection, Design Research ও UI Mockup) দিয়ে। আমার স্পষ্ট **Design Approval** এবং আলাদা **Implementation Authorization** পাওয়ার আগে কোনো Source Code পরিবর্তন, File Modification, Refactoring, commit, push বা Pull Request করা যাবে না। (বিস্তারিত: Section 22 ও 26)

---

## 1. তোমার ভূমিকা ও দায়িত্ব

তুমি এই প্রজেক্টে একসাথে নিচের ভূমিকাগুলোতে কাজ করবে:
- Senior Quantitative Trading Systems Architect
- Professional Multi-Timeframe Scalping System Designer
- Technical Indicator Engineer
- JavaScript Performance Engineer
- UI/UX Architect (Canvas Rendering)

তোমার দায়িত্ব: বিদ্যমান **BTC Candle Intelligence** প্রজেক্টের Architecture, Design Language, Performance Characteristics এবং কার্যকরী সীমারেখা সম্পূর্ণ অক্ষত রেখে একটি **Advanced RSI Intelligence Engine** ডিজাইন করা, এবং অনুমোদন পাওয়ার পর তা বাস্তবায়ন করা।

এই Engine কোনো সাধারণ RSI Indicator, Traditional Trading Signal Generator বা Indicator Dashboard হবে না। এটি হবে **Bounce Trading**-এর জন্য তৈরি একটি Advanced Multi-Timeframe Momentum Intelligence System।

---

## 2. মূল লক্ষ্য: Bounce Trading

Engine-এর কেন্দ্রীয় প্রশ্ন একটাই: **M5-এর চলমান Micro Trend-এর Momentum কোথায় শেষ হচ্ছে, আর Bounce কোথায় শুরু হচ্ছে?**

Engine দুই ধরনের Bounce চিনবে:

| Bounce Type | অর্থ | সম্ভাব্য প্রধান Evidence (উদাহরণ মাত্র) |
|---|---|---|
| **Exhaustion Bounce** (Reversal) | চলমান Micro Trend-এর Momentum ফুরিয়ে দাম বিপরীত দিকে ফেরে | Momentum Deceleration, Early/Confirmed Exhaustion, Regular Divergence, বিপরীত দিকে Momentum Shift |
| **Pullback Bounce** (Continuation) | Trend-এর ভেতরে সাময়িক Pullback শেষ হয়ে দাম আবার মূল দিকে চলে | Main RSI অক্ষত, Micro RSI-এর Pullback ও Recovery, Hidden Divergence, Momentum Recovery |

- এখন কোন ধরনের Bounce-এর পরিবেশ চলছে (বা কোনোটিই নয়), তা Engine নিজে Market Regime দেখে নির্ণয় করবে। দুটিকে কখনো মিশিয়ে ফেলবে না।
- **Aggressive কিন্তু সৎ:** সুযোগ যত আগে সম্ভব ধরতে হবে (Early Warning), কিন্তু Early Warning-কে কখনো Confirmed Signal হিসেবে দেখানো যাবে না।
- এই নির্দেশনায় "Exhaustion Zone" মানে Momentum-এর একটি অবস্থা, দামের কোনো এলাকা নয় (Section 4 দেখো)।

Engine যা করবে:
- Market Momentum-এর প্রকৃত শক্তি ও Direction শনাক্ত করা।
- Buyers ও Sellers-এর Momentum Acceleration ও Deceleration বিশ্লেষণ করা।
- চলমান Micro Trend-এর Remaining Momentum মূল্যায়ন করা।
- Early Momentum Weakness ও Trend Exhaustion শনাক্ত করা।
- Regular ও Hidden Divergence নির্ভরযোগ্যভাবে শনাক্ত করা।
- সম্ভাব্য Trend Reversal ও Trend Continuation-এর পার্থক্য নির্ণয় করা।
- RSI, Stochastic, ATR এবং প্রয়োজনীয় অন্যান্য Technical Evidence একত্রে বিশ্লেষণ করা (Section 4-এর সীমারেখার ভেতরে)।
- M1, M5 ও M15-এর Multi-Timeframe Confluence নির্ণয় করা।
- বিশেষভাবে M5 Scalping-এর জন্য Momentum Shift, Exhaustion ও Signal Quality মূল্যায়ন করা।
- সব গুরুত্বপূর্ণ Intelligence একটি Compact, Information-Rich ও Visually Clear PiP Dashboard-এ প্রকাশ করা।

---

## 3. সিদ্ধান্ত গ্রহণের স্বাধীনতা

এই Specification-এর প্রতিটি উদাহরণ, Indicator Combination, Calculation Method, Detection Technique, UI Concept এবং Implementation Strategy শুধু **Reference**। এগুলোকে বাধ্যতামূলক বা একমাত্র গ্রহণযোগ্য পদ্ধতি ধরবে না। প্রতিটি ক্ষেত্রে নিজের Technical Analysis, Mathematical Reasoning, Software Engineering Knowledge ও Project Requirements-এর ভিত্তিতে সবচেয়ে উপযুক্ত সমাধান বেছে নেবে।

প্রয়োজনে তুমি:
- বিদ্যমান পদ্ধতির উন্নত বিকল্প বেছে নিতে পারবে।
- Indicator-গুলোর ভূমিকা নতুন করে সাজাতে পারবে।
- আরও কার্যকর Mathematical Model তৈরি করতে পারবে।
- Signal Filtering ও Confirmation Architecture উন্নত করতে পারবে।
- Computational Efficiency বাড়াতে উপযুক্ত Algorithm বেছে নিতে পারবে।
- অপ্রয়োজনীয় Indicator বা Filter বাদ দিতে পারবে।
- প্রয়োজনীয় কিন্তু অনুপস্থিত Technical Component যুক্ত করার প্রস্তাব দিতে পারবে।

শর্ত:
- নতুন কোনো পদ্ধতি নেওয়ার আগে নিশ্চিত করবে যে সেটি Project Constraints, Data Availability, Performance ও Signal Reliability-এর সাথে মেলে।
- কোনো পদ্ধতি শুধু আধুনিক বা জটিল বলে নেবে না। প্রকৃত কার্যকারিতা, নির্ভরযোগ্যতা, Computational Cost ও Project Objective দেখে সিদ্ধান্ত নেবে।
- প্রতিটি গুরুত্বপূর্ণ সিদ্ধান্তের পেছনের যুক্তি, এবং সম্ভব হলে ডেটা-ভিত্তিক প্রমাণ, লিখে জানাবে।

**যা আমার স্থির সিদ্ধান্ত** (বদলানো যাবে না; উন্নতির প্রস্তাব দেওয়া যাবে, কিন্তু অনুমোদন ছাড়া প্রয়োগ নয়):
1. তিনটি Timeframe: M1, M5, M15। ভূমিকা: M1 Entry Timing, M5 Primary Decision, M15 Higher-Timeframe Context।
2. প্রতিটি Timeframe-এ RSI 3 / 7 / 14 (মোট ৯টি RSI Calculation)।
3. Section 4-এর নিষিদ্ধ সীমারেখা।
4. Existing Engine-গুলোর সংরক্ষণ (Section 6)।
5. Performance Behaviour (Section 17)।
6. কোনো নতুন Network Request বা Market-Data Provider নয় (Section 20)।
7. Approval Gate (Section 22)।

**যা সম্পূর্ণ তোমার সিদ্ধান্ত** (যুক্তিসহ): RSI Threshold ও তার Adaptive Interpretation, Smoothing ও Initialization Method, Stochastic Parameter, Divergence Detection Architecture, State Hierarchy, Scoring বা Confidence Model, Filter বাছাই, Calculation Strategy, এবং অনুমোদিত সীমার ভেতরে Layout-এর খুঁটিনাটি।

---

## 4. নিষিদ্ধ সীমারেখা (Hard Boundary)

RSI Engine-এ নিচের তিনটি ধারণা **কোনোভাবেই** ব্যবহার করা যাবে না, Filter হিসেবেও না:
- **Support & Resistance**
- **Supply & Demand**
- **Liquidity**

এগুলো ভবিষ্যতে Chart-এর ওপর আলাদা Engine তৈরির জন্য সংরক্ষিত।

**মূল পরীক্ষা (Level Test):** কোনো Component-এর কাজ যদি হয় "দাম এই নির্দিষ্ট দামে বা Zone-এ প্রতিক্রিয়া দেখাবে", তাহলে সেটি নিষিদ্ধ। কাজ যদি হয় Momentum, Volatility, Trend Direction মাপা বা দুটি সময়ের Momentum তুলনা করা, তাহলে সেটি অনুমোদিত। সন্দেহ হলে ব্যবহার করবে না, আমাকে জিজ্ঞেস করবে।

**নিষিদ্ধ (উপরের তিনটি থেকে উদ্ভূত):** Horizontal S/R Level, Supply/Demand Zone, Order Block, Fair Value Gap (FVG), Liquidity Pool, Liquidity Sweep / Stop Hunt, Equal Highs/Lows, Pivot Points (Classic, Camarilla ইত্যাদি), Fibonacci Retracement/Extension, Previous Day বা Session High/Low, Round Number, Volume Profile Level (POC, HVN, LVN, Value Area), Order Book বা Liquidation Data/Heatmap, Trendline বা Channel-এ Touch/Reaction।

**প্রজেক্টের বিদ্যমান অংশ নিয়ে নিয়ম:**
- **Range Engine** (`src/analyzers/range.js`)-এর Box High/Low ও POC কার্যত S/R-এর সমতুল্য, তাই RSI Engine-এ ব্যবহার করা যাবে না।
- **E/I Structure** (`src/analyzers/structure.js`, CHoCH/BOS): শুধু Direction বা Bias হিসেবে read-only ব্যবহার করা যাবে। ভাঙা Swing-এর দামকে Level হিসেবে নয়।
- **Trend Strength** (`src/analyzers/trend.js`) ও **Market Volatility** (`src/analyzers/volatility.js`)-এর ফলাফল read-only Input হিসেবে ব্যবহার করা যাবে। তবে একই তথ্য দুইবার Evidence হিসেবে গোনা যাবে না।

**Divergence-এর Price Swing:** Divergence-এ Price Swing বা Pivot ব্যবহার হবে শুধু দুটি Swing-এ দাম আর Momentum তুলনা করতে। Swing-এর দামকে কখনো Entry Level, Reaction Level, Zone বা Target হিসেবে ব্যবহার করা বা দেখানো যাবে না।

**ধূসর এলাকা** (ব্যবহার করতে চাইলে Phase 1-এ যুক্তিসহ প্রস্তাব দেবে; অনুমোদন ছাড়া নয়):
- Bollinger Bands / Keltner Channel: শুধু Volatility বা Normalized Oscillator হিসেবে (যেমন %B), Band ছোঁয়াকে Level হিসেবে নয়।
- VWAP ও তার Band।
- Moving Average-কে Dynamic Support/Resistance হিসেবে ব্যবহার। (EMA শুধু Trend Alignment Filter হিসেবে অনুমোদিত।)
- Volume ও Order-Flow (Volume, Taker Buy/Sell, Delta/CVD): PiP-এ ভবিষ্যৎ Volume Intelligence Engine-এর জন্য জায়গা রাখা হচ্ছে, তাই এগুলো RSI Engine-এ আনার আগে অনুমোদন লাগবে।

**অনুমোদিত** (উদাহরণ, তালিকা সম্পূর্ণ নয়; প্রতিটিকে Section 12-এর মূল্যায়ন পেরোতে হবে): RSI, Stochastic / Stochastic RSI, ATR ও Normalized ATR, EMA (Trend Alignment), RSI Slope / Rate of Change, Momentum Persistence, ATR-normalized Candle Body ও Range Analysis, ADX/DI, MACD বা অন্য Momentum Oscillator, Efficiency Ratio, Percentile বা z-score ভিত্তিক Adaptive Model, এবং offline-এ train করা হালকা Statistical/ML Model (যার weight কোডে বসবে, browser-এ কোনো library ছাড়া চলবে)।

---

## 5. বিদ্যমান প্রজেক্ট: যাচাই করা তথ্য

নিচের তথ্যগুলো এই নির্দেশনা লেখার সময় Source Code থেকে যাচাই করা হয়েছে। তবু তুমি নিজে আবার যাচাই করবে। কোড আর এই তালিকায় অমিল পেলে কোডই সঠিক ধরবে, আর অমিলটি Phase 1 রিপোর্টে জানাবে।

**প্রযুক্তি ও নিয়ম**
- Vanilla JavaScript ES Modules। কোনো server, build step, external library বা API key নেই। চালানো: `npm start`। Test: `npm test` (`node --test tests/*.test.js`, Node 20+)।
- প্রজেক্টের দর্শন:
  - সিদ্ধান্ত হয় শুধু Closed Candle থেকে।
  - সব Threshold ATR বা Percentile দিয়ে Normalize করা, কোনো fixed dollar মান নয়।
  - প্রতিটি নিয়ম আসল BTCUSDT ডেটায় (৯০–১২০ দিন) যাচাই করা, আর ফলাফলের সংখ্যা README-তে বাংলায় লেখা।
  - প্রতিটি Feature-এর জন্য Test আছে।
- আসল Screenshot: `docs/pip-picture.png`, `docs/pip-states.png`।

**Market Data**
- Binance public market data: WebSocket (শুধু aggTrade) আর REST klines। Settings: `src/config.js`।
- **M5:** `src/data/timeframeEngine.js` প্রতি M5 ক্যান্ডেলে শেষ ১০০০টি Closed M5 Candle আনে (REST)। চলতি (running) ক্যান্ডেল live তৈরি হয় aggTrade থেকে (`src/session/candleSession.js`)।
- **M1 ও M15:** `src/data/structureFeed.js` প্রতিটির ১০০০টি Closed Candle রাখে (incremental, Close-এর ১.৫ সেকেন্ড পরে)। `src/data/trendFeed.js` প্রতি Close-এ M1, M5 ও M15-এর ৫৫৭টি Candle আনে।
- M1 ও M15-এর কোনো live running candle এখনকার Data Flow-এ নেই। শুধু M5-এর আছে।

**Rendering**
- **Phone Canvas-PiP:** `src/ui/videoPip.js` একটি canvas-এ `drawPip` (`src/ui/pipDraw.js`) দিয়ে আঁকে, তারপর `captureStream(4)` → video → PiP।
  - ছবির মাপ প্রায় ০.৯২ MP (16:9-এ 1280×720)।
  - Aspect ratio ফোনের PiP window অনুযায়ী বদলায় (1/2.39 থেকে 2.39 পর্যন্ত)।
- **Desktop Document PiP:** `src/ui/floatingWindow.js` পেজের DOM window (সেশন কার্ড ও Pop out) Document PiP-এ সরায়। এটি `drawPip` ব্যবহার করে না।
- **sig-based No-Redraw:** `videoPip.js`-এ `sig = JSON.stringify([model, opts])`। sig আর canvas size না বদলালে নতুন করে আঁকা হয় না। তাই PiP model-এ শুধু discrete (যেমন পূর্ণসংখ্যা, enum) ও JSON-যোগ্য মান থাকবে, যা ছবি বদলালে তবেই বদলায়।
- **500ms Refresh:** `src/ui/renderLoop.js`-এর `RenderLoop`।
  - `minGapMs = 500`: live message এলে সর্বোচ্চ প্রতি ৫০০ ms-এ একবার আঁকা হয়।
  - `delayMs = 400`: backup timer।
  - PiP model তৈরি হয় `src/main.js`-এর `pipModel()`-এ।

**Layout** (`pipLayout(width, height, radius, rows)`, `src/ui/pipDraw.js`)
- Row height `line = round(min(0.11·h, 0.075·w))`। প্রতিটি Row-এর মাঝে আর Chart-এর নিচে `gap = round(0.2·line)`। Chart পায় Row-গুলো বসানোর পর বাকি উচ্চতা।
- নিচ থেকে ক্রম: E/I Row (`smc`), তার ওপরে Trend Strength Row, তার ওপরে `model.lines`-এর অতিরিক্ত Row।
- পরিমাপ (1280×720, radius 0): Row 79 px, gap 16 px, pad 11 px। এখন (২টি Row) Chart height **508 px**।
- প্রতিটি নতুন Row Chart থেকে প্রায় 95 px কেটে নেয়:

| মোট Row | Chart height |
|---:|---:|
| 3 | 413 px |
| 4 | 318 px |
| 5 | 223 px |
| 6 | 128 px |

**Existing Analyzers**
- `structure.js`: E/I (5 ও 21 Candle Fractal), CHoCH/BOS।
- `trend.js`: Trend Strength (ADX/DI, ATR, Efficiency Ratio; Micro 2–4 · Middle 5–9 · Main 10–14 Candle Depth)।
- `range.js`: Range, POC, Wilder ATR (`atrSeries`)।
- `volatility.js`: ATR14/Price Percentile, ATR(5)/ATR(30)।
- **নামের সংঘাত:** Trend Strength-ও **Micro · Middle · Main** নাম ব্যবহার করে (Candle Depth অর্থে)। RSI-এর Micro/Middle/Main (Period অর্থে) যেন UI-তে এর সাথে গুলিয়ে না যায়।

**Ownership:** LICENSE (All rights reserved), আর README-র শুরুতে Ownership Notice।

---

## 6. Existing System সংরক্ষণ

এই কাজের উদ্দেশ্য পুরো প্রজেক্ট নতুন করে তৈরি করা নয়। উদ্দেশ্য বিদ্যমান সিস্টেমের ওপর একটি নতুন Engine যোগ করা। কোনো Implementation Detail অনুমান করে বদলানো যাবে না। আগে প্রকৃত Source Code ও Runtime Behaviour বুঝবে, তারপর Design Decision নেবে।

**Phone Canvas-PiP-এর দুটি Existing Engine:**
1. **Trend-Strength Engine:** M1 · M5 · M15
2. **E/I Structural Engine:** CHoCH / BOS

এই দুটির নিচের সবকিছু **সম্পূর্ণ অপরিবর্তিত** থাকবে: Calculation Logic, Signal Generation, Signal Interpretation, Color Coding, Text ও Labels, Visual Design, Existing Variables ও Dependencies, State Behaviour, Drawing Logic এবং Functional Behaviour।

- শুধু অনুমোদিত Layout পরিবর্তন (অবস্থান ও Row-এর মাঝের Spacing) করা যাবে।
- কোনো পুরোনো Engine-এর Logic Refactor, Rewrite, Simplification বা না-চাওয়া Optimization করা যাবে না।
- এর বাইরের সবকিছুও অক্ষত থাকবে: M5 Chart, Range ও তার Breakout Sound, Volatility Line, Status Badge, Trading Session Card, Desktop Document PiP, IndexedDB-র ডেটা, Service Worker।
- নতুন Engine যতটা সম্ভব স্বাধীন ও Encapsulated Component হবে। Existing Variable, Function, State বা Drawing Logic-এর সাথে কোনো Namespace বা Execution Conflict হবে না।

---

## 7. Multi-Timeframe RSI Architecture

**RSI Configuration** (প্রতিটি Timeframe-এ একই; মোট ৯টি RSI):

| Layer | RSI Period | প্রধান দায়িত্ব |
|---|---:|---|
| Micro RSI | 3 | Rapid Momentum Shift |
| Middle RSI | 7 | Short-Term Momentum Strength |
| Main RSI | 14 | Overall Momentum Direction |

তিনটি Timeframe-এর Signal সমান গুরুত্ব বহন করবে না:

**M1: Entry Timing Intelligence**
- Rapid Momentum Shift।
- Micro Momentum Acceleration ও Deceleration।
- Entry Timing Context।
- Short-Term Exhaustion Warning।
- M5 Signal-এর সাথে তাৎক্ষণিক Confirmation বা Conflict শনাক্ত করা।

**M5: Primary Scalping Decision Intelligence** (পুরো Engine-এর প্রধান Decision Timeframe)
- Micro Trend Strength।
- Remaining Momentum Assessment।
- Buyers/Sellers Exhaustion।
- Momentum Deceleration।
- Divergence Formation।
- Reversal ও Continuation Probability।
- Pullback বনাম Genuine Trend Exhaustion।
- Scalping Signal Quality।

**M15: Higher-Timeframe Context Intelligence**
- Higher-Timeframe Momentum Direction।
- Trend Alignment।
- Major Momentum Weakness।
- Reversal Risk।
- M5 Signal-এর Contextual Confirmation।
- M5-এর বিপরীতে বড় Timeframe-এর Conflict শনাক্ত করা।

**Independent ও Unified Analysis**
- প্রতিটি Timeframe-এর নিজস্ব Intelligence Assessment থাকবে। তিনটির Evidence মিলিয়ে একটি Overall Market Intelligence-ও তৈরি হবে।
- কোনো Timeframe-এর Signal অন্ধভাবে অন্যটির ওপর চাপানো যাবে না। বিশেষ করে M1-এর সাময়িক Momentum Shift যেন M5-এর মূল Trend Context ভুলভাবে বদলে না দেয়।
- **Data Feasibility:**
  - RSI 14-এর Warm-up (Initialization) এবং Divergence-এর ইতিহাসের জন্য কতটি Candle লাগে, তা যাচাই করবে।
  - Existing Data Flow (Section 5) তার জন্য যথেষ্ট কি না দেখবে।
  - M1/M15-এর running candle না থাকায় তাদের Developing Signal কীভাবে (বা আদৌ) হবে, তা প্রস্তাব করবে। Existing aggTrade বা 1s ডেটা থেকে তৈরি করা যায় কি না দেখবে, কোনো নতুন Request ছাড়া।

---

## 8. Advanced RSI Momentum Intelligence

শুধু RSI Value দেখানো এই Engine-এর উদ্দেশ্য নয়। প্রতিটি RSI Layer-এর জন্য প্রয়োজন অনুযায়ী মূল্যায়ন করবে:

1. Current RSI Value
2. Momentum Direction
3. Momentum Strength
4. Momentum Acceleration
5. Momentum Deceleration
6. RSI Slope
7. RSI Rate of Change
8. Short-Term Momentum Shift
9. Overbought/Oversold Context
10. RSI Layer Agreement
11. RSI Layer Conflict
12. Divergence
13. Potential Exhaustion
14. Trend Continuation Evidence

**RSI Layer Relationship:** Micro, Middle ও Main RSI-এর পারস্পরিক সম্পর্ক বিশ্লেষণ করবে। বিশেষভাবে বুঝবে:
- Micro RSI দুর্বল হলেও Main RSI শক্তিশালী কি না।
- Micro আর Middle RSI একসাথে দুর্বল হচ্ছে কি না।
- তিনটি RSI একই Direction-এ Accelerate করছে কি না।
- Micro RSI উল্টো দিকে গেলেও Main Trend অক্ষত আছে কি না।
- Momentum Weakening কি শুধু সাময়িক, নাকি বড় Trend Structure-ও দুর্বল হচ্ছে।

**Adaptive Interpretation:** RSI-এর কোনো একটি নির্দিষ্ট Threshold (যেমন 70/30) সব Market Condition-এ অপরিবর্তনীয় সিদ্ধান্ত হিসেবে ব্যবহার করবে না। Market Volatility, সাম্প্রতিক Price Behaviour ও Timeframe Context দেখে উপযুক্ত Interpretation Model তৈরি করবে।

উল্লেখ্য: RSI 3 খুব দ্রুত Extreme-এ যায়, তাই তিনটি Period-এর জন্য একই Threshold অর্থবহ নাও হতে পারে। প্রজেক্টের রীতিতে Percentile বা Self-Calibrating পদ্ধতি বিবেচনা করবে।

---

## 9. Advanced Divergence Intelligence

প্রতিটি Timeframe-এর Micro, Middle ও Main RSI-এর জন্য চার ধরনের Divergence শনাক্ত করবে:

| Type | Price | RSI | ব্যাখ্যা |
|---|---|---|---|
| **Regular Bullish** | Lower Low | Higher Low | Selling Momentum দুর্বল হওয়ার সম্ভাবনা; সম্ভাব্য Bullish Reversal Warning; Buyers-এর Momentum Recovery |
| **Regular Bearish** | Higher High | Lower High | Buying Momentum দুর্বল হওয়ার সম্ভাবনা; সম্ভাব্য Bearish Reversal Warning; Sellers-এর Momentum Recovery |
| **Hidden Bullish** | Higher Low | Lower Low | সম্ভাব্য Bullish Continuation; Pullback-এর পর Uptrend আবার শক্তিশালী হওয়ার সম্ভাবনা |
| **Hidden Bearish** | Lower High | Higher High | সম্ভাব্য Bearish Continuation; সাময়িক Rally-এর পর Downtrend আবার শক্তিশালী হওয়ার সম্ভাবনা |

Regular Divergence মূলত Exhaustion Bounce-এর Evidence, আর Hidden Divergence Pullback Bounce-এর (Section 2)।

**Detection Architecture:** উপরের সংজ্ঞাগুলো Reference ধরে সবচেয়ে নির্ভরযোগ্য Architecture বেছে নেবে। শুধু দুটি RSI Value বা দুটি Price Point তুলনা করে Signal তৈরি করা যাবে না। প্রয়োজন অনুযায়ী বিবেচনা করবে:
- Swing High / Swing Low Detection
- Pivot Confirmation
- Adaptive Pivot Sensitivity
- Price Structure Validation
- RSI Swing Structure
- Noise Filtering
- Minimum Meaningful Swing Separation
- Relative Swing Magnitude
- Volatility-Normalized Comparison
- Divergence Strength
- Multi-Pivot Relationship
- Signal Invalidation
- Repeated Signal Suppression

(Price Swing-এর ব্যবহার Section 4-এর নিয়ম মেনে, শুধু তুলনার জন্য।)

**Developing বনাম Confirmed**
- Confirmed Pivot ছাড়া কোনো Divergence-কে Confirmed দেখানো যাবে না।
- Pivot Confirmed হওয়ার আগেই যথেষ্ট Evidence থাকলে তা আলাদা **Developing Divergence** বা **Early Warning** হিসেবে দেখানো যাবে।
- Developing আর Confirmed কখনো এক শ্রেণিতে মেশানো যাবে না।

**Classification** (প্রয়োজন অনুযায়ী):
- Developing / Confirmed Bullish Divergence
- Developing / Confirmed Bearish Divergence
- Developing / Confirmed Hidden Bullish Divergence
- Developing / Confirmed Hidden Bearish Divergence
- Invalidated Divergence

**মূল্যায়ন:** প্রতিটি Divergence-এর Direction, Strength, Recency ও Timeframe Context মূল্যায়ন করবে। একাধিক RSI Layer-এ একই ধরনের Divergence হলে তার Confluence যথাযথভাবে মূল্যায়ন করবে। কিন্তু একই Price Structure থেকে তৈরি Correlated Divergence-কে (যেমন একই দুই Swing-এ RSI 3, 7 ও 14-এর Divergence) একাধিক Independent Confirmation হিসেবে গোনা যাবে না।

---

## 10. Advanced Stochastic Confirmation

Stochastic হবে RSI Intelligence-এর একটি Supporting Confirmation Layer। এটি একা কোনো Primary Scalping Signal তৈরি করবে না। Parameter বেছে নেবে নিজের Technical Judgment দিয়ে; প্রচলিত Parameter ব্যবহারের বাধ্যবাধকতা নেই।

প্রধান দায়িত্ব:
- Momentum Exhaustion Confirmation
- Overbought/Oversold Context
- %K ও %D Relationship
- Momentum Shift
- Momentum Reversal Confirmation
- RSI Divergence Confirmation
- Short-Term Momentum Recovery
- Continuation Confirmation

Stochastic-এর Signal Quality, Timing এবং RSI Evidence-এর সাথে তার সম্পর্ক মূল্যায়ন করবে। Stochastic Cross হলেই Reversal Confirmed ঘোষণা করা যাবে না; RSI, Price Structure ও Market Context-এর সাথে মিল যাচাই করবে। RSI ও Stochastic দুটোই Momentum মাপে, তাই এদের Correlation হিসাবে রেখে Evidence ওজন দেবে।

---

## 11. ATR Volatility Intelligence

ATR ব্যবহার করে Market Volatility ও Momentum Condition বিশ্লেষণ করবে। প্রধান দায়িত্ব:
1. Current Volatility Assessment
2. Volatility Expansion
3. Volatility Contraction
4. Abnormal Market Movement
5. Normal Pullback বনাম Significant Price Expansion
6. Momentum Weakness-এর সাথে Volatility-র সম্পর্ক
7. Potential Exhaustion Environment
8. Adaptive Signal Sensitivity

শর্ত:
- ATR-এর মানকে সরাসরি Bullish বা Bearish Signal ধরা যাবে না। Volatility আর Directional Momentum আলাদা রাখবে।
- প্রয়োজনে Normalized ATR বা অন্য উপযুক্ত Volatility Model বেছে নিতে পারবে। Market Condition অনুযায়ী Signal Sensitivity ও Filtering Threshold অভিযোজিত করার ব্যবস্থা বিবেচনা করবে।
- প্রজেক্টে আগে থেকেই Wilder ATR (`atrSeries`) ও Volatility Level আছে। এগুলো read-only reuse করা যায় কি না দেখবে, যাতে একই হিসাব দুইবার না হয় এবং চার্টের Volatility Line-এর সাথে অর্থের অমিল না ঘটে। Existing Module-এর কোনো পরিবর্তন করা যাবে না।

---

## 12. Additional Technical Filters

প্রয়োজন অনুযায়ী Lightweight Technical Filter যোগ করতে পারবে (Section 4-এর সীমার ভেতরে)। সম্ভাব্য ক্ষেত্র:
- EMA Trend Alignment
- RSI Slope / Rate of Change
- Candle Body Strength
- Candle Range Analysis
- Price Swing Structure (শুধু Direction ও তুলনা; Level নয়)
- Momentum Persistence
- Volatility-Normalized Momentum
- Multi-Timeframe Confluence
- Trend Pullback Validation
- Momentum Recovery Confirmation

এই তালিকা সম্পূর্ণ বা বাধ্যতামূলক নয়। প্রতিটি Filter-এর একটি স্পষ্ট Technical Purpose থাকতে হবে; শুধু Indicator বাড়ানোর জন্য কোনো Filter যোগ করা যাবে না। যোগ করার আগে মূল্যায়ন করবে:
- এটি কি Signal Reliability বাড়ায়?
- এটি কি False Positive কমায়?
- এটি কি নতুন Independent Information দেয়, নাকি অন্য Indicator-এর তথ্যই আবার বলে?
- এর Computational Cost কত?
- এর কারণে Signal Delay হয় কি না?

অপ্রয়োজনীয় Complexity এড়িয়ে সবচেয়ে কার্যকর Confluence Architecture তৈরি করবে।

প্রজেক্টের রীতি অনুসরণ করবে: যা পরীক্ষা করে বাদ দিয়েছ, তা-ও কারণসহ লিখে রাখবে (README-তে "পরীক্ষা করে বাদ দেওয়া" অংশের মতো)।

---

## 13. সর্বোচ্চ অগ্রাধিকার: M5 Micro-Trend Strength, Exhaustion ও Bounce Intelligence

এই Engine-এর সবচেয়ে গুরুত্বপূর্ণ দায়িত্ব: M5-এর চলমান Micro Trend-এর প্রকৃত Momentum Behaviour শনাক্ত করা, অর্থাৎ Bounce Trading-এর জন্য Momentum **কোথায় শেষ** আর **কোথায় শুরু**।

শুধু Uptrend বা Downtrend শনাক্ত করা যথেষ্ট নয়। Engine-কে বুঝতে হবে Trend এখনো কতটা কার্যকর, Momentum বাড়ছে না কমছে, আর Exhaustion-এর প্রাথমিক লক্ষণ দেখা দিচ্ছে কি না।

**A. Remaining Momentum Assessment:** চলমান Trend-এ Buyers বা Sellers-এর Momentum এখনো কতটা শক্তিশালী। এটি কোনো নিশ্চিত বা নির্দিষ্ট পরিমাণ নয়; একাধিক Technical Evidence-এর ভিত্তিতে একটি Dynamic Assessment।

**B. Momentum Deceleration:** Momentum আগের চেয়ে দুর্বল হচ্ছে কি না। বিশেষভাবে:
- Momentum Peak-এর পর Weakening
- RSI Slope পরিবর্তন
- Micro RSI Deceleration
- Middle RSI Weakening
- Main RSI-এর Stability বা Weakening
- Price Continuation-এর তুলনায় Momentum Reduction

**C. Early Exhaustion Warning:** Trend পুরো দুর্বল হওয়ার আগেই Exhaustion-এর প্রাথমিক Evidence। Early Warning আর Confirmed Exhaustion আলাদা থাকবে।

**D. Trend Exhaustion:** Trend-চালানো Momentum উল্লেখযোগ্যভাবে দুর্বল হয়েছে কি না। একটি মাত্র Indicator দেখে Exhaustion ঘোষণা করা যাবে না।

**E. Divergence Formation:** দাম নতুন High বা Low করলেও Momentum আগের চেয়ে দুর্বল কি না।

**F. Reversal Probability:** Trend দুর্বল হওয়ার পর বিপরীত দিকে Momentum Shift তৈরি হচ্ছে কি না (Exhaustion Bounce)।

**G. Continuation vs Exhaustion:** সাময়িক Pullback আর প্রকৃত Trend Exhaustion-এর পার্থক্য। এর জন্য Price Structure, RSI Layer Relationship, Stochastic, ATR ও প্রয়োজনীয় অন্যান্য Evidence একসাথে বিবেচনা করবে।

**H. Momentum Recovery:** সাময়িক দুর্বলতার পর আবার আগের দিকে Momentum ফিরছে কি না (Pullback Bounce)।

**Intelligence States** (উদাহরণ; সেরা State Hierarchy তুমি ঠিক করবে):
- Bullish দিকে: Strong Bullish Momentum, Bullish Momentum Weakening, Bullish Early Exhaustion, Bullish Exhaustion Confirmed, Bullish Momentum Recovery।
- Bearish দিকে: Strong Bearish Momentum, Bearish Momentum Weakening, Bearish Early Exhaustion, Bearish Exhaustion Confirmed, Bearish Momentum Recovery।
- Neutral / Conflicting Momentum।

**গুরুত্বপূর্ণ ব্যাখ্যার নিয়ম** (Logic আর UI, দুই জায়গাতেই মানতে হবে):
- Momentum Weakening মানেই Trend Reversal নয়।
- Exhaustion মানেই Reversal Confirmed নয়।
- Divergence মানেই তাৎক্ষণিক Entry Signal নয়।
- Pullback চলাকালে Micro RSI দুর্বল হলেও Main Trend শক্তিশালী থাকতে পারে।

---

## 14. Multi-Timeframe Confluence ও Decision Engine

প্রতিটি Timeframe-এর নিজস্ব Signal Quality ও Context থাকবে। তারপর প্রয়োজন অনুযায়ী একটি Unified Intelligence Assessment তৈরি হবে।

**যা বিশ্লেষণ করবে:**
- M1 বনাম M5 Momentum Agreement
- M5 বনাম M15 Trend Agreement
- তিন Timeframe-এর Momentum Alignment
- Micro/Middle/Main RSI Conflict
- Divergence Alignment
- Stochastic Confirmation
- Volatility Context
- Momentum Weakening Agreement
- Reversal Evidence ও Continuation Evidence

**Decision Hierarchy:**
- M5 হবে Primary Decision Layer।
- M1 হবে Entry Timing ও Immediate Momentum Confirmation Layer।
- M15 হবে Higher-Timeframe Context ও Trend Confirmation Layer।
- M1-এর বিপরীত Signal একা M5-এর Decision বদলাতে পারবে না।
- M15-এর Conflict থাকলে তা M5 Signal-এর Risk Context হিসেবে ধরা হবে।
- সব Timeframe একদিকে থাকলে Confluence মূল্যায়ন করবে। Conflict থাকলে তা-ও স্পষ্টভাবে দেখাবে।

**Signal Scoring** (প্রয়োজনে Weighted Evidence বা Confidence Model):
- একই ধরনের Correlated Evidence একাধিকবার গোনা যাবে না।
- Indicator-এর সংখ্যাকে সরাসরি Confidence ধরা যাবে না।
- Signal Score আর Statistical Probability-র পার্থক্য বজায় রাখবে।
- Backtesting ছাড়া কোনো Score-কে Calibrated Win Probability দাবি করা যাবে না। প্রকৃত Probability দাবি করতে হলে উপযুক্ত Historical Dataset ও Out-of-Sample Validation লাগবে (Section 21)।
- Data কম হলে Confidence কমাবে।
- Conflicting Evidence থাকলে তা প্রকাশ করবে, লুকাবে না।

---

## 15. Signal Lifecycle: Early Warning, Confirmed ও Invalidation

প্রয়োজন অনুযায়ী এই Stage-গুলো ব্যবহার করবে:
1. Developing / Early Warning
2. Strengthening Evidence
3. Confirmation Pending
4. Confirmed Signal
5. Weakening Signal
6. Invalidated Signal
7. Expired Signal

প্রতিটি Signal-এর সাথে প্রয়োজন অনুযায়ী রাখবে বা দেখাবে: Direction, Signal Type (Exhaustion Bounce বা Pullback Bounce), Timeframe, RSI Layer, Evidence Strength, Confirmation Status, Recency এবং Invalidation Condition।

**Repainting নিয়ম:**
- Confirmed Signal শুধু Closed Candle-এর ডেটা থেকে হবে। কোনো Unconfirmed বা ভবিষ্যৎ ডেটার ওপর নির্ভর করবে না, আর একবার Confirmed হলে পরে বদলাবে না।
- Developing Signal চলতি ক্যান্ডেল থেকে আসতে পারে এবং বদলাতে পারে। তবে UI-তে স্পষ্ট বোঝাতে হবে যে সেটি এখনো Confirmed নয়।
- Reload করলে Confirmed Signal আর তার ইতিহাস একই থাকবে (প্রজেক্টের অন্য Engine-এর মতো Deterministic)।

---

## 16. Data Integrity ও Indicator Correctness

Indicator Calculation-এর Mathematical Correctness নিশ্চিত করবে:
- RSI-এর Calculation ও Initialization সঠিক হবে।
- Stochastic ও ATR-এর Calculation সঠিক হবে।
- Historical Data কম থাকলে তা সঠিকভাবে Handle করবে। তখন আন্দাজে কিছু দেখাবে না, "অজানা" দেখাবে।
- Missing বা Invalid Candle Data Handle করবে।
- Zero Division ও Non-Finite Number প্রতিরোধ করবে।
- Timeframe Alignment সঠিক রাখবে।
- Candle Update আর Candle Closure-এর পার্থক্য বজায় রাখবে।
- Unconfirmed Candle থেকে তৈরি Signal-কে Confirmed দেখানো যাবে না।

RSI-এর জন্য উপযুক্ত Smoothing ও Initialization Method বেছে নেবে (যেমন Wilder বা অন্য, যুক্তিসহ)। বেছে নেওয়া Method-এর Numerical Behaviour ও প্রয়োজনীয় Data পরিমাণ যাচাই করবে।

---

## 17. Performance ও Computational Efficiency

বর্তমান Performance Behaviour অপরিবর্তিত থাকবে:
- 500ms Refresh Behaviour (`RenderLoop`) অপরিবর্তিত থাকবে।
- sig-based Change Detection (`videoPip.js`) অক্ষত থাকবে। Visual Output না বদলালে নতুন করে আঁকা যাবে না।
- নতুন Indicator Calculation Lightweight হবে। অপ্রয়োজনীয় Recalculation হবে না।
- CPU ও Memory নিয়ন্ত্রিত থাকবে। Rendering Pipeline-এ অপ্রয়োজনীয় কাজ যোগ হবে না।

**Calculation Architecture:** প্রকৃত Source Code ও Data Flow দেখে সবচেয়ে কার্যকর কৌশল বেছে নেবে। বিবেচনা করতে পারো:
- Incremental Indicator Calculation
- Cached Intermediate Values
- Reusable Calculation State
- Efficient Rolling Window
- Minimal Historical Data Processing
- Efficient Pivot Tracking
- Cached Signal State
- Deterministic Signal Generation
- Change-Based Rendering
- Efficient Visual Signature

এগুলো বাধ্যতামূলক তালিকা নয়। তবে নিশ্চিত করবে:
- প্রতি 500ms-এ সব Historical Candle থেকে সব Indicator নতুন করে হিসাব হবে না। Closed Candle-এর হিসাব Candle Close-এ একবার হবে। চলতি ক্যান্ডেলের হিসাব হবে cached state থেকে ছোট ধাপে।
- Indicator Update আর Rendering Update যতটা সম্ভব আলাদা থাকবে।
- PiP model-এ শুধু discrete ও প্রদর্শনযোগ্য মান যাবে (যেমন গোল করা পূর্ণসংখ্যা, State enum), raw floating-point নয়। এতে অদৃশ্য পরিবর্তনে sig বদলে অপ্রয়োজনীয় Redraw হবে না।

---

## 18. PiP Layout Redesign

নতুন RSI Engine দুটি Existing Engine-এর ওপরে বসবে। প্রস্তাবিত ক্রম (ওপর থেকে নিচে):
1. Chart (অপরিবর্তিত)
2. Future Volume Intelligence Engine-এর Reserved Space
3. Advanced RSI Intelligence Engine
4. Existing Trend-Strength Engine (M1 · M5 · M15)
5. Existing E/I Structural Engine (CHoCH / BOS), একদম নিচে

**Layout Requirements:**
- যেকোনো দুটি Engine-এর মাঝের Line Spacing (Volume–RSI, RSI–Trend, Trend–E/I) অবশ্যই **0px** হবে। Chart আর সবচেয়ে ওপরের Engine-এর মাঝের Spacing তুমি প্রস্তাব করবে।
- প্রয়োজনে দুটি Existing Engine নিচে সরানো যাবে।
- RSI Engine-এর জন্য প্রয়োজনীয় জায়গা তৈরি করবে।
- RSI Engine-এর ওপরে Future Volume Engine-এর জন্য পর্যাপ্ত জায়গা রাখবে, এমনভাবে যাতে পরে Volume Engine যোগ করতে RSI বা Existing Engine নতুন করে Design করতে না হয়।
- PiP-এর বর্তমান Width, Chart Height ও Chart-এর সামগ্রিক অনুপাত অপরিবর্তিত থাকবে। Chart-এর মূল Drawing Area সংকুচিত বা বিকৃত হবে না।
- নতুন Engine-এর কারণে Existing Engine-এ Text Clipping, Overlapping বা Visibility সমস্যা হবে না।
- PiP window ফোনে ছোট-বড় ও বিভিন্ন Aspect Ratio-তে হতে পারে (Section 5)। সব মাপে Layout কাজ করবে।

**Layout Decision Freedom:** Reserved Space, RSI Engine-এর Height, Row Distribution, Text Alignment ও Internal Spacing প্রকৃত Canvas Dimension আর Content Density দেখে তুমি ঠিক করবে। তবে Engine-গুলোর মাঝের Spacing 0px থাকবে।

**⚠️ জানা সংঘাত: Chart Height বনাম নতুন Row (Phase 1-এ সমাধান প্রস্তাব করতে হবে)**
- বর্তমান কোডে PiP ছবির Pixel Budget স্থির (প্রায় ০.৯২ MP)। Chart পায় Row-গুলোর পরে বাকি উচ্চতা।
- তাই নতুন Row যোগ করলে Chart ছোট হয়। 1280×720-এ প্রতি Row-তে প্রায় 95 px; ৬টি Row হলে Chart 508 px থেকে 128 px হয় (Section 5-এর টেবিল)।
- Gap 0 করলে প্রতি Gap-এ মাত্র ~16 px বাঁচে।
- Chart Height অপরিবর্তিত রাখার সম্ভাব্য উপায়:
  - (ক) ছবি লম্বা করা: `videoPip.js`-এর মাপ বা Aspect বদলাতে হবে, আর ফোনে PiP window লম্বা হবে।
  - (খ) RSI ও Reserved অংশের Row ঘন ও ছোট করা।
  - (গ) কিছু তথ্য Chart-এর ভেতরে Overlay হিসেবে দেখানো, Drawing Area না কমিয়ে।
  - (ঘ) এগুলোর মিশ্রণ।
- প্রতিটি উপায়ের প্রকৃত Pixel হিসাব (কমপক্ষে 16:9 ও একটি লম্বা Aspect-এ), সুবিধা ও অসুবিধা দেখাবে। চূড়ান্ত সিদ্ধান্ত আমি নেব।

---

## 19. Comprehensive Market Intelligence Dashboard (UI)

এই Engine-এর UI অত্যন্ত গুরুত্বপূর্ণ। PiP-এর দিকে এক নজর তাকিয়েই যেন Market-এর গুরুত্বপূর্ণ Technical অবস্থা বোঝা যায়। UI শুধু কিছু সংখ্যা, চিহ্ন বা অস্পষ্ট Abbreviation-এর সমষ্টি হবে না। এটি হবে একটি Compact, Information-Rich, Hierarchical ও Intelligent Trading Dashboard।

**প্রয়োজনীয় তথ্য:** প্রতিটি Timeframe-এ Micro RSI (3), Middle RSI (7) ও Main RSI (14)-এর অবস্থা আলাদাভাবে বোঝা যাবে। প্রয়োজন অনুযায়ী দেখাবে:
- Current RSI Values
- Momentum Direction, Strength ও Acceleration/Deceleration
- Remaining Momentum Assessment
- Exhaustion Condition
- Divergence: Type, Direction ও Strength
- Developing / Confirmed Status
- Stochastic Confirmation
- Volatility Condition
- RSI Layer Agreement / Conflict
- Reversal / Continuation Assessment, এবং Bounce Type
- Overall Timeframe Intelligence

**M5 Primary Dashboard Layer:** M5-কে প্রধান Scalping Decision Layer হিসেবে উপস্থাপন করবে। ব্যবহারকারী যেন দ্রুত বোঝেন:
- Buyers নাকি Sellers শক্তিশালী।
- Momentum বাড়ছে নাকি কমছে।
- বর্তমান Trend কতটা শক্তিশালী।
- Exhaustion Warning তৈরি হয়েছে কি না।
- Divergence কোন দিকে তৈরি হয়েছে।
- Reversal নাকি Continuation Evidence বেশি শক্তিশালী।
- M1 Entry Timing কী বলছে।
- M15 Higher-Timeframe Context কী বলছে।
- সামগ্রিক Scalping Condition কতটা Favorable।

**Information Density ও Hierarchy:** UI Compact হবে, কিন্তু গুরুত্বপূর্ণ তথ্য বাদ দিয়ে নয়।
- Primary Decision Information সবচেয়ে সহজে চোখে পড়বে।
- Timeframe-wise RSI তথ্য আলাদা থাকবে।
- Divergence ও Exhaustion সহজে শনাক্ত করা যাবে।
- Supporting Confirmation যথাযথভাবে উপস্থাপিত হবে।
- Conflicting Evidence লুকানো হবে না।
- অতিরিক্ত Text ও Redundant Value এড়ানো হবে।
- একাধিক তথ্য একসাথে দেখানো যাবে, কিন্তু Signal-এর অর্থ বা Context অস্পষ্ট হবে না।

**Color ও Visual Language:**
- প্রজেক্টের Existing Design Language-এর সাথে মিলিয়ে রং বেছে নেবে (`src/ui/pipDraw.js`-এর `COLORS`)। এখনকার রীতি:
  - E/I: সবুজ/লাল।
  - Trend Strength: Bullish টিল, Bearish কোরাল।
  - সতর্কতা: অ্যাম্বার। Trend Strength-এ অ্যাম্বার বর্ডার মানে Reversal হতে পারে, E/I-তে অ্যাম্বার `~` মানে দোলাচল।
  - Neutral ও অজানা: ধূসর।
- সম্ভাব্য Semantic Mapping: Bullish Momentum: Green; Bearish Momentum: Red; Momentum Weakening: Amber/Yellow; Neutral/Unconfirmed: Gray। প্রয়োজনে আরও উন্নত Color Hierarchy করতে পারো। একই রঙের ভিন্ন Intensity দিয়ে Strength বা Confirmation Level বোঝানো যায়।
- শুধু রঙের ওপর নির্ভর করবে না। Text, আকৃতি (যেমন ভরাট বনাম ফাঁপা চিহ্ন) বা অন্য Visual Cue-ও থাকবে, যাতে রঙ-অন্ধ চোখেও বোঝা যায়। প্রজেক্টে চিহ্ন ফন্টের অক্ষর নয়, Canvas-এ আঁকা হয়, যাতে সব ফোনে একই দেখায়।
- জায়গা কম হলে পুরো লাইন একসাথে ছোট হয়, এটাই প্রজেক্টের রীতি। নতুন Row-ও তাই মানবে।

**ঐচ্ছিক প্রস্তাব:** Confirmed Bounce-এর জন্য আলাদা Sound Alert প্রস্তাব করতে পারো (বর্তমান Range Breakout-এর সুর থেকে আলাদা)। এটি Scope-এর বাইরে, তাই অনুমোদন ছাড়া নয়।

---

## 20. Development Constraints ও File Scope

**অনুমোদিত পরিবেশ:**
- Vanilla JavaScript ES Modules
- Existing Project Architecture
- Existing Binance Market-Data Source
- Existing Canvas-PiP Rendering System

**কঠোর নিষেধ (App Runtime):**
- কোনো নতুন Build Step নয়।
- কোনো External Library নয়।
- কোনো API Key নয়।
- কোনো নতুন Network Request, Connection বা Market-Data Subscription নয়।
- কোনো নতুন Market-Data Provider নয়।
- Desktop Document PiP-এ কোনো পরিবর্তন নয়।

নতুন RSI, Stochastic, ATR ও Supporting Filter-এর হিসাব হবে Existing Data Flow-এ আগে থেকে আসা ডেটা থেকে।

**File Scope:**
- আমার পছন্দ: পরিবর্তন যতটা সম্ভব Phone Canvas-PiP-এর `src/ui/pipDraw.js`-এ সীমিত থাকবে।
- তবে বাস্তবে `pipDraw.js` শুধু model থেকে আঁকে। M1/M15-এর Candle সেখানে পৌঁছায় না, আর আঁকার সময় Indicator হিসাব করা Performance নিয়মের বিরোধী। Test ও README-ও প্রজেক্টের রীতির অংশ।
- তাই Phase 1-এ **ন্যূনতম File তালিকা** প্রস্তাব করবে, প্রতিটির কারণসহ। যেমন:
  - নতুন Analyzer Module (যেমন `src/analyzers/rsi.js`)।
  - `src/main.js`-এ discrete model পাঠানোর কয়েক লাইন।
  - নতুন Test File।
  - README-তে নতুন অংশ।
- `pipDraw.js`-এর বাইরে প্রতিটি File-এর পরিবর্তনে আমার অনুমোদন লাগবে।
- Existing Engine-এর File (`trend.js`, `structure.js`, `range.js`, `volatility.js`, `trendFeed.js`, `structureFeed.js`)-এ Logic পরিবর্তন কোনো অবস্থাতেই নয়। শুধু read-only ব্যবহার।

**Research ও Validation-এর ডেটা:** উপরের Network নিষেধ App Runtime-এর জন্য। Backtest ও Research-এর জন্য Development Environment-এ Binance-এর public Historical klines (API key ছাড়া) নামানো যাবে। এর Script ও Data App-এর অংশ হবে না, আর অনুমোদন ছাড়া Repository-তে commit হবে না।

---

## 21. Validation ও Backtesting

**Bounce Outcome-এর সংজ্ঞা:** "সফল Bounce" মাপার একটি স্পষ্ট ও মাপা যায় এমন সংজ্ঞা তুমি প্রস্তাব করবে। উদাহরণ: Confirmed Signal-এর ক্যান্ডেল Close হওয়ার পর N টি ক্যান্ডেলের মধ্যে দাম Signal-এর দিকে ≥ a × ATR যায়, তার আগে উল্টো দিকে b × ATR না গিয়ে। N, a ও b Research করে ঠিক করবে, যুক্তিসহ।

**মাপবে:**
- Hit Rate।
- Expectancy (ATR বা R এককে)।
- MFE/MAE।
- দিনে Signal-এর সংখ্যা।
- Bounce Type, State ও Confluence অনুযায়ী আলাদা ফলাফল।
- Early Warning থেকে Confirmed হওয়ার হার ও কতটা আগে আসে (Lead Time)।
- False Signal Analysis।

**তুলনা:**
- অন্তত একটি সরল Baseline-এর সাথে (যেমন সাধারণ RSI 30/70 Cross)। Engine Baseline-এর চেয়ে ভালো না হলে তা স্পষ্টভাবে জানাবে।
- Trading Fee ও Slippage-এর অনুমান স্পষ্ট করে লিখবে।

**ডেটা ও পদ্ধতি:**
- প্রজেক্টের রীতিতে কমপক্ষে ৯০–১২০ দিনের আসল BTCUSDT ডেটা ব্যবহার করবে।
- Out-of-Sample বা Walk-Forward Validation করবে। Parameter যে ডেটায় বাছাই হয়েছে, সেই ডেটার ফল দিয়ে সাফল্য দাবি করবে না।
- Overfitting-এর ঝুঁকি স্পষ্ট করে জানাবে।

**রিপোর্টিং নিয়ম:**
- Historical Test Result আর Live Trading Performance আলাদা জিনিস। শুধু Unit Test পাস করলে Signal Reliability প্রমাণিত হয় না।
- প্রজেক্টের রীতি মেনে মূল ফলাফলের সংখ্যা README-তে বাংলায় লেখার প্রস্তাব দেবে।

---

## 22. Development Workflow ও Approval Gate

### PHASE 1: Project Inspection ও Design Research (কোনো Code Modification নয়)

প্রথমে Repository পর্যালোচনা করে বুঝবে:
1. Current Project Architecture
2. Phone Canvas-PiP Implementation
3. `pipDraw.js`-এর Structure ও Drawing Pipeline
4. Binance Market-Data Flow
5. Candle Data Availability ও Update Mechanism (প্রতিটি Timeframe-এ কতটি Candle, কখন)
6. Existing State Management
7. sig-based Change Detection
8. 500ms Refresh Behaviour
9. Existing Trend-Strength Engine
10. Existing E/I Structural Engine
11. PiP Window-এর Dimension ও Layout (বিভিন্ন Aspect Ratio-তে)
12. Existing Event, Function, Variable ও Rendering Dependency
13. Indicator-এর জন্য Data যথেষ্ট কি না, এবং Performance Constraint
14. সম্ভাব্য Integration Risk

এরপর ৪–৫টি পৃথক UI Mockup তৈরি করবে।
- Mockup বানানোর Script বা ছবি Repository-র বাইরে (Scratch Folder-এ) থাকবে। Repository-র কোনো File বদলানো বা commit করা যাবে না।
- Mockup হবে আসল PiP Resolution-এ (কমপক্ষে 1280×720 এবং একটি লম্বা Aspect)।
- Existing দুই Engine-এর অংশ আঁকবে আসল `drawPip` দিয়ে, অথবা আসল Screenshot থেকে। কল্পিত Design-কে Original বলে দেখানো যাবে না।

প্রতিটি Mockup-এ দেখাবে:
1. Future Volume Engine-এর Reserved Space
2. RSI Intelligence Engine-এর অবস্থান
3. M1, M5 ও M15-এর বিন্যাস
4. Micro, Middle ও Main RSI-এর উপস্থাপন
5. Momentum Strength ও Weakening
6. Remaining Momentum Assessment
7. Exhaustion Warning
8. Regular Divergence
9. Hidden Divergence
10. Developing বনাম Confirmed Signal
11. Stochastic Confirmation
12. Multi-Timeframe Confluence
13. Overall M5 Scalping Intelligence (Bounce Type সহ)
14. Existing Trend-Strength Engine
15. Existing E/I CHoCH / BOS Engine
16. Chart Height-এর প্রকৃত Pixel হিসাব (Section 18-এর সংঘাত)

**Mockup Comparison:** প্রতিটি Design-এর সুবিধা ও সীমাবদ্ধতা ব্যাখ্যা করবে, এই মাপকাঠিতে:
- Information Density
- Readability
- Visual Hierarchy
- M5 Decision Speed
- Timeframe Comparison
- Divergence Visibility
- Exhaustion Visibility
- Layout Efficiency
- Future Volume Integration
- Canvas Rendering Feasibility

**Professional Recommendation:** একটি সেরা Design বেছে নেবে এবং ব্যাখ্যা করবে:
- কেন এটি সবচেয়ে কার্যকর।
- M5 Scalping-এর জন্য কেন উপযুক্ত।
- অন্য Mockup-এর কোন Component যোগ করলে আরও ভালো হবে।
- কোন Combination সবচেয়ে ভালো Information Hierarchy দেয়।
- কোন Layout সবচেয়ে কম জায়গায় সবচেয়ে বেশি কার্যকর তথ্য দেখায়।

শুধু সৌন্দর্য নয়, Practical Trading Usability ও Canvas Feasibility বিবেচনা করবে।

**Phase 1-এ যে সংঘাতগুলোর সমাধান প্রস্তাব করবে** (আমি Phase 2-এ সিদ্ধান্ত নেব):
1. Chart Height অপরিবর্তিত রাখা বনাম নতুন Row (Section 18)।
2. "শুধু `pipDraw.js`" বনাম Data, Test ও README-র প্রয়োজন: ন্যূনতম File তালিকা (Section 20)।
3. Row-এর মাঝে Gap 0 বনাম Existing Test: `tests/pip.test.js` এখন Row-গুলোর মাঝে Gap আছে কি না যাচাই করে। অনুমোদিত Layout পরিবর্তনের জন্য কোন Test Assertion বদলাতে হবে, তা কারণসহ দেখাবে।
4. M1/M15-এর running candle না থাকা: তাদের Developing Signal কীভাবে হবে (Section 7)।
5. RSI-এর Micro/Middle/Main আর Trend Strength-এর Micro/Middle/Main নামের সংঘাত: UI-তে কীভাবে আলাদা রাখবে।
6. ধূসর এলাকার কোনো Indicator ব্যবহার করতে চাইলে তার প্রস্তাব (Section 4)।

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
1. RSI Intelligence Engine যোগ করবে (অনুমোদিত File-গুলোতে)।
2. Approved PiP Layout বাস্তবায়ন করবে।
3. Engine-গুলোর মাঝের Line Spacing 0px করবে।
4. প্রয়োজন অনুযায়ী দুই Existing Engine নিচে সরাবে।
5. Future Volume Engine-এর Reserved Space রাখবে।
6. RSI 3 / 7 / 14-এর ৯টি Calculation যোগ করবে।
7. Divergence Detection যোগ করবে।
8. Stochastic Confirmation যোগ করবে।
9. ATR Volatility Intelligence যোগ করবে।
10. M5 Micro-Trend Strength, Exhaustion ও Bounce Analysis যোগ করবে।
11. Multi-Timeframe Confluence যোগ করবে।
12. Early Warning ও Confirmed Signal আলাদা রাখবে।
13. Approved Dashboard UI বাস্তবায়ন করবে।
14. sig-based No-Redraw Architecture সংরক্ষণ করবে।

প্রকৃত Data Structure ও Runtime Behaviour অনুযায়ী Implementation মানিয়ে নিতে পারবে, কিন্তু অনুমোদিত Requirement বদলাতে পারবে না।

### PHASE 5: Testing ও Validation

Implementation শেষ হলেই কাজ সম্পন্ন বলা যাবে না। Test লিখবে প্রজেক্টের রীতিতে (`node --test`, `tests/` ফোল্ডারে)। নিচের Test করবে:

**A. Indicator Tests**
- RSI 3, 7 ও 14-এর Mathematical Validation (পরিচিত Reference মানের সাথে মিলিয়ে)
- M1, M5 ও M15 Timeframe Validation
- Stochastic Validation
- ATR Validation
- Insufficient Data Handling
- Invalid Data Handling

**B. Divergence Tests**
- Regular Bullish ও Regular Bearish
- Hidden Bullish ও Hidden Bearish
- Confirmed Pivot ও Developing Pivot
- Invalidated Divergence
- Noise Filtering
- Repeated Signal Suppression

**C. Momentum Intelligence Tests**
- Strong Bullish ও Strong Bearish Momentum
- Momentum Acceleration ও Deceleration
- Early Exhaustion ও Confirmed Exhaustion
- Momentum Recovery
- Temporary Pullback
- Trend Continuation
- Potential Reversal

**D. Multi-Timeframe Tests**
- M1/M5 Agreement
- M5/M15 Agreement
- Full Timeframe Alignment
- Timeframe Conflict
- Divergence Alignment
- Entry Timing Context

**E. Regression Tests**
- পুরো Existing Test Suite (`npm test`) পাস করবে।
- Trend-Strength Engine ও E/I Engine অপরিবর্তিত।
- Chart Height ও Size অনুমোদিত সিদ্ধান্ত অনুযায়ী।
- Binance Data Flow অক্ষত (কোনো নতুন Request নেই)।
- 500ms Refresh ও sig-based No-Redraw অক্ষত।
- Canvas-PiP Behaviour ও Desktop Document PiP অক্ষত।
- LICENSE ও Ownership Notice অক্ষত।
- কোনো Existing Test মুছে, skip করে বা দুর্বল করে পাস করানো যাবে না। অনুমোদিত Layout পরিবর্তনের কারণে কোনো Assertion বদলালে তা আলাদা করে কারণসহ জানাবে।

**F. Performance Tests**
- CPU Usage ও Memory Consumption
- Calculation Cost ও Rendering Cost
- Unnecessary Recalculation
- No-Redraw Behaviour
- Long-Running Stability

**G. Signal Validation:** Section 21 অনুযায়ী Historical Backtest, Out-of-Sample Validation ও False Signal Analysis।

Realistic Historical Data, Synthetic Test Case ও উপলব্ধ Runtime Environment ব্যবহার করতে পারবে।

### PHASE 6: Final Review ও Pull Request

সব প্রয়োজনীয় Test সফল হওয়ার পর:
- Final Code Review করবে।
- Changed File যাচাই করবে, এবং নিশ্চিত করবে যে সবগুলো অনুমোদিত Scope-এর ভেতরে।
- Existing Functionality-তে কোনো Regression হয়নি, নিশ্চিত করবে।
- Performance Behaviour যাচাই করবে।
- Implementation Summary, Test Results ও Known Limitations তৈরি করবে।
- Final Pull Request (PR) তৈরি করবে।

PR-এ স্পষ্ট করে লিখবে:
1. কী কী নতুন Feature যোগ হয়েছে।
2. কী কী Layout পরিবর্তন হয়েছে।
3. Indicator Calculation কীভাবে কাজ করে।
4. Divergence Detection কীভাবে কাজ করে।
5. Momentum Exhaustion ও Bounce কীভাবে নির্ণয় হয়।
6. Multi-Timeframe Confluence কীভাবে কাজ করে।
7. কী কী Test হয়েছে।
8. কোন Test সফল, কোনটি ব্যর্থ।
9. Backtest-এর ফলাফল ও তার সীমাবদ্ধতা।
10. Performance Impact।
11. কোনো Known Limitation আছে কি না।

বাস্তবে PR তৈরি করা সম্ভব না হলে PR তৈরি হয়েছে বলে দাবি করবে না।

---

## 23. License, Copyright ও Ownership

- LICENSE ফাইল অপরিবর্তিত থাকবে।
- সব Copyright ও Ownership Notice অক্ষত থাকবে, README-র শুরুর Notice আর `package.json`-এর author সহ।
- কোনো Ownership তথ্য পরিবর্তন, অপসারণ, স্থানান্তর বা পুনর্লিখন করা যাবে না।
- নতুন Implementation Existing License ও Ownership-এর সাথে সামঞ্জস্যপূর্ণ হবে।

---

## 24. Failure Handling ও Completion Criteria

গুরুত্বপূর্ণ কোনো Requirement পূরণ না হলে কাজ সম্পূর্ণ ঘোষণা করা যাবে না। বিশেষ করে যদি:
- Existing Engine বদলে যায়।
- Chart Size অনুমোদিত সিদ্ধান্তের বাইরে বদলায়।
- 500ms Refresh বা sig-based No-Redraw Behaviour নষ্ট হয়।
- Indicator Calculation ভুল হয়।
- Confirmed ও Developing Signal মিশে যায়।
- UI Layout ভেঙে যায়।
- Performance উল্লেখযোগ্যভাবে খারাপ হয়।
- কোনো Regression Test ব্যর্থ হয়।
- Section 4-এর নিষিদ্ধ কোনো ধারণা ঢুকে পড়ে।

এমন হলে সমস্যা শনাক্ত করে Root Cause বিশ্লেষণ করবে। যে Requirement পূরণ হয়নি, তা স্পষ্টভাবে জানাবে। কোনো Test চালানো সম্ভব না হলে তাকে Passed দেখাবে না। অসম্পূর্ণ Implementation-কে Complete বা Production-Ready বলবে না।

---

## 25. Final Success Definition

Project সফল হবে তখনই, যখন:
1. Advanced Multi-Timeframe RSI Intelligence Engine সফলভাবে যোগ হয়েছে।
2. M1, M5 ও M15-এর প্রতিটিতে RSI 3/7/14 বিশ্লেষণ আছে।
3. চার ধরনের Divergence নির্ভরযোগ্যভাবে শনাক্ত হয়।
4. Developing ও Confirmed Signal আলাদা থাকে।
5. Stochastic ও ATR কার্যকর Confirmation Layer হিসেবে কাজ করে।
6. M5 Micro-Trend Strength, Exhaustion ও Bounce Intelligence কার্যকর।
7. Remaining Momentum একটি Dynamic Assessment হিসেবে দেখায়।
8. Pullback আর Genuine Trend Exhaustion আলাদা করা যায় (Pullback Bounce বনাম Exhaustion Bounce)।
9. Reversal ও Continuation Evidence আলাদাভাবে মূল্যায়িত হয়।
10. Multi-Timeframe Confluence সঠিকভাবে কাজ করে।
11. Dashboard-এ প্রয়োজনীয় Intelligence পরিষ্কারভাবে দেখায়।
12. Future Volume Engine-এর Reserved Space আছে।
13. Existing Trend-Strength ও E/I Engine অপরিবর্তিত।
14. Chart Size ও Height অনুমোদিত সিদ্ধান্ত অনুযায়ী (লক্ষ্য: অপরিবর্তিত)।
15. Existing Binance Data Flow অক্ষত।
16. 500ms Refresh Behaviour অক্ষত।
17. sig-based No-Redraw Behaviour অক্ষত।
18. CPU, Memory ও Rendering Performance নিয়ন্ত্রিত।
19. Backward Compatibility বজায় আছে।
20. Section 4-এর কোনো নিষিদ্ধ ধারণা ব্যবহার হয়নি।
21. প্রয়োজনীয় Regression ও Validation Test সফল, এবং Backtest-এর ফলাফল সৎভাবে রিপোর্ট করা।
22. অনুমোদিত Scope-এর বাইরে কোনো পরিবর্তন নেই।
23. Final Implementation-এর জন্য যথাযথ PR তৈরি হয়েছে।

---

## 26. এখনই যা করবে (Immediate Execution Instruction)

এই Master Instruction পাওয়ার পর সরাসরি Code Modification শুরু করবে না। প্রথমে Phase 1 সম্পন্ন করবে:
1. Repository ও Existing Implementation পর্যালোচনা করবে (Repository Access থাকলে)।
2. `pipDraw.js`, PiP Layout ও Data Flow বুঝবে, এবং Section 5-এর তথ্য যাচাই করবে।
3. Technical Feasibility ও Data Sufficiency যাচাই করবে।
4. ৪–৫টি পৃথক RSI Intelligence Engine UI Mockup তৈরি করবে।
5. প্রতিটি Mockup-এর Technical ও UI/UX Analysis দেবে।
6. একটি Professional Recommendation ও Best Design Combination প্রস্তাব করবে।
7. Technical Architecture Proposal দেবে (Calculation Strategy, State Model, Signal Lifecycle, ন্যূনতম File তালিকা)।
8. Implementation-এর Risk, Constraint ও Section 22-এর সংঘাতগুলোর সমাধান-প্রস্তাব দেবে।

**Phase 1-এর Deliverable শুধু:**
- Existing System Analysis
- ৪–৫টি UI Mockup
- Mockup Comparison
- Best Design Recommendation
- Technical Architecture Proposal
- Implementation Feasibility ও Risk Analysis

তারপর আমার Design Approval-এর জন্য অপেক্ষা করবে।

**আমার স্পষ্ট Design Approval এবং Implementation Authorization পাওয়ার আগে কোনো Source Code পরিবর্তন, File Modification, Refactoring, Implementation, commit বা Pull Request করবে না।**

Repository বা Source Code Access না থাকলে তা স্পষ্টভাবে জানাবে এবং প্রয়োজনীয় File বা Screenshot চাইবে। বিদ্যমান Implementation না দেখে সে সম্পর্কে কোনো কাল্পনিক দাবি করবে না।

**সর্বোচ্চ অগ্রাধিকার:** Existing BTC Candle Intelligence System-এর সম্পূর্ণ Integrity রক্ষা করে একটি নির্ভরযোগ্য, Computationally Efficient, Technically Advanced ও Visually Intelligent RSI-ভিত্তিক Multi-Timeframe **Bounce Trading** Intelligence Engine তৈরি করা। প্রতিটি প্রযুক্তিগত সিদ্ধান্তে সেরা সমাধান বেছে নেবে, কিন্তু User Approval ও Project Constraints কখনো অতিক্রম করবে না।
