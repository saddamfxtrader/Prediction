# Master Feature Registry: BTC Candle Intelligence (M5)

পুরো প্রজেক্টের প্রতিটি Engine, Module ও Feature-এর তালিকা। প্রতিটি নাম ও কাজ Source Code থেকে নেওয়া এবং README-র সাথে মেলানো।

- মোট: **৪৪টি Engine**, **৯৫টি Module**, **৪৩৫টি Feature**
- যাচাই: প্রতিটি File Path ও ফাংশনের নাম এই সংস্করণের কোডে আছে কি না, script দিয়ে মেলানো হয়েছে
- টেস্ট: `npm test`-এ ১,০৯৭টির সবগুলো পাস (২ জানুয়ারি ২০২৭)

## কীভাবে ব্যবহার করবেন

AI-কে শুধু ID বা English নাম বললেই হবে। যেমন:

- `EXM-003` Modify করো: খাড়া দাগটির রং নীল করো।
- "Overheat Flame Tile & Fuse" Debug করো: টাইলটি দেখা যাচ্ছে না।
- `SND-004` চালু করো।

প্রতিটি Feature-এ যা আছে:

- **Feature ID:** একবার দেওয়া হলে আর বদলাবে না। নতুন Feature পরের খালি নম্বর পাবে।
- **Files:** ফাইলের পুরো পথ (প্রজেক্টের মূল ফোল্ডার থেকে), তারপর বন্ধনীতে প্রধান ফাংশন বা সেটিংয়ের নাম।
- **Depends on:** যার ফলের ওপর এটি চলে।
- **Used by:** এটি বদলালে যাদের ওপর সরাসরি প্রভাব পড়তে পারে।
- 🔒 **Frozen:** চলমান কাগুজে পরীক্ষায় বাঁধা ফাইল।

### Status-এর মানে

- ✅ Active (অ্যাপে চালু): ২৯৭টি
- ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই): ২৩টি
- 🟡 Active, কিন্তু পর্দায় দেখানো হয় না (Internal): ৬টি
- ⏸️ Implemented, কিন্তু বন্ধ রাখা (Switched off): ১টি
- 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে): ২৭টি
- ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না): ১০টি
- ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না): ১০টি
- ❌ Tested, অ্যাপে যোগ হয়নি বা শর্তে পাস করেনি: ৬টি
- 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়): ৩৮টি
- 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না): ১৭টি

### 🔒 Frozen ফাইল: বদলানোর আগে পড়ুন

তিনটি কাগুজে পরীক্ষা (`RES-006`, `RES-007`, `RES-008`) **২২ জানুয়ারি ২০২৭, ০০:০০ UTC** পর্যন্ত চলছে। শেষে script একবার চালানো হবে; তখন নিচের কোনো ফাইল এক অক্ষর বদলানো পাওয়া গেলে সংশ্লিষ্ট পরীক্ষা থেমে যাবে, ফল মিলবে না। তাই তার আগে এগুলো না বদলানোই ভালো। ৫ মিনিটের পরীক্ষার ফল অস্পষ্ট হলে সেটির ফাইলগুলো ১৮ ফেব্রুয়ারি ২০২৭ পর্যন্ত বাঁধা থাকবে।

- `src/analyzers/dip.js` (পরীক্ষা: five)
- `src/analyzers/five.js` (পরীক্ষা: five)
- `src/analyzers/fiveMeasures.js` (পরীক্ষা: five)
- `src/analyzers/fiveModel.js` (পরীক্ষা: five)
- `src/analyzers/levels.js` (পরীক্ষা: dip, five)
- `src/analyzers/range.js` (পরীক্ষা: paper, dip, five)
- `src/analyzers/rsi.js` (পরীক্ষা: dip, five)
- `src/analyzers/structure.js` (পরীক্ষা: paper, dip, five)
- `src/analyzers/trend.js` (পরীক্ষা: paper, dip, five)
- `src/analyzers/trendBias.js` (পরীক্ষা: paper, dip, five)
- `src/analyzers/trendLife.js` (পরীক্ষা: paper, dip, five)
- `src/analyzers/trendSure.js` (পরীক্ষা: paper, dip, five)
- `src/analyzers/trendSureTable.js` (পরীক্ষা: paper, dip, five)
- `src/core/utils.js` (পরীক্ষা: paper, dip, five)
- `src/data/dipFeed.js` (পরীক্ষা: five)
- `src/data/fiveFeed.js` (পরীক্ষা: five)

### সব Engine-এর সূচি

1. `APP` Application Shell & Orchestration Engine: ১০টি Feature
2. `MDT` Market Data Engine: ১৮টি Feature
3. `SES` Trading Sessions Engine: ৭টি Feature
4. `STR` Market Structure Engine (E/I CHoCH & BOS): ৯টি Feature
5. `SCR` Structure Score Engine: ১২টি Feature
6. `RNG` Consolidation Range Engine: ১০টি Feature
7. `RGR` M1 & M15 Range Rows Engine: ৩টি Feature
8. `TLN` Micro-Trendline Engine (M5): ৭টি Feature
9. `TLR` M1 & M15 Trendline Rows Engine: ৩টি Feature
10. `LEN` Row Lean Engine: ৩টি Feature
11. `DIV` Regular Divergence Engine: ৬টি Feature
12. `TRD` Trend Engine (ADX v2): ১৭টি Feature
13. `VLT` Market Volatility Engine: ৪টি Feature
14. `RSI` RSI Pullback Engine: ১৩টি Feature
15. `FLW` Volume Intelligence Engine (FLOW): ১০টি Feature
16. `LVL` Key Level Engine: ১৭টি Feature
17. `PAT` Chart Pattern Engine (M5): ২৪টি Feature
18. `CDL` Candlestick Pattern Engine (M5): ১০টি Feature
19. `DIP` Dip & Chase Engine: ৫টি Feature (⚪ অ্যাপ থেকে সরানো, নিয়মের ফাইল আছে)
20. `FIV` Five-Minute Call Engine: ৫টি Feature
21. `MSC` Market Score Engine: ১০টি Feature (🗑️ সরানো)
22. `MID` Midline Indicator Voting Engine: ৪৪টি Feature
23. `EXM` Expected Move Engine: ৩টি Feature
24. `FTP` Footprint Engine: ৪টি Feature
25. `WHL` Whale Tracker Engine: ২টি Feature
26. `ABS` Level Absorption Engine: ৪টি Feature
27. `TCH` Touch Probability Engine: ২টি Feature
28. `BRK` Break Watch Engine: ৩টি Feature
29. `ODD` Close Odds Engine: ২টি Feature
30. `LIQ` Draw on Liquidity Engine: ৩টি Feature
31. `OVH` Overheat Engine: ৩টি Feature
32. `PSC` Pattern Score Engine: ১২টি Feature
33. `EVT` Event Risk Clock Engine: ৩টি Feature
34. `SMC` SMC Confluence Engine: ৩০টি Feature
35. `SND` Sound Alert Engine: ৮টি Feature
36. `PIC` Chart Picture Engine (Canvas Renderer): ১১টি Feature
37. `BRD` Dashboard Chart Board Engine: ৬টি Feature
38. `WIN` Floating Window Engine: ৬টি Feature
39. `RES` Offline Research & Paper-Test Toolkit: ১১টি Feature
40. `LAB` Design Mockup & Experiment Labs: ৩২টি Feature
41. `QAD` Quality, Tooling & Documentation: ৯টি Feature
42. `TEN` Ten Snap-Back Engines: ১৪টি Feature
43. `MTR` Meter Engine: ১০টি Feature
44. `CHN` Stretch Channel Engine: ৯টি Feature

---

## Engine 1: Application Shell & Orchestration Engine (`APP`)

পুরো অ্যাপকে চালু করে, সব ইঞ্জিনকে একসাথে জোড়া দেয়, কখন ছবি আঁকা হবে ঠিক করে এবং অ্যাপটিকে ইনস্টলযোগ্য ও অফলাইন-সহনশীল রাখে।

- README-র অংশ: "পেজে যা আছে · চালানো (শুধু মালিকের জন্য) · ফাইল"
- Tests: `tests/resume.test.js`, `tests/regressions.test.js`

### Module: App Page & Startup Module

1. **Application Page Shell**
   - Feature ID: `APP-001`
   - Engine › Module: Application Shell & Orchestration Engine › App Page & Startup Module
   - File: `index.html`
   - কাজ: অ্যাপের একমাত্র পেজ। এতে তিনটি অংশ: টাইটেল বার (BTCUSDT + Pop out বোতাম), Trading Sessions-এর ঘর এবং M5 চার্টের ঘর (Chart Board)।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: `APP-002` Application Bootstrap & Feed Wiring, `APP-010` Application Stylesheet

2. **Application Bootstrap & Feed Wiring**
   - Feature ID: `APP-002`
   - Engine › Module: Application Shell & Orchestration Engine › App Page & Startup Module
   - File: `src/main.js`
   - কাজ: অ্যাপের কেন্দ্র। সব Feed ও ইঞ্জিন একবার করে তৈরি করে, কে কার ডেটা পড়বে তা জোড়া দেয়, তারপর Market Feed, M1/M15 Feed ও Futures Feed চালু করে।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: `MDT-004` Market Feed Manager, `MDT-016` M1 & M15 Candle Feed, `MDT-017` Binance USD-M Futures Volume Feed, `APP-004` Adaptive Render Loop
   - Used by: `APP-001`, `APP-005`
   - Note: নতুন কোনো ইঞ্জিন যোগ করতে হলে এই ফাইলেই জোড়া দিতে হয়।

3. **Central Configuration**
   - Feature ID: `APP-003`
   - Engine › Module: Application Shell & Orchestration Engine › App Page & Startup Module
   - File: `src/config.js` (`CONFIG`, `TIMEFRAMES`, `CHART_CANDLES`, `timeframe`)
   - কাজ: মূল সেটিং এক জায়গায়: প্রতীক BTCUSDT, Binance-এর REST ও WebSocket ঠিকানা, ডেটা "পুরোনো" ধরার সীমা ৫ সেকেন্ড, M5-এর ১০০০ ক্যান্ডেল, ভাসমান চার্টে সর্বোচ্চ ৬০ ক্যান্ডেল।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: নেই
   - Used by: `MDT-001`, `MDT-003`

4. **Core Time & Kline Utilities**
   - Feature ID: `APP-009`
   - Engine › Module: Application Shell & Orchestration Engine › App Page & Startup Module
   - File: `src/core/utils.js` (`secondStart`, `parseKline`, `candleStart`)
   - কাজ: ছোট সাধারণ কাজ: Binance-এর kline সারিকে ক্যান্ডেলে বদলানো এবং কোনো সময় কোন ক্যান্ডেলের ভেতরে পড়ে তা বের করা।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: নেই
   - 🔒 Frozen: `src/core/utils.js`

### Module: Rendering Control Module

5. **Adaptive Render Loop**
   - Feature ID: `APP-004`
   - Engine › Module: Application Shell & Orchestration Engine › Rendering Control Module
   - File: `src/ui/renderLoop.js` (`RenderLoop`)
   - কাজ: ছবি সেকেন্ডে প্রায় দুবার আঁকে। লাইভ ট্রেড এলে (শেষ আঁকা ৫০০ ms পুরোনো হলে) সাথে সাথে, অন্য পরিবর্তনে ৪০০ ms-এর মধ্যে। ফোন timer ধীর করলেও ছবি চলতে থাকে।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: `MDT-004` Market Feed Manager
   - Used by: `APP-002`

6. **Shared Picture Model Builder**
   - Feature ID: `APP-005`
   - Engine › Module: Application Shell & Orchestration Engine › Rendering Control Module
   - File: `src/main.js` (`pipModel`, `sharedModel`, `boardModel`, `patternsNow`)
   - কাজ: সব ইঞ্জিনের এই মুহূর্তের ফল এক জায়গায় করে একটি "ছবির মডেল" বানায়। ভাসমান উইন্ডো ও ড্যাশবোর্ড ১৫০ ms-এর মধ্যে আঁকলে একই মডেল ব্যবহার করে, তাই দুই জায়গায় কখনো দুই কথা দেখায় না।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: `APP-002` Application Bootstrap & Feed Wiring, `APP-006` Live Data Gate, `MDT-012` M5 Timeframe Engine (Running Candle Sync)
   - Used by: `PIC-001`, `BRD-001`, `WIN-003`

7. **Live Data Gate**
   - Feature ID: `APP-006`
   - Engine › Module: Application Shell & Orchestration Engine › Rendering Control Module
   - File: `src/main.js` (`isLive`, `m5Candles`)
   - কাজ: ডেটা সত্যিই লাইভ কি না ঠিক করে: সংযুক্ত, sync হয়েছে, শেষ ৫ সেকেন্ডে ট্রেড এসেছে এবং চলতি ক্যান্ডেল আছে। না হলে ছবি ঝাপসা হয়, আর যেসব ইঞ্জিন লাইভ ডেটা চায় সেগুলো চুপ থাকে।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: `MDT-007` Stale Data Detector, `MDT-012` M5 Timeframe Engine (Running Candle Sync)
   - Used by: `APP-005`, `PIC-004`

### Module: Install & Offline Module

8. **Offline App Shell Cache (Service Worker)**
   - Feature ID: `APP-007`
   - Engine › Module: Application Shell & Orchestration Engine › Install & Offline Module
   - File: `sw.js`
   - কাজ: অ্যাপের কোড-ফাইল ব্রাউজারে জমা রাখে (আগে নেটওয়ার্ক, না পেলে জমা কপি), তাই নেট দুর্বল হলেও অ্যাপ খোলে। বাজারের ডেটা কখনো জমা রাখে না। নতুন সংস্করণে পুরোনো জমা মুছে দেয়।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: নেই
   - Note: src-এ নতুন ফাইল যোগ হলে SHELL তালিকায় নাম যোগ ও CACHE সংস্করণ (এখন btc-candle-v143) বাড়াতে হয়।

9. **Installable PWA Manifest**
   - Feature ID: `APP-008`
   - Engine › Module: Application Shell & Orchestration Engine › Install & Offline Module
   - Files:
     - `manifest.webmanifest`
     - `icon.svg`
   - কাজ: ফোন বা কম্পিউটারে অ্যাপটি "Install" করে আলাদা অ্যাপের মতো খোলার ব্যবস্থা (নাম, আইকন, রং)।
   - Status: ✅ Active (অ্যাপে চালু)
   - Depends on: নেই

10. **Application Stylesheet**
    - Feature ID: `APP-010`
    - Engine › Module: Application Shell & Orchestration Engine › Install & Offline Module
    - File: `styles.css`
    - কাজ: পেজের চেহারা: উইন্ডো, টাইটেল বার, সেশন কার্ড, চার্টের ঘর, "সর্বশেষে ফেরা" বোতাম, আর ফোন ও PiP-এর আলাদা সাজ।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: নেই
    - Used by: `APP-001`

---

## Engine 2: Market Data Engine (`MDT`)

Binance থেকে লাইভ ট্রেড ও ক্যান্ডেল আনে, ফাঁক পূরণ করে, ঘড়ি মেলায় এবং সব ইঞ্জিনকে একই পরিষ্কার ডেটা দেয়।

- README-র অংশ: "ডেটা"
- Tests: `tests/data.test.js`, `tests/persistence.test.js`, `tests/resume.test.js`, `tests/timeframes.test.js`, `tests/structureFeed.test.js`, `tests/futuresFeed.test.js`, `tests/regressions.test.js`

### Module: Exchange Connection Module

11. **Binance REST Client with Host Failover**
    - Feature ID: `MDT-001`
    - Engine › Module: Market Data Engine › Exchange Connection Module
    - File: `src/data/rest.js` (`getJson`, `serverTime`, `REST_TIMEOUT_MS`)
    - কাজ: Binance-এর public API থেকে (key ছাড়া) তথ্য আনে। ১২ সেকেন্ডে উত্তর না এলে পরের ঠিকানায় চেষ্টা করে। Rate limit এলে অন্য ঠিকানায় চাপ দেয় না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `APP-003` Central Configuration
    - Used by: `MDT-002`, `MDT-005`

12. **Historical Kline Downloader**
    - Feature ID: `MDT-002`
    - Engine › Module: Market Data Engine › Exchange Connection Module
    - Files:
      - `src/data/rest.js` (`klines`, `klineRange`)
      - `src/core/utils.js` (`parseKline`)
    - কাজ: যেকোনো টাইমফ্রেমের বন্ধ ক্যান্ডেল নামায়; বেশি লাগলে ১০০০টি করে ভাগে ভাগে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-001` Binance REST Client with Host Failover
    - Used by: `MDT-010`, `MDT-013`, `MDT-015`, `MDT-016`, `WHL-001`, `TEN-010`, `CHN-005`
    - 🔒 Frozen: `src/core/utils.js`

13. **Live aggTrade WebSocket Stream**
    - Feature ID: `MDT-003`
    - Engine › Module: Market Data Engine › Exchange Connection Module
    - File: `src/data/socket.js` (`MarketSocket`, `streamPath`)
    - কাজ: একটিমাত্র WebSocket দিয়ে প্রতিটি লাইভ ট্রেড শোনে। কেটে গেলে নিজে আবার জোড়ে (১ থেকে ৩০ সেকেন্ড পর্যন্ত বাড়ানো অপেক্ষা), ১৫ সেকেন্ড চুপ থাকলে নতুন করে সংযোগ নেয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `APP-003` Central Configuration
    - Used by: `MDT-004`, `MDT-018`, `MDT-006`, `MDT-007`, `MDT-008`, `PIC-006`

14. **Market Feed Manager**
    - Feature ID: `MDT-004`
    - Engine › Module: Market Data Engine › Exchange Connection Module
    - File: `src/data/marketData.js` (`MarketDataManager`)
    - কাজ: পুরো বাজার-ডেটার ম্যানেজার: WebSocket, সার্ভার-ঘড়ি, সেকেন্ড-ভাণ্ডার ও M5 ইঞ্জিন চালু রাখে এবং প্রতিটি ট্রেড সবার কাছে পৌঁছে দেয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-003` Live aggTrade WebSocket Stream, `MDT-005` Exchange Server Clock Synchronizer, `MDT-006` Trade De-duplication & Gap Detection, `MDT-010` 1-Second Bar Store with Backfill, `MDT-012` M5 Timeframe Engine (Running Candle Sync)
    - Used by: `APP-002`, `APP-004`

15. **Wake-up & Resume Reconnect**
    - Feature ID: `MDT-018`
    - Engine › Module: Market Data Engine › Exchange Connection Module
    - Files:
      - `src/data/marketData.js` (`start`)
      - `src/data/socket.js` (`wake`)
    - কাজ: ফোন ঘুম থেকে উঠলে, পেজে ফিরলে বা নেট ফিরলে দেরি না করে সাথে সাথে সংযোগ ও ঘড়ি ঠিক করে; পেজ ছাড়ার সময় সেকেন্ডগুলো জমা করে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-003` Live aggTrade WebSocket Stream, `MDT-005` Exchange Server Clock Synchronizer, `MDT-011` IndexedDB Persistent Cache with Memory Fallback

### Module: Clock & Trade Integrity Module

16. **Exchange Server Clock Synchronizer**
    - Feature ID: `MDT-005`
    - Engine › Module: Market Data Engine › Clock & Trade Integrity Module
    - File: `src/data/marketData.js` (`CLOCK_AHEAD_MS`, `CLOCK_SLOW_MS`, `CLOCK_BAD_MS`, `CLOCK_MIN_GAP_MS`)
    - কাজ: আপনার যন্ত্রের ঘড়িকে Binance-এর ঘড়ির সাথে মেলায় (প্রতি ১০ মিনিটে, আর ঘড়ি ভুল মনে হলে তখনই)। তাই ক্যান্ডেল বন্ধ হওয়ার সময় সঠিক দেখায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-001` Binance REST Client with Host Failover
    - Used by: `MDT-004`, `MDT-018`, `MID-005`, `SMC-017`, `PIC-007`

17. **Trade De-duplication & Gap Detection**
    - Feature ID: `MDT-006`
    - Engine › Module: Market Data Engine › Clock & Trade Integrity Module
    - File: `src/data/marketData.js` (`lastAggId`)
    - কাজ: একই ট্রেড দুবার এলে বাদ দেয়; মাঝখানে ট্রেড হারালে তা ধরে ফেলে এবং চলতি ক্যান্ডেল নতুন করে গড়ায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-003` Live aggTrade WebSocket Stream, `MDT-012` M5 Timeframe Engine (Running Candle Sync)
    - Used by: `MDT-004`

18. **Stale Data Detector**
    - Feature ID: `MDT-007`
    - Engine › Module: Market Data Engine › Clock & Trade Integrity Module
    - Files:
      - `src/data/marketData.js` (`isStale`)
      - `src/config.js` (`staleMs`)
    - কাজ: সংযোগ থাকলেও ৫ সেকেন্ড কোনো ট্রেড না এলে ডেটাকে "পুরোনো" ধরে। ব্যাজের STALE অবস্থা এখান থেকেই।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-003` Live aggTrade WebSocket Stream
    - Used by: `APP-006`, `PIC-006`

### Module: One-Second Bar Module

19. **Live 1-Second Bar Builder**
    - Feature ID: `MDT-008`
    - Engine › Module: Market Data Engine › One-Second Bar Module
    - File: `src/data/barBuilder.js` (`SecondBarBuilder`)
    - কাজ: প্রতিটি ট্রেড থেকে ফাঁকহীন ১ সেকেন্ডের ক্যান্ডেল বানায়। চলতি M5 ক্যান্ডেল এগুলো থেকেই গড়ে ওঠে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-003` Live aggTrade WebSocket Stream
    - Used by: `MDT-009`, `MDT-010`, `MDT-012`, `MDT-014`

20. **Local Bar Aggregator**
    - Feature ID: `MDT-009`
    - Engine › Module: Market Data Engine › One-Second Bar Module
    - File: `src/data/barBuilder.js` (`aggregateBars`)
    - কাজ: ১ সেকেন্ডের বার জোড়া দিয়ে বড় ক্যান্ডেল বানায়, যাতে নতুন ক্যান্ডেলের শুরুতে Binance-কে আবার জিজ্ঞাসা করতে না হয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-008` Live 1-Second Bar Builder
    - Used by: `MDT-013`

21. **1-Second Bar Store with Backfill**
    - Feature ID: `MDT-010`
    - Engine › Module: Market Data Engine › One-Second Bar Module
    - File: `src/store/secondStore.js` (`SecondStore`, `SECOND_RETAIN_MS`, `FINAL_MS`)
    - কাজ: শেষ ১০ মিনিটের ১ সেকেন্ডের বার রেখে দেয়। রিলোড বা সংযোগ কাটার পরে শুধু হারানো সেকেন্ডগুলো নামায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-002` Historical Kline Downloader, `MDT-008` Live 1-Second Bar Builder, `MDT-011` IndexedDB Persistent Cache with Memory Fallback
    - Used by: `MDT-004`, `MDT-012`, `TLR-002`, `FLW-006`, `FLW-008`, `FTP-003`, `WHL-001`, `TCH-001`, `TEN-010`, `TEN-012`, `CHN-005`

22. **IndexedDB Persistent Cache with Memory Fallback**
    - Feature ID: `MDT-011`
    - Engine › Module: Market Data Engine › One-Second Bar Module
    - File: `src/store/db.js` (`openCache`, `MemoryBackend`)
    - কাজ: সেকেন্ডের বারগুলো ব্রাউজারের IndexedDB-তে রাখে; তা না পেলে (যেমন private mode) মেমরিতে, অ্যাপ তবু চলে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: নেই
    - Used by: `MDT-018`, `MDT-010`

### Module: M5 Candle Engine Module

23. **M5 Timeframe Engine (Running Candle Sync)**
    - Feature ID: `MDT-012`
    - Engine › Module: Market Data Engine › M5 Candle Engine Module
    - File: `src/data/timeframeEngine.js` (`TimeframeEngine`)
    - কাজ: সবসময় একটি সঠিক চলতি M5 ক্যান্ডেল ধরে রাখে। শুরুতে, ফাঁক পড়লে বা নতুন ক্যান্ডেলে জমা সেকেন্ড ও লাইভ ট্রেড মিলিয়ে আবার গড়ে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-008` Live 1-Second Bar Builder, `MDT-010` 1-Second Bar Store with Backfill, `MDT-014` Live Candle Session, `MDT-015` Per-Candle Context Builder
    - Used by: `APP-005`, `APP-006`, `MDT-004`, `MDT-006`, `PIC-006`, `PIC-008`

24. **Next-Candle Context Prefetch**
    - Feature ID: `MDT-013`
    - Engine › Module: Market Data Engine › M5 Candle Engine Module
    - File: `src/data/timeframeEngine.js` (`PREFETCH_MS`)
    - কাজ: ক্যান্ডেল বন্ধ হওয়ার আগের মিনিটেই পরের ক্যান্ডেলের ইতিহাস এনে রাখে, তাই নতুন ক্যান্ডেল শুরু হতে দেরি হয় না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-002` Historical Kline Downloader, `MDT-009` Local Bar Aggregator

25. **Live Candle Session**
    - Feature ID: `MDT-014`
    - Engine › Module: Market Data Engine › M5 Candle Engine Module
    - File: `src/session/candleSession.js` (`CandleSession`, `replay`)
    - কাজ: একটি চলতি ক্যান্ডেলের Open, High, Low ও শেষ দাম রাখে, সাথে ওই ক্যান্ডেল শুরুর আগের Structure, Range ও শেষ Breakout।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-008` Live 1-Second Bar Builder, `MDT-015` Per-Candle Context Builder
    - Used by: `MDT-012`, `VLT-003`, `ODD-001`, `PIC-008`

26. **Per-Candle Context Builder**
    - Feature ID: `MDT-015`
    - Engine › Module: Market Data Engine › M5 Candle Engine Module
    - Files:
      - `src/session/context.js` (`buildContext`)
      - `src/data/timeframeEngine.js` (`ctx`)
    - কাজ: প্রতি M5 ক্যান্ডেলে একবার ১০০০টি বন্ধ ক্যান্ডেল থেকে ভারী হিসাবগুলো করে রাখে: Structure, Range, Volatility, RSI, Trendline ও সব Pattern। ক্যান্ডেল চলাকালে এগুলো বদলায় না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-002` Historical Kline Downloader, `STR-001` Fractal Swing High/Low Detector, `RNG-001` Consolidation Range Detector, `VLT-001` Six-Level Volatility Classifier, `RSI-001` RSI 3 · 7 · 14 Calculator, `TLN-001` Micro-Trendline Finder, `PAT-001` Double Top Pattern, `PAT-003` Triple Top Pattern, `PAT-005` Head & Shoulders Top Pattern, `PAT-007` Bull Flag Pattern, `PAT-009` Bull Pennant Pattern, `PAT-011` Ascending Triangle Pattern, `CDL-001` Bullish Engulfing Candle, `CDL-003` Hammer Pin Bar
    - Used by: `MDT-012`, `MDT-014`, `STR-006`, `SCR-008`, `TLN-005`, `DIV-005`, `TRD-001`, `TRD-012`, `VLT-003`, `RSI-011`, `LVL-001`, `LVL-015`, `PAT-020`, `PAT-021`, `CDL-009`, `DIP-004`, `FIV-001`, `MID-004`, `EXM-001`, `PSC-011`, `SMC-025`, `TEN-001`, `TEN-004`, `TEN-008`, `TEN-009`, `CHN-005`

### Module: Secondary Candle Feeds Module

27. **M1 & M15 Candle Feed**
    - Feature ID: `MDT-016`
    - Engine › Module: Market Data Engine › Secondary Candle Feeds Module
    - File: `src/data/structureFeed.js` (`StructureFeed`, `mergeCandles`, `candlesWanted`, `STRUCTURE_CANDLES`, `STRUCTURE_AFTER_CLOSE_MS`)
    - কাজ: M1 ও M15-এর শেষ ৯৯৯টি বন্ধ ক্যান্ডেল রাখে; প্রতিটি ক্লোজের ১.৫ সেকেন্ড পরে শুধু নতুনগুলো আনে। প্রায় সব ইঞ্জিন M1/M15 এখান থেকেই পড়ে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-002` Historical Kline Downloader, `STR-001` Fractal Swing High/Low Detector
    - Used by: `APP-002`, `STR-006`, `SCR-008`, `RGR-001`, `TLR-001`, `TLR-002`, `DIV-005`, `TRD-001`, `TRD-012`, `RSI-011`, `FLW-001`, `FLW-008`, `LVL-001`, `LVL-003`, `LVL-005`, `LVL-007`, `LVL-015`, `DIP-001`, `DIP-004`, `FIV-001`, `FIV-004`, `ABS-002`, `TCH-001`, `BRK-002`, `LIQ-001`, `OVH-001`, `PSC-011`, `SMC-005`, `SMC-012`, `SMC-018`, `SMC-025`, `FTP-003`, `TEN-004`, `TEN-006`, `TEN-007`, `TEN-012`, `CHN-005`

28. **Binance USD-M Futures Volume Feed**
    - Feature ID: `MDT-017`
    - Engine › Module: Market Data Engine › Secondary Candle Feeds Module
    - File: `src/data/futuresFeed.js` (`FuturesFeed`, `futuresKlines`, `FUTURES_REST`, `FUTURES_WS`)
    - কাজ: BTCUSDT Futures-এর শুধু Volume আনে (শুরুতে ২টি অনুরোধ, তারপর একটি WebSocket)। কেবল Volume Intelligence ইঞ্জিন এটি ব্যবহার করে।
    - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
    - Depends on: নেই
    - Used by: `APP-002`, `FLW-007`, `FLW-008`
    - Note: fapi.binance.com কিছু দেশে বন্ধ (HTTP 451); তখন অ্যাপ শুধু Spot Volume দিয়ে চলে।

---

## Engine 3: Trading Sessions Engine (`SES`)

ঘড়ি দেখে বলে এখন কোন ফরেক্স সেশন চলছে। বাজারের ডেটা লাগে না।

- README-র অংশ: "পেজে যা আছে (১)"
- Tests: `tests/tradingSessions.test.js`, `tests/sessionBar.test.js`

### Module: Session Clock Module

29. **Trading Session Definitions (Asian, London, New York)**
    - Feature ID: `SES-001`
    - Engine › Module: Trading Sessions Engine › Session Clock Module
    - File: `src/session/tradingSessions.js` (`SESSIONS`)
    - কাজ: তিনটি সেশনের সময় নিজ নিজ শহরের ঘড়িতে: Asian 09:00–18:00 Tokyo, London 08:00–17:00, New York 08:00–17:00; সাথে প্রত্যাশিত ওঠানামার মাত্রা।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: নেই
    - Used by: `SES-003`

30. **Daylight-Saving-Aware Time Conversion**
    - Feature ID: `SES-002`
    - Engine › Module: Trading Sessions Engine › Session Clock Module
    - File: `src/session/tradingSessions.js` (`zonedParts`, `zonedTime`)
    - কাজ: প্রতিটি শহরের summer time নিজে থেকে ধরে সেশনের আসল সময় বের করে, তাই হাতে কিছু বদলাতে হয় না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: নেই
    - Used by: `SES-003`, `EVT-001`, `SMC-014`

31. **Session Instance Calculator**
    - Feature ID: `SES-003`
    - Engine › Module: Trading Sessions Engine › Session Clock Module
    - File: `src/session/tradingSessions.js` (`sessionInstances`)
    - কাজ: যেকোনো দুই সময়ের মাঝে কোন কোন সেশন পড়ে তার তালিকা দেয় (সোম থেকে শুক্র)। Key Level ও SMC ইঞ্জিনও সেশনের High/Low বের করতে এটি ব্যবহার করে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SES-001` Trading Session Definitions (Asian, London, New York), `SES-002` Daylight-Saving-Aware Time Conversion
    - Used by: `SES-004`, `SES-005`, `SES-007`, `LVL-004`, `SMC-005`, `SMC-014`, `SMC-015`

32. **London–New York Overlap Detector**
    - Feature ID: `SES-004`
    - Engine › Module: Trading Sessions Engine › Session Clock Module
    - File: `src/session/tradingSessions.js` (`overlapInstances`, `OVERLAP`)
    - কাজ: London ও New York একসাথে খোলা থাকার সময় ধরে; এই সময় দাম সাধারণত সবচেয়ে বেশি নড়ে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SES-003` Session Instance Calculator
    - Used by: `SES-005`, `SES-007`

33. **Current Session State Resolver**
    - Feature ID: `SES-005`
    - Engine › Module: Trading Sessions Engine › Session Clock Module
    - File: `src/session/tradingSessions.js` (`sessionState`, `QUIET`, `WEEKEND`)
    - কাজ: এখন কী চলছে বলে: Overlap, কোনো একটি সেশন, Off-session, নাকি Weekend; সাথে কত বাকি আর এরপর কোনটি খুলবে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SES-003` Session Instance Calculator, `SES-004` London–New York Overlap Detector
    - Used by: `SES-006`

### Module: Session Display Module

34. **Trading Sessions Bar**
    - Feature ID: `SES-006`
    - Engine › Module: Trading Sessions Engine › Session Display Module
    - Files:
      - `src/ui/sessionBar.js` (`SessionBar`)
      - `src/ui/icons.js` (`icon`)
    - কাজ: পেজের ওপরের কার্ড: চলতি সেশন, শুরু–শেষ, কত বাকি, অগ্রগতির দাগ, Volatility-র মাত্রা ও কী ধরনের চলন আশা করা যায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SES-005` Current Session State Resolver

35. **24-Hour Session Timeline**
    - Feature ID: `SES-007`
    - Engine › Module: Trading Sessions Engine › Session Display Module
    - Files:
      - `src/session/tradingSessions.js` (`sessionDay`)
      - `src/ui/sessionBar.js` (`SessionBar`)
    - কাজ: আপনার নিজের সময়ে পুরো দিনের ২৪ ঘণ্টার দাগে তিন সেশন, Overlap এবং "এখন" চিহ্ন দেখায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SES-003` Session Instance Calculator, `SES-004` London–New York Overlap Detector

---

## Engine 4: Market Structure Engine (E/I CHoCH & BOS) (`STR`)

বন্ধ ক্যান্ডেল থেকে বাজারের কাঠামো পড়ে: ছোট (Internal) ও বড় (External) সুইং ভাঙলে CHoCH বা BOS বলে। M1, M5 ও M15 একই নিয়মে।

- README-র অংশ: "E/I CHoCH ও BOS কীভাবে ধরা হয়"
- Tests: `tests/structureFeed.test.js`, `tests/pip.test.js`, `tests/regressions.test.js`

### Module: Structure Analysis Module

36. **Fractal Swing High/Low Detector**
    - Feature ID: `STR-001`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Analysis Module
    - File: `src/analyzers/structure.js` (`addFractalCandle`, `fractalStructure`, `INTERNAL_PIVOT`, `EXTERNAL_PIVOT`)
    - কাজ: সুইং High/Low খোঁজে। Internal (I): দুই পাশে ২টি করে ক্যান্ডেল (৫ ক্যান্ডেলের fractal)। External (E): দুই পাশে ১০টি করে (২১ ক্যান্ডেলের fractal)।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: নেই
    - Used by: `MDT-015`, `MDT-016`, `STR-002`, `STR-003`, `STR-006`, `SCR-001`, `TLN-001`, `TRD-007`, `PAT-001`, `PAT-002`, `PAT-003`, `PAT-004`, `PAT-005`, `PAT-006`, `PAT-007`, `PAT-008`, `PAT-009`, `PAT-010`, `PAT-011`, `PAT-012`, `PAT-013`, `PAT-014`, `PAT-015`
    - Note: চালের আসল High/Low না ভাঙা পর্যন্ত ভেতরের ছোট সুইং তার জায়গা নেয় না।
    - 🔒 Frozen: `src/analyzers/structure.js`

37. **CHoCH Detector (Change of Character)**
    - Feature ID: `STR-002`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Analysis Module
    - File: `src/analyzers/structure.js` (`structureBreak`)
    - কাজ: ক্যান্ডেল আগের দিকের উল্টো পাশের সুইং ভেঙে ক্লোজ করলে CHoCH: বাজার দিক ঘুরিয়েছে। শুধু উইক পার হলে গোনা হয় না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-001` Fractal Swing High/Low Detector
    - Used by: `STR-004`, `STR-005`, `STR-007`, `SCR-001`, `RNG-006`, `RNG-007`, `SMC-002`
    - 🔒 Frozen: `src/analyzers/structure.js`

38. **BOS Detector (Break of Structure)**
    - Feature ID: `STR-003`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Analysis Module
    - File: `src/analyzers/structure.js` (`structureBreak`)
    - কাজ: চলতি দিকেই চালের আসল High/Low ভেঙে ক্লোজ হলে BOS: দিক চলছে। একদম প্রথম ভাঙনও BOS।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-001` Fractal Swing High/Low Detector
    - Used by: `STR-004`, `STR-005`, `STR-007`, `SCR-001`, `SMC-002`
    - 🔒 Frozen: `src/analyzers/structure.js`

39. **Structure Whipsaw Counter**
    - Feature ID: `STR-004`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Analysis Module
    - File: `src/analyzers/structure.js` (`structureBreak`)
    - কাজ: মাঝে BOS ছাড়া পরপর কতটি CHoCH হলো গোনে। ২ বা বেশি হলে "দোলাচল", E/I কার্ডে `~` চিহ্ন।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-002` CHoCH Detector (Change of Character), `STR-003` BOS Detector (Break of Structure)
    - Used by: `STR-008`, `SCR-006`
    - 🔒 Frozen: `src/analyzers/structure.js`

40. **Break Age & Next-CHoCH Distance Reading**
    - Feature ID: `STR-005`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Analysis Module
    - File: `src/analyzers/structure.js` (`readingOf`, `lastRead`, `shownStructure`)
    - কাজ: ভাঙনটি কত ক্যান্ডেল আগের এবং পরের CHoCH হতে দাম আর কত ATR দূরে, তা মাপে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-002` CHoCH Detector (Change of Character), `STR-003` BOS Detector (Break of Structure), `RNG-002` Wilder ATR Series (Shared Yardstick)
    - Used by: `STR-008`
    - 🔒 Frozen: `src/analyzers/structure.js`

41. **Multi-Timeframe Structure Reader (M1, M5, M15)**
    - Feature ID: `STR-006`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Analysis Module
    - Files:
      - `src/analyzers/structure.js` (`structureOf`)
      - `src/data/structureFeed.js` (`StructureFeed`)
    - কাজ: একই নিয়মে M1, M5 ও M15-এর I ও E কাঠামো আলাদা আলাদা পড়ে। M5 আসে M5 ইঞ্জিন থেকে, বাকি দুটি নিজের Feed থেকে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-001` Fractal Swing High/Low Detector, `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed
    - Used by: `STR-007`, `STR-008`, `RSI-002`
    - 🔒 Frozen: `src/analyzers/structure.js`

### Module: Structure Display Module

42. **CHoCH/BOS Chart Lines & Labels**
    - Feature ID: `STR-007`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Display Module
    - Files:
      - `src/ui/structureDraw.js` (`structureLine`, `structureWords`, `lineSpan`, `STRUCTURE_STYLE`)
      - `src/ui/pipDraw.js` (`cardLines`, `structureLines`)
    - কাজ: M5 চার্টে I ও E-এর শেষ CHoCH ও BOS-এর লাইন আঁকে (সর্বোচ্চ ৪টি), পাশে `E CHoCH▲`, `I BOS▼` ধরনের লেখা। E টানা ও মোটা, I ড্যাশ ও সরু। ভাঙন চার্টের চেয়ে পুরোনো হলে বাঁ দিকে ছোট তীর।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-002` CHoCH Detector (Change of Character), `STR-003` BOS Detector (Break of Structure), `STR-006` Multi-Timeframe Structure Reader (M1, M5, M15)
    - Used by: `PAT-024`, `PIC-001`, `LAB-004`

43. **E/I Structure State Cards**
    - Feature ID: `STR-008`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Display Module
    - File: `src/ui/pipDraw.js` (`smcOf`)
    - কাজ: একদম নিচের লাইনের ছয়টি কার্ড: বাঁয়ে I-এর M1·M5·M15, ডানে E-এর M1·M5·M15। বাঁ অর্ধেক CHoCH (ফাঁপা △), ডান অর্ধেক BOS (ভরাট ▲); পাশে বয়স, নিচে পরের CHoCH থেকে দূরত্বের বার।
    - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
    - Depends on: `STR-004` Structure Whipsaw Counter, `STR-005` Break Age & Next-CHoCH Distance Reading, `STR-006` Multi-Timeframe Structure Reader (M1, M5, M15)
    - Used by: `STR-009`, `PIC-001`, `LAB-001`
    - Note: এখন দেখা যায় `MTR` মিটারে: সারি `I` ও `E`, M1 থেকে H4।

44. **Timeframe Agreement Pill**
    - Feature ID: `STR-009`
    - Engine › Module: Market Structure Engine (E/I CHoCH & BOS) › Structure Display Module
    - File: `src/ui/pipDraw.js` (`smcOf`)
    - কাজ: তিন টাইমফ্রেম (বা অন্তত M5 ও M15) একদিকে ঝুঁকলে কার্ডের পেছনে রঙিন পটভূমি দেয়; সবই BOS হলে গাঢ়, না হলে হালকা।
    - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
    - Depends on: `STR-008` E/I Structure State Cards
    - Used by: `PIC-001`
    - Note: এখন দেখা যায় `MTR` মিটারে: টেবিলের মাথার রঙ ও `ALL`।

---

## Engine 5: Structure Score Engine (`SCR`)

M1, M5 ও M15-এর সব CHoCH/BOS ওজন করে Bearish % ও Bullish % দেয়। এটি কাঠামোর ওজন, জেতার সম্ভাবনা নয়।

- README-র অংশ: "Structure Score (Bearish % ও Bullish %) কীভাবে হিসাব হয়"
- Tests: `tests/structureScore.test.js`, `tests/scoreFeed.test.js`, `tests/scorePip.test.js`

### Module: Break Weighting Module

45. **Structure Break Weight Table (W × ρ)**
    - Feature ID: `SCR-001`
    - Engine › Module: Structure Score Engine › Break Weighting Module
    - File: `src/analyzers/structureScore.js` (`SCORE`, `SCORE_SLOTS`)
    - কাজ: ছয় ঘরের (M1/M5/M15 × I/E) প্রতিটি ভাঙনের মূল ওজন। বড় টাইমফ্রেম ও External বেশি; BOS পুরো, CHoCH ০.৬০।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-001` Fractal Swing High/Low Detector, `STR-002` CHoCH Detector (Change of Character), `STR-003` BOS Detector (Break of Structure)
    - Used by: `SCR-002`, `SCR-003`, `SCR-004`, `SCR-005`, `SCR-006`, `SMC-002`

46. **Break Quality Factor (Q)**
    - Feature ID: `SCR-002`
    - Engine › Module: Structure Score Engine › Break Weighting Module
    - File: `src/analyzers/structureScore.js` (`quality`)
    - কাজ: ভাঙাটি কত জোরালো ছিল মাপে: ক্যান্ডেলের বডি, লেভেল থেকে কত দূরে ক্লোজ, Volume ও Taker কোন পক্ষে (০.৫ থেকে ১.৫)।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-001` Structure Break Weight Table (W × ρ)
    - Used by: `SCR-007`

47. **Break Life-Cycle Tracker (M)**
    - Feature ID: `SCR-003`
    - Engine › Module: Structure Score Engine › Break Weighting Module
    - File: `src/analyzers/structureScore.js` (`lifeOf`, `SCORE_STATES`)
    - কাজ: ভাঙার পরে কী হলো অনুসরণ করে: FRESH, ACCEPTED, RETEST_HELD, WEAKENING, FAILED, STRUCTURE_FAILURE, RECLAIMED, LEVEL_LOST। ব্যর্থ হলে ওজনের একাংশ উল্টো দিকে যায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-001` Structure Break Weight Table (W × ρ)
    - Used by: `SCR-007`

48. **Opposite Break Discount (U)**
    - Feature ID: `SCR-004`
    - Engine › Module: Structure Score Engine › Break Weighting Module
    - File: `src/analyzers/structureScore.js` (`itemsOf`)
    - কাজ: পরে উল্টো দিক ভাঙলে আগের ভাঙনের ওজন কমায় (উল্টো CHoCH ×০.৫, উল্টো BOS ×০.২)।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-001` Structure Break Weight Table (W × ρ)
    - Used by: `SCR-007`

49. **Break Context Factor (C)**
    - Feature ID: `SCR-005`
    - Engine › Module: Structure Score Engine › Break Weighting Module
    - File: `src/analyzers/structureScore.js` (`pullbackOf`, `itemsOf`)
    - কাজ: ভাঙনটি কোথায় দাঁড়িয়ে তা দেখে ওজন ০.৬–১.৪ গুণ করে: ভাঙা সুইং, ট্রেন্ড, Pullback-এর গভীরতা, I ও E-এর মিল।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-001` Structure Break Weight Table (W × ρ)
    - Used by: `SCR-007`

50. **Break Age Decay & Whipsaw Penalty (D × N)**
    - Feature ID: `SCR-006`
    - Engine › Module: Structure Score Engine › Break Weighting Module
    - File: `src/analyzers/structureScore.js` (`itemsOf`)
    - কাজ: পুরোনো ভাঙনের ওজন ধীরে কমায় (I ১২, E ৩০ ক্যান্ডেলে অর্ধেক) এবং দোলাচল বা দেরির ডেটায় আরও কমায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-001` Structure Break Weight Table (W × ρ), `STR-004` Structure Whipsaw Counter
    - Used by: `SCR-007`

### Module: Score Output Module

51. **Duplicate Move & Slot Cap Limiter**
    - Feature ID: `SCR-007`
    - Engine › Module: Structure Score Engine › Score Output Module
    - File: `src/analyzers/structureScore.js` (`sideTotal`)
    - কাজ: একই ১৫ মিনিটের একই চাল M1, M5, M15-এ বারবার গোনা ঠেকায় এবং প্রতি ঘরের সর্বোচ্চ ওজন বেঁধে দেয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-002` Break Quality Factor (Q), `SCR-003` Break Life-Cycle Tracker (M), `SCR-004` Opposite Break Discount (U), `SCR-005` Break Context Factor (C), `SCR-006` Break Age Decay & Whipsaw Penalty (D × N)
    - Used by: `SCR-008`

52. **Bullish % / Bearish % Calculator**
    - Feature ID: `SCR-008`
    - Engine › Module: Structure Score Engine › Score Output Module
    - Files:
      - `src/analyzers/structureScore.js` (`percents`, `scoreAt`)
      - `src/data/scoreFeed.js` (`ScoreFeed`)
    - কাজ: দুই পক্ষের যোগফল থেকে Bullish % ও Bearish % বানায়, যোগফল সবসময় ১০০। মিনিটে সর্বোচ্চ একবার বদলায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-007` Duplicate Move & Slot Cap Limiter, `MDT-016` M1 & M15 Candle Feed, `MDT-015` Per-Candle Context Builder
    - Used by: `SCR-009`, `SCR-010`, `SCR-011`, `SCR-012`, `SMC-025`, `RES-001`, `QAD-009`

53. **Evidence Strength Meter**
    - Feature ID: `SCR-009`
    - Engine › Module: Structure Score Engine › Score Output Module
    - File: `src/analyzers/structureScore.js` (`strengthStep`)
    - কাজ: প্রমাণ কতটা আছে তা ১ থেকে ৩ বারে বলে (কম, মাঝারি, বেশি)।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-008` Bullish % / Bearish % Calculator
    - Used by: `SCR-011`

54. **Leading Side Highlighter**
    - Feature ID: `SCR-010`
    - Engine › Module: Structure Score Engine › Score Output Module
    - File: `src/analyzers/structureScore.js` (`sideAhead`)
    - কাজ: যে দিক ৫৫%-এ পৌঁছায় তার কার্ডে হালকা আভা দেয়, ৫২%-এর নিচে নামলে সরায়; ঝিকমিক করে না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `SCR-008` Bullish % / Bearish % Calculator
    - Used by: `SCR-011`

55. **Structure Score Cards**
    - Feature ID: `SCR-011`
    - Engine › Module: Structure Score Engine › Score Output Module
    - File: `src/ui/scoreDraw.js` (`scoreCards`, `scoreOf`)
    - কাজ: E/I কার্ডের বাঁয়ে দুটি কার্ড আঁকে: বাঁয়ে Bearish % (▼ লাল), ডানে Bullish % (▲ সবুজ), মাঝে তিনটি প্রমাণের বার।
    - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
    - Depends on: `SCR-008` Bullish % / Bearish % Calculator, `SCR-009` Evidence Strength Meter, `SCR-010` Leading Side Highlighter
    - Used by: `PIC-001`, `LAB-002`
    - Note: এখন দেখা যায় `MTR` মিটারে: `I` · `E`-এর `ALL`।

56. **Structure Score Ledger (Debug)**
    - Feature ID: `SCR-012`
    - Engine › Module: Structure Score Engine › Score Output Module
    - Files:
      - `src/data/scoreFeed.js` (`explain`)
      - `src/analyzers/structureScore.js` (`scoreAt`)
    - কাজ: প্রতিটি ভাঙন কত পয়েন্ট দিল তার পূর্ণ খাতা। পর্দায় দেখায় না; পরীক্ষা ও debug-এর জন্য।
    - Status: 🟡 Active, কিন্তু পর্দায় দেখানো হয় না (Internal)
    - Depends on: `SCR-008` Bullish % / Bearish % Calculator

---

## Engine 6: Consolidation Range Engine (`RNG`)

M5-এর sideways জায়গা (Range) খোঁজে, তার POC বের করে এবং আসল ও ব্যর্থ Breakout আলাদা করে।

- README-র অংশ: "Range কীভাবে ধরা হয়"
- Tests: `tests/range.test.js`, `tests/pip.test.js`

### Module: Range Detection Module

57. **Consolidation Range Detector**
    - Feature ID: `RNG-001`
    - Engine › Module: Consolidation Range Engine › Range Detection Module
    - File: `src/analyzers/range.js` (`rangeAt`, `rangeStructure`, `RANGE_MIN`, `RANGE_MAX`, `RANGE_SIZE`, `RANGE_FLOOR`, `RANGE_SIDEWAYS`, `RANGE_SUPPORT`)
    - কাজ: শেষ ২ থেকে ১৪টি M5 ক্যান্ডেলের বডি পাশাপাশি আঁটসাঁট থাকলে তাকে Range ধরে। পাঁচটি শর্তই মিলতে হয়; উইক গোনা হয় না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
    - Used by: `MDT-015`, `RNG-003`, `RNG-004`, `RNG-006`, `RNG-008`, `RGR-001`, `LEN-002`, `LVL-009`, `LVL-015`
    - 🔒 Frozen: `src/analyzers/range.js`

58. **Wilder ATR Series (Shared Yardstick)**
    - Feature ID: `RNG-002`
    - Engine › Module: Consolidation Range Engine › Range Detection Module
    - File: `src/analyzers/range.js` (`atrSeries`, `RANGE_ATR`)
    - কাজ: ATR(14) হিসাব করে। প্রায় সব ইঞ্জিন দূরত্ব মাপতে এই একই ATR ব্যবহার করে, তাই শান্ত ও অস্থির বাজারে নিয়ম একই থাকে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: নেই
    - Used by: `STR-005`, `RNG-001`, `RNG-004`, `TLN-001`, `DIV-002`, `TRD-001`, `VLT-001`, `RSI-003`, `LVL-007`, `PAT-001`, `PAT-002`, `PAT-003`, `PAT-004`, `PAT-005`, `PAT-006`, `PAT-007`, `PAT-008`, `PAT-009`, `PAT-010`, `PAT-011`, `PAT-012`, `PAT-013`, `PAT-014`, `PAT-015`, `CDL-001`, `CDL-002`, `CDL-003`, `CDL-004`, `CDL-005`, `CDL-006`, `CDL-007`, `MID-004`, `PSC-006`, `PSC-009`, `SMC-001`
    - Note: এটি বদলালে প্রায় সব ইঞ্জিনের ফল বদলে যাবে।
    - 🔒 Frozen: `src/analyzers/range.js`

59. **Range Volume Profile & POC**
    - Feature ID: `RNG-003`
    - Engine › Module: Consolidation Range Engine › Range Detection Module
    - File: `src/analyzers/range.js` (`addVolume`, `pocBin`, `POC_BINS`)
    - কাজ: Range-এর ভেতরে কোন দামে সবচেয়ে বেশি লেনদেন হয়েছে (POC) বের করে, দামকে ২৪ ভাগ করে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-001` Consolidation Range Detector
    - Used by: `RNG-008`, `LVL-009`
    - 🔒 Frozen: `src/analyzers/range.js`

60. **Range Breakout Confirmation**
    - Feature ID: `RNG-004`
    - Engine › Module: Consolidation Range Engine › Range Detection Module
    - File: `src/analyzers/range.js` (`BREAK_MARGIN`, `BREAK_CLOSES`, `rangeStructure`)
    - কাজ: কিনারা থেকে ০.৫ ATR দূরে একটি ক্লোজ, বা বাইরে টানা ৩টি ক্লোজ হলে Breakout নিশ্চিত। কম হলে শুধু "ছোঁয়া"।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-001` Consolidation Range Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
    - Used by: `RNG-005`, `RNG-007`, `RNG-008`, `RNG-009`, `RNG-010`, `RGR-001`, `LVL-013`, `SMC-006`, `SND-002`
    - Note: `BREAK_MARGIN` ও `BREAK_CLOSES` Key Level (levels.js) এবং SMC-ও (smcLiquidity.js) ব্যবহার করে। মান বদলালে তিন জায়গায় প্রভাব পড়ে।
    - 🔒 Frozen: `src/analyzers/range.js`

61. **Failed Breakout Detector**
    - Feature ID: `RNG-005`
    - Engine › Module: Consolidation Range Engine › Range Detection Module
    - File: `src/analyzers/range.js` (`FAIL_WINDOW`, `FAIL_RUN`, `rangeStructure`)
    - কাজ: Breakout-এর ৩ ক্যান্ডেলের মধ্যে দাম ১ ATR না গিয়েই ফিরে এলে সেটিকে ব্যর্থ বলে; একই Range আবার চলতে থাকে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-004` Range Breakout Confirmation
    - Used by: `RNG-010`, `RGR-001`
    - 🔒 Frozen: `src/analyzers/range.js`

62. **CHoCH-Based Range Reset**
    - Feature ID: `RNG-006`
    - Engine › Module: Consolidation Range Engine › Range Detection Module
    - File: `src/analyzers/range.js` (`rangeStructure`)
    - কাজ: External CHoCH হলে আগের ট্রেন্ডের Range মুছে দেয়, নতুন ট্রেন্ডের প্রথম Range-গুলো রেখে দেয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `STR-002` CHoCH Detector (Change of Character), `RNG-001` Consolidation Range Detector
    - 🔒 Frozen: `src/analyzers/range.js`

63. **Range Breakout Counter (E/I)**
    - Feature ID: `RNG-007`
    - Engine › Module: Consolidation Range Engine › Range Detection Module
    - Files:
      - `src/analyzers/range.js` (`rangeStructure`)
      - `src/session/candleSession.js` (`breakouts`)
    - কাজ: শেষ E ও I CHoCH-এর পর কতটি ওপরে ও নিচে Breakout হলো গোনে।
    - Status: 🟡 Active, কিন্তু পর্দায় দেখানো হয় না (Internal)
    - Depends on: `RNG-004` Range Breakout Confirmation, `STR-002` CHoCH Detector (Change of Character)
    - Note: আগে E/I লাইনে `3/1` আকারে দেখানো হতো; এখন হিসাব চলে, পর্দায় দেখানো হয় না।
    - 🔒 Frozen: `src/analyzers/range.js`

### Module: Range Display Module

64. **Range Box Drawing**
    - Feature ID: `RNG-008`
    - Engine › Module: Consolidation Range Engine › Range Display Module
    - File: `src/ui/rangeDraw.js` (`rangeBack`, `rangeFront`, `rangeEdges`, `rangeScale`)
    - কাজ: চার্টে Range-কে রংভরা ঘর হিসেবে আঁকে। চলতিটি নীল; ভাঙাটি ওপরে ভাঙলে হালকা সবুজ, নিচে ভাঙলে হালকা লাল; ভেতরে Volume Profile ও POC-এর কাটা দাগ।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-001` Consolidation Range Detector, `RNG-003` Range Volume Profile & POC, `RNG-004` Range Breakout Confirmation
    - Used by: `RNG-009`, `RGR-003`, `PIC-001`

65. **Last Broken Range Blinking Border**
    - Feature ID: `RNG-009`
    - Engine › Module: Consolidation Range Engine › Range Display Module
    - File: `src/ui/rangeDraw.js` (`lastBroken`, `lastEdge`)
    - কাজ: সর্বশেষ ভাঙা Range-এর বর্ডার সেকেন্ডে সেকেন্ডে রং বদলায় (ওপরে ভাঙলে সবুজ–সাদা, নিচে লাল–সাদা), যাতে সহজে চোখে পড়ে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-004` Range Breakout Confirmation, `RNG-008` Range Box Drawing
    - Used by: `PIC-001`

66. **Breakout & Failed Breakout Marks**
    - Feature ID: `RNG-010`
    - Engine › Module: Consolidation Range Engine › Range Display Module
    - File: `src/ui/pipDraw.js` (`breakoutMark`)
    - কাজ: Breakout ক্যান্ডেলে ▲ / ▼ বসায়; Breakout ব্যর্থ হলে সেখানে ফাঁপা ধূসর △ / ▽।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-004` Range Breakout Confirmation, `RNG-005` Failed Breakout Detector
    - Used by: `PIC-001`

---

## Engine 7: M1 & M15 Range Rows Engine (`RGR`)

M1 ও M15-এর Range-এর খবর চার্টের ওপরে বাঁয়ে দুটি ছোট সারিতে বলে। M5 চার্টের ভেতরে M1/M15-এর কিছু আঁকা হয় না।

- README-র অংশ: "M1 ও M15-এর Range সারি কীভাবে পড়া হয়"
- Tests: `tests/rangeRowFeed.test.js`, `tests/rangeRow.test.js`

### Module: Range Rows Module

67. **M1 & M15 Range Status Feed**
    - Feature ID: `RGR-001`
    - Engine › Module: M1 & M15 Range Rows Engine › Range Rows Module
    - File: `src/data/rangeRowFeed.js` (`RangeRowFeed`, `rangeNews`)
    - কাজ: M5-এর একই Range ইঞ্জিন দিয়ে M1 ও M15-এর চলতি Range, শেষ Breakout ও ব্যর্থ Breakout বের করে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-001` Consolidation Range Detector, `RNG-004` Range Breakout Confirmation, `RNG-005` Failed Breakout Detector, `MDT-016` M1 & M15 Candle Feed
    - Used by: `RGR-002`, `RGR-003`, `LEN-002`

68. **Running-Candle Range Break Hint (BREAK?)**
    - Feature ID: `RGR-002`
    - Engine › Module: M1 & M15 Range Rows Engine › Range Rows Module
    - File: `src/data/rangeRowFeed.js` (`RANGE_ROW_HOLD`)
    - কাজ: চলতি ক্যান্ডেল এখনই বন্ধ হলে Range ভাঙত কি না আগাম জানায়, শেষে `?` দিয়ে (এখনো নিশ্চিত নয়)।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RGR-001` M1 & M15 Range Status Feed, `TLR-002` M1 & M15 Running Candle Builder
    - Used by: `RGR-003`

69. **M1 & M15 Range Rows Display**
    - Feature ID: `RGR-003`
    - Engine › Module: M1 & M15 Range Rows Engine › Range Rows Module
    - File: `src/ui/rangeRow.js` (`rangeRows`, `rangeRowsOf`, `RANGE_WORDS`, `ROW_NEW`)
    - কাজ: দুটি সারিতে `NEW`, `RANGE`, `BREAK?`, `NOW` বা `৫ AGO` ধরনের লেখা ও ছোট ঘর আঁকে।
    - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
    - Depends on: `RGR-001` M1 & M15 Range Status Feed, `RGR-002` Running-Candle Range Break Hint (BREAK?), `TLR-003` M1 & M15 Trendline Rows Display, `RNG-008` Range Box Drawing
    - Used by: `DIV-006`, `PIC-001`
    - Note: এখন দেখা যায় `MTR` মিটারে: সারি `RANGE`, M1 থেকে H4।

---

## Engine 8: Micro-Trendline Engine (M5) (`TLN`)

M5-এর ছোট চালের গায়ে তির্যক ট্রেন্ডলাইন নিজে খুঁজে আঁকে এবং ছোঁয়া, ভাঙা ও Retest অনুসরণ করে।

- README-র অংশ: "Micro-Trendline কীভাবে খোঁজা ও আঁকা হয়"
- Tests: `tests/trendlines.test.js`, `tests/trendlinePip.test.js`

### Module: Trendline Analysis Module

70. **Micro-Trendline Finder**
    - Feature ID: `TLN-001`
    - Engine › Module: Micro-Trendline Engine (M5) › Trendline Analysis Module
    - File: `src/analyzers/trendlines.js` (`trendlineHistory`, `bestLine`, `TL_SPAN`, `TL_SLOPE`, `TL_WICK`, `TL_LEG`)
    - কাজ: দুটি সুইং Low দিয়ে ওঠার Support লাইন, দুটি সুইং High দিয়ে নামার Resistance লাইন টানে। দুই বিন্দুর দূরত্ব ৫–৩৬ ক্যান্ডেল; মাঝে কোনো ক্লোজ লাইনের ওপারে থাকা চলবে না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick), `STR-001` Fractal Swing High/Low Detector
    - Used by: `MDT-015`, `TLN-002`, `TLR-001`, `SMC-025`, `LAB-009`

71. **Trendline Touch & Strength Grading**
    - Feature ID: `TLN-002`
    - Engine › Module: Micro-Trendline Engine (M5) › Trendline Analysis Module
    - File: `src/analyzers/trendlines.js` (`TL_TOUCH`, `TL_STRONG`, `step`)
    - কাজ: কতবার দাম লাইনে ছুঁয়ে ফিরেছে গোনে: ২ ছোঁয়া FORMING, ৩ ACTIVE, ৪ বা বেশি STRONG।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLN-001` Micro-Trendline Finder
    - Used by: `TLN-003`, `TLN-005`

72. **Trendline Break & False Break Detector**
    - Feature ID: `TLN-003`
    - Engine › Module: Micro-Trendline Engine (M5) › Trendline Analysis Module
    - File: `src/analyzers/trendlines.js` (`TL_BREAK`, `TL_BREAK_CLOSES`, `TL_FAIL`)
    - কাজ: ০.২৫ ATR ওপারে একটি ক্লোজ বা টানা ২টি ক্লোজে লাইন ভাঙে। ৩ ক্যান্ডেলে দাম ফিরে এলে সেটি মিথ্যা ভাঙা, লাইন আবার চলে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLN-002` Trendline Touch & Strength Grading
    - Used by: `TLN-004`, `TLN-005`

73. **Trendline Retest Detector**
    - Feature ID: `TLN-004`
    - Engine › Module: Micro-Trendline Engine (M5) › Trendline Analysis Module
    - File: `src/analyzers/trendlines.js` (`TL_RETEST`)
    - কাজ: আসল ভাঙার পর ১২ ক্যান্ডেলের মধ্যে দাম উল্টো পাশ থেকে লাইনে ফিরে এসে টিকে গেলে RETEST।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLN-003` Trendline Break & False Break Detector
    - Used by: `TLN-005`

74. **Trendline Display Selector**
    - Feature ID: `TLN-005`
    - Engine › Module: Micro-Trendline Engine (M5) › Trendline Analysis Module
    - Files:
      - `src/analyzers/trendlines.js` (`trendlineReading`, `scoreOf`, `TL_SHOW`, `TL_CHOP`, `efficiency`)
      - `src/data/trendlineFeed.js` (`TrendlineFeed`)
    - কাজ: চার্টে কোন লাইন দেখানো হবে বাছে: প্রতি পাশে সেরা ১টি, আর সর্বোচ্চ ১টি ভাঙা/Retest লাইন। এলোমেলো বাজারে FORMING লাইন লুকায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLN-002` Trendline Touch & Strength Grading, `TLN-003` Trendline Break & False Break Detector, `TLN-004` Trendline Retest Detector, `MDT-015` Per-Candle Context Builder
    - Used by: `TLN-006`, `TLN-007`, `TLR-001`, `SMC-019`

75. **Live Trendline Reaction Marks**
    - Feature ID: `TLN-006`
    - Engine › Module: Micro-Trendline Engine (M5) › Trendline Analysis Module
    - File: `src/analyzers/trendlines.js` (`liveOf`)
    - কাজ: চলতি ক্যান্ডেল লাইনে ছুঁচ্ছে, ফুটো করছে, ভাঙছে না Retest করছে তা এখনকার জন্য জানায় (ক্লোজ না হওয়া পর্যন্ত অনিশ্চিত)।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLN-005` Trendline Display Selector
    - Used by: `TLN-007`

### Module: Trendline Display Module

76. **Micro-Trendline Drawing**
    - Feature ID: `TLN-007`
    - Engine › Module: Micro-Trendline Engine (M5) › Trendline Display Module
    - File: `src/ui/trendDraw.js` (`trendBack`, `trendFront`, `trendlinesOf`, `TL_STYLE`)
    - কাজ: আকাশি-সবুজ তির্যক লাইন আঁকে: FORMING ড্যাশ, ACTIVE টানা, STRONG মোটা ও আভাসহ; প্রতি ছোঁয়ায় বিন্দু, ভাঙায় হীরা, Retest-এ বলয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLN-005` Trendline Display Selector, `TLN-006` Live Trendline Reaction Marks
    - Used by: `TLR-003`, `PIC-001`

---

## Engine 9: M1 & M15 Trendline Rows Engine (`TLR`)

M1 ও M15-এর Micro-Trendline-এর খবর চার্টের ওপরে বাঁয়ে দুটি লেখার সারিতে বলে।

- README-র অংশ: "M1 ও M15-এর Trendline সারি কীভাবে পড়া হয়"
- Tests: `tests/trendlineRowFeed.test.js`, `tests/trendlineRow.test.js`

### Module: Trendline Rows Module

77. **M1 & M15 Trendline Status Feed**
    - Feature ID: `TLR-001`
    - Engine › Module: M1 & M15 Trendline Rows Engine › Trendline Rows Module
    - File: `src/data/trendlineRowFeed.js` (`TrendlineRowFeed`, `TL_ROWS`)
    - কাজ: M5-এর একই Trendline ইঞ্জিন M1 ও M15-এর নিজের ক্যান্ডেলে চালায় এবং দাম লাইন থেকে কত ATR দূরে তা মাপে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLN-001` Micro-Trendline Finder, `TLN-005` Trendline Display Selector, `MDT-016` M1 & M15 Candle Feed, `TLR-002` M1 & M15 Running Candle Builder
    - Used by: `TLR-003`, `LEN-001`

78. **M1 & M15 Running Candle Builder**
    - Feature ID: `TLR-002`
    - Engine › Module: M1 & M15 Trendline Rows Engine › Trendline Rows Module
    - File: `src/data/trendlineRowFeed.js` (`runningCandle`, `TL_ROW_LAG_MS`)
    - কাজ: জমা ১ সেকেন্ডের বার থেকে M1 ও M15-এর চলতি ক্যান্ডেল গড়ে। Range সারি ও Divergence সারিও এটি ব্যবহার করে। মাঝে সেকেন্ড হারালে আন্দাজ করে না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `MDT-010` 1-Second Bar Store with Backfill, `MDT-016` M1 & M15 Candle Feed
    - Used by: `RGR-002`, `TLR-001`, `DIV-005`

79. **M1 & M15 Trendline Rows Display**
    - Feature ID: `TLR-003`
    - Engine › Module: M1 & M15 Trendline Rows Engine › Trendline Rows Module
    - File: `src/ui/trendlineRow.js` (`trendlineRows`, `trendlineRowsOf`, `TL_WORDS`, `tlWordOf`)
    - কাজ: দুটি সারি: ছোট চিহ্ন, এক শব্দ (`FORMING`, `ACTIVE`, `STRONG`, `BREAK`, `BROKEN`, `RETEST`, বা `TOUCH?` ধরনের), ছোঁয়ার সংখ্যা ও লাইন থেকে দূরত্ব।
    - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
    - Depends on: `TLR-001` M1 & M15 Trendline Status Feed, `TLN-007` Micro-Trendline Drawing
    - Used by: `RGR-003`, `LEN-003`, `PIC-001`, `LAB-009`
    - Note: এখন দেখা যায় `MTR` মিটারে: সারি `LINE`, M1 থেকে H4।

---

## Engine 10: Row Lean Engine (`LEN`)

চার্টের ওপরে বাঁয়ের চার সারি (M1/M15 Trendline ও Range) কোন দিকে কতটা ভারী তা তীর ও % দিয়ে বলে।

- README-র অংশ: "চার সারির তীর ও % (কে কোন দিকে) কীভাবে পড়া হয়"
- Tests: `tests/rowLean.test.js`

### Module: Row Lean Module

80. **Trendline Row Lean Calculator**
    - Feature ID: `LEN-001`
    - Engine › Module: Row Lean Engine › Row Lean Module
    - File: `src/analyzers/rowLean.js` (`trendlineLean`, `lineVoice`, `LEAN`)
    - কাজ: Trendline সারির লাইনগুলো টিকে আছে না ভেঙেছে তা দেখে Bullish % বানায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TLR-001` M1 & M15 Trendline Status Feed
    - Used by: `LEN-003`

81. **Range Row Lean Calculator**
    - Feature ID: `LEN-002`
    - Engine › Module: Row Lean Engine › Row Lean Module
    - Files:
      - `src/analyzers/rowLean.js` (`rangeLean`)
      - `src/data/rowLeanFeed.js` (`RowLeanFeed`, `rangeBox`)
    - কাজ: দাম Range-এর ভেতরে কোথায় (ওপরে না নিচে) তা দেখে Bullish % বানায়; Breakout পুরোনো হলে প্রভাব কমে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RGR-001` M1 & M15 Range Status Feed, `RNG-001` Consolidation Range Detector
    - Used by: `LEN-003`

82. **Row Lean Arrow & Percent Display**
    - Feature ID: `LEN-003`
    - Engine › Module: Row Lean Engine › Row Lean Module
    - File: `src/ui/rowLeanDraw.js` (`rowLean`, `rowLeanOf`, `LIT`)
    - কাজ: প্রতিটি সারির `M1`/`M15` লেখার বাঁয়ে তীর ও %। ৫৫% বা বেশি হলে সবুজ/লাল, কম হলে ধূসর।
    - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
    - Depends on: `LEN-001` Trendline Row Lean Calculator, `LEN-002` Range Row Lean Calculator, `TLR-003` M1 & M15 Trendline Rows Display
    - Used by: `DIV-006`, `PIC-001`
    - Note: % জেতার সম্ভাবনা নয়, সারির বর্তমান ঝোঁক। এখন দেখা যায় `MTR` মিটারে: সারি `LINE` ও `RANGE`-এর তীর ও %।

---

## Engine 11: Regular Divergence Engine (`DIV`)

M1, M5 ও M15-এ দাম ও ইন্ডিকেটরের অমিল (Regular Divergence) খুঁজে তিনটি সারিতে দেখায়।

- README-র অংশ: "M1, M5 ও M15-এর Divergence সারি কীভাবে পড়া হয়"
- Tests: `tests/divergence.test.js`, `tests/divergenceRow.test.js`

### Module: Divergence Analysis Module

83. **Regular Bullish/Bearish Divergence Detector**
    - Feature ID: `DIV-001`
    - Engine › Module: Regular Divergence Engine › Divergence Analysis Module
    - File: `src/analyzers/divergence.js` (`divergences`, `DIV`, `DIV_MIN`)
    - কাজ: দাম নতুন Low করলেও ইন্ডিকেটর উঁচু Low করলে Bullish; উল্টোটা Bearish। ৩টির অন্তত ২টি ইন্ডিকেটর একমত না হলে কিছু বলে না। Hidden Divergence খোঁজা হয় না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `DIV-002` Divergence Indicator Set (RSI, CVD, VOL, ADX)
    - Used by: `DIV-003`, `DIV-004`, `DIV-005`, `LAB-010`, `CHN-003`

84. **Divergence Indicator Set (RSI, CVD, VOL, ADX)**
    - Feature ID: `DIV-002`
    - Engine › Module: Regular Divergence Engine › Divergence Analysis Module
    - File: `src/analyzers/divergence.js` (`divSeries`)
    - কাজ: প্রতি টাইমফ্রেমে ৩টি ইন্ডিকেটর হিসাব করে: M1-এ RSI, CVD, VOL; M5 ও M15-এ RSI, CVD, ADX।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RSI-001` RSI 3 · 7 · 14 Calculator, `RNG-002` Wilder ATR Series (Shared Yardstick), `MID-004` App-Candle Indicator Calculator
    - Used by: `DIV-001`

85. **Divergence Clarity %**
    - Feature ID: `DIV-003`
    - Engine › Module: Regular Divergence Engine › Divergence Analysis Module
    - File: `src/analyzers/divergence.js` (`divergences`)
    - কাজ: Divergence কতটা স্পষ্ট তা % এ বলে (সর্বোচ্চ ৯৯)। এটি জেতার সম্ভাবনা নয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `DIV-001` Regular Bullish/Bearish Divergence Detector
    - Used by: `DIV-006`

86. **Divergence Confirmation & Expiry**
    - Feature ID: `DIV-004`
    - Engine › Module: Regular Divergence Engine › Divergence Analysis Module
    - File: `src/analyzers/divergence.js` (`divergences`)
    - কাজ: সুইংয়ের পর ২টি ক্যান্ডেল বন্ধ হলে নিশ্চিত (`sure`)। ২০ ক্যান্ডেল পরে, বা দাম ওই সুইং পেরোলে শেষ।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `DIV-001` Regular Bullish/Bearish Divergence Detector
    - Used by: `DIV-006`

87. **Three-Timeframe Divergence Feed**
    - Feature ID: `DIV-005`
    - Engine › Module: Regular Divergence Engine › Divergence Analysis Module
    - File: `src/data/divergenceFeed.js` (`DivergenceFeed`, `runningBar`, `DIV_ROWS`, `DIV_HOLD`)
    - কাজ: M1, M5 ও M15 প্রতিটির নিজের ক্যান্ডেল ও চলতি ক্যান্ডেল মিলিয়ে সর্বশেষ Divergence রাখে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `DIV-001` Regular Bullish/Bearish Divergence Detector, `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed, `TLR-002` M1 & M15 Running Candle Builder
    - Used by: `DIV-006`

88. **Divergence Rows Display**
    - Feature ID: `DIV-006`
    - Engine › Module: Regular Divergence Engine › Divergence Analysis Module
    - File: `src/ui/divergenceRow.js` (`divergenceRows`, `divergenceRowsOf`, `DIV_WORDS`)
    - কাজ: তিনটি সারি, যেমন `▲72% M1 [DIV 3/3] 11 AGO`। অনিশ্চিত হলে কাটা দাগের ঘর ও `NOW?`; না থাকলে `NO DIV`; নিচের উজ্জ্বল দাগ বয়সের সাথে ছোট হয়।
    - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
    - Depends on: `DIV-003` Divergence Clarity %, `DIV-004` Divergence Confirmation & Expiry, `DIV-005` Three-Timeframe Divergence Feed, `RGR-003` M1 & M15 Range Rows Display, `LEN-003` Row Lean Arrow & Percent Display
    - Used by: `PIC-001`, `LAB-010`
    - Note: এখন দেখা যায় `MTR` মিটারে: `RETURN` দলের `DIV`।

---

## Engine 12: Trend Engine (ADX v2) (`TRD`)

M1, M5 ও M15-এর প্রতিটিতে তিন গভীরতার ট্রেন্ড (Micro, Middle, Main) মাপে, দিক কতটা নিশ্চিত বলে এবং একটি সিদ্ধান্ত দেয়: BULL SIDE ONLY, BEAR SIDE ONLY বা WAIT।

- README-র অংশ: "ট্রেন্ড ইঞ্জিন (ADX v2) কীভাবে মাপা হয়"
- Tests: `tests/trend.test.js`, `tests/trendSure.test.js`, `tests/m5CardsOnChart.test.js`

### Module: Trend Measurement Module

89. **Micro / Middle / Main Trend Detector**
    - Feature ID: `TRD-001`
    - Engine › Module: Trend Engine (ADX v2) › Trend Measurement Module
    - File: `src/analyzers/trend.js` (`trendHistory`, `TREND_DEPTHS`, `TREND_LENGTH`, `TREND_NOISE`)
    - কাজ: প্রতি টাইমফ্রেমে তিন গভীরতার ট্রেন্ড মাপে: Micro (EMA 4), Middle (EMA 13), Main (EMA 55)। শুধু বন্ধ ক্যান্ডেলে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick), `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed
    - Used by: `TRD-002`, `TRD-003`, `TRD-006`, `TRD-007`, `TRD-009`, `TRD-010`, `TRD-012`, `TRD-017`, `DIP-001`, `DIP-003`, `FIV-003`, `RES-006`, `LAB-003`
    - 🔒 Frozen: `src/analyzers/trend.js`

90. **Trend Strength Score & Levels**
    - Feature ID: `TRD-002`
    - Engine › Module: Trend Engine (ADX v2) › Trend Measurement Module
    - Files:
      - `src/analyzers/trendLife.js` (`strengthOf`)
      - `src/analyzers/trend.js` (`trendHistory`)
    - কাজ: প্রতিটি ট্রেন্ডের শক্তি ০–৯৯ এবং স্তর Weak, সাধারণ বা Strong। ট্রেন্ডহীন বাজারের তুলনায় মাপা, তাই শান্ত বা অস্থির বাজারে মান তুলনীয় থাকে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-001` Micro / Middle / Main Trend Detector
    - Used by: `TRD-003`
    - 🔒 Frozen: `src/analyzers/trendLife.js`, `src/analyzers/trend.js`

91. **Trend Life-Cycle Phases**
    - Feature ID: `TRD-003`
    - Engine › Module: Trend Engine (ADX v2) › Trend Measurement Module
    - File: `src/analyzers/trendLife.js` (`TREND_PHASES`, `TREND_RULES`, `nextState`)
    - কাজ: ট্রেন্ডের জীবনচক্রের আট অবস্থা ধরে: flat, forming, start, rising, steady, weakening, ending, end।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `TRD-002` Trend Strength Score & Levels
    - Used by: `TRD-004`, `TRD-005`, `TRD-009`, `TRD-014`, `TRD-015`, `TRD-017`
    - 🔒 Frozen: `src/analyzers/trendLife.js`

92. **FAST CHANGE Detector**
    - Feature ID: `TRD-004`
    - Engine › Module: Trend Engine (ADX v2) › Trend Measurement Module
    - Files:
      - `src/analyzers/trendLife.js` (`nextState`, `TREND_RULES`)
      - `src/ui/adxDraw.js` (`adxPlan`)
    - কাজ: Middle বা Main খুব দ্রুত দিক বদলালে FAST CHANGE বলে এবং চার্টে জোড়া তীর-চিহ্ন (chevron) দেয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-003` Trend Life-Cycle Phases
    - Used by: `TRD-015`
    - 🔒 Frozen: `src/analyzers/trendLife.js`

93. **Main Trend At-Risk Warning (Amber)**
    - Feature ID: `TRD-005`
    - Engine › Module: Trend Engine (ADX v2) › Trend Measurement Module
    - File: `src/analyzers/trendLife.js` (`atRisk`, `amberOf`)
    - কাজ: Main ট্রেন্ড শেষ হওয়ার ঝুঁকিতে এলে তার রং অ্যাম্বার করে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-003` Trend Life-Cycle Phases
    - Used by: `TRD-014`, `TRD-015`
    - 🔒 Frozen: `src/analyzers/trendLife.js`

94. **Running Candle Trend Preview**
    - Feature ID: `TRD-006`
    - Engine › Module: Trend Engine (ADX v2) › Trend Measurement Module
    - File: `src/analyzers/trend.js` (`trendAhead`)
    - কাজ: চলতি ক্যান্ডেল এখনই বন্ধ হলে M5-এর ট্রেন্ড কেমন হতো তা কাটা দাগে দেখায়; পাকা ফল নয়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-001` Micro / Middle / Main Trend Detector
    - Used by: `TRD-012`, `TRD-015`, `TRD-017`
    - 🔒 Frozen: `src/analyzers/trend.js`

### Module: Trend Certainty Module

95. **Trend Direction Certainty %**
    - Feature ID: `TRD-007`
    - Engine › Module: Trend Engine (ADX v2) › Trend Certainty Module
    - Files:
      - `src/analyzers/trendSure.js` (`measuresOf`, `chancesOf`, `sureSide`, `percent`)
      - `src/analyzers/trendSureTable.js`
      - `src/analyzers/trend.js` (`trendHistory`)
    - কাজ: ৮টি মাপ ও ৪০টি শেখা ছোট গাছ দিয়ে বলে ট্রেন্ডের দিকটি সত্যিই ওপরে বা নিচে হওয়ার সম্ভাবনা কত %।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `STR-001` Fractal Swing High/Low Detector
    - Used by: `TRD-008`, `TRD-010`, `TRD-011`, `TRD-016`, `LAB-005`
    - Note: trendSureTable.js শেখা টেবিল, হাতে বদলানোর নয়। % ট্রেড জেতার সম্ভাবনা নয়।
    - 🔒 Frozen: `src/analyzers/trendSure.js`, `src/analyzers/trendSureTable.js`, `src/analyzers/trend.js`

96. **CONFIRMED Trend Grade**
    - Feature ID: `TRD-008`
    - Engine › Module: Trend Engine (ADX v2) › Trend Certainty Module
    - File: `src/analyzers/trendSure.js` (`SURE_ON`, `SURE_GIVE`, `sureSide`)
    - কাজ: দিকের নিশ্চয়তা যথেষ্ট হলে (Micro ও Middle ৭৫%, Main ৬৯%) CONFIRMED দেয়; ১২ পয়েন্ট নামার আগে তা তোলে না, তাই ঝিকমিক করে না।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-007` Trend Direction Certainty %
    - Used by: `TRD-010`, `TRD-015`, `TRD-016`, `LAB-005`, `LAB-104`
    - Note: README-র মাপ: CONFIRMED জ্বলে ট্রেন্ডের পথের বড় অংশ পার হওয়ার পরে, তাই এটি আগাম সংকেত নয়।
    - 🔒 Frozen: `src/analyzers/trendSure.js`

### Module: Trend Decision Module

97. **Combined Trend Word**
    - Feature ID: `TRD-009`
    - Engine › Module: Trend Engine (ADX v2) › Trend Decision Module
    - File: `src/analyzers/trendBias.js` (`trendWord`)
    - কাজ: তিন গভীরতা মিলিয়ে এক শব্দ: TREND, PAUSE, PULLBACK, DEEP PULLBACK, SWING বা SIDEWAYS।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `TRD-003` Trend Life-Cycle Phases
    - Used by: `TRD-013`, `TRD-014`
    - 🔒 Frozen: `src/analyzers/trendBias.js`

98. **Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT)**
    - Feature ID: `TRD-010`
    - Engine › Module: Trend Engine (ADX v2) › Trend Decision Module
    - File: `src/analyzers/trendBias.js` (`trendBias`)
    - কাজ: M5 ও M15-এর ট্রেন্ড মিলিয়ে একটি উত্তর ও তার কারণ দেয় (M1 এতে গোনা হয় না)। RSI, DIP ও ৫ মিনিটের সংকেত এই দিকটি ব্যবহার করে।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `TRD-007` Trend Direction Certainty %, `TRD-008` CONFIRMED Trend Grade
    - Used by: `TRD-011`, `TRD-012`, `TRD-013`, `TRD-014`, `RSI-002`, `DIP-001`, `DIP-003`, `FIV-003`, `SND-004`, `RES-006`, `RES-010`
    - 🔒 Frozen: `src/analyzers/trendBias.js`

99. **70% Early Trend Hint**
    - Feature ID: `TRD-011`
    - Engine › Module: Trend Engine (ADX v2) › Trend Decision Module
    - File: `src/analyzers/trendBias.js` (`cardSteps`, `HINT_ON`)
    - কাজ: CONFIRMED হওয়ার আগেই নিশ্চয়তা ৭০%-এ পৌঁছালে কার্ডে আভাস দেয়, ৬৫%-এর নিচে নামলে সরায়।
    - Status: ✅ Active (অ্যাপে চালু)
    - Depends on: `TRD-007` Trend Direction Certainty %, `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT)
    - Used by: `TRD-012`, `TRD-014`, `SND-004`, `LAB-006`
    - 🔒 Frozen: `src/analyzers/trendBias.js`

100. **Trend Feed**
     - Feature ID: `TRD-012`
     - Engine › Module: Trend Engine (ADX v2) › Trend Decision Module
     - File: `src/data/trendFeed.js` (`TrendFeed`)
     - কাজ: M1, M5 ও M15-এর বন্ধ ক্যান্ডেল থেকে ট্রেন্ডের ফল একবার হিসাব করে রেখে দেয়; নিজে কোনো অনুরোধ করে না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed, `TRD-001` Micro / Middle / Main Trend Detector, `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `TRD-006` Running Candle Trend Preview, `TRD-011` 70% Early Trend Hint
     - Used by: `TRD-014`

101. **Trend Output API for Other Engines**
     - Feature ID: `TRD-013`
     - Engine › Module: Trend Engine (ADX v2) › Trend Decision Module
     - Files:
       - `src/analyzers/trendBias.js` (`trendOutput`)
       - `src/data/trendFeed.js` (`output`)
     - কাজ: ট্রেন্ডের পূর্ণ ফল একটি বদলানো-যায়-না (frozen) বস্তু হিসেবে দেয়, যাতে অন্য ইঞ্জিন পড়তে পারে।
     - Status: 🟡 Active, কিন্তু পর্দায় দেখানো হয় না (Internal)
     - Depends on: `TRD-009` Combined Trend Word, `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT)
     - Note: হিসাব চলে, কিন্তু src-এর কোনো ফাইল এখন output() ডাকে না; ভবিষ্যৎ ইঞ্জিনের জন্য প্রস্তুত।
     - 🔒 Frozen: `src/analyzers/trendBias.js`

### Module: Trend Display Module

102. **Trend Card Row**
     - Feature ID: `TRD-014`
     - Engine › Module: Trend Engine (ADX v2) › Trend Display Module
     - File: `src/ui/adxCard.js` (`trendOf`, `trendRow`, `TREND_H`)
     - কাজ: E/I লাইনের ঠিক ওপরের সারি: বাঁয়ে সিদ্ধান্ত ও কারণ (বা CONFIRMED), তারপর M1, M5 ও M15-এর চিপে তিনটি চিহ্ন, প্রতিটির পাশে তার ভরসার % ও এক শব্দ। M5-এর নিচে লাইন আরও ৩০ মিনিট টেকার % ও দাগ।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `TRD-011` 70% Early Trend Hint, `TRD-012` Trend Feed, `TRD-003` Trend Life-Cycle Phases, `TRD-005` Main Trend At-Risk Warning (Amber), `TRD-009` Combined Trend Word, `TRD-016` Trend Line Trust %, `TRD-017` Trend Line Outlook (30-Minute Life, Birth & Candle-Close Hold)
     - Used by: `PIC-001`, `LAB-003`
     - Note: এখন দেখা যায় `MTR` মিটারে: সারি `MICRO`, `MIDDLE`, `MAIN`, M1 থেকে H4।

103. **M5 Trend Lines on Chart (Micro, Middle, Main)**
     - Feature ID: `TRD-015`
     - Engine › Module: Trend Engine (ADX v2) › Trend Display Module
     - File: `src/ui/adxDraw.js` (`adxOf`, `adxPlan`, `adxLines`, `adxDots`, `adxPlace`, `adxNews`)
     - কাজ: M5 চার্টে তিনটি লাইন আঁকে: bullish হলে ক্যান্ডেলের নিচে, bearish হলে ওপরে। যত মোটা তত শক্তিশালী; CONFIRMED হলে সাদা মাঝখান, চলতি ক্যান্ডেলে কাটা দাগ, আর সেখানে দিক শুরু বা শেষ হলে ভরতে থাকা গোল।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `TRD-003` Trend Life-Cycle Phases, `TRD-004` FAST CHANGE Detector, `TRD-005` Main Trend At-Risk Warning (Amber), `TRD-006` Running Candle Trend Preview, `TRD-008` CONFIRMED Trend Grade, `TRD-017` Trend Line Outlook (30-Minute Life, Birth & Candle-Close Hold)
     - Used by: `TRD-016`, `PIC-001`, `LAB-004`
     - Note: এখন দেখা যায় `MTR` মিটারে: সারি `MICRO`, `MIDDLE`, `MAIN`-এর M5 কলাম।

413. **Trend Line Trust %**
     - Feature ID: `TRD-016`
     - Engine › Module: Trend Engine (ADX v2) › Trend Display Module
     - Files:
       - `src/analyzers/trust.js` (`trustOf`)
       - `src/ui/trendTrust.js` (`adxTrust`, `TRUST_SIZE`)
     - কাজ: মিটারের `MICRO`, `MIDDLE` ও `MAIN` সারিতে, M1 থেকে H4, ওই ট্রেন্ড এখন সত্যিই ওই দিকে থাকার সম্ভাবনা লেখে। M5-এর `MAIN`-এর নিচে ৩০ মিনিটের দাগ।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TRD-007` Trend Direction Certainty %, `TRD-008` CONFIRMED Trend Grade, `TRD-015` M5 Trend Lines on Chart (Micro, Middle, Main), `TRD-017` Trend Line Outlook (30-Minute Life, Birth & Candle-Close Hold)
     - Used by: `TRD-014`, `PIC-001`
     - Note: % ট্রেড জেতার সম্ভাবনা নয়। Sideways-এর % দেখানো হয় না, কারণ Main-এ সেটি বাড়িয়ে বলে।

414. **Trend Line Outlook (30-Minute Life, Birth & Candle-Close Hold)**
     - Feature ID: `TRD-017`
     - Engine › Module: Trend Engine (ADX v2) › Trend Display Module
     - File: `src/analyzers/trendSoon.js` (`soonOf`, `stayOf`, `SOON_CANDLES`)
     - কাজ: M5 Main-এর লাইন আরও ৩০ মিনিট টেকার সম্ভাবনা, দিক না থাকলে লাইন হওয়ার সম্ভাবনা, আর চলতি ক্যান্ডেলে দেখা নতুন দিক (বা দিক শেষ হওয়া) ক্যান্ডেল বন্ধ হলেও থাকার সম্ভাবনা হিসাব করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `TRD-003` Trend Life-Cycle Phases, `TRD-006` Running Candle Trend Preview
     - Used by: `TRD-014`, `TRD-015`, `TRD-016`
     - Note: লাইনের কথা বলে, দাম বা ট্রেডে লাভের নয়। শুধু পড়ে, ইঞ্জিনের কিছু বদলায় না। মাপা ফল: `mockups/line-future/README.md`।

---

## Engine 13: Market Volatility Engine (`VLT`)

বাজার এখন কতটা নড়ছে তা ছয় স্তরে বলে। এর কোনো দিক নেই।

- README-র অংশ: "Market Volatility কীভাবে মাপা হয়"
- Tests: `tests/volatility.test.js`

### Module: Volatility Module

104. **Six-Level Volatility Classifier**
     - Feature ID: `VLT-001`
     - Engine › Module: Market Volatility Engine › Volatility Module
     - File: `src/analyzers/volatility.js` (`volatilityHistory`, `levelOfPct`, `VOL_LEVELS`, `VOL_CUTS`)
     - কাজ: শেষ ১০০০ ক্যান্ডেলের তুলনায় এখনকার ATR কোথায় তা দেখে স্তর দেয়: QUIET, SLOW, NORMAL, ACTIVE, VOLATILE, WILD।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `VLT-002`, `VLT-003`, `VLT-004`

105. **Volatility Expansion / Contraction Detector**
     - Feature ID: `VLT-002`
     - Engine › Module: Market Volatility Engine › Volatility Module
     - File: `src/analyzers/volatility.js` (`bandTrend`, `VOL_BAND`, `VOL_FAST`, `VOL_SLOW`)
     - কাজ: ATR 5 ও ATR 30-এর অনুপাত দেখে বলে ওঠানামা বাড়ছে না কমছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `VLT-001` Six-Level Volatility Classifier
     - Used by: `VLT-004`

106. **Running Candle Volatility Burst**
     - Feature ID: `VLT-003`
     - Engine › Module: Market Volatility Engine › Volatility Module
     - File: `src/analyzers/volatility.js` (`volatilityNow`, `intensity`, `elapsedShare`, `VOL_NOW`)
     - কাজ: চলতি ক্যান্ডেল হঠাৎ বেশি ছুটলে ক্লোজের অপেক্ষা না করেই স্তর বাড়ায় এবং বিদ্যুৎ-চিহ্ন দেখায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `VLT-001` Six-Level Volatility Classifier, `MDT-014` Live Candle Session, `MDT-015` Per-Candle Context Builder
     - Used by: `VLT-004`

107. **Volatility Row Display (VOL)**
     - Feature ID: `VLT-004`
     - Engine › Module: Market Volatility Engine › Volatility Module
     - File: `src/ui/pipDraw.js` (`volLine`, `volOf`, `VOL_COLORS`)
     - কাজ: ওপরের সারিতে `M5` আর ব্যাজের মাঝে `VOL`, পাঁচটি বার, স্তরের নাম এবং বাড়া/কমার তীর। ডেটা না থাকলে `--`।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `VLT-001` Six-Level Volatility Classifier, `VLT-002` Volatility Expansion / Contraction Detector, `VLT-003` Running Candle Volatility Burst
     - Used by: `PIC-001`

---

## Engine 14: RSI Pullback Engine (`RSI`)

বড় দিকের ভেতরে M5-এর সাময়িক ফেরা (Pullback) কোথায় আছে আর ঘুরেছে কি না তা চারটি প্রশ্নে (SIDE, DIP, POWER, CANDLE) দেখায়।

- README-র অংশ: "RSI Pullback কীভাবে পড়া হয়"
- Tests: `tests/rsi.test.js`

### Module: Pullback Rules Module

108. **RSI 3 · 7 · 14 Calculator**
     - Feature ID: `RSI-001`
     - Engine › Module: RSI Pullback Engine › Pullback Rules Module
     - File: `src/analyzers/rsi.js` (`rsiSeries`, `rsiHistory`, `rsiReading`, `RSI_PERIODS`)
     - কাজ: Wilder-এর নিয়মে RSI 3, 7 ও 14 হিসাব করে। DIP, Divergence ও Midline-ও এই একই হিসাব ব্যবহার করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: নেই
     - Used by: `MDT-015`, `DIV-002`, `RSI-005`, `RSI-008`, `DIP-001`, `DIP-003`, `MID-004`, `MID-103`, `CHN-001`
     - 🔒 Frozen: `src/analyzers/rsi.js`

109. **Common Side Gate (SIDE)**
     - Feature ID: `RSI-002`
     - Engine › Module: RSI Pullback Engine › Pullback Rules Module
     - File: `src/analyzers/rsi.js` (`pullbackHistory`)
     - কাজ: প্রথম দরজা: ট্রেন্ড কার্ডের দিক ও M5-এর External Structure একমত কি না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `STR-006` Multi-Timeframe Structure Reader (M1, M5, M15)
     - Used by: `RSI-003`, `RSI-006`, `RSI-007`
     - 🔒 Frozen: `src/analyzers/rsi.js`

110. **Pullback Depth Gate (DIP)**
     - Feature ID: `RSI-003`
     - Engine › Module: RSI Pullback Engine › Pullback Rules Module
     - File: `src/analyzers/rsi.js` (`pullbackHistory`, `SETUP`)
     - কাজ: দ্বিতীয় দরজা: দাম চূড়া থেকে অন্তত ১ ATR ফিরেছে কি না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-002` Common Side Gate (SIDE), `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `RSI-004`, `RSI-005`, `RSI-006`, `RSI-007`, `RSI-009`
     - 🔒 Frozen: `src/analyzers/rsi.js`

111. **Turn Candle Gate (CANDLE)**
     - Feature ID: `RSI-004`
     - Engine › Module: RSI Pullback Engine › Pullback Rules Module
     - File: `src/analyzers/rsi.js` (`pullbackHistory`, `SETUP`)
     - কাজ: তৃতীয় দরজা: মূল দিকের পক্ষে একটি M5 ক্যান্ডেল বন্ধ হয়েছে কি না (বডি অন্তত ০.১ ATR)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-003` Pullback Depth Gate (DIP)
     - Used by: `RSI-006`, `RSI-007`
     - 🔒 Frozen: `src/analyzers/rsi.js`

112. **Pullback Power Score (POWER)**
     - Feature ID: `RSI-005`
     - Engine › Module: RSI Pullback Engine › Pullback Rules Module
     - File: `src/analyzers/rsi.js` (`scoreOf`, `SCORE`)
     - কাজ: ১৮ পয়েন্টের প্রমাণ-স্কোর: আগের চালের জোর, M15 ও M5-এর RSI, RSI-এর নামা ও ফেরা, সামনে জায়গা। পর্দায় শুধু LOW, HALF, ENOUGH।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-001` RSI 3 · 7 · 14 Calculator, `RSI-003` Pullback Depth Gate (DIP)
     - Used by: `RSI-006`, `RSI-007`
     - 🔒 Frozen: `src/analyzers/rsi.js`

### Module: Pullback States Module

113. **Pullback Setup Alert (BUY SETUP / SELL SETUP)**
     - Feature ID: `RSI-006`
     - Engine › Module: RSI Pullback Engine › Pullback States Module
     - File: `src/analyzers/rsi.js` (`pullbackHistory`, `SCORE`)
     - কাজ: তিন দরজা খোলা এবং স্কোর ৪ থেকে ৭ হলে "নিজে চার্ট দেখুন" বলে, চোখের চিহ্ন দিয়ে। এটি সংকেত নয়, সহকারী।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-002` Common Side Gate (SIDE), `RSI-003` Pullback Depth Gate (DIP), `RSI-004` Turn Candle Gate (CANDLE), `RSI-005` Pullback Power Score (POWER)
     - Used by: `RSI-010`, `RSI-011`, `LAB-007`
     - 🔒 Frozen: `src/analyzers/rsi.js`

114. **Pullback Turned Entry State**
     - Feature ID: `RSI-007`
     - Engine › Module: RSI Pullback Engine › Pullback States Module
     - File: `src/analyzers/rsi.js` (`pullbackHistory`, `ENTRY_STAYS`)
     - কাজ: তিন দরজা খোলা এবং স্কোর ৮ বা বেশি হলে `PULLBACK TURNED`। এক চূড়ায় সর্বোচ্চ একবার।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-002` Common Side Gate (SIDE), `RSI-003` Pullback Depth Gate (DIP), `RSI-004` Turn Candle Gate (CANDLE), `RSI-005` Pullback Power Score (POWER)
     - Used by: `RSI-008`, `RSI-010`, `RSI-011`, `RES-005`, `LAB-007`
     - Note: কোডের ভেতরে এর নাম `entry`। ৫ মিনিটের Up/Down পরীক্ষায় এটি পাস করেনি (research/rsi/README.md), তাই ঢোকার আদেশ নয়।
     - 🔒 Frozen: `src/analyzers/rsi.js`

115. **Post-Entry Momentum Monitor (MOMENTUM ON / WEAK)**
     - Feature ID: `RSI-008`
     - Engine › Module: RSI Pullback Engine › Pullback States Module
     - File: `src/analyzers/rsi.js` (`pullbackHistory`)
     - কাজ: ENTRY-র পরে RSI 7 এখনো ওই দিকে আছে কি না দেখে MOMENTUM ON বা MOMENTUM WEAK বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-007` Pullback Turned Entry State, `RSI-001` RSI 3 · 7 · 14 Calculator
     - 🔒 Frozen: `src/analyzers/rsi.js`

116. **Setup Cancellation Reasons**
     - Feature ID: `RSI-009`
     - Engine › Module: RSI Pullback Engine › Pullback States Module
     - Files:
       - `src/analyzers/rsi.js` (`pullbackHistory`, `SETUP`)
       - `src/ui/pipDraw.js` (`RSI_REASONS`)
     - কাজ: সেটআপ বাতিল হলে কারণ বলে: TOO DEEP (৪ ATR-এর বেশি), TOO LONG (২৪ ক্যান্ডেল পার), E TURNED, TREND TURNED।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-003` Pullback Depth Gate (DIP)
     - 🔒 Frozen: `src/analyzers/rsi.js`

117. **Running Candle Setup Preview (IF IT CLOSES)**
     - Feature ID: `RSI-010`
     - Engine › Module: RSI Pullback Engine › Pullback States Module
     - File: `src/analyzers/rsi.js` (`pullbackAhead`, `shownAt`)
     - কাজ: চলতি ক্যান্ডেল এভাবে বন্ধ হলে SETUP বা ENTRY হতো কি না আগাম দেখায়, কাটা দাগে ও ফাঁপা চিহ্নে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RSI-006` Pullback Setup Alert (BUY SETUP / SELL SETUP), `RSI-007` Pullback Turned Entry State
     - 🔒 Frozen: `src/analyzers/rsi.js`

### Module: Pullback Feed & Display Module

118. **RSI Pullback Feed**
     - Feature ID: `RSI-011`
     - Engine › Module: RSI Pullback Engine › Pullback Feed & Display Module
     - Files:
       - `src/data/rsiFeed.js` (`RsiFeed`)
       - `src/analyzers/rsi.js` (`rsiModel`)
     - কাজ: M5 ও M15-এর জমা ক্যান্ডেল মিলিয়ে RSI ইঞ্জিনের এখনকার ফল দেয়; নিজে কোনো অনুরোধ করে না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed, `RSI-006` Pullback Setup Alert (BUY SETUP / SELL SETUP), `RSI-007` Pullback Turned Entry State
     - Used by: `RSI-012`, `FLW-003`, `FLW-008`
     - 🔒 Frozen: `src/analyzers/rsi.js`

119. **RSI Pullback Row Display**
     - Feature ID: `RSI-012`
     - Engine › Module: RSI Pullback Engine › Pullback Feed & Display Module
     - File: `src/ui/pipDraw.js` (`rsiOf`, `rsiRow`, `rsiCells`, `RSI_STATES`)
     - কাজ: ট্রেন্ড কার্ডের ওপরের সারি: বাঁয়ে অবস্থা, তারপর SIDE, DIP, POWER, CANDLE চার ঘরে টিক, গোল বা ক্রস; কী বাকি তাও লেখে।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `RSI-011` RSI Pullback Feed
     - Used by: `PIC-001`, `LAB-007`
     - Note: এখন দেখা যায় `MTR` মিটারে: `POWER` দলের `RSI` ও `SETP`।

120. **RSI Feed Test Helpers (joinBars, structureBias)**
     - Feature ID: `RSI-013`
     - Engine › Module: RSI Pullback Engine › Pullback Feed & Display Module
     - File: `src/data/rsiFeed.js` (`joinBars`, `structureBias`)
     - কাজ: পুরোনো সাহায্যকারী ফাংশন; কোডেই লেখা আছে অ্যাপ এগুলো ব্যবহার করে না।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: নেই

---

## Engine 15: Volume Intelligence Engine (FLOW) (`FLW`)

RSI সেটআপের প্রতিটি ধাপে ক্রেতা ও বিক্রেতার জোর কত, তা ওই ঘণ্টার স্বাভাবিকের তুলনায় মাপে। নিজে কোনো BUY/SELL বলে না।

- README-র অংশ: "Volume Intelligence (FLOW) কীভাবে পড়া হয়"
- Tests: `tests/volume.test.js`, `tests/futuresFeed.test.js`

### Module: Volume Force Module

121. **Hour-Adjusted Normal Volume Baseline**
     - Feature ID: `FLW-001`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - File: `src/analyzers/volume.js` (`flowNormals`, `flowNormalAt`, `FLOW_SPAN`)
     - কাজ: শেষ ৭ দিনের M15 ও শেষ ৮ ঘণ্টা মিলিয়ে বের করে এই ঘণ্টায় স্বাভাবিক Volume কত।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-016` M1 & M15 Candle Feed
     - Used by: `FLW-002`, `FLW-005`, `ABS-001`

122. **Buyer / Seller Force Calculator**
     - Feature ID: `FLW-002`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - File: `src/analyzers/volume.js` (`flowForces`, `m5FromM1`)
     - কাজ: Taker Buy ও Taker Sell Volume-কে স্বাভাবিকের সাথে তুলনা করে দুই পক্ষের জোর দেয়, যেমন ×১.৪।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FLW-001` Hour-Adjusted Normal Volume Baseline
     - Used by: `FLW-003`, `FLW-006`, `FLW-007`

123. **Four-Part Setup Flow (PUSH · DIP · BACK · NOW)**
     - Feature ID: `FLW-003`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - File: `src/analyzers/volume.js` (`flowAt`, `flowHistory`, `flowMemories`)
     - কাজ: RSI সেটআপের চার ধাপে (আগের চাল, ফেরা, ঘোরা, এখন) আলাদা করে জোর মাপে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FLW-002` Buyer / Seller Force Calculator, `RSI-011` RSI Pullback Feed
     - Used by: `FLW-004`, `LAB-008`

124. **Flow Verdict Words**
     - Feature ID: `FLW-004`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - Files:
       - `src/analyzers/volume.js` (`flowModel`, `FLOW_CUTS`)
       - `src/ui/pipDraw.js` (`FLOW_WORDS`)
     - কাজ: জোর দেখে এক কথায় বলে: BUYERS HEAVY, SELLERS WEAKER, SELLERS ABSORBED, BUYERS RETURN, QUIET BUYING, BUYERS EASE, BOTH ASLEEP ইত্যাদি।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FLW-003` Four-Part Setup Flow (PUSH · DIP · BACK · NOW)
     - Used by: `FLW-009`

125. **Market Activity State (QUIET / NORMAL / BUSY MARKET)**
     - Feature ID: `FLW-005`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - File: `src/analyzers/volume.js` (`flowModel`, `FLOW_CUTS`)
     - কাজ: কোনো সেটআপ না থাকলে শেষ এক ঘণ্টায় বাজার কতটা ব্যস্ত তা বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FLW-001` Hour-Adjusted Normal Volume Baseline
     - Used by: `FLW-009`

126. **Running Candle Volume Pace**
     - Feature ID: `FLW-006`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - Files:
       - `src/analyzers/volume.js` (`flowPace`, `FLOW_FROM`)
       - `src/data/volumeFeed.js` (`FLOW_SECONDS_LAG_MS`)
     - কাজ: চলতি ক্যান্ডেলের Volume এই গতিতে চললে কত হতো তা জমা সেকেন্ড থেকে বের করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-010` 1-Second Bar Store with Backfill, `FLW-002` Buyer / Seller Force Calculator

127. **Spot + Futures Volume Merge**
     - Feature ID: `FLW-007`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - Files:
       - `src/data/volumeFeed.js` (`VolumeFeed`, `FLOW_FUTURES_MS`)
       - `src/data/futuresFeed.js` (`FuturesFeed`)
     - কাজ: Spot-এর সাথে Futures-এর Volume যোগ করে `SPOT+FUT` দেখায়; Futures না এলে শুধু `SPOT`।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MDT-017` Binance USD-M Futures Volume Feed, `FLW-002` Buyer / Seller Force Calculator
     - Note: Binance Futures যেখানে বন্ধ সেখানে শুধু Spot।

128. **Volume Feed**
     - Feature ID: `FLW-008`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - File: `src/data/volumeFeed.js` (`VolumeFeed`)
     - কাজ: সব Volume ডেটা জোড়া দিয়ে FLOW ইঞ্জিনের এখনকার ফল দেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-010` 1-Second Bar Store with Backfill, `MDT-016` M1 & M15 Candle Feed, `MDT-017` Binance USD-M Futures Volume Feed, `RSI-011` RSI Pullback Feed
     - Used by: `FLW-009`

129. **FLOW Row Display**
     - Feature ID: `FLW-009`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - File: `src/ui/pipDraw.js` (`flowOf`, `flowRow`, `flowCell`, `FLOW_SOURCES`)
     - কাজ: চার্টের ঠিক নিচের সারি: বাঁয়ে এক কথার ফল ও উৎস, তারপর PUSH, DIP, BACK, NOW চার ঘরে জোরের সংখ্যা ও মাপের দাগ।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `FLW-004` Flow Verdict Words, `FLW-005` Market Activity State (QUIET / NORMAL / BUSY MARKET), `FLW-008` Volume Feed
     - Used by: `PIC-001`, `LAB-008`
     - Note: এখন দেখা যায় `MTR` মিটারে: `MONEY` দলের `VOL`।

130. **Flow Baselines Class**
     - Feature ID: `FLW-010`
     - Engine › Module: Volume Intelligence Engine (FLOW) › Volume Force Module
     - File: `src/analyzers/volume.js` (`FlowBaselines`)
     - কাজ: FLOW-এর স্বাভাবিক মান রাখার সাহায্যকারী class; কোডেই লেখা আছে অ্যাপ এটি ব্যবহার করে না।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: নেই

---

## Engine 16: Key Level Engine (`LVL`)

দামের কাছের সবচেয়ে গুরুত্বপূর্ণ একটি লেভেল বেছে চার্টে একটিমাত্র বেগুনি লাইনে দেখায়।

- README-র অংশ: "Key Level (Importance) কীভাবে ধরা হয়"
- Tests: `tests/levels.test.js`, `tests/levelPip.test.js`

### Module: Level Candidates Module

131. **Multi-Timeframe Swing Levels (S5, S15, S60, S240)**
     - Feature ID: `LVL-001`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`swingsOf`, `groupCandles`, `candidates`)
     - কাজ: M5, M15, H1 ও H4-এর সুইং High/Low-কে সম্ভাব্য লেভেল ধরে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed
     - Used by: `LVL-002`, `LVL-010`, `DIP-001`, `LIQ-001`, `SMC-005`, `SMC-012`
     - 🔒 Frozen: `src/analyzers/levels.js`

132. **Equal Highs / Equal Lows (EQH, EQL)**
     - Feature ID: `LVL-002`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`candidates`, `EQ_ATR`)
     - কাজ: M15-এর প্রায় সমান দুটি সুইং High বা Low খোঁজে (০.২৫ ATR-এর মধ্যে, ৪ থেকে ৬০ ক্যান্ডেল দূরে)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-001` Multi-Timeframe Swing Levels (S5, S15, S60, S240)
     - Used by: `LVL-010`, `SMC-005`
     - 🔒 Frozen: `src/analyzers/levels.js`

133. **Previous Day High/Low & Day/Week Open (PDH, PDL, DO, WO)**
     - Feature ID: `LVL-003`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`candidates`)
     - কাজ: আগের দিনের High ও Low, আজকের ও এই সপ্তাহের খোলার দাম (UTC)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-016` M1 & M15 Candle Feed
     - Used by: `LVL-006`, `LVL-010`
     - 🔒 Frozen: `src/analyzers/levels.js`

134. **Session High/Low Levels (ASH, ASL, LOH, LOL, NYH, NYL)**
     - Feature ID: `LVL-004`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`candidates`)
     - কাজ: শেষ হওয়া Asian, London ও New York সেশনের High ও Low।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SES-003` Session Instance Calculator
     - Used by: `LVL-010`
     - 🔒 Frozen: `src/analyzers/levels.js`

135. **Daily Volume Profile & VWAP Levels (dPOC, dVAH, dVAL, nPOC, VWP)**
     - Feature ID: `LVL-005`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`volumeProfile`, `candidates`)
     - কাজ: আগের দিনের POC, VAH ও VAL, পুরোনো দিনের না-ছোঁয়া POC এবং আজকের VWAP।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-016` M1 & M15 Candle Feed
     - Used by: `LVL-010`, `MID-107`
     - 🔒 Frozen: `src/analyzers/levels.js`

136. **Daily Pivot Levels (P, R1, S1)**
     - Feature ID: `LVL-006`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`candidates`)
     - কাজ: আগের দিনের High, Low, Close থেকে Pivot P, R1 ও S1।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-003` Previous Day High/Low & Day/Week Open (PDH, PDL, DO, WO)
     - Used by: `LVL-010`
     - 🔒 Frozen: `src/analyzers/levels.js`

137. **M15 Zone Levels (OB, FVG, BRK)**
     - Feature ID: `LVL-007`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`zonesOf`)
     - কাজ: M15-এর Order Block, Fair Value Gap ও Breaker-এর যে কিনারা দাম আগে ছোঁবে, সেই দাম।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-016` M1 & M15 Candle Feed, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `LVL-010`
     - 🔒 Frozen: `src/analyzers/levels.js`

138. **Round Number Levels (R1K, R500)**
     - Feature ID: `LVL-008`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`niceStep`, `candidates`)
     - কাজ: হাজার ও পাঁচশোর গোল সংখ্যা।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: নেই
     - Used by: `LVL-010`
     - 🔒 Frozen: `src/analyzers/levels.js`

139. **Active Range Levels (rHI, rLO, rPC)**
     - Feature ID: `LVL-009`
     - Engine › Module: Key Level Engine › Level Candidates Module
     - File: `src/analyzers/levels.js` (`candidates`)
     - কাজ: M5-এর চলতি Range-এর High, Low ও POC। শুধু Range-এর কারণে হওয়া লেভেল একা দেখানো হয় না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-001` Consolidation Range Detector, `RNG-003` Range Volume Profile & POC
     - Used by: `LVL-010`
     - 🔒 Frozen: `src/analyzers/levels.js`

### Module: Level Grading Module

140. **Level Confluence Clustering**
     - Feature ID: `LVL-010`
     - Engine › Module: Key Level Engine › Level Grading Module
     - File: `src/analyzers/levels.js` (`buildBoard`, `CLUSTER_ATR`)
     - কাজ: ০.২ ATR-এর মধ্যে থাকা প্রার্থীদের এক লেভেলে মিলিয়ে দেয়, যাতে একই ঘটনা দুবার গোনা না হয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-001` Multi-Timeframe Swing Levels (S5, S15, S60, S240), `LVL-002` Equal Highs / Equal Lows (EQH, EQL), `LVL-003` Previous Day High/Low & Day/Week Open (PDH, PDL, DO, WO), `LVL-004` Session High/Low Levels (ASH, ASL, LOH, LOL, NYH, NYL), `LVL-005` Daily Volume Profile & VWAP Levels (dPOC, dVAH, dVAL, nPOC, VWP), `LVL-006` Daily Pivot Levels (P, R1, S1), `LVL-007` M15 Zone Levels (OB, FVG, BRK), `LVL-008` Round Number Levels (R1K, R500), `LVL-009` Active Range Levels (rHI, rLO, rPC)
     - Used by: `LVL-011`, `LVL-012`, `LVL-013`
     - 🔒 Frozen: `src/analyzers/levels.js`

141. **Level Importance Rating (1–3)**
     - Feature ID: `LVL-011`
     - Engine › Module: Key Level Engine › Level Grading Module
     - File: `src/analyzers/levels.js` (`buildBoard`)
     - কাজ: লেভেলের গুরুত্ব ১ থেকে ৩ দেয়। একাধিক স্বাধীন ধরন মিললে +১, আগে ভাঙা বা sweep হলে −১।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-010` Level Confluence Clustering
     - Used by: `LVL-014`
     - Note: এটি কতটা বড় তার মাপ, কতটা বাউন্স করবে তার নয়।
     - 🔒 Frozen: `src/analyzers/levels.js`

142. **Level Role Classifier (RES, SUP, BSL, SSL)**
     - Feature ID: `LVL-012`
     - Engine › Module: Key Level Engine › Level Grading Module
     - File: `src/analyzers/levels.js` (`roleOf`, `ROLES`)
     - কাজ: লেভেলটি Resistance, Support, নাকি না-ছোঁয়া Buy-side / Sell-side Liquidity তা বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-010` Level Confluence Clustering
     - Used by: `LVL-016`
     - 🔒 Frozen: `src/analyzers/levels.js`

143. **Level State Tracker**
     - Feature ID: `LVL-013`
     - Engine › Module: Key Level Engine › Level Grading Module
     - File: `src/analyzers/levels.js` (`track`, `readLevel`, `STATES`)
     - কাজ: লেভেলের অবস্থা বলে: FRESH, TESTED, APPROACH, TESTING, REJECT, SWEPT, BROKEN, RETEST।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-010` Level Confluence Clustering, `RNG-004` Range Breakout Confirmation
     - Used by: `LVL-014`, `LVL-016`, `SMC-006`
     - 🔒 Frozen: `src/analyzers/levels.js`

144. **Key Level Selector & Holder**
     - Feature ID: `LVL-014`
     - Engine › Module: Key Level Engine › Level Grading Module
     - File: `src/analyzers/levels.js` (`pickLevel`, `holdLevel`, `boardsOf`, `SELECT_ATR`, `KEEP_ATR`, `PERSIST_CLOSES`)
     - কাজ: ২ ATR-এর মধ্যে সবচেয়ে গুরুত্বপূর্ণ একটি লেভেল বাছে এবং অকারণে বদলায় না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-011` Level Importance Rating (1–3), `LVL-013` Level State Tracker
     - Used by: `LVL-015`, `LVL-016`, `BRK-001`, `BRK-002`, `RES-010`
     - 🔒 Frozen: `src/analyzers/levels.js`

145. **Key Level Feed**
     - Feature ID: `LVL-015`
     - Engine › Module: Key Level Engine › Level Grading Module
     - File: `src/data/levelFeed.js` (`LevelFeed`)
     - কাজ: M1, M5, M15 ক্যান্ডেল ও Range থেকে Key Level হিসাব করে রেখে দেয়। Touch, Absorption ও SMC এটি পড়ে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed, `RNG-001` Consolidation Range Detector, `LVL-014` Key Level Selector & Holder
     - Used by: `ABS-001`, `TCH-001`, `SMC-019`, `SMC-025`

### Module: Level Display Module

146. **Key Level Line & Label**
     - Feature ID: `LVL-016`
     - Engine › Module: Key Level Engine › Level Display Module
     - File: `src/ui/pipDraw.js` (`levelOf`, `levelLine`, `levelTab`, `levelPlan`, `LEVEL_COLORS`)
     - কাজ: একটি বেগুনি কাটা দাগ ও তার লেবেল: ভূমিকা, অবস্থা, গুরুত্বের তিন বিন্দু, দাম ও দূরত্ব। লেভেল চার্টের বাইরে থাকলে তীর দিয়ে দেখায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-012` Level Role Classifier (RES, SUP, BSL, SSL), `LVL-013` Level State Tracker, `LVL-014` Key Level Selector & Holder, `TCH-002` Touch Probability Label
     - Used by: `ABS-003`, `ABS-004`, `PIC-001`, `LAB-025`
     - Note: চার্টেও, `MTR` মিটারেও: `PLACE` দলের `LEVL`, পাশে দাম ও অবস্থা।

147. **Level Value Helper**
     - Feature ID: `LVL-017`
     - Engine › Module: Key Level Engine › Level Display Module
     - File: `src/analyzers/levels.js` (`levelValue`)
     - কাজ: লেভেলের ফল একবারে দেওয়ার সাহায্যকারী ফাংশন; src-এর আর কোনো ফাইল এটি ব্যবহার করে না।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: নেই
     - 🔒 Frozen: `src/analyzers/levels.js`

---

## Engine 17: Chart Pattern Engine (M5) (`PAT`)

M5 চার্টের ক্লাসিক প্যাটার্ন নিজে খুঁজে আঁকে। সব ক্ষেত্রে শুধু বন্ধ ক্যান্ডেল, মাপ ATR-এ এবং পরে বদলায় না (no repaint)।

- README-র অংশ: "Double Top / Bottom, Head & Shoulders ও Flag, Triangle, Wedge, Triple Top / Bottom ও Pennant কীভাবে খোঁজা ও আঁকা হয়"
- Tests: `tests/doubles.test.js`, `tests/doublePip.test.js`, `tests/headShoulders.test.js`, `tests/flags.test.js`, `tests/triples.test.js`, `tests/triangles.test.js`, `tests/pennants.test.js`, `tests/patternPip.test.js`, `tests/patternNames.test.js`

### Module: Double & Triple Pattern Module

148. **Double Top Pattern**
     - Feature ID: `PAT-001`
     - Engine › Module: Chart Pattern Engine (M5) › Double & Triple Pattern Module
     - File: `src/analyzers/doubles.js` (`doubleHistory`, `DB_SPAN`, `DB_EQ`, `DB_DEPTH`)
     - কাজ: প্রায় সমান দুটি চূড়া (M আকৃতি), মাঝে অন্তত ১ ATR নামা; দুই চূড়া ৬ থেকে ৩০ ক্যান্ডেল দূরে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `PAT-003`, `PAT-016`, `PAT-019`, `PAT-020`, `LAB-011`, `PSC-005`

149. **Double Bottom Pattern**
     - Feature ID: `PAT-002`
     - Engine › Module: Chart Pattern Engine (M5) › Double & Triple Pattern Module
     - File: `src/analyzers/doubles.js` (`doubleHistory`, `DB_SPAN`, `DB_EQ`, `DB_DEPTH`)
     - কাজ: Double Top-এর উল্টো: প্রায় সমান দুটি তলা (W আকৃতি)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `PAT-004`, `PAT-020`, `LAB-011`

150. **Triple Top Pattern**
     - Feature ID: `PAT-003`
     - Engine › Module: Chart Pattern Engine (M5) › Double & Triple Pattern Module
     - File: `src/analyzers/triples.js` (`tripleHistory`, `TP_SPAN`, `TP_EQ`)
     - কাজ: প্রায় সমান তিনটি চূড়া। Neckline ভাঙার আগে তৃতীয় চূড়া এলে Double Top এটি হয়ে যায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-001` Double Top Pattern, `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `PAT-016`, `PAT-019`, `PAT-021`, `PSC-005`

151. **Triple Bottom Pattern**
     - Feature ID: `PAT-004`
     - Engine › Module: Chart Pattern Engine (M5) › Double & Triple Pattern Module
     - File: `src/analyzers/triples.js` (`tripleHistory`, `TP_SPAN`, `TP_EQ`)
     - কাজ: Triple Top-এর উল্টো: প্রায় সমান তিনটি তলা।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-002` Double Bottom Pattern, `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

### Module: Head & Shoulders Module

152. **Head & Shoulders Top Pattern**
     - Feature ID: `PAT-005`
     - Engine › Module: Chart Pattern Engine (M5) › Head & Shoulders Module
     - File: `src/analyzers/headShoulders.js` (`hsHistory`, `HS_SPAN`, `HS_HEAD`, `HS_SHOULDER`)
     - কাজ: বাঁ কাঁধ, উঁচু মাথা ও ডান কাঁধ; সাধারণত ওপরের দিকের শেষে দেখা যায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `PAT-016`, `PAT-019`, `PAT-021`, `LAB-012`, `PSC-005`

153. **Inverse Head & Shoulders Pattern**
     - Feature ID: `PAT-006`
     - Engine › Module: Chart Pattern Engine (M5) › Head & Shoulders Module
     - File: `src/analyzers/headShoulders.js` (`hsHistory`, `HS_SPAN`, `HS_HEAD`, `HS_SHOULDER`)
     - কাজ: Head & Shoulders-এর উল্টো, তলায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

### Module: Flag & Pennant Module

154. **Bull Flag Pattern**
     - Feature ID: `PAT-007`
     - Engine › Module: Chart Pattern Engine (M5) › Flag & Pennant Module
     - File: `src/analyzers/flags.js` (`flagHistory`, `FL_POLE`, `FL_LEN`)
     - কাজ: জোরে ওঠা (Pole: ৩–১০ ক্যান্ডেলে অন্তত ২.৫ ATR), তারপর নিচের দিকে হেলানো ছোট চ্যানেল।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `PAT-016`, `PAT-019`, `PAT-021`, `LAB-012`, `PSC-005`

155. **Bear Flag Pattern**
     - Feature ID: `PAT-008`
     - Engine › Module: Chart Pattern Engine (M5) › Flag & Pennant Module
     - File: `src/analyzers/flags.js` (`flagHistory`, `FL_POLE`, `FL_LEN`)
     - কাজ: Bull Flag-এর উল্টো: জোরে নামা, তারপর ওপরের দিকে হেলানো ছোট চ্যানেল।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

156. **Bull Pennant Pattern**
     - Feature ID: `PAT-009`
     - Engine › Module: Chart Pattern Engine (M5) › Flag & Pennant Module
     - File: `src/analyzers/pennants.js` (`pennantHistory`, `PN_POLE`, `PN_LEN`, `PN_CLOSE`)
     - কাজ: জোরে ওঠার পরে ছোট ত্রিভুজ, যার দুই কিনারা কাছাকাছি আসে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `PAT-016`, `PAT-019`, `PAT-021`, `PSC-005`

157. **Bear Pennant Pattern**
     - Feature ID: `PAT-010`
     - Engine › Module: Chart Pattern Engine (M5) › Flag & Pennant Module
     - File: `src/analyzers/pennants.js` (`pennantHistory`, `PN_POLE`, `PN_LEN`, `PN_CLOSE`)
     - কাজ: Bull Pennant-এর উল্টো: জোরে নামার পরে ছোট ত্রিভুজ।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

### Module: Triangle & Wedge Module

158. **Ascending Triangle Pattern**
     - Feature ID: `PAT-011`
     - Engine › Module: Chart Pattern Engine (M5) › Triangle & Wedge Module
     - File: `src/analyzers/triangles.js` (`triangleHistory`, `formOf`, `TR_FORMS`, `TR_FLAT`)
     - কাজ: ওপরের কিনারা সমান, নিচের কিনারা উঠছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `PAT-016`, `PAT-019`, `PAT-021`, `LAB-012`, `PSC-005`

159. **Descending Triangle Pattern**
     - Feature ID: `PAT-012`
     - Engine › Module: Chart Pattern Engine (M5) › Triangle & Wedge Module
     - File: `src/analyzers/triangles.js` (`triangleHistory`, `formOf`, `TR_FORMS`, `TR_FLAT`)
     - কাজ: নিচের কিনারা সমান, ওপরের কিনারা নামছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

160. **Symmetrical Triangle Pattern**
     - Feature ID: `PAT-013`
     - Engine › Module: Chart Pattern Engine (M5) › Triangle & Wedge Module
     - File: `src/analyzers/triangles.js` (`triangleHistory`, `formOf`, `TR_FORMS`)
     - কাজ: ওপরের কিনারা নামছে, নিচের কিনারা উঠছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

161. **Rising Wedge Pattern**
     - Feature ID: `PAT-014`
     - Engine › Module: Chart Pattern Engine (M5) › Triangle & Wedge Module
     - File: `src/analyzers/triangles.js` (`triangleHistory`, `formOf`, `TR_FORMS`)
     - কাজ: দুই কিনারাই উঠছে, কিন্তু কাছাকাছি আসছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

162. **Falling Wedge Pattern**
     - Feature ID: `PAT-015`
     - Engine › Module: Chart Pattern Engine (M5) › Triangle & Wedge Module
     - File: `src/analyzers/triangles.js` (`triangleHistory`, `formOf`, `TR_FORMS`)
     - কাজ: দুই কিনারাই নামছে, কিন্তু কাছাকাছি আসছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `STR-001` Fractal Swing High/Low Detector, `RNG-002` Wilder ATR Series (Shared Yardstick)

### Module: Pattern Life-Cycle Module

163. **Pattern Break Confirmation**
     - Feature ID: `PAT-016`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Life-Cycle Module
     - Files:
       - `src/analyzers/doubles.js` (`DB_CONFIRM`)
       - `src/analyzers/triples.js` (`TP_CONFIRM`)
       - `src/analyzers/headShoulders.js` (`HS_CONFIRM`)
       - `src/analyzers/flags.js` (`FL_CONFIRM`)
       - `src/analyzers/pennants.js` (`PN_CONFIRM`)
       - `src/analyzers/triangles.js` (`TR_CONFIRM`)
     - কাজ: Neckline বা কিনারার ০.২৫ ATR ওপারে একটি ক্লোজ, বা ওপারে টানা ২টি ক্লোজ হলে প্যাটার্ন confirmed।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-001` Double Top Pattern, `PAT-003` Triple Top Pattern, `PAT-005` Head & Shoulders Top Pattern, `PAT-007` Bull Flag Pattern, `PAT-009` Bull Pennant Pattern, `PAT-011` Ascending Triangle Pattern
     - Used by: `PAT-017`, `PAT-018`

164. **Pattern Measured Move Target**
     - Feature ID: `PAT-017`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Life-Cycle Module
     - Files:
       - `src/analyzers/doubles.js` (`doubleHistory`)
       - `src/analyzers/triples.js` (`tripleHistory`)
       - `src/analyzers/headShoulders.js` (`hsHistory`)
       - `src/analyzers/flags.js` (`flagHistory`)
       - `src/analyzers/pennants.js` (`pennantHistory`)
       - `src/analyzers/triangles.js` (`triangleHistory`)
     - কাজ: প্যাটার্নের উচ্চতা থেকে সম্ভাব্য লক্ষ্য দাম বের করে এবং সেখানে পৌঁছালে done বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-016` Pattern Break Confirmation
     - Note: লক্ষ্যটি প্যাটার্নের মাপ, দাম সেখানে যাবেই এমন পূর্বাভাস নয়।

165. **Pattern Failure & Void Tracker**
     - Feature ID: `PAT-018`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Life-Cycle Module
     - Files:
       - `src/analyzers/doubles.js` (`DB_WHY`, `DB_KEEP`, `DB_RUN`)
       - `src/analyzers/triples.js` (`TP_WHY`)
       - `src/analyzers/headShoulders.js` (`HS_WHY`)
       - `src/analyzers/flags.js` (`FL_WHY`)
       - `src/analyzers/pennants.js` (`PN_WHY`)
       - `src/analyzers/triangles.js` (`TR_WHY`)
     - কাজ: প্যাটার্ন বাতিল (void), ব্যর্থ (failed) বা সময় শেষ হলে কারণসহ ধরে, কয়েক ক্যান্ডেল ধূসর দেখিয়ে সরায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-016` Pattern Break Confirmation

166. **Developing Pattern Preview**
     - Feature ID: `PAT-019`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Life-Cycle Module
     - Files:
       - `src/analyzers/doubles.js` (`doubleReading`, `DB_LIVE`)
       - `src/analyzers/triples.js` (`tripleReading`)
       - `src/analyzers/headShoulders.js` (`hsReading`)
       - `src/analyzers/flags.js` (`flagReading`)
       - `src/analyzers/pennants.js` (`pennantReading`)
       - `src/analyzers/triangles.js` (`triangleReading`)
     - কাজ: চলতি ক্যান্ডেলে প্যাটার্ন তৈরি হচ্ছে বা এখন ভাঙছে কি না আগাম দেখায়; এটি জমা রাখা হয় না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-001` Double Top Pattern, `PAT-003` Triple Top Pattern, `PAT-005` Head & Shoulders Top Pattern, `PAT-007` Bull Flag Pattern, `PAT-009` Bull Pennant Pattern, `PAT-011` Ascending Triangle Pattern
     - Used by: `PAT-020`

### Module: Pattern Selection & Display Module

167. **Double Pattern Feed**
     - Feature ID: `PAT-020`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Selection & Display Module
     - File: `src/data/doubleFeed.js` (`DoubleFeed`)
     - কাজ: Double Top/Bottom-এর ইতিহাস ও চলতি ক্যান্ডেল মিলিয়ে এখনকার ফল দেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-001` Double Top Pattern, `PAT-002` Double Bottom Pattern, `PAT-019` Developing Pattern Preview, `MDT-015` Per-Candle Context Builder
     - Used by: `PAT-021`, `PAT-022`

168. **One-Pattern-at-a-Time Selector**
     - Feature ID: `PAT-021`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Selection & Display Module
     - Files:
       - `src/data/patternFeed.js` (`PatternFeed`, `choose`)
       - `src/main.js` (`patternsNow`)
     - কাজ: চার্টে একসাথে একটিই প্যাটার্ন রাখে: Double আগে, নইলে সবচেয়ে এগিয়ে থাকা অবস্থার (confirmed, armed, developing) প্যাটার্ন।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-020` Double Pattern Feed, `PAT-003` Triple Top Pattern, `PAT-005` Head & Shoulders Top Pattern, `PAT-007` Bull Flag Pattern, `PAT-009` Bull Pennant Pattern, `PAT-011` Ascending Triangle Pattern, `MDT-015` Per-Candle Context Builder
     - Used by: `PAT-023`

169. **Double Top/Bottom Drawing**
     - Feature ID: `PAT-022`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Selection & Display Module
     - File: `src/ui/doubleDraw.js` (`doublesOf`, `doubleBack`, `doubleFront`, `DB_STYLE`)
     - কাজ: চার্টে M বা W আকৃতি, Neckline ও লক্ষ্যের দাগ আঁকে।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `PAT-020` Double Pattern Feed
     - Used by: `PAT-023`, `PAT-024`, `PIC-001`
     - Note: এখন দেখা যায় `MTR` মিটারে: সারি `PATTERN` ও `ALSO`, M1 থেকে H4।

170. **Multi-Pattern Drawing (H&S, Flag, Triple, Triangle, Pennant)**
     - Feature ID: `PAT-023`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Selection & Display Module
     - File: `src/ui/patternDraw.js` (`patternsOf`, `patternBack`, `patternFront`)
     - কাজ: বাকি সব প্যাটার্নের আকৃতি, কিনারা ও চিহ্ন আঁকে।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `PAT-021` One-Pattern-at-a-Time Selector, `PAT-022` Double Top/Bottom Drawing
     - Used by: `PAT-024`, `PIC-001`
     - Note: এখন দেখা যায় `MTR` মিটারে: সারি `PATTERN` ও `ALSO`, M1 থেকে H4।

171. **Pattern Name Labels**
     - Feature ID: `PAT-024`
     - Engine › Module: Chart Pattern Engine (M5) › Pattern Selection & Display Module
     - File: `src/ui/patternName.js` (`patternNames`, `patternNameOf`, `PATTERN_NAMES`)
     - কাজ: M5-এর প্যাটার্নের নাম, যেমন `DOUBLE TOP`, `BULL FLAG`, `HAMMER`। এখন আঁকা হয় না: মিটারে শুধু ছোট নাম (সারি `PATTERN` ও `ALSO`)।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `PAT-022` Double Top/Bottom Drawing, `PAT-023` Multi-Pattern Drawing (H&S, Flag, Triple, Triangle, Pennant), `CDL-010` Candle Pattern Frames, `STR-007` CHoCH/BOS Chart Lines & Labels
     - Used by: `PIC-001`

---

## Engine 18: Candlestick Pattern Engine (M5) (`CDL`)

M5-এর এক থেকে তিন ক্যান্ডেলের ছোট প্যাটার্ন খোঁজে, শুধু বন্ধ ক্যান্ডেলে।

- README-র অংশ: "Engulfing, Pin Bar, Morning / Evening Star ও Inside Bar কীভাবে খোঁজা ও আঁকা হয়"
- Tests: `tests/engulfing.test.js`, `tests/candlePatterns.test.js`

### Module: Candle Pattern Detection Module

172. **Bullish Engulfing Candle**
     - Feature ID: `CDL-001`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Detection Module
     - File: `src/analyzers/engulfing.js` (`engulfHistory`, `EG_BODY`, `EG_LEG`)
     - কাজ: অন্তত ২ ATR পড়ার শেষে একটি বড় সবুজ বডি আগের লাল বডিকে পুরো গিলে ফেলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `CDL-008`, `CDL-009`, `LAB-012`, `PSC-005`

173. **Bearish Engulfing Candle**
     - Feature ID: `CDL-002`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Detection Module
     - File: `src/analyzers/engulfing.js` (`engulfHistory`, `EG_BODY`, `EG_LEG`)
     - কাজ: ওঠার শেষে বড় লাল বডি আগের সবুজ বডিকে গিলে ফেলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)

174. **Hammer Pin Bar**
     - Feature ID: `CDL-003`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Detection Module
     - File: `src/analyzers/candlePatterns.js` (`candleHistory`, `pinAt`, `PIN`)
     - কাজ: পড়ার শেষে লম্বা নিচের উইক ও ছোট বডির ক্যান্ডেল।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `MDT-015`, `CDL-008`, `CDL-009`, `LAB-012`, `PSC-005`

175. **Shooting Star Pin Bar**
     - Feature ID: `CDL-004`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Detection Module
     - File: `src/analyzers/candlePatterns.js` (`candleHistory`, `pinAt`, `PIN`)
     - কাজ: ওঠার শেষে লম্বা ওপরের উইক ও ছোট বডির ক্যান্ডেল।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)

176. **Morning Star Pattern**
     - Feature ID: `CDL-005`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Detection Module
     - File: `src/analyzers/candlePatterns.js` (`candleHistory`, `starAt`, `STAR`)
     - কাজ: পড়ার শেষে তিন ক্যান্ডেল: বড় লাল, ছোট, তারপর বড় সবুজ যা প্রথমটির অর্ধেকের বেশি ফিরিয়ে নেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `CDL-008`, `CDL-009`

177. **Evening Star Pattern**
     - Feature ID: `CDL-006`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Detection Module
     - File: `src/analyzers/candlePatterns.js` (`candleHistory`, `starAt`, `STAR`)
     - কাজ: Morning Star-এর উল্টো, ওঠার শেষে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)

178. **Inside Bar Pattern**
     - Feature ID: `CDL-007`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Detection Module
     - File: `src/analyzers/candlePatterns.js` (`candleHistory`, `INSIDE`)
     - কাজ: বড় ক্যান্ডেলের ভেতরে পুরোপুরি থাকা ছোট ক্যান্ডেল। বড়টির বাইরে ক্লোজ হলে তবেই এর দিক ঠিক হয় (সর্বোচ্চ ৬ ক্যান্ডেল অপেক্ষা)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `CDL-009`

### Module: Candle Pattern Selection & Display Module

179. **Candle Pattern Failure Tracker**
     - Feature ID: `CDL-008`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Selection & Display Module
     - Files:
       - `src/analyzers/engulfing.js` (`EG_STATES`, `EG_KEEP`)
       - `src/analyzers/candlePatterns.js` (`CD_KEEP`)
     - কাজ: পরে কোনো ক্লোজ প্যাটার্নের শেষ কিনারা পেরোলে সেটিকে failed করে; সর্বোচ্চ ১২ ক্যান্ডেল চার্টে রাখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CDL-001` Bullish Engulfing Candle, `CDL-003` Hammer Pin Bar, `CDL-005` Morning Star Pattern

180. **Newest Candle Pattern Selector**
     - Feature ID: `CDL-009`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Selection & Display Module
     - Files:
       - `src/analyzers/candlePatterns.js` (`candleReading`, `RANK`)
       - `src/analyzers/engulfing.js` (`engulfReading`)
     - কাজ: সবচেয়ে নতুন একটি ঘোরার প্যাটার্ন (Engulfing, Pin Bar বা Star) এবং আলাদাভাবে একটি Inside Bar বেছে দেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CDL-001` Bullish Engulfing Candle, `CDL-003` Hammer Pin Bar, `CDL-005` Morning Star Pattern, `CDL-007` Inside Bar Pattern, `MDT-015` Per-Candle Context Builder
     - Used by: `CDL-010`

181. **Candle Pattern Frames**
     - Feature ID: `CDL-010`
     - Engine › Module: Candlestick Pattern Engine (M5) › Candle Pattern Selection & Display Module
     - File: `src/ui/engulfDraw.js` (`engulfOf`, `engulfBack`, `EG_STYLE`)
     - কাজ: প্যাটার্নের ক্যান্ডেলগুলোর চারপাশে হালকা ফ্রেম আঁকে।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `CDL-009` Newest Candle Pattern Selector
     - Used by: `PAT-024`, `PIC-001`
     - Note: এখন দেখা যায় `MTR` মিটারে: `POWER` দলের `CNDL`, সারি `PATTERN` ও `ALSO`, M1 থেকে H4।

---

## Engine 19: Dip & Chase Engine (`DIP`)

বড় ট্রেন্ডের ভেতরে সাময়িক পড়তি (DIP) আর দৌড়ের পেছনে ছোটার ভুল মুহূর্ত (DON'T CHASE) চার্টে জানায়।

⚪ জানুয়ারি ২০২৭-এ অ্যাপ থেকে সরানো হয়েছে (মালিকের কথায়): ফলক, ফ্রেম, সাউন্ড কিছুই নেই, হিসাবও হয় না। নিয়মের দুটি ফাইল আছে শুধু কাগুজে পরীক্ষার জন্য।

- README-র অংশ: "DIP, STRONG DIP ও DON'T CHASE: সরানো হয়েছে"
- Tests: `tests/dip.test.js`, `tests/dipRule.test.js`

### Module: Dip Detection Module

182. **DIP Detector**
     - Feature ID: `DIP-001`
     - Engine › Module: Dip & Chase Engine › Dip Detection Module
     - File: `src/analyzers/dip.js` (`dipReading`, `DIP`)
     - কাজ: ট্রেন্ড ওপরে (H1 EMA 9 > EMA 21, M15 Main নিচে নয়, কার্ডও উল্টো নয়), অথচ M15-এর RSI 3 ২০-এর নিচে এবং M5 আগের ১২টি ক্লোজের নিচে বন্ধ হলে DIP। নামার ট্রেন্ডে ঠিক উল্টো।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `RSI-001` RSI 3 · 7 · 14 Calculator, `MDT-016` M1 & M15 Candle Feed, `LVL-001` Multi-Timeframe Swing Levels (S5, S15, S60, S240)
     - Used by: `DIP-002`, `DIP-004`, `RES-007`
     - 🔒 Frozen: `src/analyzers/dip.js`
     - Note: জানুয়ারি ২০২৭-এ অ্যাপ থেকে সরানো; ফাইলটি আছে শুধু চলমান কাগুজে পরীক্ষার জন্য (২২ জানুয়ারি ২০২৭ পর্যন্ত)।

183. **STRONG DIP Grade**
     - Feature ID: `DIP-002`
     - Engine › Module: Dip & Chase Engine › Dip Detection Module
     - File: `src/analyzers/dip.js` (`dipReading`)
     - কাজ: DIP-এর M5 ক্যান্ডেলের সাথে একই সময়ে M15 ক্যান্ডেলও বন্ধ হলে সেটি STRONG DIP।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: `DIP-001` DIP Detector
     - 🔒 Frozen: `src/analyzers/dip.js`
     - Note: জানুয়ারি ২০২৭-এ অ্যাপ থেকে সরানো; ফাইলটি আছে শুধু চলমান কাগুজে পরীক্ষার জন্য (২২ জানুয়ারি ২০২৭ পর্যন্ত)।

184. **DON'T CHASE Warning**
     - Feature ID: `DIP-003`
     - Engine › Module: Dip & Chase Engine › Dip Detection Module
     - File: `src/analyzers/dip.js` (`dipReading`, `DIP`)
     - কাজ: ট্রেন্ডের দিকেই দাম বেশি দৌড়ে গেলে (RSI 3 ৮০-এর ওপরে, ক্লোজ আগের ১২টির ওপরে) পেছনে ছুটতে মানা করে। ৫ মিনিটের সংকেত ও Breakout সাউন্ডও তখন চুপ থাকে।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `RSI-001` RSI 3 · 7 · 14 Calculator
     - Used by: `DIP-004`, `RES-007`
     - 🔒 Frozen: `src/analyzers/dip.js`
     - Note: জানুয়ারি ২০২৭-এ অ্যাপ থেকে সরানো; ফাইলটি আছে শুধু চলমান কাগুজে পরীক্ষার জন্য (২২ জানুয়ারি ২০২৭ পর্যন্ত)।

185. **Dip Feed with LATE State**
     - Feature ID: `DIP-004`
     - Engine › Module: Dip & Chase Engine › Dip Detection Module
     - File: `src/data/dipFeed.js` (`DipFeed`, `DIP_LATE_MS`)
     - কাজ: প্রতি M5 ক্যান্ডেলে একবার ফল দেয়; ৬০ সেকেন্ড পেরোলে LATE বলে।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: `DIP-001` DIP Detector, `DIP-003` DON'T CHASE Warning, `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed
     - 🔒 Frozen: `src/data/dipFeed.js`
     - Note: জানুয়ারি ২০২৭-এ অ্যাপ থেকে সরানো; ফাইলটি আছে শুধু চলমান কাগুজে পরীক্ষার জন্য (২২ জানুয়ারি ২০২৭ পর্যন্ত)।

### Module: Dip Display Module

186. **DIP / DON'T CHASE Chart Plate**
     - Feature ID: `DIP-005`
     - Engine › Module: Dip & Chase Engine › Dip Display Module
     - কাজ: চার্টের কোণে DIP, STRONG DIP ও DON'T CHASE-এর ফলক, ফ্রেম ও ডোরা আঁকত। জানুয়ারি ২০২৭-এ মালিকের কথায় সরানো।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

---

## Engine 20: Five-Minute Call Engine (`FIV`)

প্রতি মিনিটে সামনের ৫ মিনিট ওপরে না নিচে ঝুঁকে তা শেখা মডেল দিয়ে দেখে; বেশির ভাগ মিনিটে চুপ থাকে।

- README-র অংশ: "৫ মিনিটের সংকেত (UP / DOWN) কীভাবে হয়"
- Tests: `tests/five.test.js`, `tests/fiveRule.test.js`

### Module: Prediction Model Module

187. **131-Measure Market Feature Extractor**
     - Feature ID: `FIV-001`
     - Engine › Module: Five-Minute Call Engine › Prediction Model Module
     - File: `src/analyzers/fiveMeasures.js`
     - কাজ: M1, M5, M15 ও H1 থেকে ১৩১টি মাপ বের করে: RSI, EMA, MACD, Bollinger, ক্যান্ডেলের গড়ন, Volume, ক্রেতা-বিক্রেতার ভাগ, সময়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed
     - Used by: `FIV-002`, `CHN-001`
     - 🔒 Frozen: `src/analyzers/fiveMeasures.js`

188. **300-Tree Prediction Model**
     - Feature ID: `FIV-002`
     - Engine › Module: Five-Minute Call Engine › Prediction Model Module
     - Files:
       - `src/analyzers/fiveModel.js` (`FIVE_MODEL`)
       - `src/analyzers/five.js` (`fiveScores`)
     - কাজ: ইতিহাস থেকে শেখা ৩০০টি ছোট গাছ মাপগুলো মিলিয়ে একটি সংখ্যা দেয়: ধনাত্মক হলে ওপরে, ঋণাত্মক হলে নিচে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FIV-001` 131-Measure Market Feature Extractor
     - Used by: `FIV-003`, `RES-002`, `RES-003`
     - Note: fiveModel.js হাতে লেখা নয়; research/five/code/export.py দিয়ে তৈরি হয়।
     - 🔒 Frozen: `src/analyzers/fiveModel.js`, `src/analyzers/five.js`

189. **Five-Minute Call Grading (STRONG / WITH TREND / NO CLEAR TREND)**
     - Feature ID: `FIV-003`
     - Engine › Module: Five-Minute Call Engine › Prediction Model Module
     - File: `src/analyzers/five.js` (`fiveReading`, `FIVE`)
     - কাজ: সংখ্যা যথেষ্ট বড় হলে তবেই সংকেত দেয় এবং ট্রেন্ডের উল্টো দিকে কখনো দেয় না। তিন মান: STRONG, WITH TREND, NO CLEAR TREND।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FIV-002` 300-Tree Prediction Model, `TRD-001` Micro / Middle / Main Trend Detector, `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT)
     - Used by: `FIV-004`, `RES-008`, `RES-010`
     - 🔒 Frozen: `src/analyzers/five.js`

### Module: Call Feed & Display Module

190. **Five-Minute Call Feed**
     - Feature ID: `FIV-004`
     - Engine › Module: Five-Minute Call Engine › Call Feed & Display Module
     - File: `src/data/fiveFeed.js` (`FiveFeed`)
     - কাজ: প্রতি M1 ক্লোজে একবার হিসাব চালায়; DON'T CHASE চললে বা DIP-এর উল্টো হলে চুপ রাখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FIV-003` Five-Minute Call Grading (STRONG / WITH TREND / NO CLEAR TREND), `MDT-016` M1 & M15 Candle Feed
     - Used by: `FIV-005`, `SND-006`
     - 🔒 Frozen: `src/data/fiveFeed.js`

191. **Five-Minute Call Chart Plate**
     - Feature ID: `FIV-005`
     - Engine › Module: Five-Minute Call Engine › Call Feed & Display Module
     - File: `src/ui/fiveDraw.js` (`fiveOf`, `fiveFront`)
     - কাজ: এক মিনিটের জন্য চার্টের কোণে `STRONG UP`, `UP`, `DOWN` ইত্যাদি ফলক দেখায়; একই দিকে DIP থাকলে `WITH TREND + DIP`।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `FIV-004` Five-Minute Call Feed
     - Used by: `SMC-028`, `PIC-001`, `RES-010`
     - Note: এখন দেখা যায় `MTR` মিটারে: `RETURN` দলের `5MIN`।

---

## Engine 21: Market Score Engine (`MSC`)

🗑️ পুরো ইঞ্জিন সরানো হয়েছে ২৯ ডিসেম্বর ২০২৬-এ। অ্যাপের সব ইঞ্জিনের কথা ওজন করে তিনটি সংখ্যা দিত: Bull %, Bear %, Neutral %। তার জায়গায় এখন `TEN` Ten Snap-Back Engines। শেষ দেখা যায় `2cf9770` সংস্করণে।

### Module: Evidence Weighting Module

192. **Six-Family Evidence Weights**
     - Feature ID: `MSC-001`
     - Engine › Module: Market Score Engine › Evidence Weighting Module
     - কাজ: প্রমাণকে ছয় পরিবারে ভাগ করে ওজন দিত: TREND ২৮, STRUCTURE ২৪, MOMENTUM ১৮, LOCATION ১৬, VOLUME ৮, PATTERN ৬।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

193. **Duplicate Event Discount**
     - Feature ID: `MSC-002`
     - Engine › Module: Market Score Engine › Evidence Weighting Module
     - কাজ: একই ঘটনা একাধিক ইঞ্জিন বললে পরেরটির ওজন অর্ধেক করত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

194. **Calm / Wild / Chase Discounts**
     - Feature ID: `MSC-003`
     - Engine › Module: Market Score Engine › Evidence Weighting Module
     - কাজ: শান্ত বাজারে Breakout-এর, খুব অস্থির বাজারে সবকিছুর এবং DON'T CHASE-এর দিকের প্রমাণের ওজন কমাত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

195. **Bull / Bear / Neutral % Calculator**
     - Feature ID: `MSC-004`
     - Engine › Module: Market Score Engine › Evidence Weighting Module
     - কাজ: ওজনগুলো থেকে তিনটি % বানাত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

196. **Main Trend Reader (H1-Based)**
     - Feature ID: `MSC-005`
     - Engine › Module: Market Score Engine › Evidence Weighting Module
     - কাজ: H1-এর EMA 9/21, M15-এর Main ও ট্রেন্ড কার্ড মিলিয়ে মূল ট্রেন্ড বের করত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

197. **Pullback-to-Neutral Rule**
     - Feature ID: `MSC-006`
     - Engine › Module: Market Score Engine › Evidence Weighting Module
     - কাজ: মূল ট্রেন্ডের উল্টো দিকের ছোট চাল (M1, M5, Pattern) বিপক্ষে না গুনে Neutral-এ রাখত এবং Pullback চিহ্ন দিত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

198. **Leading Number Highlighter**
     - Feature ID: `MSC-007`
     - Engine › Module: Market Score Engine › Evidence Weighting Module
     - কাজ: তিনটির মধ্যে স্পষ্ট এগিয়ে থাকা সংখ্যাটি আলোকিত করত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

### Module: Score Feed & Display Module

199. **Market Score Feed & Facts Collector**
     - Feature ID: `MSC-008`
     - Engine › Module: Market Score Engine › Score Feed & Display Module
     - কাজ: অন্য সব Feed-এর জমা ফল পড়ে মিনিটে একবার স্কোর হিসাব করত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

200. **Market Score Panel**
     - Feature ID: `MSC-009`
     - Engine › Module: Market Score Engine › Score Feed & Display Module
     - কাজ: চার্টের একদম ওপরের সারিতে নীল ঘরে Bull ▲, Bear ▼ ও Neutral ● % এবং নিচে মাপের দাগ দেখাত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

201. **Market Score Ledger (Debug)**
     - Feature ID: `MSC-010`
     - Engine › Module: Market Score Engine › Score Feed & Display Module
     - কাজ: কোন ইঞ্জিন কত পয়েন্ট দিল তার খাতা (debug-এর জন্য)।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

---

## Engine 22: Midline Indicator Voting Engine (`MID`)

৩৬টি ইন্ডিকেটরের প্রতিটি নিজের মাঝের মানের ওপরে না নিচে তা দেখে, BUY ও SELL ভোট গোনে। ২৬টি ভোট দিতে পারে, ১০টি গোনা হয় না।

- README-র অংশ: "Midline (BUY ও SELL কার্ড) কীভাবে পড়া হয়"
- Tests: `tests/midline.test.js`, `tests/midlineFeed.test.js`, `tests/midlineDraw.test.js`

### Module: Vote Counting Module

202. **Indicator Vote Counter**
     - Feature ID: `MID-001`
     - Engine › Module: Midline Indicator Voting Engine › Vote Counting Module
     - File: `src/analyzers/midline.js` (`voteOf`, `countVotes`, `LIST`, `VOTERS`)
     - কাজ: প্রতিটি ইন্ডিকেটর নিজের মাঝের মানের ওপরে হলে BUY, নিচে হলে SELL ধরে গোনে। সবার ভোট সমান।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher
     - Used by: `MID-002`, `MID-003`, `MID-007`, `MID-008`, `LAB-013`, `LAB-103`

203. **Inverse Indicator Rule**
     - Feature ID: `MID-002`
     - Engine › Module: Midline Indicator Voting Engine › Vote Counting Module
     - File: `src/analyzers/midline.js` (`INVERSE`, `voteOf`)
     - কাজ: Put/Call, DVOL ও USDT Demand-এর ভোট উল্টে গোনে, কারণ এদের মান বাড়া মানে বিক্রেতা শক্তিশালী।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-001` Indicator Vote Counter
     - Used by: `MID-117`, `MID-118`, `MID-135`

204. **Non-Voting Indicator Filter**
     - Feature ID: `MID-003`
     - Engine › Module: Midline Indicator Voting Engine › Vote Counting Module
     - File: `src/analyzers/midline.js` (`NO_SOURCE`, `TOO_SLOW`)
     - কাজ: যে ১০টির ফ্রি উৎস নেই (৪টি) বা যারা খুব ধীরে বদলায় (৬টি), তাদের ভোটের বাইরে রাখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-001` Indicator Vote Counter
     - Used by: `MID-113`, `MID-125`, `MID-127`, `MID-128`, `MID-129`, `MID-130`, `MID-131`, `MID-132`, `MID-134`, `MID-136`

### Module: Data Source Module

205. **App-Candle Indicator Calculator**
     - Feature ID: `MID-004`
     - Engine › Module: Midline Indicator Voting Engine › Data Source Module
     - File: `src/analyzers/midline.js` (`ownMarks`, `MIDLINE`)
     - কাজ: অ্যাপের নিজের M5 ক্যান্ডেল থেকে ১–১০ ও ২৩ নম্বর ইন্ডিকেটর হিসাব করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `RSI-001` RSI 3 · 7 · 14 Calculator, `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `DIV-002`, `MID-005`, `MID-101`, `MID-102`, `MID-103`, `MID-104`, `MID-105`, `MID-106`, `MID-107`, `MID-108`, `MID-109`, `MID-110`, `MID-123`

206. **Multi-Exchange Source Fetcher**
     - Feature ID: `MID-005`
     - Engine › Module: Midline Indicator Voting Engine › Data Source Module
     - File: `src/data/midlineFeed.js` (`MidlineFeed`, `SOURCES`, `askJson`, `ASK_AFTER_MS`, `LONGEST_MS`)
     - কাজ: Binance Spot ও Futures, Deribit, OKX ও Coinbase থেকে প্রতি M5 ক্লোজের ৪ সেকেন্ড পরে বাকি ইন্ডিকেটরের ডেটা আনে। কোনো উৎস না এলে শুধু সেই ভোট বাদ যায়।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MDT-005` Exchange Server Clock Synchronizer, `MID-004` App-Candle Indicator Calculator
     - Used by: `MID-001`, `MID-006`, `MID-111`, `MID-112`, `MID-114`, `MID-115`, `MID-116`, `MID-117`, `MID-118`, `MID-119`, `MID-120`, `MID-121`, `MID-122`, `MID-124`, `MID-126`, `MID-133`, `MID-135`, `SMC-017`

207. **Midline Browser Memory**
     - Feature ID: `MID-006`
     - Engine › Module: Midline Indicator Voting Engine › Data Source Module
     - File: `src/data/midlineFeed.js` (`browserStore`, `KEPT_KEY`)
     - কাজ: দরকারি পুরোনো মান ব্রাউজারের localStorage-এ রাখে, যাতে রিলোডের পরে আবার শুরু থেকে জমাতে না হয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

208. **Midline Vote Ledger (Debug)**
     - Feature ID: `MID-007`
     - Engine › Module: Midline Indicator Voting Engine › Data Source Module
     - File: `src/data/midlineFeed.js` (`explain`)
     - কাজ: কোন ইন্ডিকেটরের মান কত, মাঝের মান কত ও কী ভোট, তার তালিকা। পর্দায় দেখায় না।
     - Status: 🟡 Active, কিন্তু পর্দায় দেখানো হয় না (Internal)
     - Depends on: `MID-001` Indicator Vote Counter

209. **Midline BUY & SELL Cards**
     - Feature ID: `MID-008`
     - Engine › Module: Midline Indicator Voting Engine › Data Source Module
     - File: `src/ui/midlineDraw.js` (`midlineOf`, `midlineCards`)
     - কাজ: ওপরের সারিতে দুটি কার্ড: কতটি ইন্ডিকেটর BUY আর কতটি SELL বলছে। অর্ধেকের বেশি হলে কার্ড আলোকিত।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `MID-001` Indicator Vote Counter
     - Used by: `PIC-001`, `LAB-013`
     - Note: এখন দেখা যায় `MTR` মিটারে: `POWER` দলের `VOTE`।

### Module: Voting Indicators from App Candles

210. **Midline #1 EMA 27**
     - Feature ID: `MID-101`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: দাম EMA 27 লাইনের ওপরে না নিচে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

211. **Midline #2 ADX Direction (+DI − −DI)**
     - Feature ID: `MID-102`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`dmi`, `ownMarks`)
     - কাজ: ৮ ক্যান্ডেলের +DI ও −DI-এর পার্থক্য শূন্যের কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

212. **Midline #3 RSI 14**
     - Feature ID: `MID-103`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: RSI 14 ৫০-এর কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator, `RSI-001` RSI 3 · 7 · 14 Calculator

213. **Midline #4 ATR Supertrend**
     - Feature ID: `MID-104`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`trailing`, `ownMarks`)
     - কাজ: দাম Supertrend লাইনের (10, 1.1) কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

214. **Midline #5 Up-Volume Share**
     - Feature ID: `MID-105`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: Volume-এ ওঠা ক্যান্ডেলের ভাগ ৫০%-এর বেশি না কম।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

215. **Midline #6 CVD**
     - Feature ID: `MID-106`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: Taker Buy − Sell-এর যোগফল নিজের EMA 9-এর কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

216. **Midline #7 Volume Profile POC**
     - Feature ID: `MID-107`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: দাম শেষ ৪ ঘণ্টার POC-এর কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator, `LVL-005` Daily Volume Profile & VWAP Levels (dPOC, dVAH, dVAL, nPOC, VWP)

217. **Midline #8 VWAP 26**
     - Feature ID: `MID-108`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: দাম শেষ ২৬ ক্যান্ডেলের VWAP-এর কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

218. **Midline #9 Pivot Point**
     - Feature ID: `MID-109`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: দাম ৩০ মিনিট আগে শেষ হওয়া ২ ঘণ্টার Pivot-এর কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

219. **Midline #10 ZigZag Middle**
     - Feature ID: `MID-110`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`zigzagMiddle`, `ownMarks`)
     - কাজ: দাম শেষ বড় High ও Low-এর মাঝবরাবর দামের কোন পাশে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

220. **Midline #23 Seasonality**
     - Feature ID: `MID-123`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from App Candles
     - File: `src/analyzers/midline.js` (`ownMarks`)
     - কাজ: আগের ৩ দিনে এই সময়ের পরের ৮০ মিনিটে দাম গড়ে কোন দিকে গেছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MID-004` App-Candle Indicator Calculator

### Module: Voting Indicators from External Sources

221. **Midline #11 Order Book Depth (DOM ±1%)**
     - Feature ID: `MID-111`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`bookShare`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: দামের কাছের অর্ডার বইয়ে ক্রেতার ভাগ নিজের গড়ের কোন পাশে (Binance Spot)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

222. **Midline #12 Open Interest**
     - Feature ID: `MID-112`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`interestMark`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: নতুন খোলা পজিশন দামের কোন দিকের সাথে বাড়ছে (Deribit)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

223. **Midline #14 Long/Short Ratio**
     - Feature ID: `MID-114`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`ownAverage`)
       - `src/data/midlineFeed.js` (`ratioOf`, `SOURCES`)
     - কাজ: Long ও Short অ্যাকাউন্টের অনুপাত নিজের গড়ের কোন পাশে (Binance Futures)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

224. **Midline #15 Funding Rate**
     - Feature ID: `MID-115`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`ownAverage`)
       - `src/data/midlineFeed.js` (`fundingOf`, `SOURCES`)
     - কাজ: Funding Rate নিজের ২ ঘণ্টার গড়ের কোন পাশে (Deribit)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

225. **Midline #16 Liquidations**
     - Feature ID: `MID-116`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`liquidationMark`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: শেষ ২৫ মিনিটে Short না Long বেশি Liquidated হয়েছে (OKX)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

226. **Midline #17 Put/Call Ratio**
     - Feature ID: `MID-117`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`putCallMark`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: শেষ ৪০ মিনিটে কেনা Put ও Call Option-এর অনুপাত ১-এর কোন পাশে (Deribit, উল্টো গোনা)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher, `MID-002` Inverse Indicator Rule

227. **Midline #18 Volatility Index (DVOL)**
     - Feature ID: `MID-118`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`ownAverage`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: BTC-র DVOL নিজের ৮০ মিনিটের গড়ের কোন পাশে (Deribit, উল্টো গোনা)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher, `MID-002` Inverse Indicator Rule

228. **Midline #19 Gamma Exposure (GEX)**
     - Feature ID: `MID-119`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`gammaMark`, `optionsRead`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: Option ডিলারদের Gamma নিজের EMA 27-এর কোন পাশে (Deribit)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

229. **Midline #20 Advance/Decline (20 Coins)**
     - Feature ID: `MID-120`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`advanceMark`)
       - `src/data/midlineFeed.js` (`COINS`, `SOURCES`)
     - কাজ: ২০টি কয়েনের কতটি নিজের VWAP-এর ওপরে (Binance Spot)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

230. **Midline #21 Relative Strength BTC/ETH**
     - Feature ID: `MID-121`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`ethMarks`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: ETH-এর তুলনায় BTC শক্তিশালী না দুর্বল (Binance Spot)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

231. **Midline #22 ETH Correlation**
     - Feature ID: `MID-122`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`ethMarks`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: ETH-এর সাথে মিল এবং ETH-এর দিক মিলিয়ে ভোট (Binance Spot)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

232. **Midline #24 IV Skew 25Δ**
     - Feature ID: `MID-124`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`optionsRead`, `ownAverage`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: ৩০ দিনের Call ও Put-এর IV পার্থক্য নিজের গড়ের কোন পাশে (Deribit)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

233. **Midline #26 Coinbase Premium (ETF Flow Proxy)**
     - Feature ID: `MID-126`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`premiumMark`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: Binance-এর চেয়ে Coinbase-এ BTC কত দামি, নিজের ৪ ঘণ্টার গড়ের তুলনায়।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

234. **Midline #33 Top Trader Ratio (Insider Proxy)**
     - Feature ID: `MID-133`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`ownAverage`)
       - `src/data/midlineFeed.js` (`ratioOf`, `SOURCES`)
     - কাজ: বড় ট্রেডারদের Long/Short অনুপাত নিজের গড়ের কোন পাশে (Binance Futures)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher

235. **Midline #35 USDT Demand (Global Liquidity Proxy)**
     - Feature ID: `MID-135`
     - Engine › Module: Midline Indicator Voting Engine › Voting Indicators from External Sources
     - Files:
       - `src/analyzers/midline.js` (`ownAverage`)
       - `src/data/midlineFeed.js` (`SOURCES`)
     - কাজ: USDC-র দাম USDT-তে দেখে USDT-র চাহিদা বোঝে (Binance Spot, উল্টো গোনা)।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MID-005` Multi-Exchange Source Fetcher, `MID-002` Inverse Indicator Rule

### Module: Listed but Not Counted Indicators

236. **Midline #13 Commitment of Traders (COT)**
     - Feature ID: `MID-113`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`TOO_SLOW`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: ডেটা সপ্তাহে একবার আসে।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

237. **Midline #25 Dark Pool Index (DIX)**
     - Feature ID: `MID-125`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`NO_SOURCE`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: ব্রাউজারে পড়ার মতো উৎস নেই।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

238. **Midline #27 Sentiment (Fear & Greed)**
     - Feature ID: `MID-127`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`TOO_SLOW`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: দিনে একবার আসে।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

239. **Midline #28 Yield Curve**
     - Feature ID: `MID-128`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`TOO_SLOW`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: ডেটা অনেক পুরোনো হয়ে আসে।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

240. **Midline #29 High Yield Spread**
     - Feature ID: `MID-129`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`NO_SOURCE`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: ব্রাউজারে পড়ার মতো উৎস নেই।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

241. **Midline #30 Exchange Netflow**
     - Feature ID: `MID-130`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`TOO_SLOW`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: দিনে একবার আসে।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

242. **Midline #31 MVRV**
     - Feature ID: `MID-131`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`TOO_SLOW`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: দিনে একবার আসে।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

243. **Midline #32 Price/Earnings**
     - Feature ID: `MID-132`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`NO_SOURCE`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: ফ্রি উৎস নেই।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

244. **Midline #34 Economic Surprise Index**
     - Feature ID: `MID-134`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`NO_SOURCE`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: ফ্রি উৎস নেই।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

245. **Midline #36 Active Addresses**
     - Feature ID: `MID-136`
     - Engine › Module: Midline Indicator Voting Engine › Listed but Not Counted Indicators
     - File: `src/analyzers/midline.js` (`TOO_SLOW`, `LIST`)
     - কাজ: তালিকায় আছে, ভোট দেয় না: দিনে একবার আসে।
     - Status: ⛔ Listed only (তালিকায় নাম আছে, হিসাব হয় না)
     - Depends on: `MID-003` Non-Voting Indicator Filter

---

## Engine 23: Expected Move Engine (`EXM`)

সামনের ১৫ মিনিটে দাম কত দূর যেতে পারে তা বলে, দিক বলে না।

- README-র অংশ: "Expected Move (ডান কিনারার খাড়া দাগ) কীভাবে পড়া হয়"
- Tests: `tests/expectedMove.test.js`, `tests/moveDraw.test.js`

### Module: Expected Move Module

246. **15-Minute Expected Move Calculator (50% & 80%)**
     - Feature ID: `EXM-001`
     - Engine › Module: Expected Move Engine › Expected Move Module
     - File: `src/analyzers/expectedMove.js` (`expectedMove`, `MOVE`, `clockOf`)
     - কাজ: দুটি দূরত্ব দেয়: যার ভেতরে দাম অর্ধেক সময় থাকে, আর যার ভেতরে ১০ বারে ৮ বার থাকে। সাম্প্রতিক ক্যান্ডেলের আকার ও New York-এর ঘণ্টা দেখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder
     - Used by: `EXM-002`, `LAB-014`
     - Note: Touch Probability ও Close Odds এই একই মাপ ব্যবহার করে।

247. **Expected Move Feed**
     - Feature ID: `EXM-002`
     - Engine › Module: Expected Move Engine › Expected Move Module
     - File: `src/data/moveFeed.js` (`MoveFeed`)
     - কাজ: প্রতি M5 ক্লোজে একবার হিসাব করে পরের ক্লোজ পর্যন্ত রেখে দেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `EXM-001` 15-Minute Expected Move Calculator (50% & 80%)
     - Used by: `EXM-003`, `TCH-001`, `ODD-001`

248. **Expected Move Vertical Bar**
     - Feature ID: `EXM-003`
     - Engine › Module: Expected Move Engine › Expected Move Module
     - File: `src/ui/moveDraw.js` (`moveOf`, `moveBar`, `moveColumn`)
     - কাজ: ক্যান্ডেলের ডানে খাড়া অ্যাম্বার দাগ: উজ্জ্বল অংশ ৫০%, ম্লান অংশ ৮০%। দাম ৮০%-এর বাইরে গেলে কমলা হয়।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `EXM-002` Expected Move Feed
     - Used by: `PIC-001`, `LAB-014`
     - Note: এখন দেখা যায় `MTR` মিটারে: ওপরের সারির `±%`।

---

## Engine 24: Footprint Engine (`FTP`)

M1 থেকে H4, আটটি চলতি ক্যান্ডেল মিলিয়ে এখন ক্রেতা না বিক্রেতা জোরে লেনদেন করছে, কতটা, আর টাইমফ্রেমগুলো একমত কি না তা দেখায়।

- README-র অংশ: "Footprint: ক্যান্ডেলের বাঁয়ে কলাম"
- Tests: `tests/footprint.test.js`, `tests/footDraw.test.js`

### Module: Footprint Module

249. **Eight-Level Buy/Sell Footprint**
     - Feature ID: `FTP-001`
     - Engine › Module: Footprint Engine › Footprint Module
     - File: `src/analyzers/footprint.js` (`footprint`, `strengthOf`, `steady`, `spreadOver`, `FRAMES`, `FOOT`, `USUAL`)
     - কাজ: আট টাইমফ্রেমের (M1 থেকে H4) চলতি ক্যান্ডেল এমন টুকরোয় কাটে যেগুলোর লেনদেন মিল নেই, প্রতিটি নিজের স্বাভাবিকের কত গুণ তা মেপে বলে: ক্রেতা বা বিক্রেতা (১ থেকে ৩ দাগ), কেউ নয়, দ্বন্দ্ব (SPLIT) বা NEW।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FTP-003` Running M15 Seconds Feed
     - Used by: `FTP-002`, `FTP-004`, `ABS-001`, `WHL-001`
     - Note: চাপ কয়েক মিনিট টেকে (না-দেখা ডেটায় তিন দাগে ৭২%), কিন্তু দামের দিক বলে না (৪৮.৫%)।

250. **Trapped Traders Detector (TRAPPED)**
     - Feature ID: `FTP-002`
     - Engine › Module: Footprint Engine › Footprint Module
     - File: `src/analyzers/footprint.js` (`stuckIn`, `FOOT`)
     - কাজ: প্রতিটি টাইমফ্রেমে আলাদা করে: ক্যান্ডেলের ওপরে ক্রেতা বা নিচে বিক্রেতা বেশি ঢুকে এখন দাম উল্টো দিকে গেলে, তারা আটকে গেছে বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FTP-001` Eight-Level Buy/Sell Footprint
     - Used by: `FTP-004`

251. **Running M15 Seconds Feed**
     - Feature ID: `FTP-003`
     - Engine › Module: Footprint Engine › Footprint Module
     - File: `src/data/footFeed.js` (`FootFeed`, `RETRY_MS`, `WAIT`)
     - কাজ: চলতি M15 ক্যান্ডেলের সব ১ সেকেন্ডের বার জমায়; না থাকলে একবার নামায়। তার আগের ১৫ ঘণ্টা রাখা M1 ক্যান্ডেল থেকে পড়ে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-010` 1-Second Bar Store with Backfill, `MDT-016` M1 & M15 Candle Feed
     - Used by: `FTP-001`

252. **Footprint Column Display**
     - Feature ID: `FTP-004`
     - Engine › Module: Footprint Engine › Footprint Module
     - File: `src/ui/footDraw.js` (`footOf`, `footColumn`, `footStrip`, `FOOT_SIZE`)
     - কাজ: ক্যান্ডেলের বাঁয়ে কলাম: ওপরে এক ঝলকের উত্তর (তীর ও ১ থেকে ৩ দাগ), মাঝে H4 থেকে M1 আট ঘরে এগিয়ে থাকা পক্ষের % (M5 বড় ও সাদা ফ্রেমে), নিচে মোট ▲ ও ▼ %।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `FTP-001` Eight-Level Buy/Sell Footprint, `FTP-002` Trapped Traders Detector (TRAPPED)
     - Used by: `WHL-002`, `EVT-003`, `SMC-026`, `PIC-001`, `LAB-015`
     - Note: এখন দেখা যায় `MTR` মিটারে: সারি `FOOT`, M1 থেকে H4।

---

## Engine 25: Whale Tracker Engine (`WHL`)

M1 থেকে H4-এর আটটি চলতি ক্যান্ডেল মিলিয়ে বড় ট্রেডাররা বেশি কিনেছে না বেচেছে তা দেখায়।

- README-র অংশ: "Whale Tracker (Footprint-এর তৃতীয় সারি) কীভাবে পড়া হয়"
- Tests: `tests/whale.test.js`

### Module: Whale Module

253. **Big Trader Flow Detector**
     - Feature ID: `WHL-001`
     - Engine › Module: Whale Tracker Engine › Whale Module
     - Files:
       - `src/analyzers/whale.js` (`whaleOf`, `leadOf`, `WHALE`)
       - `src/data/whaleFeed.js` (`WhaleFeed`)
     - কাজ: যে সেকেন্ডে ২,৫০,০০০ ডলার বা বেশি লেনদেন হয়েছে, সেগুলোতে ক্রেতা না বিক্রেতা এগিয়ে তা M1 থেকে H4-এর আট চলতি ক্যান্ডেলে আলাদা করে দেখে, তারপর সমান গড় (শেষ এক মিনিটের)। চলতি H4 ক্যান্ডেলের না থাকা মিনিট একবার নামায় ও ব্রাউজারে রাখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-010` 1-Second Bar Store with Backfill, `MDT-002` Historical Kline Downloader, `FTP-001` Eight-Level Buy/Sell Footprint
     - Used by: `WHL-002`, `LAB-016`
     - Note: দামের দিক বলতে এটি পরীক্ষায় পাস করেনি; শুধু কী ঘটেছে তা বলে। একটি বড় অর্ডারে ১০০% হয় না: প্রতিটি ক্যান্ডেলের হিসাব ১০ লাখ ডলার থেকে শুরু।

254. **Whale Row Display (W)**
     - Feature ID: `WHL-002`
     - Engine › Module: Whale Tracker Engine › Whale Module
     - File: `src/ui/whaleDraw.js` (`whaleRowOf`, `whalePlace`, `whaleRow`)
     - কাজ: Footprint-এর নিচে ছোট দাগ ও `W ▲68%` ধরনের লেখা। কখনো লুকায় না: জানা না থাকলে বা LIVE না হলে `W – –`।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `WHL-001` Big Trader Flow Detector, `FTP-004` Footprint Column Display
     - Used by: `EVT-003`, `PIC-001`, `LAB-016`
     - Note: এখন দেখা যায় `MTR` মিটারে: `MONEY` দলের `WHAL`।

---

## Engine 26: Level Absorption Engine (`ABS`)

Key Level-এ কত আঘাত এসেছে এবং লেভেল টিকেছে না ভেঙেছে তা দেখায়।

- README-র অংশ: "Level Absorption: Key Level-এর গায়ে দেয়াল"
- Tests: `tests/footprint.test.js`, `tests/footDraw.test.js`

### Module: Absorption Module

255. **Level Absorption Detector (ABSORBED / THROUGH / UNSURE / LIGHT)**
     - Feature ID: `ABS-001`
     - Engine › Module: Level Absorption Engine › Absorption Module
     - File: `src/analyzers/absorption.js` (`absorption`, `ABSORB`)
     - কাজ: শেষ তিন বন্ধ ক্যান্ডেলে লেভেলের বিরুদ্ধে কত লেনদেন এসেছে ও শেষ ক্লোজ কোন পাশে, তা দেখে এক কথায় বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-015` Key Level Feed, `FLW-001` Hour-Adjusted Normal Volume Baseline, `FTP-001` Eight-Level Buy/Sell Footprint
     - Used by: `ABS-002`

256. **M1–H4 Absorption Feed**
     - Feature ID: `ABS-002`
     - Engine › Module: Level Absorption Engine › Absorption Module
     - File: `src/data/absorbFeed.js` (`AbsorbFeed`, `ABSORB_TIMEFRAMES`)
     - কাজ: একই লেভেল M1, M3, M5, M15, M30, H1, H2 ও H4-এ আলাদা করে মাপে, প্রতিটির নিজের ATR ও স্বাভাবিক Volume দিয়ে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `ABS-001` Level Absorption Detector (ABSORBED / THROUGH / UNSURE / LIGHT), `MDT-016` M1 & M15 Candle Feed
     - Used by: `ABS-003`, `ABS-004`
     - Note: এই ফাইলের `LATE_MS` Break Watch, Liquidity ও Touch-এর Feed-ও ব্যবহার করে।

257. **Absorption Wall Drawing**
     - Feature ID: `ABS-003`
     - Engine › Module: Level Absorption Engine › Absorption Module
     - File: `src/ui/absorbDraw.js` (`absorbOf`, `absorbWall`)
     - কাজ: লেভেলের গায়ে দেয়াল: আস্ত নীল মানে টিকেছে, ভাঙা কমলা মানে ভেঙেছে, সরু ধূসর মানে পরিষ্কার নয়। যত মোটা তত বেশি আঘাত।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `ABS-002` M1–H4 Absorption Feed, `LVL-016` Key Level Line & Label
     - Used by: `PIC-001`, `LAB-015`
     - Note: চার্টেও, `MTR` মিটারেও: `MONEY` দলের `HITS`।

258. **M1–H4 Absorption Tiles**
     - Feature ID: `ABS-004`
     - Engine › Module: Level Absorption Engine › Absorption Module
     - File: `src/ui/absorbDraw.js` (`absorbPlace`, `absorbRow`, `ABSORB_ROW`)
     - কাজ: Key Level-এর লেবেলের নিচে আটটি ছোট টাইল, M1 থেকে H4-এর দেয়াল একসাথে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `ABS-002` M1–H4 Absorption Feed, `LVL-016` Key Level Line & Label
     - Used by: `PIC-001`
     - Note: মিটারের `HITS`-এ এদের M1, M5 ও M15। ছবি: `docs/pip-key-line.png` (`mockups/key-line/tools/pictures.mjs`)।

---

## Engine 27: Touch Probability Engine (`TCH`)

৩০ মিনিটের মধ্যে দাম Key Level অন্তত একবার ছোঁবে, তার সম্ভাবনা % এ বলে।

- README-র অংশ: "Touch Probability (Key Level-এর লেবেলের %) কীভাবে পড়া হয়"
- Tests: `tests/touch.test.js`

### Module: Touch Module

259. **30-Minute Level Touch Probability**
     - Feature ID: `TCH-001`
     - Engine › Module: Touch Probability Engine › Touch Module
     - Files:
       - `src/analyzers/touch.js` (`touchChance`, `TOUCH`)
       - `src/data/touchFeed.js` (`TouchFeed`)
     - কাজ: লেভেল কত দূরে ও বাজার এখন কত নড়ছে তা দেখে মিনিটে একবার সম্ভাবনা দেয়। লেভেল টিকবে না ভাঙবে তা বলে না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-015` Key Level Feed, `EXM-002` Expected Move Feed, `MDT-016` M1 & M15 Candle Feed, `MDT-010` 1-Second Bar Store with Backfill
     - Used by: `TCH-002`, `LAB-017`

260. **Touch Probability Label**
     - Feature ID: `TCH-002`
     - Engine › Module: Touch Probability Engine › Touch Module
     - File: `src/ui/touchDraw.js` (`touchOf`, `touchPart`, `touchStrip`)
     - কাজ: চার্টে Key Level-এর লেবেলের শেষে ও মিটারের `PLACE` দলে দামের নিচে `◎ 80%`।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TCH-001` 30-Minute Level Touch Probability
     - Used by: `LVL-016`, `PIC-001`, `LAB-017`

---

## Engine 28: Break Watch Engine (`BRK`)

Key Level ভাঙার পরে ভাঙনটি টিকল (HELD) না দাম ফিরে এল (FAKE) তা অনুসরণ করে। আগাম কিছু বলে না।

- README-র অংশ: "Break Watch (ভাঙা Key Level-এর পুঁতি, FAKE ও HELD) কীভাবে পড়া হয়"
- Tests: `tests/breaks.test.js`

### Module: Break Watch Module

261. **Key Level Break Follower (FAKE / HELD)**
     - Feature ID: `BRK-001`
     - Engine › Module: Break Watch Engine › Break Watch Module
     - File: `src/analyzers/breaks.js` (`breakWatch`, `followBreak`, `BREAKS`)
     - কাজ: লেভেল ভাঙার পর ওই টাইমফ্রেমের (M1 থেকে H4) ছয়টি ক্লোজ দেখে: একটি ফিরে এলে FAKE, সবগুলো ওপারে থাকলে HELD।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-014` Key Level Selector & Holder
     - Used by: `BRK-002`, `BRK-003`, `LAB-018`

262. **Past Level Board Rebuilder**
     - Feature ID: `BRK-002`
     - Engine › Module: Break Watch Engine › Break Watch Module
     - File: `src/data/breakFeed.js` (`BreakFeed`, `BREAK_CANDLES`, `PAST_CANDLES`, `BREAK_HOLDS_H4`, `BOARDS_AT_ONCE`, `PAST_AT_ONCE`)
     - কাজ: আগের প্রতিটি ক্যান্ডেলে চার্টে কোন Key Level ছিল তা জমা ক্যান্ডেল থেকে আবার বের করে, তাই রিলোডেও একই ফল। `value()` M5-এর (মিটারে), `times()` M1 থেকে H4-এর (চার্টে)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-014` Key Level Selector & Holder, `MDT-016` M1 & M15 Candle Feed, `BRK-001` Key Level Break Follower (FAKE / HELD)
     - Used by: `BRK-003`

263. **Break Beads & Verdict Display**
     - Feature ID: `BRK-003`
     - Engine › Module: Break Watch Engine › Break Watch Module
     - File: `src/ui/breakDraw.js` (`breaksOf`, `breakBeads`, `breakPlaces`, `breakWords`)
     - কাজ: ভাঙা দামে সরু রেখা, M1 থেকে H4 প্রতিটির নিজের ক্লোজে একটি পুঁতি; দেখা চলাকালে `BREAK`, শেষে `FAKE` ✕ বা `HELD` ✓, পাশে টাইমফ্রেমের নাম। একই দামে একই রায় এক লেখায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `BRK-001` Key Level Break Follower (FAKE / HELD), `BRK-002` Past Level Board Rebuilder
     - Used by: `SMC-028`, `PIC-001`, `LAB-018`
     - Note: চার্টেও, `MTR` মিটারেও: `PLACE` দলের `BRK` (শুধু M5)। ছবি: `docs/pip-key-line.png`।

---

## Engine 29: Close Odds Engine (`ODD`)

চলতি M5 ক্যান্ডেল এখন যে পাশে আছে, সেই পাশেই বন্ধ হওয়ার সম্ভাবনা দেখায়।

- README-র অংশ: "Close Odds (ঘড়ির নিচের টাইল) কীভাবে পড়া হয়"
- Tests: `tests/closeOdds.test.js`

### Module: Close Odds Module

264. **M5 Candle Close Odds %**
     - Feature ID: `ODD-001`
     - Engine › Module: Close Odds Engine › Close Odds Module
     - File: `src/analyzers/closeOdds.js` (`closeOdds`, `oddsNow`, `ODDS`)
     - কাজ: দাম খোলার দাম থেকে কত দূরে, কত সেকেন্ড বাকি আর বাজার কত নড়ছে, এই তিনটি দিয়ে % দেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `EXM-002` Expected Move Feed, `MDT-014` Live Candle Session
     - Used by: `ODD-002`, `LAB-020`
     - Note: আগে লেখা পরীক্ষায় পাস করেনি (শেষ দিকে বেশি নিশ্চিত বলে); মালিক জেনেই রেখেছেন। শেষ ১০ সেকেন্ডে দেখায় না।

265. **Close Odds Tile**
     - Feature ID: `ODD-002`
     - Engine › Module: Close Odds Engine › Close Odds Module
     - File: `src/ui/oddsDraw.js` (`oddsOf`, `oddsPlace`, `oddsTile`, `ODDS_LOOK`)
     - কাজ: কাউন্টডাউনের নিচে `▲78%` টাইল; যত নিশ্চিত তত ভরাট, ৬০-এর নিচে ধূসর, ৯০ থেকে পুরো রঙিন।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `ODD-001` M5 Candle Close Odds %
     - Used by: `LIQ-003`, `OVH-002`, `PIC-001`, `LAB-020`
     - Note: এখন দেখা যায় `MTR` মিটারে: `MONEY` দলের `CLOS`।

---

## Engine 30: Draw on Liquidity Engine (`LIQ`)

কাছের দুই না-ছোঁয়া M15 সুইংয়ের (ওপরে BSL, নিচে SSL) কোনটিতে দাম আগে পৌঁছাবে তার সম্ভাবনা দেয়।

- README-র অংশ: "Draw on Liquidity (Close Odds-এর বাঁয়ের টাইল) কীভাবে পড়া হয়"
- Tests: `tests/liquidity.test.js`

### Module: Liquidity Module

266. **Untouched Liquidity Pool Finder (BSL / SSL)**
     - Feature ID: `LIQ-001`
     - Engine › Module: Draw on Liquidity Engine › Liquidity Module
     - File: `src/analyzers/liquidity.js` (`poolsOf`, `LIQUIDITY`)
     - কাজ: শেষ ৫ দিনের M15 সুইং High ও Low-এর মধ্যে যেগুলোতে দাম এখনো ফেরেনি, সেগুলো খোঁজে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LVL-001` Multi-Timeframe Swing Levels (S5, S15, S60, S240), `MDT-016` M1 & M15 Candle Feed
     - Used by: `LIQ-002`, `SMC-019`

267. **First-Reached Pool Probability**
     - Feature ID: `LIQ-002`
     - Engine › Module: Draw on Liquidity Engine › Liquidity Module
     - Files:
       - `src/analyzers/liquidity.js` (`drawOnLiquidity`)
       - `src/data/liquidityFeed.js` (`LiquidityFeed`)
     - কাজ: দুই পুলের দূরত্ব তুলনা করে কোনটি আগে ছোঁয়া হবে তার % দেয় (কাছেরটির সম্ভাবনা বেশি)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `LIQ-001` Untouched Liquidity Pool Finder (BSL / SSL)
     - Used by: `LIQ-003`, `SMC-025`, `LAB-021`
     - Note: আগে লেখা চারটি শর্তেই পাস করেছে; তবু ট্রেডের দিক নয়।

268. **Liquidity Tile & Pool Arrowheads**
     - Feature ID: `LIQ-003`
     - Engine › Module: Draw on Liquidity Engine › Liquidity Module
     - File: `src/ui/liquidityDraw.js` (`liquidityOf`, `liquidityTile`, `liquidityHeads`)
     - কাজ: `BSL 67%` ধরনের টাইল এবং ক্যান্ডেলের ডানে দুই পুলের দামে তীরের মাথা।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `LIQ-002` First-Reached Pool Probability, `ODD-002` Close Odds Tile
     - Used by: `PIC-001`, `LAB-021`
     - Note: এখন দেখা যায় `MTR` মিটারে: `PLACE` দলের `LIQ`।

---

## Engine 31: Overheat Engine (`OVH`)

M1-এ দাম একদিকে টানা দৌড়ে গরম হলে পরের ৫ মিনিটে কোন দিকে ফেরার ঝোঁক তা জানায়।

- README-র অংশ: "Overheat (আগুনের টাইল) কীভাবে পড়া হয়"
- Tests: `tests/overheat.test.js`

### Module: Overheat Module

269. **M1 Run Overheat Detector**
     - Feature ID: `OVH-001`
     - Engine › Module: Overheat Engine › Overheat Module
     - Files:
       - `src/analyzers/overheat.js` (`heatAt`, `overheat`, `HEAT`)
       - `src/data/overheatFeed.js` (`OverheatFeed`)
     - কাজ: প্রতিটি M1 চাল নিজের দিক গরম করে, ৩ মিনিটে অর্ধেক ঠান্ডা হয়। সীমা পেরোলে উল্টো দিকে ফেরার কথা বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-016` M1 & M15 Candle Feed
     - Used by: `OVH-002`, `OVH-003`, `LAB-022`, `CHN-001`
     - Note: আগে লেখা পাঁচটি শর্তেই পাস করেছে; প্রভাব ছোট (৫৪.৯%)।

270. **Overheat Flame Tile & Fuse**
     - Feature ID: `OVH-002`
     - Engine › Module: Overheat Engine › Overheat Module
     - File: `src/ui/overheatDraw.js` (`overheatOf`, `overheatTile`, `fuseOf`)
     - কাজ: গরম থাকলে আগুনের চিহ্ন ও ফেরার দিকের তীর; নিচের সলতে এক মিনিটে পুড়ে শেষ হয়।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `OVH-001` M1 Run Overheat Detector, `ODD-002` Close Odds Tile
     - Used by: `PIC-001`, `LAB-022`
     - Note: এখন দেখা যায় `MTR` মিটারে: `RETURN` দলের `HEAT`।

271. **Overheated Candle Glow**
     - Feature ID: `OVH-003`
     - Engine › Module: Overheat Engine › Overheat Module
     - File: `src/ui/overheatDraw.js` (`overheatGlow`, `HEAT_CANDLES`)
     - কাজ: যে ক্যান্ডেলগুলোর দৌড়ে বাজার গরম হয়েছে তাদের পেছনে কমলা আভা।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `OVH-001` M1 Run Overheat Detector
     - Used by: `PIC-001`
     - Note: এখন দেখা যায় `MTR` মিটারে: `RETURN` দলের `HEAT`।

---

## Engine 32: Pattern Score Engine (`PSC`)

H4 থেকে M1 পর্যন্ত ছয় টাইমফ্রেমের প্যাটার্ন পড়ে M5 স্ক্যাল্পিংয়ের জন্য এক লাইনের একটি কার্ড: দিক, স্কোর (০–১০০, জেতার সম্ভাবনা নয়), টাইমফ্রেমের মিল বা দ্বন্দ্ব, Trigger ও বাতিলের দাম। কখনো হাইড হয় না।

- README-র অংশ: "Pattern Engine (চার্টের নিচের এক লাইনের কার্ড) কীভাবে পড়া হয়"
- Tests: `tests/patternScore.test.js`, `tests/patternScoreCard.test.js`

### Module: Pattern Score Module

আগের ইঞ্জিন (পরের M5 ক্যান্ডেলের দিকের %)। ২৮ ডিসেম্বর ২০২৬-এ নতুনটি এর জায়গা নিয়েছে; শেষ দেখা যায় `fbe2cf1` সংস্করণে।

272. **12-Kind Candle Classifier**
     - Feature ID: `PSC-001`
     - Engine › Module: Pattern Score Engine › Pattern Score Module
     - কাজ: প্রতিটি ক্যান্ডেলকে দিক, বডির আকার ও লম্বা উইক দেখে ১২ ধরনের একটিতে ফেলত।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)
     - Note: এর জায়গায় `PSC-009` Single Timeframe Pattern Reading। পরীক্ষা ও নকশা `LAB-023`-এ।

273. **Learned Pattern Weight Table**
     - Feature ID: `PSC-002`
     - Engine › Module: Pattern Score Engine › Pattern Score Module
     - কাজ: প্রতিটি প্যাটার্নের পরে আগে কী হয়েছে তা থেকে শেখা ওজন।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)
     - Note: এর জায়গায় `PSC-010` Multi-Timeframe Pattern Score & Conflict। পরীক্ষা ও নকশা `LAB-023`-এ।

274. **Next M5 Candle Direction %**
     - Feature ID: `PSC-003`
     - Engine › Module: Pattern Score Engine › Pattern Score Module
     - কাজ: তিন টাইমফ্রেমের শেখা ওজন যোগ করে পরের M5 ক্যান্ডেলের দিকের %।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)
     - Note: এর জায়গায় `PSC-010` Multi-Timeframe Pattern Score & Conflict। পরীক্ষা ও নকশা `LAB-023`-এ।

275. **Pattern Score Tile**
     - Feature ID: `PSC-004`
     - Engine › Module: Pattern Score Engine › Pattern Score Module
     - কাজ: ওপরের সারির বাঁয়ে ছোট টাইল: % আর তিন ছোট ক্যান্ডেল।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)
     - Note: এর জায়গায় `PSC-012` One-Line Pattern Card। পরীক্ষা ও নকশা `LAB-023`-এ।

### Module: Pattern Detection Module

276. **Classic Patterns on Any Timeframe**
     - Feature ID: `PSC-005`
     - Engine › Module: Pattern Score Engine › Pattern Detection Module
     - File: `src/analyzers/patternShapes.js` (`classicShapes`, `historiesOf`, `CODES`)
     - কাজ: অ্যাপের পুরোনো Detector-গুলো না বদলে যেকোনো টাইমফ্রেমের ক্যান্ডেলে চালায় এবং ১১টি প্যাটার্নকে (Double, Triple, H&S, Flag, Pennant, Triangle, Wedge, Pin Bar, Engulfing, Star, Inside Bar) এক রকম রেকর্ডে আনে: পক্ষ, Trigger, বাতিলের দাম, গড়ন কতটা নিখুঁত।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PAT-001` Double Top Pattern, `PAT-003` Triple Top Pattern, `PAT-005` Head & Shoulders Top Pattern, `PAT-007` Bull Flag Pattern, `PAT-009` Bull Pennant Pattern, `PAT-011` Ascending Triangle Pattern, `CDL-001` Bullish Engulfing Candle, `CDL-003` Hammer Pin Bar
     - Used by: `PSC-007`, `PSC-009`
     - Note: ওই Detector-গুলোর নিয়ম বা সীমা বদলালে এর ফলও বদলাবে।

277. **Squeeze, Breakout, Failed Breakout & Liquidity Sweep**
     - Feature ID: `PSC-006`
     - Engine › Module: Pattern Score Engine › Pattern Detection Module
     - File: `src/analyzers/patternMoves.js` (`moveShapes`, `pivots`, `MOVES`)
     - কাজ: নিজের চারটি Detector: ছোট বাক্সে আটকে থাকা দাম, দুই বা বেশি ছোঁয়ার স্তর ভাঙা, ভেঙে ৪ ক্যান্ডেলের মধ্যে ফিরে আসা, আর পুরোনো Low/High-এর ওপারে উইক দিয়ে ফিরে আসা।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `PSC-007`, `PSC-009`

278. **Pattern Life Cycle (No Repaint)**
     - Feature ID: `PSC-007`
     - Engine › Module: Pattern Score Engine › Pattern Detection Module
     - File: `src/analyzers/patternScore.js` (`lifeOf`, `strengthOf`, `LIFE`, `HALF`, `BASE`)
     - কাজ: প্রতিটি প্যাটার্ন: প্রস্তুত, নিশ্চিত, ব্যর্থ বা মেয়াদ শেষ। শুধু বন্ধ ক্যান্ডেল থেকে, তাই পরে বদলায় না। জোর টাইমফ্রেমের নিজের ক্যান্ডেল গুনে ধীরে কমে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PSC-005` Classic Patterns on Any Timeframe, `PSC-006` Squeeze, Breakout, Failed Breakout & Liquidity Sweep
     - Used by: `PSC-009`

279. **Forming Pattern Hint**
     - Feature ID: `PSC-008`
     - Engine › Module: Pattern Score Engine › Pattern Detection Module
     - Files:
       - `src/analyzers/patternShapes.js` (`hintOf`)
       - `src/data/patternScoreFeed.js` (`HINT_MS`)
     - কাজ: চলতি ক্যান্ডেলে কোনো চার্ট প্যাটার্ন তৈরি হচ্ছে কি না, সেকেন্ডে একবারের বেশি নয়। দাগকাটা চিহ্নে দেখানো হয়, স্কোরে ধরা হয় না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PSC-005` Classic Patterns on Any Timeframe, `PSC-011` Pattern Engine Candle Feed (M30, H1, H4)
     - Used by: `PSC-012`

### Module: Pattern Answer Module

280. **Single Timeframe Pattern Reading**
     - Feature ID: `PSC-009`
     - Engine › Module: Pattern Score Engine › Pattern Answer Module
     - File: `src/analyzers/patternScore.js` (`readFrame`, `READ`, `FEWEST`)
     - কাজ: এক টাইমফ্রেমের শেষ ৪০০টি বন্ধ ক্যান্ডেল থেকে সবচেয়ে জোরালো প্যাটার্ন, তার প্রেক্ষাপট (আগের চাল, জায়গা, Volume) ও সামনের Swing। প্যাটার্ন না থাকলে দাম কোন দিকে যাচ্ছে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PSC-005` Classic Patterns on Any Timeframe, `PSC-006` Squeeze, Breakout, Failed Breakout & Liquidity Sweep, `PSC-007` Pattern Life Cycle (No Repaint), `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `PSC-010`, `PSC-011`

281. **Multi-Timeframe Pattern Score & Conflict**
     - Feature ID: `PSC-010`
     - Engine › Module: Pattern Score Engine › Pattern Answer Module
     - File: `src/analyzers/patternScore.js` (`patternAnswer`, `shareOf`, `WEIGHT`, `RULE`)
     - কাজ: স্কোর ০–১০০: M5 প্যাটার্ন ৪০, প্রেক্ষাপট ২৫, অন্য টাইমফ্রেম ৩৫। একই চাল দুবার গোনে না। M15 বা বড়গুলো মিলে স্পষ্ট উল্টো হলে দিক না দিয়ে CONFLICT, সর্বোচ্চ ৪৯।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PSC-009` Single Timeframe Pattern Reading
     - Used by: `PSC-011`, `PSC-012`
     - Note: জেতার সম্ভাবনা নয়। ওজন যুক্তি দিয়ে ঠিক করা, ব্যাকটেস্ট করা হয়নি।

282. **Pattern Engine Candle Feed (M30, H1, H4)**
     - Feature ID: `PSC-011`
     - Engine › Module: Pattern Score Engine › Pattern Answer Module
     - File: `src/data/patternScoreFeed.js` (`PatternScoreFeed`, `ASKED`, `LATE_MS`, `RETRY_MS`)
     - কাজ: M30, H1 ও H4 ক্যান্ডেল শুরুতে একবার, পরে শুধু ক্লোজের পরে আনে (key ছাড়া); M1, M5 ও M15 রাখা ক্যান্ডেল থেকে শুধু পড়ে। LIVE না থাকলে শেষ ফল ও তার বয়স দেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed, `PSC-009` Single Timeframe Pattern Reading, `PSC-010` Multi-Timeframe Pattern Score & Conflict
     - Used by: `PSC-008`, `PSC-012`

283. **One-Line Pattern Card**
     - Feature ID: `PSC-012`
     - Engine › Module: Pattern Score Engine › Pattern Answer Module
     - File: `src/ui/patternScoreDraw.js` (`patternCard`, `patternCardOf`, `patternSign`, `STEPS`)
     - কাজ: চার্টের ঠিক নিচে নিজের সারিতে: বাঁয়ে সারকথা, তারপর H4, H1, M30, M15, বড় M5 ও M1-এর ঘর। PiP ও পেজ দুটোতেই, সব অবস্থায়; জায়গা কমলে ধাপে ধাপে ছোট হয়।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `PSC-010` Multi-Timeframe Pattern Score & Conflict, `PSC-011` Pattern Engine Candle Feed (M30, H1, H4), `PSC-008` Forming Pattern Hint
     - Used by: `PIC-001`, `LAB-026`
     - Note: এখন দেখা যায় `MTR` মিটারে: সারি `PATTERN` ও `ALSO`, আর তাদের `ALL`।

---

## Engine 33: Event Risk Clock Engine (`EVT`)

আগে থেকে জানা বড় খবরের সময় কাছে এলে জানায়। দিক বলে না।

- README-র অংশ: "Event Risk Clock (Footprint-এর নিচের টাইল) কীভাবে পড়া হয়"
- Tests: `tests/eventClock.test.js`

### Module: Event Clock Module

284. **Economic Event Calendar (CPI, JOBS, PPI, FOMC, NYSE)**
     - Feature ID: `EVT-001`
     - Engine › Module: Event Risk Clock Engine › Event Clock Module
     - File: `src/analyzers/eventClock.js` (`EVENT_DAYS`, `EVENT_KINDS`, `eventsOf`)
     - কাজ: CPI, চাকরির রিপোর্ট, PPI, FOMC ও New York শেয়ারবাজার খোলার তারিখ ও সময় রাখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SES-002` Daylight-Saving-Aware Time Conversion
     - Used by: `EVT-002`, `LAB-019`
     - Note: তারিখ ৩১ ডিসেম্বর ২০২৭ পর্যন্ত লেখা। বছরে একবার EVENT_DAYS হালনাগাদ করতে হবে।

285. **Event Proximity & Hot Window**
     - Feature ID: `EVT-002`
     - Engine › Module: Event Risk Clock Engine › Event Clock Module
     - File: `src/analyzers/eventClock.js` (`eventAt`, `EventClock`, `EVENT`)
     - কাজ: ঘটনার ৩০ মিনিট আগে থেকে ৬০ মিনিট পর পর্যন্ত জানায় (FOMC-তে ৯০); ১৫ মিনিট আগে থেকে ২০ মিনিট পর পর্যন্ত "গরম"। SMC-ও এই সময়ে সংকেত আটকায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `EVT-001` Economic Event Calendar (CPI, JOBS, PPI, FOMC, NYSE)
     - Used by: `EVT-003`, `SMC-023`

286. **Event Countdown Tile**
     - Feature ID: `EVT-003`
     - Engine › Module: Event Risk Clock Engine › Event Clock Module
     - File: `src/ui/eventDraw.js` (`eventOf`, `eventPlace`, `eventMark`)
     - কাজ: Footprint-এর নিচে ছোট হলুদ টাইল: ঘটনার নাম ও কত মিনিট বাকি বা পার হয়েছে। Whale Tracker-এর সারির নিচে বসে; জায়গা কম হলে ছোট হয়।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `EVT-002` Event Proximity & Hot Window, `FTP-004` Footprint Column Display, `WHL-002` Whale Row Display (W)
     - Used by: `PIC-001`, `LAB-019`
     - Note: এখন দেখা যায় `MTR` মিটারে: ওপরের সারিতে খবরের নাম ও মিনিট।

---

## Engine 34: SMC Confluence Engine (`SMC`)

Smart Money Concepts-এর পুরো ক্রম (Stop নেওয়া, M5 ঘোরা, Zone-এ ফেরা, M1 ঘোরা) মেলে কি না দেখে। ২৮ শর্ত, ১০ স্তর এবং একটি উত্তর: BUY, SELL, STRONG বা NO TRADE।

- README-র অংশ: "SMC Confluence (চার্টের নিচের দশ ঘর ও SMC ফলক) কীভাবে পড়া হয়"
- Tests: `tests/smcAgain.test.js`, `tests/smcAhead.test.js`, `tests/smcDefinitions.test.js`, `tests/smcDraw.test.js`, `tests/smcFeatures.test.js`, `tests/smcFeed.test.js`, `tests/smcIdeal.test.js`, `tests/smcRules.test.js`, `tests/smcSound.test.js`, `tests/smcStructure.test.js`

### Module: Structure & Displacement Module

287. **Displacement Detector**
     - Feature ID: `SMC-001`
     - Engine › Module: SMC Confluence Engine › Structure & Displacement Module
     - File: `src/analyzers/smcContext.js` (`displacementAt`, `SMC`)
     - কাজ: জোরালো একমুখী চাল খোঁজে: বড় বডি, ছোট উইক, বা টানা তিন ক্যান্ডেল।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-002` Wilder ATR Series (Shared Yardstick)
     - Used by: `SMC-002`, `SMC-008`, `SMC-009`, `SMC-010`

288. **Market Structure Shift (MSS) Reader**
     - Feature ID: `SMC-002`
     - Engine › Module: SMC Confluence Engine › Structure & Displacement Module
     - Files:
       - `src/analyzers/smcContext.js` (`breaksOf`)
       - `src/analyzers/smcConfluence.js` (`shiftsOf`)
     - কাজ: Displacement ও Gap-সহ CHoCH বা BOS-কে আসল ঘোরা (Shift) হিসেবে ধরে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-001` Displacement Detector, `SCR-001` Structure Break Weight Table (W × ρ), `STR-002` CHoCH Detector (Change of Character), `STR-003` BOS Detector (Break of Structure)
     - Used by: `SMC-003`, `SMC-009`, `SMC-019`, `SMC-021`

289. **Dealing Range & Premium/Discount**
     - Feature ID: `SMC-003`
     - Engine › Module: SMC Confluence Engine › Structure & Displacement Module
     - File: `src/analyzers/smcContext.js` (`rangesOf`, `rangeAt`, `placeIn`)
     - কাজ: M5 ও M15-এর চলতি Range বের করে এবং দাম তার দামি (Premium) না সস্তা (Discount) অংশে তা বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-002` Market Structure Shift (MSS) Reader
     - Used by: `SMC-004`, `SMC-019`, `SMC-024`

290. **OTE / Fibonacci Retracement (62–79%)**
     - Feature ID: `SMC-004`
     - Engine › Module: SMC Confluence Engine › Structure & Displacement Module
     - Files:
       - `src/analyzers/smcConfluence.js` (`CONDITIONS`)
       - `src/analyzers/smcContext.js` (`SMC`)
     - কাজ: চালের ৬২–৭৯% ফেরত এসেছে কি না দেখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-003` Dealing Range & Premium/Discount
     - Used by: `SMC-019`

### Module: SMC Liquidity Module

291. **SMC Liquidity Pool Map**
     - Feature ID: `SMC-005`
     - Engine › Module: SMC Confluence Engine › SMC Liquidity Module
     - File: `src/analyzers/smcLiquidity.js` (`poolsKnown`, `longPools`, `poolsOfQuarters`, `sessionsOf`)
     - কাজ: আগের দিন, সপ্তাহ, মাস, সেশন, সমান High/Low ও সুইং থেকে Liquidity-র তালিকা বানায়, প্রতিটি কখন জানা গেছে তা সহ।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SES-003` Session Instance Calculator, `MDT-016` M1 & M15 Candle Feed, `SMC-017` ETHUSDT & BTC Daily Candle Source, `LVL-001` Multi-Timeframe Swing Levels (S5, S15, S60, S240), `LVL-002` Equal Highs / Equal Lows (EQH, EQL)
     - Used by: `SMC-006`, `SMC-007`

292. **Sweep / Grab / Break Classifier**
     - Feature ID: `SMC-006`
     - Engine › Module: SMC Confluence Engine › SMC Liquidity Module
     - File: `src/analyzers/smcLiquidity.js` (`sweepsOf`)
     - কাজ: পুলে কী ঘটেছে বলে: GRAB (শুধু উইক), SWEEP (১–২ ক্লোজ গিয়ে ফেরা), BREAK (ওপারেই থাকা)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-005` SMC Liquidity Pool Map, `RNG-004` Range Breakout Confirmation, `LVL-013` Level State Tracker
     - Used by: `SMC-010`, `SMC-015`, `SMC-019`, `SMC-021`

293. **Inducement (IDM) Detector**
     - Feature ID: `SMC-007`
     - Engine › Module: SMC Confluence Engine › SMC Liquidity Module
     - File: `src/analyzers/smcLiquidity.js` (`inducementAt`)
     - কাজ: Zone-এর আগের ছোট ফাঁদ নেওয়া হয়েছে কি না দেখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-005` SMC Liquidity Pool Map
     - Used by: `SMC-019`, `SMC-021`

### Module: SMC Zones Module

294. **Fair Value Gap Zones (FVG, IFVG, Implied FVG)**
     - Feature ID: `SMC-008`
     - Engine › Module: SMC Confluence Engine › SMC Zones Module
     - Files:
       - `src/analyzers/smcContext.js` (`gapsOf`)
       - `src/analyzers/smcZones.js` (`zonesOf`, `GAPS`)
     - কাজ: দামের ফাঁক (FVG), উল্টে যাওয়া ফাঁক (IFVG) ও লুকানো ফাঁক (Implied) খোঁজে, M5 ও M15-এ।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-001` Displacement Detector
     - Used by: `SMC-009`, `SMC-011`

295. **Order Block, Breaker & Mitigation Zones**
     - Feature ID: `SMC-009`
     - Engine › Module: SMC Confluence Engine › SMC Zones Module
     - File: `src/analyzers/smcZones.js` (`zonesOf`, `BLOCKS`)
     - কাজ: Displacement, Gap ও Structure Break তিনটিই থাকলে তবেই Order Block। Order Block ভেঙে গেলে উল্টো দিকের Breaker; কাঠামো না ভাঙা প্রার্থী ভেঙে গেলে Mitigation Block।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-001` Displacement Detector, `SMC-002` Market Structure Shift (MSS) Reader, `SMC-008` Fair Value Gap Zones (FVG, IFVG, Implied FVG)
     - Used by: `SMC-011`

296. **Rejection Block & Supply/Demand Zones**
     - Feature ID: `SMC-010`
     - Engine › Module: SMC Confluence Engine › SMC Zones Module
     - File: `src/analyzers/smcZones.js` (`zonesOf`, `strengthAt`)
     - কাজ: লম্বা উইকের Rejection Block এবং Supply ও Demand এলাকা ও তার জোর।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-001` Displacement Detector, `SMC-006` Sweep / Grab / Break Classifier
     - Used by: `SMC-011`

297. **Zone Life-Cycle Tracker**
     - Feature ID: `SMC-011`
     - Engine › Module: SMC Confluence Engine › SMC Zones Module
     - File: `src/analyzers/smcZones.js` (`stateAt`, `touches`, `touchedLately`, `knownAt`)
     - কাজ: প্রতিটি Zone-এর অবস্থা রাখে: FRESH, TAPPED, MITIGATED, INVALID, EXPIRED।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-008` Fair Value Gap Zones (FVG, IFVG, Implied FVG), `SMC-009` Order Block, Breaker & Mitigation Zones, `SMC-010` Rejection Block & Supply/Demand Zones
     - Used by: `SMC-018`, `SMC-019`, `SMC-021`

### Module: SMC Context Story Module

298. **H1 & H4 Bias Reader**
     - Feature ID: `SMC-012`
     - Engine › Module: SMC Confluence Engine › SMC Context Story Module
     - File: `src/analyzers/smcStory.js` (`hoursOf`, `biasAt`)
     - কাজ: M15 থেকে H1 ও H4 ক্যান্ডেল গড়ে তাদের দিক বের করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-016` M1 & M15 Candle Feed, `LVL-001` Multi-Timeframe Swing Levels (S5, S15, S60, S240)
     - Used by: `SMC-013`, `SMC-019`

299. **Candle Range Theory (CRT) Detector**
     - Feature ID: `SMC-013`
     - Engine › Module: SMC Confluence Engine › SMC Context Story Module
     - File: `src/analyzers/smcStory.js` (`crtAt`)
     - কাজ: H4 বা H1 ক্যান্ডেল আগেরটির বাইরে গিয়ে ভেতরে বন্ধ হলো কি না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-012` H1 & H4 Bias Reader
     - Used by: `SMC-019`

300. **Killzone & Silver Bullet Clock**
     - Feature ID: `SMC-014`
     - Engine › Module: SMC Confluence Engine › SMC Context Story Module
     - File: `src/analyzers/smcStory.js` (`clockAt`, `earlyIn`)
     - কাজ: New York-এর ঘড়িতে London (২–৫টা), New York (৭–১১টা) ও Silver Bullet (১০টা ও ১৪টার ঘণ্টা) সময় চলছে কি না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SES-002` Daylight-Saving-Aware Time Conversion, `SES-003` Session Instance Calculator
     - Used by: `SMC-020`

301. **Power of Three (Judas Swing) Reader**
     - Feature ID: `SMC-015`
     - Engine › Module: SMC Confluence Engine › SMC Context Story Module
     - File: `src/analyzers/smcStory.js` (`threeAt`, `midnightAt`)
     - কাজ: Asia-তে জমা, একদিকে ফাঁদ, তারপর আসল চাল, এই ক্রম মেলে কি না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-006` Sweep / Grab / Break Classifier, `SES-003` Session Instance Calculator
     - Used by: `SMC-019`

302. **SMT Divergence (BTC vs ETH)**
     - Feature ID: `SMC-016`
     - Engine › Module: SMC Confluence Engine › SMC Context Story Module
     - File: `src/analyzers/smcStory.js` (`smtOf`)
     - কাজ: BTC নতুন High/Low করেছে কিন্তু ETH করেনি (বা উল্টো) কি না।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `SMC-017` ETHUSDT & BTC Daily Candle Source
     - Used by: `SMC-019`
     - Note: ETHUSDT ডেটা না এলে এই শর্ত "জানা নেই" থাকে, বাকি হিসাব চলে।

303. **ETHUSDT & BTC Daily Candle Source**
     - Feature ID: `SMC-017`
     - Engine › Module: SMC Confluence Engine › SMC Context Story Module
     - File: `src/data/smcFeed.js` (`CandleSource`, `SMC_ASK_MS`)
     - কাজ: প্রতি M5-এ ETHUSDT-র M5 ক্যান্ডেল এবং দিনে একবার BTC-র দৈনিক ক্যান্ডেল আনে।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `MDT-005` Exchange Server Clock Synchronizer, `MID-005` Multi-Exchange Source Fetcher
     - Used by: `SMC-005`, `SMC-016`, `SMC-025`

304. **Zone Delta & CISD Reader**
     - Feature ID: `SMC-018`
     - Engine › Module: SMC Confluence Engine › SMC Context Story Module
     - File: `src/analyzers/smcStory.js` (`deltaAt`, `minuteAt`)
     - কাজ: Zone ছোঁয়ার পরে কেনা না বেচা বেশি (Delta), শেষ উল্টো ক্যান্ডেলগুলোর শুরু পেরিয়ে M1 ক্লোজ হলো কি না (CISD), এবং M1 ঘুরেছে কি না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-011` Zone Life-Cycle Tracker, `MDT-016` M1 & M15 Candle Feed
     - Used by: `SMC-019`

### Module: Scoring & Signal Module

305. **28 Weighted SMC Conditions & Bull/Bear %**
     - Feature ID: `SMC-019`
     - Engine › Module: SMC Confluence Engine › Scoring & Signal Module
     - File: `src/analyzers/smcConfluence.js` (`CONDITIONS`, `scoreOf`)
     - কাজ: ২৮টি শর্তের ওজন (মোট ১০০) যোগ করে Bull % ও Bear % দেয়। একই ঘটনা একবারই পুরো গোনে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-002` Market Structure Shift (MSS) Reader, `SMC-003` Dealing Range & Premium/Discount, `SMC-004` OTE / Fibonacci Retracement (62–79%), `SMC-006` Sweep / Grab / Break Classifier, `SMC-007` Inducement (IDM) Detector, `SMC-011` Zone Life-Cycle Tracker, `SMC-012` H1 & H4 Bias Reader, `SMC-013` Candle Range Theory (CRT) Detector, `SMC-015` Power of Three (Judas Swing) Reader, `SMC-016` SMT Divergence (BTC vs ETH), `SMC-018` Zone Delta & CISD Reader, `LVL-015` Key Level Feed, `TLN-005` Trendline Display Selector, `LIQ-001` Untouched Liquidity Pool Finder (BSL / SSL)
     - Used by: `SMC-020`, `SMC-022`, `SMC-029`, `SMC-030`, `LAB-024`
     - Note: % হলো SMC-র শর্ত কতটা মিলেছে, জেতার সম্ভাবনা নয়।

306. **Ten-Layer Confluence Checklist**
     - Feature ID: `SMC-020`
     - Engine › Module: SMC Confluence Engine › Scoring & Signal Module
     - File: `src/analyzers/smcConfluence.js` (`LAYERS`)
     - কাজ: দশ স্তর পূর্ণ কি না দেখে: HTF, STRUCT, LIQ, SHIFT, POI, LOC, TIME, M1, PROOF, TARGET।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-019` 28 Weighted SMC Conditions & Bull/Bear %, `SMC-014` Killzone & Silver Bullet Clock
     - Used by: `SMC-022`, `SMC-027`

307. **SMC Setup Sequencer (Reversal / Continuation)**
     - Feature ID: `SMC-021`
     - Engine › Module: SMC Confluence Engine › Scoring & Signal Module
     - File: `src/analyzers/smcConfluence.js` (`smcRun`, `runTo`, `poisAt`, `atEdge`)
     - কাজ: ঘটনার ক্রম মেনে Setup অনুসরণ করে: Sweep, তারপর Shift, তারপর Zone-এ ফেরা, তারপর M1 ঘোরা। ক্রম উল্টো হলে গোনে না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-002` Market Structure Shift (MSS) Reader, `SMC-006` Sweep / Grab / Break Classifier, `SMC-007` Inducement (IDM) Detector, `SMC-011` Zone Life-Cycle Tracker
     - Used by: `SMC-022`, `SMC-024`

308. **SMC Signal Grading (BUY / STRONG / 10 of 10)**
     - Feature ID: `SMC-022`
     - Engine › Module: SMC Confluence Engine › Scoring & Signal Module
     - File: `src/analyzers/smcConfluence.js` (`gradeOf`, `signalWord`, `judge`, `SMC`)
     - কাজ: অন্তত ৭ স্তরে BUY/SELL, ৯ স্তরে STRONG, ১০ স্তরে 10/10।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-019` 28 Weighted SMC Conditions & Bull/Bear %, `SMC-020` Ten-Layer Confluence Checklist, `SMC-021` SMC Setup Sequencer (Reversal / Continuation)
     - Used by: `SMC-023`, `SMC-025`, `SMC-028`, `LAB-024`

309. **SMC Signal Veto Rules**
     - Feature ID: `SMC-023`
     - Engine › Module: SMC Confluence Engine › Scoring & Signal Module
     - File: `src/analyzers/smcConfluence.js` (`vetoOf`, `gradeOf`)
     - কাজ: উল্টো Shift, কাছেই উল্টো Zone, খবরের সময়, বা বাতিলের দাম খুব কাছে হলে সংকেত আটকায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-022` SMC Signal Grading (BUY / STRONG / 10 of 10), `EVT-002` Event Proximity & Hot Window
     - Used by: `SMC-025`

310. **SMC Target & Invalidation Levels**
     - Feature ID: `SMC-024`
     - Engine › Module: SMC Confluence Engine › Scoring & Signal Module
     - File: `src/analyzers/smcConfluence.js` (`goalOf`, `linesOf`, `finish`)
     - কাজ: সংকেত কোন দামে ভুল প্রমাণ হবে (✕) ও লক্ষ্য কোথায় (◎) ঠিক করে, এবং শেষ অবস্থা বলে: REACHED, INVALID, EXPIRED।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-003` Dealing Range & Premium/Discount, `SMC-021` SMC Setup Sequencer (Reversal / Continuation)
     - Used by: `SMC-025`, `SMC-028`

### Module: SMC Feed & Display Module

311. **SMC Confluence Feed**
     - Feature ID: `SMC-025`
     - Engine › Module: SMC Confluence Engine › SMC Feed & Display Module
     - File: `src/data/smcFeed.js` (`SmcFeed`, `enginesOf`, `shownOf`)
     - কাজ: প্রতি M5 ক্লোজে ছোট ছোট ধাপে হিসাব চালায়; দাম Zone-এ থাকলে M1 ক্লোজেও।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed, `SCR-008` Bullish % / Bearish % Calculator, `LVL-015` Key Level Feed, `LIQ-002` First-Reached Pool Probability, `TLN-001` Micro-Trendline Finder, `SMC-017` ETHUSDT & BTC Daily Candle Source, `SMC-022` SMC Signal Grading (BUY / STRONG / 10 of 10), `SMC-023` SMC Signal Veto Rules, `SMC-024` SMC Target & Invalidation Levels
     - Used by: `SMC-026`, `SMC-027`, `SMC-028`, `SND-007`

312. **SMC Count, % & Direction Strip**
     - Feature ID: `SMC-026`
     - Engine › Module: SMC Confluence Engine › SMC Feed & Display Module
     - File: `src/ui/smcDraw.js` (`smcSignalOf`, `smcPicture`, `SMC_TALE`)
     - কাজ: বাঁয়ের ফিতায় `SMC 7/10`, এগিয়ে থাকা পক্ষের %, M1·M5·M15-এর তিন তীর এবং Premium/Discount কাঁটা।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-025` SMC Confluence Feed, `FTP-004` Footprint Column Display
     - Used by: `PIC-001`

313. **SMC Ten-Layer Cells Row**
     - Feature ID: `SMC-027`
     - Engine › Module: SMC Confluence Engine › SMC Feed & Display Module
     - File: `src/ui/smcDraw.js` (`cells`, `SMC_SHORT`, `SMC_PALE`)
     - কাজ: ক্যান্ডেলের ঠিক নিচে দশ ঘর: ভরা, আধা ভরা, খালি বা বিন্দু (জানা নেই); পাশে কিসের অপেক্ষা, যেমন `WAITS M1 SHIFT`।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-020` Ten-Layer Confluence Checklist, `SMC-025` SMC Confluence Feed
     - Used by: `PIC-001`

314. **SMC Signal Plate & Chart Marks**
     - Feature ID: `SMC-028`
     - Engine › Module: SMC Confluence Engine › SMC Feed & Display Module
     - File: `src/ui/smcDraw.js` (`plateDraw`, `railsDraw`, `zoneDraw`, `hookAt`, `hookDraw`, `SMC_HOOK`)
     - কাজ: নতুন সংকেতে `▲ SMC BUY` ফলক, চার্টে Zone-এর বন্ধনী, Stop নেওয়ার বাঁকা তীর (কোনো ক্যান্ডেল বা লেখার নিচে চাপা পড়ে না) এবং ✕ ও ◎-এর দাগ।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-022` SMC Signal Grading (BUY / STRONG / 10 of 10), `SMC-024` SMC Target & Invalidation Levels, `SMC-025` SMC Confluence Feed, `BRK-003` Break Beads & Verdict Display, `FIV-005` Five-Minute Call Chart Plate
     - Used by: `PIC-001`, `LAB-024`

315. **SMC Condition Ledger (Debug)**
     - Feature ID: `SMC-029`
     - Engine › Module: SMC Confluence Engine › SMC Feed & Display Module
     - Files:
       - `src/analyzers/smcConfluence.js` (`explain`)
       - `src/data/smcFeed.js` (`explain`)
     - কাজ: ২৮ শর্তের কোনটি কত পয়েন্ট দিল তার খাতা। পর্দায় দেখায় না।
     - Status: 🟡 Active, কিন্তু পর্দায় দেখানো হয় না (Internal)
     - Depends on: `SMC-019` 28 Weighted SMC Conditions & Bull/Bear %

316. **SMC Concept Status List (Touch List Data)**
     - Feature ID: `SMC-030`
     - Engine › Module: SMC Confluence Engine › SMC Feed & Display Module
     - Files:
       - `src/analyzers/smcConfluence.js` (`FEATURES`, `featuresOf`)
       - `src/analyzers/smcContext.js` (`volumeGapsOf`, `voidsOf`, `filledOf`)
     - কাজ: Breaker, BPR, Liquidity Void-সহ প্রতিটি SMC ধারণার এখনকার অবস্থা আলাদা করে দেয়।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: `SMC-019` 28 Weighted SMC Conditions & Bull/Bear %
     - Note: আগে চার্টে টোকা দিলে এই তালিকা খুলত; মালিকের কথায় সরানো হয়েছে। এখন শুধু টেস্ট এটি ডাকে।

---

## Engine 35: Sound Alert Engine (`SND`)

গুরুত্বপূর্ণ নতুন ঘটনায় একবার করে আলাদা সুর বাজায়।

- README-র অংশ: "পেজে যা আছে"
- Tests: `tests/sound.test.js`, `tests/smcSound.test.js`

### Module: Sound Module

317. **Web Audio Speaker & Unlock**
     - Feature ID: `SND-001`
     - Engine › Module: Sound Alert Engine › Sound Module
     - File: `src/ui/sound.js` (`Speaker`)
     - কাজ: সুর বাজানোর যন্ত্র। ব্রাউজারের নিয়মে পেজে একবার ছোঁয়ার পরে শব্দ চালু হয়; একাধিক শব্দ এলে পরপর বাজায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: নেই
     - Used by: `SND-002`, `SND-004`, `SND-006`, `SND-007`

318. **Range Breakout Sound**
     - Feature ID: `SND-002`
     - Engine › Module: Sound Alert Engine › Sound Module
     - File: `src/ui/sound.js` (`BreakoutSound`, `BREAKOUT_TONES`, `freshBreakout`)
     - কাজ: M5 Range ওপরে ভাঙলে দুটি উঠতি সুর, নিচে ভাঙলে দুটি নামতি সুর।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `RNG-004` Range Breakout Confirmation, `SND-001` Web Audio Speaker & Unlock
     - Used by: `SND-008`

319. **Don't-Chase Breakout Mute**
     - Feature ID: `SND-003`
     - Engine › Module: Sound Alert Engine › Sound Module
     - কাজ: DON'T CHASE চললে Breakout সাউন্ড আটকাত। DIP ইঞ্জিনের সাথে সরানো; এখন প্রতিটি নিশ্চিত Breakout-এ সাউন্ড বাজে।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

320. **Trend CONFIRMED Sound**
     - Feature ID: `SND-004`
     - Engine › Module: Sound Alert Engine › Sound Module
     - Files:
       - `src/ui/sound.js` (`ConfirmedSound`, `CONFIRMED_SOUND`, `CONFIRMED_TONES`)
       - `src/main.js` (`CONFIRMED_SOUND`)
     - কাজ: ট্রেন্ড কার্ড CONFIRMED হলে তিনটি সুর। কোড তৈরি আছে, কিন্তু `CONFIRMED_SOUND = false`, তাই এখন বাজে না।
     - Status: ⏸️ Implemented, কিন্তু বন্ধ রাখা (Switched off)
     - Depends on: `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `TRD-011` 70% Early Trend Hint, `SND-001` Web Audio Speaker & Unlock
     - Used by: `LAB-006`

321. **DIP Sound**
     - Feature ID: `SND-005`
     - Engine › Module: Sound Alert Engine › Sound Module
     - কাজ: DIP-এর প্রথম মিনিটে নরম তিন সুর বাজাত। DIP ইঞ্জিনের সাথে সরানো।
     - Status: 🗑️ Removed (কোড থেকে সরানো, ID আর কাউকে দেওয়া হবে না)

322. **Five-Minute Call Sound**
     - Feature ID: `SND-006`
     - Engine › Module: Sound Alert Engine › Sound Module
     - File: `src/ui/sound.js` (`FiveSound`, `FIVE_TONES`)
     - কাজ: ট্রেন্ডের সাথের নতুন ৫ মিনিটের সংকেতে দুটি ছোট উঁচু সুর; STRONG-এ দুবার।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FIV-004` Five-Minute Call Feed, `SND-001` Web Audio Speaker & Unlock
     - Used by: `SND-008`

323. **SMC Signal Sound**
     - Feature ID: `SND-007`
     - Engine › Module: Sound Alert Engine › Sound Module
     - File: `src/ui/sound.js` (`SmcSound`, `SMC_TONES`)
     - কাজ: নতুন SMC সংকেতে একটি টানা সুর ও দ্রুত তিনটি; একই Setup পরে STRONG হলে আরেকবার।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SMC-025` SMC Confluence Feed, `SND-001` Web Audio Speaker & Unlock
     - Used by: `SND-008`

324. **Play-Once Sound Memory**
     - Feature ID: `SND-008`
     - Engine › Module: Sound Alert Engine › Sound Module
     - File: `src/ui/sound.js` (`once`)
     - কাজ: শেষ কোন সংকেত বেজেছে তা ব্রাউজারে মনে রাখে, তাই রিলোড বা পুনঃসংযোগে একই শব্দ আবার বাজে না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SND-002` Range Breakout Sound, `SND-006` Five-Minute Call Sound, `SND-007` SMC Signal Sound

---

## Engine 36: Chart Picture Engine (Canvas Renderer) (`PIC`)

সব ইঞ্জিনের ফল একটি ছবিতে আঁকে। ভাসমান উইন্ডো ও ড্যাশবোর্ড দুটিই এই একই ছবি ব্যবহার করে।

- README-র অংশ: "পেজে যা আছে"
- Tests: `tests/pip.test.js`, `tests/m5CardsOnChart.test.js`, `tests/scorePip.test.js`

### Module: Picture Layout Module

325. **Master Picture Painter**
     - Feature ID: `PIC-001`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Picture Layout Module
     - File: `src/ui/pipDraw.js` (`drawPip`, `candleChart`)
     - কাজ: পুরো ছবির মূল ফাংশন: চার্ট, তার ওপরের চিহ্ন এবং নিচের সব সারি সঠিক ক্রমে আঁকে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PIC-002` Responsive Row Layout, `APP-005` Shared Picture Model Builder, `PIC-008` Live M5 Candlestick Chart, `STR-007` CHoCH/BOS Chart Lines & Labels, `STR-008` E/I Structure State Cards, `STR-009` Timeframe Agreement Pill, `SCR-011` Structure Score Cards, `RNG-008` Range Box Drawing, `RNG-009` Last Broken Range Blinking Border, `RNG-010` Breakout & Failed Breakout Marks, `RGR-003` M1 & M15 Range Rows Display, `TLN-007` Micro-Trendline Drawing, `TLR-003` M1 & M15 Trendline Rows Display, `LEN-003` Row Lean Arrow & Percent Display, `DIV-006` Divergence Rows Display, `TRD-014` Trend Card Row, `TRD-015` M5 Trend Lines on Chart (Micro, Middle, Main), `VLT-004` Volatility Row Display (VOL), `RSI-012` RSI Pullback Row Display, `FLW-009` FLOW Row Display, `LVL-016` Key Level Line & Label, `PAT-022` Double Top/Bottom Drawing, `PAT-023` Multi-Pattern Drawing (H&S, Flag, Triple, Triangle, Pennant), `PAT-024` Pattern Name Labels, `CDL-010` Candle Pattern Frames, `FIV-005` Five-Minute Call Chart Plate, `TEN-014` Ten Snap-Back Panel, `MID-008` Midline BUY & SELL Cards, `EXM-003` Expected Move Vertical Bar, `FTP-004` Footprint Column Display, `WHL-002` Whale Row Display (W), `ABS-003` Absorption Wall Drawing, `ABS-004` M1–H4 Absorption Tiles, `TCH-002` Touch Probability Label, `BRK-003` Break Beads & Verdict Display, `ODD-002` Close Odds Tile, `LIQ-003` Liquidity Tile & Pool Arrowheads, `OVH-002` Overheat Flame Tile & Fuse, `OVH-003` Overheated Candle Glow, `PSC-012` One-Line Pattern Card, `EVT-003` Event Countdown Tile, `SMC-026` SMC Count, % & Direction Strip, `SMC-027` SMC Ten-Layer Cells Row, `SMC-028` SMC Signal Plate & Chart Marks, `CHN-006` Stretch Channel Columns, `CHN-007` Channel Numbers (LEVEL, GAP, PRICE), `CHN-008` Newest Divergence Line on Candles
     - Used by: `BRD-001`, `WIN-003`
     - Note: নতুন কোনো চিহ্ন চার্টে যোগ করতে হলে সাধারণত এই ফাইলেই ডাকতে হয়।

326. **Responsive Row Layout**
     - Feature ID: `PIC-002`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Picture Layout Module
     - File: `src/ui/pipDraw.js` (`pipLayout`, `lineOf`, `engineExtra`, `shareSmc`)
     - কাজ: উইন্ডোর মাপ অনুযায়ী চার্ট ও নিচের সারিগুলোর জায়গা ভাগ করে; সারি বাড়লেও চার্টের উচ্চতা ঠিক রাখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: নেই
     - Used by: `PIC-001`, `PIC-003`, `PIC-005`, `PIC-010`, `WIN-004`, `QAD-009`, `CHN-006`

327. **Rounded Corner Safe Margins**
     - Feature ID: `PIC-003`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Picture Layout Module
     - File: `src/ui/pipDraw.js` (`cornerPad`, `cornerInset`)
     - কাজ: ফোনের উইন্ডোর গোল কোনায় লেখা যাতে কাটা না পড়ে সেজন্য ভেতরে সরায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PIC-002` Responsive Row Layout

328. **Not-Live Picture Dimming**
     - Feature ID: `PIC-004`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Picture Layout Module
     - File: `src/ui/pipDraw.js` (`FROZEN`, `drawPip`)
     - কাজ: ডেটা LIVE না থাকলে পুরো ছবি ঝাপসা করে, শুধু ব্যাজ ও ওপরের ঘরগুলো উজ্জ্বল থাকে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `APP-006` Live Data Gate

329. **Extra Strategy Lines Slot**
     - Feature ID: `PIC-005`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Picture Layout Module
     - File: `src/ui/pipDraw.js` (`drawPip`, `row`)
     - কাজ: `model.lines` দিলে ছবির নিচে বাড়তি সারি আঁকার তৈরি জায়গা, ভবিষ্যৎ কৌশলের জন্য।
     - Status: 🟡 Active, কিন্তু পর্দায় দেখানো হয় না (Internal)
     - Depends on: `PIC-002` Responsive Row Layout
     - Note: কোড আছে ও কাজ করে, কিন্তু অ্যাপ এখন কোনো বাড়তি সারি পাঠায় না।

### Module: Top Line Module

330. **Data Status Badge (LIVE, LOADING, SYNC, STALE, OFFLINE)**
     - Feature ID: `PIC-006`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Top Line Module
     - File: `src/ui/pipDraw.js` (`statusOf`, `statusBadge`, `STATUS`)
     - কাজ: ওপরে মাঝখানে ডেটার অবস্থা, রং ও আলাদা আকৃতিতে। LIVE বিন্দু প্রতি সেকেন্ডে জ্বলে-নেভে, তাই ছবি থেমে গেলে বোঝা যায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-003` Live aggTrade WebSocket Stream, `MDT-007` Stale Data Detector, `MDT-012` M5 Timeframe Engine (Running Candle Sync)
     - Used by: `TEN-014`

331. **M5 Candle Countdown**
     - Feature ID: `PIC-007`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Top Line Module
     - File: `src/ui/pipDraw.js` (`leftText`, `candleChart`)
     - কাজ: ওপরে ডানে চলতি M5 ক্যান্ডেল বন্ধ হতে কত সময় বাকি, যেমন `3:42`। দশ ইঞ্জিনের জায়গার জন্য ০.৭ গুণ হরফে আঁকা, কিন্তু অন্য সবাই আগের চওড়াই ধরে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-005` Exchange Server Clock Synchronizer
     - Used by: `TEN-014`

### Module: Candle Chart Module

332. **Live M5 Candlestick Chart**
     - Feature ID: `PIC-008`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Candle Chart Module
     - File: `src/ui/pipDraw.js` (`candleChart`, `chartOf`, `CANDLE_BODY`)
     - কাজ: M5 ক্যান্ডেল আঁকে: সবুজ ওপরে, লাল নিচে, ধূসর সমান; চলতি ক্যান্ডেল দামের সাথে নড়ে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-012` M5 Timeframe Engine (Running Candle Sync), `MDT-014` Live Candle Session
     - Used by: `PIC-001`, `PIC-009`, `PIC-010`, `PIC-011`, `CHN-006`, `CHN-008`

333. **Current Price Line**
     - Feature ID: `PIC-009`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Candle Chart Module
     - File: `src/ui/priceLine.js` (`PRICE_LINE`, `priceWidth`, `priceLine`, `priceRoom`, `clearOfPrice`), `src/ui/pipDraw.js` (`candleChart`)
     - কাজ: এখনকার দামে একটি চিকন, একদম সাদা লাইন (কালো কিনারা ছাড়া), চার্টের সবকিছুর ওপরে (ক্যান্ডেলেরও); দাম কোনো লেখার কাছে এলে লেখা সরে জায়গা দেয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PIC-008` Live M5 Candlestick Chart

334. **Adaptive Round-Number Price Scale**
     - Feature ID: `PIC-010`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Candle Chart Module
     - File: `src/ui/pipDraw.js` (`scaleStep`, `priceScale`, `scaleGutter`, `SCALE_STEPS`)
     - কাজ: ড্যাশবোর্ডের চার্টের ডানে গোল সংখ্যার দাম-স্কেল; জুমের সাথে ধাপ নিজে বদলায়।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: `PIC-008` Live M5 Candlestick Chart, `PIC-002` Responsive Row Layout
     - Used by: `BRD-001`, `BRD-005`
     - Note: মিটার থাকলে ডানে কোনো কলাম নেই, পুরো চওড়া ক্যান্ডেলের; মডেলে `meter` ও `move` না থাকলে আঁকা হয়।

335. **Chart View & Price View Limits**
     - Feature ID: `PIC-011`
     - Engine › Module: Chart Picture Engine (Canvas Renderer) › Candle Chart Module
     - File: `src/ui/pipDraw.js` (`chartView`, `priceView`, `VIEW_MAX_STRETCH`, `VIEW_KEEP`)
     - কাজ: জুম ও সরানোর সীমা ঠিক রাখে, যাতে ক্যান্ডেল পর্দা থেকে হারিয়ে না যায়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PIC-008` Live M5 Candlestick Chart
     - Used by: `BRD-002`, `BRD-004`

---

## Engine 37: Dashboard Chart Board Engine (`BRD`)

পেজের ভেতরের বড় চার্ট, যা আঙুল বা মাউসে সরানো ও জুম করা যায়।

- README-র অংশ: "পেজে যা আছে"
- Tests: `tests/chartBoard.test.js`

### Module: Chart Interaction Module

336. **Interactive Dashboard Chart**
     - Feature ID: `BRD-001`
     - Engine › Module: Dashboard Chart Board Engine › Chart Interaction Module
     - File: `src/ui/chartBoard.js` (`ChartBoard`, `CHART_SHARE`, `boardHeight`)
     - কাজ: ভাসমান উইন্ডোর একই ছবি পেজে আঁকে, কিন্তু প্রায় ১০০০ ক্যান্ডেলের ইতিহাসসহ।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PIC-001` Master Picture Painter, `APP-005` Shared Picture Model Builder, `PIC-010` Adaptive Round-Number Price Scale, `CHN-006` Stretch Channel Columns
     - Used by: `BRD-002`, `BRD-004`, `BRD-005`, `LAB-025`, `CHN-009`

337. **Drag to Pan (Time & Price)**
     - Feature ID: `BRD-002`
     - Engine › Module: Dashboard Chart Board Engine › Chart Interaction Module
     - File: `src/ui/chartBoard.js` (`offsetIn`, `shiftPrice`, `DRAG_SLOP`)
     - কাজ: এক আঙুলে বা মাউসে চার্ট বাঁয়ে-ডানে ও ওপরে-নিচে সরানো।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `BRD-001` Interactive Dashboard Chart, `PIC-011` Chart View & Price View Limits
     - Used by: `BRD-003`, `BRD-006`

338. **Momentum Glide Scrolling**
     - Feature ID: `BRD-003`
     - Engine › Module: Dashboard Chart Board Engine › Chart Interaction Module
     - File: `src/ui/chartBoard.js` (`glide`)
     - কাজ: সরানোর পরে ছেড়ে দিলে চার্ট একটু গড়িয়ে ধীরে থামে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `BRD-002` Drag to Pan (Time & Price)

339. **Pinch & Wheel Zoom**
     - Feature ID: `BRD-004`
     - Engine › Module: Dashboard Chart Board Engine › Chart Interaction Module
     - File: `src/ui/chartBoard.js` (`zoomOffset`, `WHEEL_ZOOM`)
     - কাজ: দুই আঙুলে বা মাউসের চাকায় জুম; আঙুলের মাঝের জায়গা স্থির থাকে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `BRD-001` Interactive Dashboard Chart, `PIC-011` Chart View & Price View Limits

340. **Price Scale Stretch & Double-Tap Reset**
     - Feature ID: `BRD-005`
     - Engine › Module: Dashboard Chart Board Engine › Chart Interaction Module
     - File: `src/ui/chartBoard.js` (`SCALE_DRAG`, `tapScale`, `TAP_MS`)
     - কাজ: ডান কিনারার দাম-স্কেল টেনে ক্যান্ডেল লম্বা বা চাপা করা; দুবার টোকা দিলে আবার নিজে মাপ ঠিক করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `BRD-001` Interactive Dashboard Chart, `PIC-010` Adaptive Round-Number Price Scale
     - Used by: `QAD-009`

341. **Return to Latest Candle Button**
     - Feature ID: `BRD-006`
     - Engine › Module: Dashboard Chart Board Engine › Chart Interaction Module
     - File: `src/ui/chartBoard.js` (`LIVE_SHOW`, `toLive`, `backOf`)
     - কাজ: পেছনে সরে গেলে "সর্বশেষে ফেরা" বোতাম দেখায়; চাপলে নতুন ক্যান্ডেলে ফিরে আসে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `BRD-002` Drag to Pan (Time & Price)

---

## Engine 38: Floating Window Engine (`WIN`)

চার্টকে অন্য অ্যাপের ওপরে ভাসমান ছোট উইন্ডোতে (Picture-in-Picture) দেখায়।

- README-র অংশ: "পেজে যা আছে"
- Tests: `tests/pip.test.js`, `tests/resume.test.js`

### Module: Window Module

342. **Pop-Out Floating Window**
     - Feature ID: `WIN-001`
     - Engine › Module: Floating Window Engine › Window Module
     - File: `src/ui/floatingWindow.js` (`FloatingWindow`, `popOut`)
     - কাজ: Pop out বোতাম। কম্পিউটারে আলাদা ভাসমান উইন্ডো (Document PiP), ফোনে ভিডিও PiP; কোনোটি না চললে পুরো পর্দা।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `WIN-003` Mobile Video Picture-in-Picture

343. **Draggable & Resizable App Window**
     - Feature ID: `WIN-002`
     - Engine › Module: Floating Window Engine › Window Module
     - File: `src/ui/floatingWindow.js` (`toggleMax`, `apply`, `drag`, `save`)
     - কাজ: বড় পর্দায় অ্যাপের উইন্ডো টেনে সরানো, মাপ বদলানো, ডাবল-ক্লিকে বড়/ছোট; শেষ অবস্থা মনে রাখে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: নেই

344. **Mobile Video Picture-in-Picture**
     - Feature ID: `WIN-003`
     - Engine › Module: Floating Window Engine › Window Module
     - File: `src/ui/videoPip.js` (`VideoPip`, `videoPipSupported`)
     - কাজ: ফোনে ছবিটিকে লাইভ ভিডিও বানিয়ে অন্য অ্যাপের ওপরে ভাসায়। এই উইন্ডোর ভেতরে টোকা দেওয়া যায় না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `PIC-001` Master Picture Painter, `APP-005` Shared Picture Model Builder
     - Used by: `WIN-001`, `WIN-004`, `WIN-005`, `WIN-006`, `LAB-025`

345. **PiP Picture Size Fitting**
     - Feature ID: `WIN-004`
     - Engine › Module: Floating Window Engine › Window Module
     - File: `src/ui/videoPip.js` (`PIP_SHAPE`, `PIP_BOX`, `pipFrame`, `pictureSize`, `pictureFrame`, `baseAspect`, `windowCssWidth`)
     - কাজ: ভাসমান উইন্ডোর ছবি সবসময় লম্বা ও সরু (২:৩, ৯১২ × ১৩৬৮) রাখে, ফোন যে আকারই জানাক; লুকানো ভিডিও-বাক্সও ২:৩, কারণ Android উইন্ডো খোলে সেটির আকারে; লেখার আকার ও কোণের ফাঁক ঠিক করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `WIN-003` Mobile Video Picture-in-Picture, `PIC-002` Responsive Row Layout

346. **PiP Candle Zoom (PIP_ZOOM)**
     - Feature ID: `WIN-005`
     - Engine › Module: Floating Window Engine › Window Module
     - File: `src/ui/videoPip.js` (`PIP_ZOOM`)
     - কাজ: ভাসমান উইন্ডোতে ক্যান্ডেল একটু সরু (০.৭৫) করে, যাতে বেশি ক্যান্ডেল ধরে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `WIN-003` Mobile Video Picture-in-Picture

347. **Repaint-Only-on-Change**
     - Feature ID: `WIN-006`
     - Engine › Module: Floating Window Engine › Window Module
     - File: `src/ui/videoPip.js` (`draw`, `refresh`)
     - কাজ: ছবি না বদলালে আবার আঁকে না; ফোনের ব্যাটারি বাঁচে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `WIN-003` Mobile Video Picture-in-Picture

---

## Engine 39: Offline Research & Paper-Test Toolkit (`RES`)

অ্যাপের বাইরের গবেষণা ও পরীক্ষার টুল। ব্রাউজারে চলে না, অ্যাপের কোনো ফাইল এগুলো ব্যবহার করে না।

- README-র অংশ: "ফাইল"
- Tests: `tests/paperRule.test.js`, `tests/dipRule.test.js`, `tests/fiveRule.test.js`

### Module: Research Suite Module

348. **Structure Score Research Suite**
     - Feature ID: `RES-001`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Research Suite Module
     - Files:
       - `research/README.md`
       - `research/tools/audit.mjs`
       - `research/tools/sweep.mjs`
       - `research/tools/final.mjs`
       - `research/lib/evaluate.mjs`
       - `research/lib/structureScore.js`
       - `research/data`
     - কাজ: ২৪ মাসের ডেটায় Structure Score-এর প্রতিটি মান বাছাই ও পরীক্ষার টুল। বাকি টুলও research/tools ও research/lib-এ।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `SCR-008` Bullish % / Bearish % Calculator
     - Note: ফল: পরের দাম বলার প্রমাণ পাওয়া যায়নি; এটি বর্ণনা হিসেবে ঠিক কাজ করে।

349. **Five-Minute Model Training Pipeline**
     - Feature ID: `RES-002`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Research Suite Module
     - Files:
       - `research/five/README.md`
       - `research/five/PLAN.md`
       - `research/five/code/export.py`
       - `research/five/code/dev.py`
       - `research/five/code/parity.mjs`
     - কাজ: ৫ মিনিটের মডেল শেখানো, বাছাই এবং src/analyzers/fiveModel.js ফাইল তৈরি করার টুল।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `FIV-002` 300-Tree Prediction Model

350. **High Win-Rate Signal Hunt**
     - Feature ID: `RES-003`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Research Suite Module
     - Files:
       - `research/hunt/README.md`
       - `research/hunt/PLAN.md`
     - কাজ: "৭৫%+ জয় আর দিনে ৫০–১০০ সংকেত" সম্ভব কি না তার বড় খোঁজ। উত্তর: পাওয়া যায়নি; সেরা ফল ৫৭–৫৮%।
     - Status: ❌ Tested, অ্যাপে যোগ হয়নি বা শর্তে পাস করেনি
     - Depends on: `FIV-002` 300-Tree Prediction Model

351. **Main Trend & Pullback Study**
     - Feature ID: `RES-004`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Research Suite Module
     - Files:
       - `research/pullback/README.md`
       - `research/pullback/PLAN.md`
       - `research/pullback/count.mjs`
     - কাজ: Market Score-এর (এখন অ্যাপে নেই) মূল ট্রেন্ড ও Pullback নিয়মের মাপ।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: নেই
     - Note: টুলগুলো চলে `2cf9770` সংস্করণে।

352. **RSI Entry Accuracy Study**
     - Feature ID: `RES-005`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Research Suite Module
     - Files:
       - `research/rsi/README.md`
       - `research/rsi/PLAN.md`
       - `research/rsi/count.mjs`
     - কাজ: RSI-এর ENTRY ৫ মিনিটের Up/Down-এ কতবার ঠিক তার একবারের পরীক্ষা। ফল: পাস করেনি।
     - Status: ❌ Tested, অ্যাপে যোগ হয়নি বা শর্তে পাস করেনি
     - Depends on: `RSI-007` Pullback Turned Entry State

### Module: Live Paper-Test Module

353. **Trend Four-Week Paper Test**
     - Feature ID: `RES-006`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Live Paper-Test Module
     - Files:
       - `research/paper/README.md`
       - `research/paper/run.mjs`
       - `research/paper/rule.mjs`
     - কাজ: ট্রেন্ড কার্ড ও M5-এর তিন লাইন একমত হলে ৫ মিনিটের বাজি ধরলে কী হতো, তার টাকা-ছাড়া পরীক্ষা (২৫ ডিসেম্বর ২০২৬ থেকে ২২ জানুয়ারি ২০২৭)।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `TRD-001` Micro / Middle / Main Trend Detector
     - Used by: `RES-009`
     - Note: শেষ হওয়ার আগে চালালে ফল দেখায় না।

354. **DIP Paper Test & One-Time Check**
     - Feature ID: `RES-007`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Live Paper-Test Module
     - Files:
       - `research/dip/README.md`
       - `research/dip/run.mjs`
       - `research/dip/rule.mjs`
       - `research/dip/once/CONDITIONS.md`
     - কাজ: DIP ও DON'T CHASE-এর কাগুজে পরীক্ষা ও একবারের আলাদা যাচাই।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `DIP-001` DIP Detector, `DIP-003` DON'T CHASE Warning
     - Used by: `RES-009`

355. **Five-Minute Call Paper Test**
     - Feature ID: `RES-008`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Live Paper-Test Module
     - Files:
       - `research/five/FOUR-WEEKS.md`
       - `research/five/run.mjs`
       - `research/five/rule.mjs`
     - কাজ: ৫ মিনিটের সংকেতের চার সপ্তাহের কাগুজে পরীক্ষা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `FIV-003` Five-Minute Call Grading (STRONG / WITH TREND / NO CLEAR TREND)
     - Used by: `RES-009`

356. **Frozen File Integrity Guard**
     - Feature ID: `RES-009`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Live Paper-Test Module
     - Files:
       - `research/paper/frozen.sha256`
       - `research/dip/frozen.sha256`
       - `research/five/frozen.sha256`
     - কাজ: পরীক্ষা চলাকালে যে ফাইলগুলো বদলানো যাবে না তার তালিকা ও hash। কোনোটি বদলালে পরীক্ষা থেমে যায়।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `RES-006` Trend Four-Week Paper Test, `RES-007` DIP Paper Test & One-Time Check, `RES-008` Five-Minute Call Paper Test

357. **After-22-January Task List**
     - Feature ID: `RES-010`
     - Engine › Module: Offline Research & Paper-Test Toolkit › Live Paper-Test Module
     - File: `research/AFTER-JAN-22.md`
     - কাজ: কাগুজে পরীক্ষা শেষ হওয়ার পরের পাঁচটি বাকি কাজ: MAY BOUNCE লেখা, STRONG DIP-এর জোর সমান করা, ট্রেন্ড কার্ডের নিয়ম, Key Level-এর লাইন শান্ত করা, ৫ মিনিটের কড়া বাছাই। একটিও এখনো শুরু হয়নি।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `FIV-005` Five-Minute Call Chart Plate, `TRD-010` Trend Bias Decision (BULL SIDE ONLY / BEAR SIDE ONLY / WAIT), `LVL-014` Key Level Selector & Holder, `FIV-003` Five-Minute Call Grading (STRONG / WITH TREND / NO CLEAR TREND)

### Module: One-Time Final Test Module

411. **Ten Snap-Back Final Test**
     - Feature ID: `RES-011`
     - Engine › Module: Offline Research & Paper-Test Toolkit › One-Time Final Test Module
     - Files:
       - `research/ten/README.md`
       - `research/ten/CONDITIONS.md`
       - `research/ten/data.mjs`
       - `research/ten/measure.mjs`
       - `research/ten/judge.mjs`
     - কাজ: আগে লেখা শর্তে ১৪ জুলাই – ২৮ ডিসেম্বর ২০২৬-এ একবার: দশটিই পাস (৫২.০–৫৭.৬%), চার বা বেশি ৫৫.২%। এক মিনিট দেরিতে প্রায় সবটা চলে যায়।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TEN-011` Snap-Back Balance (Big Number)

---

## Engine 40: Design Mockup & Experiment Labs (`LAB`)

প্রতিটি ফিচার অ্যাপে বসানোর আগে তার নকশা, পরীক্ষা ও ছবি বানানোর ফোল্ডার। অ্যাপ এগুলো ব্যবহার করে না।

- README-র অংশ: "ফাইল"

### Module: Labs of Features Now in the App

358. **E/I State Card Design Lab**
     - Feature ID: `LAB-001`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/README.md`
       - `mockups/tools/render.mjs`
       - `mockups/tools/make-docs-row-image.mjs`
       - `mockups/lib`
       - `mockups/data`
       - `mockups/png`
     - কাজ: নিচের E/I লাইনের চারটি নকশা; D নকশাটি অ্যাপে এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `STR-008` E/I Structure State Cards

359. **Structure Score Card Lab**
     - Feature ID: `LAB-002`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/smc-score/README.md`
     - কাজ: Bearish ও Bullish % কার্ডের পাঁচটি নকশা; E এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `SCR-011` Structure Score Cards

360. **ADX v2 Trend Lab**
     - Feature ID: `LAB-003`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/adx-v2/README.md`
       - `mockups/adx-v2/STEP2.md`
       - `mockups/adx-v2/STEP3.md`
       - `mockups/adx-v2/STEP4.md`
       - `mockups/adx-v2/CONFIRMED.md`
     - কাজ: ট্রেন্ড ইঞ্জিনের audit, নতুন সূত্র বাছাই, নকশা ও শেষ পরীক্ষা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TRD-001` Micro / Middle / Main Trend Detector, `TRD-014` Trend Card Row

361. **ADX Chart Lines & M5 Cards Lab**
     - Feature ID: `LAB-004`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/adx-lines`
       - `mockups/m5-cards`
     - কাজ: চার্টের ওপর ADX লাইন ও M5 কার্ডের ছবি ও তুলনা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TRD-015` M5 Trend Lines on Chart (Micro, Middle, Main), `STR-007` CHoCH/BOS Chart Lines & Labels

362. **CONFIRMED 2 Research Lab**
     - Feature ID: `LAB-005`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/confirmed-2/README.md`
     - কাজ: দিকের নিশ্চয়তা % ও CONFIRMED স্তরের দ্বিতীয় সংস্করণের গবেষণা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TRD-007` Trend Direction Certainty %, `TRD-008` CONFIRMED Trend Grade

363. **70% Early Hint Lab**
     - Feature ID: `LAB-006`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/early-hint/README.md`
     - কাজ: ৭০% আভাস, CONFIRMED-এর সাউন্ড ও বড় % লেখার নকশা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TRD-011` 70% Early Trend Hint, `SND-004` Trend CONFIRMED Sound

364. **RSI Pullback Lab**
     - Feature ID: `LAB-007`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/rsi-pullback/README.md`
       - `mockups/pullback-helper/README.md`
     - কাজ: RSI Pullback ইঞ্জিন ও SETUP সহকারীর গবেষণা, নকশা ও পরীক্ষা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `RSI-006` Pullback Setup Alert (BUY SETUP / SELL SETUP), `RSI-007` Pullback Turned Entry State, `RSI-012` RSI Pullback Row Display

365. **FLOW Force Lab**
     - Feature ID: `LAB-008`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/flow-force/README.md`
     - কাজ: FLOW ইঞ্জিনের গবেষণা ও নকশা; C এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `FLW-003` Four-Part Setup Flow (PUSH · DIP · BACK · NOW), `FLW-009` FLOW Row Display

366. **Micro-Trendline Lab**
     - Feature ID: `LAB-009`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/trendlines/README.md`
       - `mockups/trendline-rows/README.md`
     - কাজ: M5 Trendline এবং M1/M15 Trendline সারির নকশা ও প্রমাণ।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TLN-001` Micro-Trendline Finder, `TLR-003` M1 & M15 Trendline Rows Display

367. **Divergence Rows Lab**
     - Feature ID: `LAB-010`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/divergence-rows/README.md`
       - `mockups/divergence-rows/PLAN.md`
     - কাজ: Divergence সারির নিয়ম, নকশা ও মাপ।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `DIV-001` Regular Bullish/Bearish Divergence Detector, `DIV-006` Divergence Rows Display

368. **Double Top/Bottom Lab**
     - Feature ID: `LAB-011`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/doubles/README.md`
     - কাজ: Double Top/Bottom ইঞ্জিনের নকশা ও নোট।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `PAT-001` Double Top Pattern, `PAT-002` Double Bottom Pattern

369. **Chart & Candle Pattern Labs**
     - Feature ID: `LAB-012`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/patterns/README.md`
       - `mockups/triangles/README.md`
       - `mockups/candle-patterns/README.md`
     - কাজ: বাকি সব চার্ট ও ক্যান্ডেল প্যাটার্নের আগে লেখা পরীক্ষা ও ফল।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `PAT-005` Head & Shoulders Top Pattern, `PAT-007` Bull Flag Pattern, `PAT-011` Ascending Triangle Pattern, `CDL-001` Bullish Engulfing Candle, `CDL-003` Hammer Pin Bar

370. **Midline Lab**
     - Feature ID: `LAB-013`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/midline/README.md`
       - `mockups/midline-speed/README.md`
     - কাজ: Midline কার্ডের পাঁচটি নকশা (E এসেছে) এবং ইন্ডিকেটরগুলোর গতি RSI-এর সমান করার মাপ।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `MID-001` Indicator Vote Counter, `MID-008` Midline BUY & SELL Cards

371. **Expected Move Lab**
     - Feature ID: `LAB-014`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/expected-move/README.md`
     - কাজ: Expected Move-এর দশটি নকশা (H এসেছে), শেখা ও পরীক্ষা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `EXM-001` 15-Minute Expected Move Calculator (50% & 80%), `EXM-003` Expected Move Vertical Bar

372. **Footprint & Absorption Lab**
     - Feature ID: `LAB-015`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/footprint/README.md`
       - `mockups/footprint-mtf/README.md`
     - কাজ: Footprint (F5, এখন তার জায়গায় আট টাইমফ্রেমের R) ও Level Absorption (L1)-এর নকশা ও পরীক্ষা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `FTP-004` Footprint Column Display, `ABS-003` Absorption Wall Drawing

373. **Whale Tracker Lab**
     - Feature ID: `LAB-016`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/whale-tracker/README.md`
       - `mockups/whale-mtf/README.md`
     - কাজ: Whale Tracker-এর পরীক্ষা ও ছয়টি নকশা (WT6 এসেছে); পরে M15 থেকে M1–H4-এ নেওয়ার তুলনা ও শেষ যাচাই।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `WHL-001` Big Trader Flow Detector, `WHL-002` Whale Row Display (W)

374. **Touch Probability Lab**
     - Feature ID: `LAB-017`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/touch/README.md`
     - কাজ: Touch Probability শেখা, পরীক্ষা ও ছয়টি নকশা; T6 এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TCH-001` 30-Minute Level Touch Probability, `TCH-002` Touch Probability Label

375. **Fake Breakout Judge Lab**
     - Feature ID: `LAB-018`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/fake-breakout/README.md`
     - কাজ: ভাঙন নকল কি না আগাম বলার চেষ্টা পাস করেনি; তাই শুধু অনুসরণ করার নকশা W6 (Break Watch) এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `BRK-001` Key Level Break Follower (FAKE / HELD), `BRK-003` Break Beads & Verdict Display

376. **Event Clock Lab**
     - Feature ID: `LAB-019`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/event-clock/README.md`
     - কাজ: কোন ঘটনায় দাম বেশি নড়ে তার পরীক্ষা ও ছয়টি নকশা; E6 এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `EVT-001` Economic Event Calendar (CPI, JOBS, PPI, FOMC, NYSE), `EVT-003` Event Countdown Tile

377. **Close Odds Lab**
     - Feature ID: `LAB-020`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/close-odds/README.md`
     - কাজ: Close Odds-এর পরীক্ষা (পাস করেনি) ও ছয়টি নকশা; CO6 এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `ODD-001` M5 Candle Close Odds %, `ODD-002` Close Odds Tile

378. **Draw on Liquidity Lab**
     - Feature ID: `LAB-021`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/liquidity-draw/README.md`
     - কাজ: Draw on Liquidity-র পরীক্ষা (পাস) ও ছয়টি নকশা; DL6 এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `LIQ-002` First-Reached Pool Probability, `LIQ-003` Liquidity Tile & Pool Arrowheads

379. **Overheat Lab**
     - Feature ID: `LAB-022`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/overheat/README.md`
     - কাজ: Overheat-এর পরীক্ষা (পাস) ও ছয়টি নকশা; OH6 এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `OVH-001` M1 Run Overheat Detector, `OVH-002` Overheat Flame Tile & Fuse

380. **Pattern Score Lab**
     - Feature ID: `LAB-023`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/pattern-score/README.md`
       - `mockups/pattern-score-always/README.md`
     - কাজ: আগের Pattern Score শেখা, পরীক্ষা (পাস) ও নকশা; PS6, পরে PS10 এসেছিল। এখন `PSC-005` থেকে `PSC-012` তার জায়গায়; টুলগুলো চলে `fbe2cf1` সংস্করণে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `PSC-003` Next M5 Candle Direction %, `PSC-004` Pattern Score Tile

381. **SMC Confluence Lab**
     - Feature ID: `LAB-024`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/smc-confluence/README.md`
       - `mockups/smc-confluence/PLAN.md`
     - কাজ: SMC Confluence-এর সংজ্ঞা, ছয়টি নকশা (SMR এসেছে) ও এক বছরের গোনা।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `SMC-019` 28 Weighted SMC Conditions & Bull/Bear %, `SMC-022` SMC Signal Grading (BUY / STRONG / 10 of 10), `SMC-028` SMC Signal Plate & Chart Marks

382. **Chart Board & Floating Window Labs**
     - Feature ID: `LAB-025`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - Files:
       - `mockups/chart-board`
       - `mockups/floating-line`
       - `mockups/level-label`
     - কাজ: ড্যাশবোর্ডের চার্ট, ভাসমান লাইন ও Key Level লেবেলের আগের-পরের ছবি ও টুল।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `BRD-001` Interactive Dashboard Chart, `WIN-003` Mobile Video Picture-in-Picture, `LVL-016` Key Level Line & Label

383. **Pattern Engine Lab**
     - Feature ID: `LAB-026`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of Features Now in the App
     - File: `mockups/pattern-engine/README.md`
     - কাজ: Pattern Engine-এর তিনটি নকশা (A এসেছে), পরিকল্পনা, আর আসল অ্যাপের আগের ও পরের ছবি (`real/`)।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `PSC-012` One-Line Pattern Card

### Module: Tested but Not Added to the App

384. **Liquidity Wall (Order Book Walls)**
     - Feature ID: `LAB-101`
     - Engine › Module: Design Mockup & Experiment Labs › Tested but Not Added to the App
     - Files:
       - `mockups/liquidity-wall/README.md`
       - `mockups/liquidity-wall/PLAN.md`
     - কাজ: অর্ডার বইয়ের বড় অর্ডার চার্টে কাজে লাগে কি না তার পরীক্ষা। শর্ত পাস হয়নি, অ্যাপে যোগ হয়নি।
     - Status: ❌ Tested, অ্যাপে যোগ হয়নি বা শর্তে পাস করেনি
     - Depends on: নেই

385. **Settlement Snapback**
     - Feature ID: `LAB-102`
     - Engine › Module: Design Mockup & Experiment Labs › Tested but Not Added to the App
     - Files:
       - `mockups/snapback/README.md`
       - `mockups/snapback/PLAN.md`
     - কাজ: M5 ক্যান্ডেলের শেষ ১০ সেকেন্ডের ধাক্কা উল্টে যায় কি না। আগস্ট ২০২৬-এর পর আর কাজ করে না, তাই যোগ হয়নি।
     - Status: ❌ Tested, অ্যাপে যোগ হয়নি বা শর্তে পাস করেনি
     - Depends on: নেই

386. **True Votes (Independent Vote Count)**
     - Feature ID: `LAB-103`
     - Engine › Module: Design Mockup & Experiment Labs › Tested but Not Added to the App
     - Files:
       - `mockups/true-votes/README.md`
       - `mockups/true-votes/PLAN.md`
     - কাজ: Midline-এর ২৬ ভোটে আসলে কতটি আলাদা মত আছে তার মাপ (প্রায় ১০টি, গতি মেলানোর পরে আরও কম)। শুধু মাপ, অ্যাপে ফিচার নেই।
     - Status: ❌ Tested, অ্যাপে যোগ হয়নি বা শর্তে পাস করেনি
     - Depends on: `MID-001` Indicator Vote Counter

387. **160-Study Trend Method Comparison**
     - Feature ID: `LAB-104`
     - Engine › Module: Design Mockup & Experiment Labs › Tested but Not Added to the App
     - File: `mockups/research-100/README.md`
     - কাজ: ১৬০টি গবেষণার ১৮ ধরনের ট্রেন্ড-পদ্ধতি একই মাপে তুলনা। কোনোটিই এখনকার সূত্রকে হারাতে পারেনি, তাই কিছু বসানো হয়নি।
     - Status: ❌ Tested, অ্যাপে যোগ হয়নি বা শর্তে পাস করেনি
     - Depends on: `TRD-008` CONFIRMED Trend Grade

### Module: Labs of the Ten Snap-Back Engines

412. **Ten Snap-Back Design Lab**
     - Feature ID: `LAB-031`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of the Ten Snap-Back Engines
     - File: `mockups/ten-engines/README.md`
     - কাজ: তিন কার্ডের জায়গায় দশ ইঞ্জিনের ছয়টি নকশা; R অ্যাপে এসেছে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `TEN-014` Ten Snap-Back Panel
     - Note: টুলগুলো চলে `d255d2d` সংস্করণে।

### Module: Labs of the Meter Engine

425. **Meter Design Lab**
     - Feature ID: `LAB-032`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of the Meter Engine
     - File: `mockups/lean-meter/README.md`
     - কাজ: সব সিগন্যাল এক মিটারে: ছয়টি নকশা (A–E ও R); R অ্যাপে এসেছে। `tools/app.mjs` অ্যাপের আসল মিটারের ছবি আঁকে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `MTR-008` M1–H4 Table
     - Note: মকআপের নিজের ছবির টুলগুলো চলে `71d22b0` সংস্করণে।

### Module: Labs of the Stretch Channels

435. **Stretch Channel Design Lab**
     - Feature ID: `LAB-033`
     - Engine › Module: Design Mockup & Experiment Labs › Labs of the Stretch Channels
     - File: `mockups/stretch-channels/README.md`
     - কাজ: চারটি হিসাব চার Channel-এ: ছয়টি নকশা (A–E ও R); R অ্যাপে এসেছে। `tools/app.mjs` অ্যাপের আসল Channel-এর ছবি আঁকে।
     - Status: 🔬 Offline (গবেষণা বা নকশার টুল, অ্যাপের অংশ নয়)
     - Depends on: `CHN-006` Stretch Channel Columns
     - Note: মকআপের নিজের টুলগুলো চলে `a885673` সংস্করণের কোডে।

---

## Engine 41: Quality, Tooling & Documentation (`QAD`)

টেস্ট, চালানোর কমান্ড ও দলিল।

- README-র অংশ: "চালানো (শুধু মালিকের জন্য)"

### Module: Testing & Tooling Module

388. **Automated Test Suite**
     - Feature ID: `QAD-001`
     - Engine › Module: Quality, Tooling & Documentation › Testing & Tooling Module
     - Files:
       - `package.json`
       - `tests`
     - কাজ: `npm test` দিলে ১,০২৫টি টেস্ট চলে। প্রতিটি ইঞ্জিনের নিয়ম, ছবি, সাউন্ড, রিলোড ও no-repaint যাচাই করে।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: নেই
     - Used by: `QAD-002`

389. **Test Scene & SMC Fixture Helpers**
     - Feature ID: `QAD-002`
     - Engine › Module: Quality, Tooling & Documentation › Testing & Tooling Module
     - Files:
       - `tests/patternScenes.js`
       - `tests/smcAgain.js`
       - `tests/smcHand.js`
       - `tests/smcMoves.js`
     - কাজ: টেস্টের জন্য হাতে বানানো ক্যান্ডেল ও দৃশ্য; নিজে কোনো টেস্ট নয়।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: `QAD-001` Automated Test Suite

390. **Local Development Server**
     - Feature ID: `QAD-003`
     - Engine › Module: Quality, Tooling & Documentation › Testing & Tooling Module
     - File: `package.json`
     - কাজ: `npm start` দিলে http://localhost:8080 ঠিকানায় অ্যাপ চলে। কোনো build ধাপ বা বাইরের library নেই।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: নেই

391. **Unused Helper Exports**
     - Feature ID: `QAD-009`
     - Engine › Module: Quality, Tooling & Documentation › Testing & Tooling Module
     - Files:
       - `src/ui/chartBoard.js` (`stretchPrice`)
       - `src/ui/pipDraw.js` (`rsiExtra`)
       - `src/analyzers/structureScore.js` (`scoreStructure`)
       - `src/analyzers/rsi.js` (`RSI_FRESH`)
     - কাজ: চারটি ছোট সাহায্যকারী যা অ্যাপের কোনো ফাইল ব্যবহার করে না, শুধু টেস্ট বা গবেষণা ডাকে। পরিষ্কার করার সময় কাজে লাগবে।
     - Status: ⚪ Legacy (কোডে আছে, অ্যাপ ব্যবহার করে না)
     - Depends on: `BRD-005` Price Scale Stretch & Double-Tap Reset, `PIC-002` Responsive Row Layout, `SCR-008` Bullish % / Bearish % Calculator
     - 🔒 Frozen: `src/analyzers/rsi.js`

### Module: Documentation Module

392. **Main User & Engine Guide (README)**
     - Feature ID: `QAD-004`
     - Engine › Module: Quality, Tooling & Documentation › Documentation Module
     - File: `README.md`
     - কাজ: পুরো অ্যাপের বাংলা নির্দেশিকা: প্রতিটি চিহ্নের মানে, নিয়ম, পরীক্ষার ফল ও সীমাবদ্ধতা।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: নেই

393. **Engine Guide PDFs**
     - Feature ID: `QAD-005`
     - Engine › Module: Quality, Tooling & Documentation › Documentation Module
     - Files:
       - `docs/ie-choch-bos-guide-bn.pdf`
       - `docs/I-E_CHoCH_BOS_Engine_Guide_Bangla.pdf`
       - `docs/volume-engine-guide-bn.pdf`
     - কাজ: E/I CHoCH-BOS ও Volume ইঞ্জিনের আলাদা PDF নির্দেশিকা।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: নেই

394. **Engine Master Prompts**
     - Feature ID: `QAD-006`
     - Engine › Module: Quality, Tooling & Documentation › Documentation Module
     - Files:
       - `docs/LEVEL_ENGINE_MASTER_PROMPT.md`
       - `docs/RSI_ENGINE_MASTER_PROMPT.md`
       - `docs/VOLUME_ENGINE_MASTER_PROMPT.md`
     - কাজ: Key Level, RSI ও Volume ইঞ্জিন বানানোর মূল নির্দেশনা (ইতিহাস হিসেবে রাখা)।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: নেই

395. **Proprietary License**
     - Feature ID: `QAD-008`
     - Engine › Module: Quality, Tooling & Documentation › Documentation Module
     - File: `LICENSE`
     - কাজ: কোডের মালিকানা ও ব্যবহারের শর্ত।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: নেই

396. **Master Feature Registry**
     - Feature ID: `QAD-007`
     - Engine › Module: Quality, Tooling & Documentation › Documentation Module
     - File: `docs/MASTER_FEATURE_REGISTRY.md`
     - কাজ: এই তালিকা নিজেই। কোনো ফিচার যোগ, বাদ বা বদল হলে এটিও হালনাগাদ করতে হবে।
     - Status: ✅ Active (চালু; টুল বা দলিল)
     - Depends on: নেই

---

## Engine 42: Ten Snap-Back Engines (`TEN`)

দশটি ছোট ইঞ্জিন একই প্রশ্ন করে: দাম কি একদিকে বেশি দূর দৌড়ে ফেলেছে, এখন ফেরার কথা? সবগুলো দৌড়ের উল্টো দিকে কথা বলে। আগের Market Score-এর জায়গায়।

- README-র অংশ: "দশ স্ন্যাপ-ব্যাক ইঞ্জিন (সময়ের বাঁয়ের দশ ঘর) কীভাবে পড়া হয়"
- Tests: `tests/ten.test.js`, `tests/tenFeed.test.js`, `tests/tenDraw.test.js`

### Module: Breakout Trap Module

397. **Breakout Trap (TRAP)**
     - Feature ID: `TEN-001`
     - Engine › Module: Ten Snap-Back Engines › Breakout Trap Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: M5 আগের ৪ ঘণ্টার High বা Low-এর বাইরে বন্ধ হলে উল্টো দিকে ফেরার কথা বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder
     - Used by: `TEN-002`, `TEN-003`, `TEN-005`, `TEN-011`, `TEN-012`

398. **M15 Close Filter (M15)**
     - Feature ID: `TEN-002`
     - Engine › Module: Ten Snap-Back Engines › Breakout Trap Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: একই ফাঁদ, যখন M15 ক্যান্ডেলও একই সাথে বন্ধ হয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TEN-001` Breakout Trap (TRAP)
     - Used by: `TEN-011`, `TEN-012`

399. **Forced Exit (EXIT)**
     - Feature ID: `TEN-003`
     - Engine › Module: Ten Snap-Back Engines › Breakout Trap Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: একই ফাঁদ, যখন ফিউচার্সের Open Interest কমছে: পজিশন খোলা নয়, বন্ধ হচ্ছে।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `TEN-001` Breakout Trap (TRAP), `TEN-013` Futures Open Interest & Order Book Reader
     - Used by: `TEN-011`, `TEN-012`

400. **Break Ladder (LADR)**
     - Feature ID: `TEN-004`
     - Engine › Module: Ten Snap-Back Engines › Breakout Trap Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: ১ ঘণ্টা, ৪ ঘণ্টা, ১ দিন, ৩ দিন ও ৭ দিনের সীমার অন্তত তিনটি একসাথে ভাঙলে উল্টো দিক বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed
     - Used by: `TEN-011`, `TEN-012`

401. **Order Book Refill (BOOK)**
     - Feature ID: `TEN-005`
     - Engine › Module: Ten Snap-Back Engines › Breakout Trap Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: একই ফাঁদ, যখন ফিউচার্সের অর্ডার বুক ভাঙনের উল্টো দিকে ভরে উঠছে।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: `TEN-001` Breakout Trap (TRAP), `TEN-013` Futures Open Interest & Order Book Reader
     - Used by: `TEN-011`, `TEN-012`
     - Note: প্রথমবার খোলার প্রায় ১৫ মিনিট পরে চালু হয়। পরীক্ষায় একা TRAP-এর চেয়ে ভালো নয়।

### Module: Overstretch Module

402. **Snap-Back Fusion (FUSE)**
     - Feature ID: `TEN-006`
     - Engine › Module: Ten Snap-Back Engines › Overstretch Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: শেষ ১৫ মিনিটের দৌড়, দিনের গড় দাম থেকে দূরত্ব ও ৪ ঘণ্টার একতরফা চাপ যোগ করে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TEN-008` Fair Price Stretch (FAIR), `MDT-016` M1 & M15 Candle Feed
     - Used by: `TEN-011`, `TEN-012`

403. **Grind Exhaustion (GRND)**
     - Feature ID: `TEN-007`
     - Engine › Module: Ten Snap-Back Engines › Overstretch Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: শেষ এক ঘণ্টার মিনিটগুলো কতটা একতরফা ছিল।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-016` M1 & M15 Candle Feed
     - Used by: `TEN-011`, `TEN-012`

404. **Fair Price Stretch (FAIR)**
     - Feature ID: `TEN-008`
     - Engine › Module: Ten Snap-Back Engines › Overstretch Module
     - File: `src/analyzers/ten.js` (`tenMeasures`, `tenOf`, `TEN`)
     - কাজ: দাম দিনের গড় দাম (VWAP) থেকে কত দূরে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder
     - Used by: `TEN-006`, `TEN-011`, `TEN-012`, `CHN-001`

405. **Value Area Return (AREA)**
     - Feature ID: `TEN-009`
     - Engine › Module: Ten Snap-Back Engines › Overstretch Module
     - File: `src/analyzers/ten.js` (`outside`, `tenMeasures`, `TEN`)
     - কাজ: দাম শেষ ২৪ ঘণ্টার ৭০% লেনদেনের এলাকার কত বাইরে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder
     - Used by: `TEN-011`, `TEN-012`

406. **Hidden Accumulation (HIDE)**
     - Feature ID: `TEN-010`
     - Engine › Module: Ten Snap-Back Engines › Overstretch Module
     - File: `src/analyzers/ten.js` (`secondsOf`, `tenMeasures`, `TEN`)
     - কাজ: বেশির ভাগ সেকেন্ডে এক পক্ষ এগিয়ে, অথচ বড় টাকা উল্টো দিকে: অনেক ছোটদের দিক বলে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-010` 1-Second Bar Store with Backfill, `MDT-002` Historical Kline Downloader
     - Used by: `TEN-011`, `TEN-012`

### Module: Answer, Feed & Display Module

407. **Snap-Back Balance (Big Number)**
     - Feature ID: `TEN-011`
     - Engine › Module: Ten Snap-Back Engines › Answer, Feed & Display Module
     - File: `src/analyzers/ten.js` (`tenOf`, `TEN`)
     - কাজ: দশটির কটি বেশি এক দিকে; চার বা বেশি হলে ঘরটি ভরাট।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TEN-001` থেকে `TEN-010`
     - Used by: `TEN-012`, `TEN-014`
     - Note: এটি গোনা সংখ্যা, জেতার সম্ভাবনা বা ঢোকার সংকেত নয়।

408. **Ten Snap-Back Feed**
     - Feature ID: `TEN-012`
     - Engine › Module: Ten Snap-Back Engines › Answer, Feed & Display Module
     - File: `src/data/tenFeed.js` (`TenFeed`)
     - কাজ: প্রতি M5 ক্লোজের কয়েক সেকেন্ডের মধ্যে একবার দশটি হিসাব করে; ক্যান্ডেলের ভেতরে ও রিলোডে একই থাকে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `TEN-011` Snap-Back Balance (Big Number), `MDT-016` M1 & M15 Candle Feed, `MDT-010` 1-Second Bar Store with Backfill
     - Used by: `TEN-014`

409. **Futures Open Interest & Order Book Reader**
     - Feature ID: `TEN-013`
     - Engine › Module: Ten Snap-Back Engines › Answer, Feed & Display Module
     - File: `src/data/tenFeed.js` (`TenFeed`, `bookLean`, `browserStore`)
     - কাজ: প্রতি M5 ক্যান্ডেলে তিনটি ছোট অনুরোধ: Open Interest-এর ইতিহাস, এখনকার মান, আর অর্ডার বুকের ০.২%-এর ভেতরের ঝোঁক; শেষ সাতটি ঝোঁক ব্রাউজারে রাখে।
     - Status: ✅ Active (শর্তসাপেক্ষ: বাইরের ডেটা-উৎস এলে তবেই)
     - Depends on: নেই
     - Used by: `TEN-003`, `TEN-005`
     - Note: `fapi.binance.com` যেখানে খোলে না সেখানে EXIT ও BOOK ঝাপসা থাকে, বাকি আটটি চলে।

410. **Ten Snap-Back Panel**
     - Feature ID: `TEN-014`
     - Engine › Module: Ten Snap-Back Engines › Answer, Feed & Display Module
     - File: `src/ui/tenDraw.js` (`tenCardsOf`, `tenPanel`, `CLOCK`)
     - কাজ: ওপরের সারিতে LIVE ব্যাজ আর সময়ের মাঝে বড় সংখ্যা ও দশটি ছোট ঘর; পাশের সময়টি ০.৭ গুণ হরফে।
     - Status: 💤 আলাদা করে আঁকা হয় না (কোড আছে, খবর এখন মিটারে)
     - Depends on: `TEN-012` Ten Snap-Back Feed, `PIC-006` Data Status Badge (LIVE, LOADING, SYNC, STALE, OFFLINE), `PIC-007` M5 Candle Countdown
     - Used by: `PIC-001`
     - Note: এখন দেখা যায় `MTR` মিটারে: `RETURN` দলের `TEN`।

---

## Engine 43: Meter Engine (`MTR`)

অ্যাপের সব ইঞ্জিন, কার্ড ও প্যাটার্ন এক ছবিতে: প্রতিটি কোন দিকে কতটা ঝুঁকছে (০–১০০), M1 থেকে H4 পর্যন্ত, আর ওপরে দুটি উত্তর, NOW ও RETURN। SMC Confluence, Range-এর ঘর, M5 Trendline আর I/E CHoCH ও BOS চার্টে আগের মতোই, মিটারের বাইরে। জেতার সম্ভাবনা নয়।

- README-র অংশ: "মিটার কীভাবে পড়বেন"
- Tests: `tests/lean.test.js`, `tests/timesFeed.test.js`, `tests/meterDraw.test.js`

### Module: Lean Calculation Module

415. **Signal Lean Rules (15 Signals)**
     - Feature ID: `MTR-001`
     - Engine › Module: Meter Engine › Lean Calculation Module
     - File: `src/analyzers/lean.js` (`BOXES`)
     - কাজ: ১৫টি সিগন্যালের প্রতিটি তার নিজের ইঞ্জিনের কথা থেকে −১০০ … +১০০ মাপে: WHAL, VOL, HITS, CLOS, RSI, VOTE, SETP, CNDL, LEVL, BRK, LIQ, TEN, HEAT, 5MIN, DIV।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `WHL-001` Big Trader Flow Detector, `FLW-004` Flow Verdict Words, `ABS-001` Level Absorption Detector (ABSORBED / THROUGH / UNSURE / LIGHT), `ODD-001` M5 Candle Close Odds %, `RSI-001` RSI 3 · 7 · 14 Calculator, `MID-004` App-Candle Indicator Calculator, `CDL-009` Newest Candle Pattern Selector, `LVL-014` Key Level Selector & Holder, `BRK-002` Past Level Board Rebuilder, `LIQ-002` First-Reached Pool Probability, `TEN-012` Ten Snap-Back Feed, `OVH-001` M1 Run Overheat Detector, `FIV-002` 300-Tree Prediction Model, `DIV-005` Three-Timeframe Divergence Feed
     - Used by: `MTR-002`, `MTR-007`
     - Note: ধাপগুলো যুক্তি দিয়ে বসানো, ব্যাকটেস্ট করা নয় (মালিকের ইচ্ছা)।

416. **NOW & RETURN Answers**
     - Feature ID: `MTR-002`
     - Engine › Module: Meter Engine › Lean Calculation Module
     - File: `src/analyzers/lean.js` (`answer`, `STEPS`, `COUNTS`, `BACK`)
     - কাজ: NOW = ১৭টি সিগন্যালের সাধারণ গড় (টেবিলের ৬, দলের ১১); RETURN = TEN, HEAT, 5MIN ও DIV-এর গড়। ১২ থেকে দিক, ৩৫ থেকে জোরালো; কতটি ▲ আর কতটি ▼ তাও গোনে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MTR-001` Signal Lean Rules (15 Signals), `MTR-003` M1–H4 Table Leans
     - Used by: `MTR-006`

417. **M1–H4 Table Leans**
     - Feature ID: `MTR-003`
     - Engine › Module: Meter Engine › Lean Calculation Module
     - File: `src/analyzers/lean.js` (`leanMeter`, `breakOf`, `TABLE`)
     - কাজ: আট টাইমফ্রেমের প্রতিটির ট্রেন্ড, কাঠামো, Trendline, Range, প্যাটার্ন ও Footprint, কলামের মোট ঝোঁক, আর সব টাইমফ্রেম মিলিয়ে `ALL`। CHoCH, তার বয়স, দোলাচলও এখানে ঠিক হয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MTR-004` M1–H4 Timeframe Feed, `TRD-016` Trend Line Trust %, `PSC-011` Pattern Engine Candle Feed (M30, H1, H4), `FTP-002` Trapped Traders Detector (TRAPPED)
     - Used by: `MTR-002`, `MTR-008`

418. **M1–H4 Timeframe Feed**
     - Feature ID: `MTR-004`
     - Engine › Module: Meter Engine › Lean Calculation Module
     - File: `src/data/timesFeed.js` (`TimesFeed`, `TIMES`, `TREND_LIKE`, `MOST`)
     - কাজ: M3, M30, H1, H2 ও H4-এর বন্ধ ক্যান্ডেল আনে, আর আট টাইমফ্রেমই অ্যাপের নিজের ইঞ্জিন দিয়ে পড়ে। একবার আঁকায় সবচেয়ে বেশি দুটি পড়ে, তাই পেজ আটকায় না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed, `TRD-001` Micro / Middle / Main Trend Detector, `STR-006` Multi-Timeframe Structure Reader (M1, M5, M15), `TLR-001` M1 & M15 Trendline Status Feed, `RGR-001` M1 & M15 Range Status Feed, `LEN-001` Trendline Row Lean Calculator
     - Used by: `MTR-003`
     - Note: M3 পড়ে M5-এর, আর M30, H1, H2 ও H4 পড়ে M15-এর কাঁপুনির মাপে।

419. **Single-Timeframe Structure Score**
     - Feature ID: `MTR-005`
     - Engine › Module: Meter Engine › Lean Calculation Module
     - File: `src/analyzers/structureScore.js` (`frameScore`)
     - কাজ: একটি টাইমফ্রেমের নিজের I ও E থেকে Bullish %, Structure Score-এর একই নিয়মে। ৪০০-র কম ক্যান্ডেলে কিছু বলে না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `SCR-001` Structure Break Weight Table (W × ρ)
     - Used by: `MTR-004`

### Module: Meter Display Module

420. **Answer Plates (NOW, RETURN)**
     - Feature ID: `MTR-006`
     - Engine › Module: Meter Engine › Meter Display Module
     - File: `src/ui/meterDraw.js` (`drawMeter`, `METER_COLORS`)
     - কাজ: বাঁয়ে দুটি বড় ঘর: তীর, সংখ্যা, মাঝ থেকে দাগ, কতটি ▼ ও ▲। জোরালো হলে ঘর পুরো রঙিন; RETURN-এর কমলা ঘের।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MTR-002` NOW & RETURN Answers, `PIC-002` Responsive Row Layout
     - Used by: `PIC-001`

421. **Signal Boxes (MONEY, POWER, PLACE, RETURN)**
     - Feature ID: `MTR-007`
     - Engine › Module: Meter Engine › Meter Display Module
     - File: `src/ui/meterDraw.js` (`drawMeter`)
     - কাজ: চার দলে ১৫টি সিগন্যাল, প্রতিটির জায়গা সবসময় একই: দণ্ড ওপরে বা নিচে, সংখ্যা ফাঁকা পাশে। PLACE-এ Key Level-এর দাম, অবস্থা ও ছোঁয়ার %।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MTR-001` Signal Lean Rules (15 Signals), `TCH-002` Touch Probability Label
     - Used by: `PIC-001`

422. **M1–H4 Table**
     - Feature ID: `MTR-008`
     - Engine › Module: Meter Engine › Meter Display Module
     - File: `src/ui/meterDraw.js` (`drawMeter`, `METER`, `METER_H`)
     - কাজ: আট কলাম, দশ সারি: MICRO, MIDDLE, MAIN, I, E, LINE, RANGE, FOOT, PATTERN, ALSO, ডানে ALL। পুরো রঙ = নিশ্চিত, ফাঁপা = এখনো নিশ্চিত নয়, কমলা ঘের = দোলাচল বা ফাঁদ, ধূসর = দিক নেই।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MTR-003` M1–H4 Table Leans
     - Used by: `PIC-001`

423. **M1–H4 Pattern Rows (PATTERN, ALSO)**
     - Feature ID: `MTR-009`
     - Engine › Module: Meter Engine › Meter Display Module
     - File: `src/ui/meterDraw.js` (`drawMeter`), `src/analyzers/lean.js` (`leanMeter`)
     - কাজ: আট টাইমফ্রেমের প্রতিটির প্যাটার্ন ও দ্বিতীয় প্যাটার্ন, ছোট নামে এক লাইনে, দাম ছাড়া; ডানে মোট স্কোর ও কতটি ▲ আর কতটি ▼।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `MTR-004` M1–H4 Timeframe Feed, `PSC-011` Pattern Engine Candle Feed (M30, H1, H4)
     - Used by: `PIC-001`

424. **Top-Line Quiet Facts**
     - Feature ID: `MTR-010`
     - Engine › Module: Meter Engine › Meter Display Module
     - File: `src/ui/meterDraw.js` (`drawQuiet`)
     - কাজ: ওপরের সারিতে যাদের দিক নেই: ব্যাজের বাঁয়ে VOL, ডানে কাছের বড় খবর আর ১৫ মিনিটে দাম কতটা নড়ে (±%)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `VLT-004` Volatility Row Display (VOL), `EVT-002` Event Proximity & Hot Window, `EXM-001` 15-Minute Expected Move Calculator (50% & 80%)
     - Used by: `PIC-001`

---

## Engine 44: Stretch Channel Engine (`CHN`)

দাম তার স্বাভাবিক জায়গা থেকে কতটা সরে গেছে, চারটি আলাদা হিসাবে, ক্যান্ডেলের ঠিক নিচে চারটি রঙিন Channel-এ। কোনো সংকেত বা পূর্বাভাস নয়, আর চারটি কখনো মেশানো হয় না।

- README-র অংশ: "Stretch Channel (ক্যান্ডেলের নিচের চার রঙিন Channel) কীভাবে পড়া হয়"
- Tests: `tests/stretch.test.js`, `tests/stretchDraw.test.js`, `tests/chartBoard.test.js`

### Module: Stretch Calculation Module

426. **Four Stretch Measures (AVG, RSI, HEAT, FAIR)**
     - Feature ID: `CHN-001`
     - Engine › Module: Stretch Channel Engine › Stretch Calculation Module
     - File: `src/analyzers/stretch.js` (`LANES`, `averageAt`, `fairAt`, `stateOf`, `stretchHistory`)
     - কাজ: প্রতি M5 ক্লোজে চারটি মান, অ্যাপের নিজের হিসাবেই: `from average 30`, RSI 3, `heatAt`, আর দিনের VWAP থেকে দূরত্ব। প্রতিটির মাঝ, সতর্ক ও চরম সীমা `LANES`-এ।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `FIV-001` 131-Measure Market Feature Extractor, `RSI-001` RSI 3 · 7 · 14 Calculator, `OVH-001` M1 Run Overheat Detector, `TEN-008` Fair Price Stretch (FAIR)
     - Used by: `CHN-002`, `CHN-003`, `CHN-004`, `CHN-005`
     - Note: `HEAT` ও `FAIR`-এর সতর্ক সীমা (±০.৪০, ±১.৭০) বসানো হয়েছে যাতে ২৬% ক্লোজে আসে; জেতার হার মাপা হয়নি।

427. **Stretch Spells & After-Move History**
     - Feature ID: `CHN-002`
     - Engine › Module: Stretch Channel Engine › Stretch Calculation Module
     - File: `src/analyzers/stretch.js` (`spellsOf`, `afterOf`, `STRETCH`)
     - কাজ: সতর্ক বা চরমের প্রতিটি পর্ব: কখন থেকে কখন, সবচেয়ে দূরে কোথায়, আর প্রথম চরম ক্লোজের পরের ১২ ক্যান্ডেলে দাম উল্টো দিকে সবচেয়ে বেশি কত %। ক্যান্ডেলের ভেতরে ছুঁয়ে ক্লোজে না টেকা চরমও।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-001` Four Stretch Measures (AVG, RSI, HEAT, FAIR)
     - Used by: `CHN-005`
     - Note: পরের নড়াচড়া ওই একবারের ইতিহাস, পূর্বাভাস নয়।

428. **Per-Channel Divergence**
     - Feature ID: `CHN-003`
     - Engine › Module: Stretch Channel Engine › Stretch Calculation Module
     - File: `src/analyzers/stretch.js` (`pairAt`, `divergencesOf`)
     - কাজ: প্রতিটি Channel-এর নিজের divergence, চূড়া-তলার একই নিয়মে: তৈরি হচ্ছে, নিশ্চিত (২ ক্লোজ পরে), বাতিল। `FAIR`-এ দুই UTC দিনের মাঝে নয়।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-001` Four Stretch Measures (AVG, RSI, HEAT, FAIR), `DIV-001` Regular Bullish/Bearish Divergence Detector
     - Used by: `CHN-005`

429. **Distance to Level (GAP & PRICE)**
     - Feature ID: `CHN-004`
     - Engine › Module: Stretch Channel Engine › Stretch Calculation Module
     - File: `src/analyzers/stretch.js` (`stretchNow`, `reach`)
     - কাজ: চলতি ক্যান্ডেলের মান এখনকার দামে, আর দাম কত % নড়লে সেটি ওপরের, মাঝের ও নিচের লেভেলে পৌঁছাবে। ১০%-এর বেশি দূরে হলে কিছু বলে না।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-001` Four Stretch Measures (AVG, RSI, HEAT, FAIR)
     - Used by: `CHN-005`

430. **Stretch Channel Feed (Older M1 Candles)**
     - Feature ID: `CHN-005`
     - Engine › Module: Stretch Channel Engine › Stretch Calculation Module
     - File: `src/data/stretchFeed.js` (`StretchFeed`, `recentStretch`, `heightOf`, `STRETCH_OLDER`)
     - কাজ: অন্য ফিডের M5, M1 ও সেকেন্ড পড়ে চারটি Channel তৈরি করে, M5 ক্যান্ডেলে একবার ভারী হিসাব। পেজ খোলার সময় একবার ২,০০০টি পুরোনো M1 ক্যান্ডেল আনে (দুটি অনুরোধ)।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-001` Four Stretch Measures (AVG, RSI, HEAT, FAIR), `CHN-002` Stretch Spells & After-Move History, `CHN-003` Per-Channel Divergence, `CHN-004` Distance to Level (GAP & PRICE), `MDT-002` Historical Kline Downloader, `MDT-010` 1-Second Bar Store with Backfill, `MDT-015` Per-Candle Context Builder, `MDT-016` M1 & M15 Candle Feed
     - Used by: `CHN-006`, `CHN-007`, `CHN-008`, `CHN-009`
     - Note: `HEAT`-এর প্রতি ক্লোজে আগের ৯৬১টি M1 ক্যান্ডেল লাগে, অ্যাপ রাখে ৯৯৯টি; তাই বাড়তি অনুরোধ।

### Module: Stretch Channel Display Module

431. **Stretch Channel Columns**
     - Feature ID: `CHN-006`
     - Engine › Module: Stretch Channel Engine › Stretch Channel Display Module
     - File: `src/ui/stretchDraw.js` (`stretchStrip`, `stretchOf`, `stretchPlace`, `stretchRoom`, `STRETCH_HUES`, `STRETCH_SIZE`)
     - কাজ: প্রতিটি ক্যান্ডেলের নিচে স্তম্ভ: মেঝে থেকে = ওপরে সরেছে, ছাদ থেকে = নিচে; নিচু = সতর্ক, উঁচু = চরম; ডোরাকাটা = চলতি; সাদা দাগ = divergence; ধূসর ✕ = টেকেনি।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-005` Stretch Channel Feed (Older M1 Candles), `PIC-002` Responsive Row Layout, `PIC-008` Live M5 Candlestick Chart
     - Used by: `PIC-001`, `CHN-008`, `CHN-009`, `BRD-001`
     - Note: ভাসমান উইন্ডোতে চার্টের ২৬% নেয়; চার্ট ছয় সারির কম উঁচু হলে আঁকা হয় না।

432. **Channel Numbers (LEVEL, GAP, PRICE)**
     - Feature ID: `CHN-007`
     - Engine › Module: Stretch Channel Engine › Stretch Channel Display Module
     - File: `src/ui/stretchDraw.js` (`stretchStrip`)
     - কাজ: বাঁয়ে খুব ছোট হরফে: এখনকার মান, ছোট স্কেলে তার জায়গা, তিনটি লেভেল, মান ও দাম সেগুলো থেকে কত দূরে। যেদিকে ঝুঁকে আছে সেই সারি সাদা।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-005` Stretch Channel Feed (Older M1 Candles)
     - Used by: `PIC-001`
     - Note: BTC-র দাম কখনো লেখা হয় না, শুধু দূরত্ব (মালিকের শর্ত)।

433. **Newest Divergence Line on Candles**
     - Feature ID: `CHN-008`
     - Engine › Module: Stretch Channel Engine › Stretch Channel Display Module
     - File: `src/ui/stretchDraw.js` (`stretchTie`)
     - কাজ: সবচেয়ে নতুন divergence-এর দুই চূড়া বা তলা ক্যান্ডেলের পেছনে একটি হালকা দাগে জোড়ে।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-005` Stretch Channel Feed (Older M1 Candles), `PIC-008` Live M5 Candlestick Chart
     - Used by: `PIC-001`

434. **Channel Tap Detail Line**
     - Feature ID: `CHN-009`
     - Engine › Module: Stretch Channel Engine › Stretch Channel Display Module
     - File: `src/ui/chartBoard.js` (`ChartBoard`, `PICK_MS`), `src/ui/stretchDraw.js` (`stretchHit`)
     - কাজ: পেজে Channel ছুঁলে ১৫ সেকেন্ডের জন্য এক লাইন: পর্বটির সময়, কতক্ষণ, কত দূরে, তারপর কী হয়েছিল; সংখ্যায় ছুঁলে তিনটি লেভেলের দূরত্ব।
     - Status: ✅ Active (অ্যাপে চালু)
     - Depends on: `CHN-005` Stretch Channel Feed (Older M1 Candles), `CHN-006` Stretch Channel Columns, `BRD-001` Interactive Dashboard Chart
     - Note: ফোনের ভাসমান উইন্ডোতে ছোঁয়া কাজ করে না (ওটি ভিডিও)।
