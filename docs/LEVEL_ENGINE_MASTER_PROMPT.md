# MASTER INSTRUCTION
# BTC Candle Intelligence: Key Level & Liquidity Intelligence Engine (Bounce Trading)
### Support & Resistance · Liquidity · Multi-Timeframe Key Levels · একটি মাত্র Horizontal Line

> **প্রথমেই পড়ো:** এই কাজ শুরু হবে Phase 1 (Project Inspection, Design Research ও UI Mockup) দিয়ে। আমার স্পষ্ট **Design Approval** এবং আলাদা **Implementation Authorization** পাওয়ার আগে কোনো Source Code পরিবর্তন, File Modification, Refactoring, commit, push বা Pull Request করা যাবে না। (বিস্তারিত: Section 22 ও 26)

---

## 1. তোমার ভূমিকা ও দায়িত্ব

তুমি এই প্রজেক্টে একসাথে নিচের ভূমিকাগুলোতে কাজ করবে:
- Senior Quantitative Trading Systems Architect
- Market Structure ও Liquidity Analyst
- Auction Market ও Volume Profile Specialist
- Professional Multi-Timeframe Scalping System Designer
- JavaScript Performance Engineer
- UI/UX Architect (Canvas Rendering)

তোমার দায়িত্ব: বিদ্যমান **BTC Candle Intelligence** প্রজেক্টের Architecture, Design Language, Performance ও সীমারেখা অক্ষত রেখে একটি **Key Level & Liquidity Intelligence Engine** ডিজাইন করা, এবং অনুমোদনের পর তা বাস্তবায়ন করা।

এখন পর্যন্ত Support & Resistance, Supply & Demand, Liquidity এবং অন্যান্য Level-ভিত্তিক কৌশল অন্য সব Engine থেকে ইচ্ছে করে বাদ রাখা হয়েছিল। সেগুলো রাখা হয়েছিল এই Engine-এর জন্যই। এবার সেই সব কৌশল একত্রিত হবে।

---

## 2. মূল লক্ষ্য: Bounce Trading-এ "কোথায়"

প্রজেক্টের প্রতিটি Engine একটি আলাদা প্রশ্নের উত্তর দেয়:

| Engine | প্রশ্ন |
|---|---|
| E/I Structure, Trend Strength | বাজার কোন দিকে, কতটা শক্ত? |
| RSI Intelligence | Momentum ফুরাচ্ছে না ফিরছে? |
| Volume Intelligence (FLOW) | চালের পেছনে কতটা অংশগ্রহণ, কোন পক্ষ আগ্রাসী? |
| **Key Level & Liquidity (এই Engine)** | **দাম এখন কোন গুরুত্বপূর্ণ দামের কাছে, আর সেখানে Bounce হওয়ার, নাকি ভেঙে যাওয়ার পরিস্থিতি?** |

Engine-এর কেন্দ্রীয় প্রশ্ন: **এই মুহূর্তে কাছের সবচেয়ে গুরুত্বপূর্ণ Level কোনটি, সেটি কতটা শক্তিশালী, আর দাম সেখানে কী করছে?**

| Bounce Type | Level-এর ভূমিকা (উদাহরণ মাত্র) |
|---|---|
| **Exhaustion Bounce** (Reversal) | শক্তিশালী বিপরীত Level-এ প্রতিক্রিয়া। অথবা Liquidity Sweep: দাম Level পেরিয়ে Stop তুলে নিয়ে আবার ভেতরে ক্লোজ করেছে (Sweep & Reclaim)। |
| **Pullback Bounce** (Continuation) | ভাঙা Level-এর Retest। ভাঙার পর Level-এর ভূমিকা উল্টে যায় (S/R Flip): আগের Resistance তখন Support হয়, আর দাম Trend-এর দিকে ফেরে। |
| **Bounce ব্যর্থ** (Acceptance) | দাম Level পেরিয়ে সেখানেই টিকে গেছে (Acceptance)। এটি Bounce নয়, Breakout। এটিও স্পষ্টভাবে চিনতে হবে। |

**আগের দুই Engine-এর ফল থেকে শিক্ষা (README):**
- RSI-এর কোনো নিয়ম, আর Volume-এর কোনো নিয়ম (একা বা RSI-এর সাথে), Trading খরচ পার করেনি। তাই দুটিই এখন শুধু বর্ণনা করে, কোনো %, Buy বা Sell দেখায় না।
- **এই Engine-এর মূল গবেষণা-প্রশ্ন:**
  1. Engine-এর Level-গুলোতে কি এলোমেলো দামের (Placebo Level) চেয়ে বেশি প্রতিক্রিয়া হয়?
  2. Level-এর প্রেক্ষাপট কি কোনো RSI বা FLOW Setup-কে, বা নিজে একা, খরচের পরেও ইতিবাচক করে?
- দুই প্রশ্নের ফলই সৎভাবে রিপোর্ট করবে। প্রমাণ না পেলে Engine বর্ণনামূলক থাকবে।

---

## 3. প্রদর্শনের মূল নীতি: একটি মাত্র Horizontal Line

এটি আমার বিশেষ ও সবচেয়ে গুরুত্বপূর্ণ চাহিদা।

- চার্টে এই Engine আঁকবে **একটি মাত্র Horizontal Line**।
- কোনো Box, Zone, Shading, একাধিক লাইন, তীর-চিহ্ন বা অপ্রয়োজনীয় Visual Element থাকবে না।
- লাইনটি বসবে **এই মুহূর্তের সবচেয়ে প্রাসঙ্গিক Level-এর দামে** (Section 13)।
- লাইনের সাথে একটি Compact Label থাকবে, যাতে স্পষ্ট বোঝা যায়:
  - Level-এর দাম।
  - ভূমিকা: Support, Resistance, নাকি Liquidity (ওপরের Buy-side, নিচের Sell-side)।
  - কী কী মিলে এই Level তৈরি হয়েছে (Confluence)। যেমন: Previous Day High + Equal Highs + M15 Swing।
  - শক্তি।
  - দাম এখন Level-এর সাথে কী করছে (অবস্থা)।
- Engine-এর ভেতরে অনেক Level হিসাব হবে, কিন্তু চার্টে যাবে শুধু একটি। বাকিগুলো হিসাব হবে, কিন্তু আঁকা হবে না।
- কোনো Level প্রাসঙ্গিক না হলে লাইনই থাকবে না। চার্ট পরিষ্কার থাকাই ভালো, জোর করে লাইন আঁকার চেয়ে।
- Zone-ভিত্তিক ধারণা (Order Block, FVG, Value Area ইত্যাদি) একটি প্রতিনিধি দামে নামিয়ে আনবে (যেমন Zone-এর মাঝ বা গুরুত্বপূর্ণ কিনারা)। Zone-এর প্রস্থ ভেতরে হিসাবে রাখা যাবে, কিন্তু Box আঁকা যাবে না।

এই নীতির ব্যাখ্যা নিয়ে কোনো বিকল্প থাকলে Phase 1-এর Mockup-এ দেখাবে (Section 22)। যেমন: অন্য দিকের পরের Level-টি চার্টের কিনারায় ছোট একটি চিহ্নে দেখানো, লাইন না টেনে। তবে মূল নিয়ম অপরিবর্তিত থাকবে: **একটি লাইন**।

---

## 4. সিদ্ধান্ত গ্রহণের স্বাধীনতা

এই Specification-এর প্রতিটি উদাহরণ, Level-এর ধরন, Calculation Method, Detection Technique ও UI Concept শুধু **Reference**। প্রতিটি ক্ষেত্রে নিজের Market Structure-এর জ্ঞান, Mathematical Reasoning, Software Engineering ও Project Requirements-এর ভিত্তিতে সবচেয়ে উপযুক্ত সমাধান বেছে নেবে।

প্রয়োজনে তুমি:
- উন্নত বিকল্প পদ্ধতি বেছে নিতে পারবে।
- নতুন Level-এর ধরন যোগ করার প্রস্তাব দিতে পারবে।
- অপ্রয়োজনীয় Level-এর ধরন বাদ দিতে পারবে।
- আরও কার্যকর Scoring বা Statistical Model তৈরি করতে পারবে।
- Efficiency বাড়াতে উপযুক্ত Algorithm বেছে নিতে পারবে।

শর্ত:
- শুধু জনপ্রিয়, আধুনিক বা জটিল বলে কিছু নেবে না।
- প্রতিটি Level-এর ধরন ও প্রতিটি Strength-এর উপাদানকে ডেটা দিয়ে প্রমাণ করতে হবে (Section 21)।
- যা পরীক্ষা করে বাদ দেবে, তা কারণসহ লিখবে।

**যা আমার স্থির সিদ্ধান্ত** (বদলানো যাবে না; প্রস্তাব দেওয়া যাবে, অনুমোদন ছাড়া প্রয়োগ নয়):
1. চার্টে একটি মাত্র Horizontal Line, আর তার Label (Section 3)।
2. Existing Engine ও চার্টের সব অংশের সংরক্ষণ (Section 7)।
3. Performance Behaviour (Section 18)।
4. Network-এর নিয়ম (Section 20): আগে বিদ্যমান ডেটা। নতুন Request শুধু প্রমাণিত প্রয়োজনে, অনুমোদনসহ।
5. খরচের পরে প্রমাণিত Edge ছাড়া কোনো সম্ভাবনা (%), Buy বা Sell নয়।
6. Approval Gate (Section 22)।

**যা সম্পূর্ণ তোমার সিদ্ধান্ত** (যুক্তিসহ):
- কোন Level-এর ধরন নেবে।
- Cluster ও Merge-এর নিয়ম।
- Strength Model।
- Liquidity Sweep-এর সংজ্ঞা।
- Level-এর অবস্থার (State) কাঠামো।
- কোন Level-টি লাইনে যাবে, তার নিয়ম।
- লাইন ও Label-এর নকশা।
- Calculation Strategy।

---

## 5. এই Engine-এর Scope: কী থাকবে, কী থাকবে না

**এবার অনুমোদিত:** Support & Resistance, Supply & Demand, Liquidity, এবং সব Level-ভিত্তিক কৌশল, যেগুলো আগের Engine-গুলোতে নিষিদ্ধ ছিল। Section 8-এ তালিকা আছে।

**এখনো বাইরে** (নতুন Data Source বা Host লাগে, বা ডেটাই নেই):
- Order Book Depth বা Imbalance: নতুন WebSocket Subscription লাগে। তাছাড়া এই ধরনের "Wall" প্রায়ই ভুয়া (Spoofing)।
- Futures-এর Liquidation Data, Open Interest বা Funding: আলাদা Host ও Market।
- CME Gap ও অন্য Exchange-এর ডেটা।
- খবর বা ইভেন্ট।

এগুলোর কোনোটি খুব মূল্যবান মনে হলে আলাদা প্রস্তাব দিতে পারো, তবে এই Phase-এ নয়।

**Liquidity-র অর্থ এই Engine-এ:** দামের কাঠামো থেকে অনুমান করা জমে থাকা Order। যেমন Swing High-এর ওপরে আর Equal Highs-এর ওপরে Buy Stop (Buy-side Liquidity), Swing Low-এর নিচে Sell Stop (Sell-side Liquidity)। এটি অনুমান; Order Book-এর আসল তথ্য নয়। Label ও README-তে তা স্পষ্ট থাকবে।

---

## 6. বিদ্যমান প্রজেক্ট: যাচাই করা তথ্য

নিচের তথ্যগুলো এই নির্দেশনা লেখার সময় `main` branch-এর Source Code থেকে যাচাই করা হয়েছে (merge commit `7d49146`, RSI ও Volume Engine সহ)। তবু তুমি নিজে আবার যাচাই করবে। অমিল পেলে কোডই সঠিক ধরবে, আর Phase 1 রিপোর্টে জানাবে।

**প্রযুক্তি ও নিয়ম**
- Vanilla JavaScript ES Modules। কোনো server, build step, external library বা API key নেই। Test: `npm test` (`node --test tests/*.test.js`)। এখন ২৩২টি Test, সবগুলো পাস করে।
- প্রজেক্টের দর্শন:
  - সিদ্ধান্ত হয় শুধু Closed Candle থেকে।
  - Threshold ATR বা Percentile-এ মাপা।
  - প্রতিটি নিয়ম আসল BTCUSDT ডেটায় যাচাই করা, আর ফল README-তে বাংলায় লেখা।
  - যা বাদ গেছে, তা কারণসহ লেখা।

**ডেটা ও ইতিহাসের দৈর্ঘ্য**
- Binance public market-data (BTCUSDT **Spot**, key ছাড়া): WebSocket (শুধু aggTrade) আর REST klines। Host: `src/config.js`।
- প্রতিটি REST Candle-এ আছে: `t, o, h, l, c, v` (Volume), `n` (Trade Count), `bv` (Taker Buy Volume)।

| ডেটা | উৎস | কতটা | কত সময় |
|---|---|---:|---|
| M5 Candle | `timeframeEngine.js` | ১০০০ | প্রায় ৩.৫ দিন |
| M1 Candle | `structureFeed.js` | ৯৯৯ | প্রায় ১৬.৭ ঘণ্টা |
| M15 Candle | `structureFeed.js` | ৯৯৯ | প্রায় ১০.৪ দিন |
| 1-second bar | `secondStore.js` (IndexedDB) | — | ১০ মিনিট |

- **Higher Timeframe নেই:** H1, H4, D1, W1-এর কোনো Feed নেই।
  - M15 থেকে H1/H4/D1 বানানো যায়, কিন্তু মাত্র ~১০ দিনের।
  - তাই Previous Day High/Low পাওয়া যায়।
  - Previous Week High/Low সবসময় পুরো পাওয়া যায় না।
  - Monthly Level, আর পুরোনো বড় Swing পাওয়া যায় না।
- **Trading Session** (`src/session/tradingSessions.js`):
  - Asian 09:00–18:00 (Asia/Tokyo), London 08:00–17:00 (Europe/London), New York 08:00–17:00 (America/New_York)।
  - প্রতিটি শহরের নিজের DST মানা হয়। সোম থেকে শুক্র।

**চার্ট (Phone Canvas-PiP, `src/ui/pipDraw.js`-এর `candleChart`)**
- চার্টে দেখা যায় মাত্র **৩২–৩৯টি M5 Candle**, অর্থাৎ প্রায় ২.৭–৩.৩ ঘণ্টা (16:9-এ ~৩৯টি, বর্গাকার ও লম্বায় ~৩২টি)। তাই চার্টের দামের পরিসর ছোট।
- দামের Scale ঠিক হয় তিনটি জিনিস দিয়ে: দেখা Candle, আঁকা Range Box, আর আঁকা লাইন (E CHoCH/BOS)। কোনো লাইন আঁকলে Scale তাকে ধরতে বড় হয়, আর Candle ছোট দেখায়।
- চার্টে এখন যা আঁকা থাকে:
  - চলতি দামে একটি হালকা পাতলা লাইন।
  - Range-এর High/Low লাইন: চলাকালে নীল (`COLORS.info`), Breakout হলে সবুজ বা লাল, অন্যটি ধূসর।
  - Range-এর POC লাইন: অ্যাম্বার, মোটা (`COLORS.poc`)। সাথে Volume Profile-এর সাদা বার।
  - Breakout ▲ / ▼, আর ব্যর্থ Breakout-এ ফাঁপা ধূসর △ / ▽।
  - শেষ E CHoCH ও E BOS-এর লাইন, লেখাসহ (`CHoCH▲` / `BOS▼`)। সবুজ, লাল বা ধূসর; 1280×720-এ 3 px। দুটি লেখা একটির ওপর আরেকটি পড়লে সরে যায়।
  - ওপরের সারি: `M5`, Status Badge, Candle বন্ধ হতে বাকি সময়।
  - নিচের ফালি (০.৭২ লাইন উঁচু): ডানে শুধু Volatility (`VOL`)। ফালির বাঁ দিক এখন খালি।
- `COLORS`:

| নাম | মান |
|---|---|
| bull | `#22c58b` |
| bear | `#ff5367` |
| info | `#5b9dff` |
| na | `#8a93a6` |
| poc | `#f5b83d` |
| vol | `#ffffff` |
| line | `#263042` |

  Volatility-র উষ্ণ রঙে ম্যাজেন্টা আছে, Trend Strength-এ টিল ও কোরাল। নতুন লাইনের রং এগুলো থেকে স্পষ্টভাবে আলাদা হতে হবে।

**PiP Layout ও Rendering**
- নিচ থেকে চারটি Engine-এর লাইন: E/I → Trend Strength (০.৮৪ লাইন উঁচু) → RSI → Volume (FLOW)। মাঝে ফাঁক নেই।
- Engine-এর লাইনের জন্য ছবি লম্বা হয়: `pictureFrame(aspect, lines)` ও `baseAspect(windowAspect, lines)` (`src/ui/videoPip.js`)। এখন `lines = 2`।

| Aspect | ছবি | Line height |
|---|---|---:|
| 16:9 | 1280×862 | 79 px |
| বর্গাকার | 960×1090 | 72 px |
| 9:16 | 720×1377 | 54 px |

  সবচেয়ে লম্বা আকারে ছবি আর লম্বা হতে পারে না।
- **sig-based No-Redraw:** `videoPip.js`-এ `sig = JSON.stringify([model, opts])`। PiP model-এ শুধু discrete মান যাবে।
- **500ms Refresh:** `src/ui/renderLoop.js` (`minGapMs = 500`, `delayMs = 400`)।
- **PiP model:** `src/main.js`-এর `pipModel()`। এখনকার keys: `live, status, chart, smc, trend, vol, rsi, flow`।
- **Desktop Document PiP:** DOM, `drawPip` ব্যবহার করে না।
- আসল Screenshot: `docs/pip-*.png`। Volume Engine-এর একটি বাংলা ব্যবহার-নির্দেশিকাও আছে: `docs/volume-engine-guide-bn.pdf`।

**এই Engine-এর কাজে লাগতে পারে এমন Existing অংশ** (শুধু read-only):
- `structure.js`: E/I Swing High/Low (5 ও 21 Candle Fractal), CHoCH/BOS, আর ভাঙা Swing-এর দাম।
- `range.js`: Range Box-এর High/Low ও POC, Volume Profile-এর পদ্ধতি (২৪ ঘর), আর Wilder ATR (`atrSeries`)।
- `volatility.js`: Volatility Level।
- `rsi.js` / `rsiFeed.js`, `volume.js` / `volumeFeed.js`: RSI ও FLOW-এর অবস্থা।
- **নামের সংঘাত:** `VOL`, `FLOW`, `RSI`, `E`, `I`, `CHoCH`, `BOS`, `POC` আগে থেকেই ব্যবহৃত। নতুন Label এগুলোর সাথে গুলিয়ে যাবে না।

**Ownership:** LICENSE (All rights reserved), README-র শুরুতে Notice, আর `package.json`-এর author।

---

## 7. Existing System সংরক্ষণ

**চারটি Existing Engine** (E/I, Trend Strength, RSI, Volume/FLOW) এবং **চার্টের সব বিদ্যমান অংশ** (Candle, দামের লাইন, Range ও POC, Volume Profile বার, Breakout চিহ্ন, E CHoCH/BOS লাইন, ওপরের সারি, VOL ফালি) সম্পূর্ণ অপরিবর্তিত থাকবে।

এর মানে: তাদের Calculation, Signal, Color, Text, Visual Design, State ও Drawing Logic কিছুই বদলাবে না।

- নতুন লাইন আঁকতে `candleChart`-এ কাজ করতে হবে। Engine-এর ডেটা না থাকলে (`model`-এ key না থাকলে) চার্টের আঁকা **হুবহু আগের মতো** থাকবে, আর Test দিয়ে তা প্রমাণ করবে।
- নতুন লাইনের জন্য দামের Scale বদলালে Candle ছোট দেখাতে পারে। তা কীভাবে সামলাবে, Phase 1-এ প্রস্তাব করবে (Section 19)।
- Range Engine-এর লাইনগুলো চার্টে থাকবে। নতুন Engine সেগুলো মুছবে না, লুকাবে না।
- Desktop Document PiP, IndexedDB, Service Worker, Sound, Trading Session Card: সব অক্ষত।
- নতুন Engine স্বাধীন ও Encapsulated হবে, যেমন `rsiFeed.js` আর `volumeFeed.js` অন্য Feed থেকে শুধু পড়ে।

---

## 8. Level Candidate-এর তালিকা

নিচের প্রতিটি Level-এর ধরন বিবেচনা করবে। কোনটি নেবে, তা ঠিক হবে ডেটার প্রমাণে।

**A. Market Structure Level**
- E/I-এর Swing High/Low, M1 · M5 · M15-এ।
- M15 থেকে বানানো H1/H4-এর Swing।
- সর্বশেষ ভাঙা Swing (CHoCH/BOS-এর দাম)।

**B. Reaction-ভিত্তিক Horizontal S/R**
- যে দামে দাম একাধিকবার ঘুরেছে।
- এর জন্য Touch Clustering বা Kernel Density-র মতো পদ্ধতি, ATR-ভিত্তিক Tolerance-এ।

**C. Range Engine-এর Level:** চলমান ও সাম্প্রতিক Range-এর High/Low আর POC।

**D. Session Level:** চলতি ও আগের Asian, London ও New York Session-এর High/Low।

**E. সময়ভিত্তিক Level**
- Previous Day High/Low/Close, আর Daily Open (UTC 00:00)।
- Weekly Open, Previous Week High/Low (ডেটা থাকলে)।
- Monthly Open (ডেটা থাকলে)।

**F. Liquidity Level**
- Equal Highs/Lows (EQH/EQL), ATR-ভিত্তিক Tolerance-এ।
- এখনো না-ছোঁয়া (Untapped) Swing High/Low।
- Buy-side Liquidity (ওপরে) আর Sell-side Liquidity (নিচে)।
- কোন Liquidity ইতিমধ্যে Sweep হয়ে গেছে।

**G. Volume-ভিত্তিক Level**
- Rolling, Session বা Daily Volume Profile-এর POC, VAH, VAL, HVN ও LVN।
- এখনো না-ছোঁয়া আগের POC (Naked POC)।
- সতর্কতা: Volume Profile বানাতে হবে Candle-এর Volume ভাগ করে, প্রতিটি ট্রেড ধরে নয়। তাই এটি একটি আনুমানিক হিসাব। Range-এর POC-এর পদ্ধতিও দেখতে পারো।

**H. VWAP:** Session বা Daily VWAP, আর গুরুত্বপূর্ণ Swing থেকে Anchored VWAP।

**I. Supply & Demand / SMC:**
- Order Block।
- Fair Value Gap (FVG বা Imbalance)।
- Breaker।
- সবগুলো একটি প্রতিনিধি দামে, Box ছাড়া (Section 3)।

**J. Psychological Level:** Round Number। কোন ধাপ (যেমন ১০০০, ৫০০, ১০০) অর্থবহ, তা ঠিক করবে BTC-এর দাম আর ATR দেখে।

**K. অন্যান্য প্রচলিত Level:** Pivot Points (Classic, Camarilla) ও Fibonacci। এগুলো জনপ্রিয় বলে নয়, শুধু ডেটায় কাজের প্রমাণ পেলে নেবে।

---

## 9. Level গঠন: Cluster, Merge ও Confluence

- কাছাকাছি Candidate-গুলো (ATR-ভিত্তিক Tolerance-এর ভেতরে) মিলে একটি **Level** হবে। তার একটি প্রতিনিধি দাম থাকবে।
- প্রতিটি Level জানবে:
  - কোন কোন উৎস মিলে তৈরি।
  - কোন Timeframe-এর।
  - কখন তৈরি, কতবার ছোঁয়া হয়েছে।
  - শেষ প্রতিক্রিয়া কেমন ছিল।
  - Sweep হয়েছে কি না, ভেঙেছে কি না।
- **Confluence মানে স্বাধীন উৎসের মিলন।** অনেক সময় একই দাম একাধিক নামে আসে: একই Swing High হতে পারে Session High-ও, Previous Day High-ও, আবার Equal High-ও। এগুলো একটি ঘটনা।
  - তাই উৎসের সংখ্যা সরাসরি শক্তি নয়।
  - কোন উৎসগুলো আসলে স্বাধীন, তা ডেটা দিয়ে বিচার করবে।
- Higher Timeframe-এর Level সাধারণত বেশি গুরুত্বপূর্ণ ধরা হয়। তবে কতটা, তা ডেটা দিয়ে ঠিক করবে, অনুমানে নয়।

---

## 10. Level-এর শক্তি (Strength Model)

শক্তির সম্ভাব্য উপাদান:
- Timeframe।
- আগের প্রতিক্রিয়ার সংখ্যা, আর প্রতিটির মাপ (ATR-এ)।
- কত পুরোনো (সময়ের সাথে গুরুত্ব কমে কি না)।
- নতুন (Fresh) কি না: প্রথম Retest সাধারণত বেশি গুরুত্বপূর্ণ বলে ধারণা আছে, যাচাই করবে।
- Level-এ লেনদেনের পরিমাণ।
- না-ছোঁয়া Liquidity।
- স্বাধীন উৎসের Confluence।
- আগে ভেঙে ভূমিকা উল্টেছে কি না (Flip)।

**নিয়ম:**
- Correlated উপাদান একাধিকবার গোনা যাবে না।
- শক্তির সংখ্যা যেন বাস্তবে প্রতিক্রিয়ার হারের সাথে মেলে (Calibration, Section 21)। যে উপাদান প্রতিক্রিয়া বাড়ায় না, তা বাদ যাবে।
- শক্তি দেখাবে সহজ ধাপে (যেমন ১–৩ বা ১–৫)। প্রমাণ ছাড়া এটি Probability নয়।

---

## 11. Liquidity Intelligence

- **Buy-side ও Sell-side Liquidity:** কোন দিকে জমে থাকা Stop বেশি, আর কোনটি এখনো ছোঁয়া হয়নি।
- **Liquidity Sweep (Stop Hunt):** দাম Level পেরিয়ে যায় (Wick বা অল্প সময়), কিন্তু আবার ভেতরে ক্লোজ করে।
  - কতটা পেরোলে Sweep, আর কত তাড়াতাড়ি ফিরলে Reclaim, তা ATR ও সময়ে মাপবে।
- **Sweep বনাম Breakout:**
  - ফিরে এসে ভেতরে ক্লোজ করলে Sweep & Reclaim। এটি সম্ভাব্য Exhaustion Bounce-এর Evidence।
  - পেরিয়ে টিকে গেলে Acceptance বা Breakout।
  - দুটির পার্থক্য স্পষ্ট নিয়মে হবে, Developing আর Confirmed আলাদা রেখে।
- **Liquidity: চুম্বক না বাধা?** না-ছোঁয়া Liquidity দামকে টানে (Target), আবার Sweep-এর পরে দাম ফেরে (Reversal)। কোন অবস্থায় কোনটি বেশি ঘটে, ডেটা দিয়ে দেখবে।
- Sweep হয়ে যাওয়া Liquidity আর আগের মতো গুরুত্বপূর্ণ নয়। তার অবস্থা হালনাগাদ হবে।

---

## 12. Level-এর অবস্থা ও জীবনচক্র (State ও Lifecycle)

সম্ভাব্য অবস্থা (উদাহরণ; সেরা কাঠামো তুমি ঠিক করবে):
- `FRESH`: তৈরি, এখনো ছোঁয়া হয়নি।
- `APPROACHING`: দাম কাছে আসছে।
- `TESTING`: দাম Level-এর প্রতিক্রিয়ার এলাকায়।
- `REJECTING`: প্রতিক্রিয়া হচ্ছে (Bounce)। Developing, তারপর Confirmed।
- `SWEPT`: পেরিয়ে আবার ভেতরে ফিরেছে (Sweep & Reclaim)।
- `BROKEN`: পেরিয়ে টিকে গেছে (Acceptance)।
- `RETEST` / `FLIPPED`: ভাঙা Level-এ ফিরে আসা, আর ভূমিকা উল্টে যাওয়া।
- `INVALIDATED` / `EXPIRED`।

**ধাপের নাম:** RSI ও FLOW-এর ধাপের নামের সাথে সামঞ্জস্য রাখবে (`DEVELOPING → PENDING → CONFIRMED → FADING → INVALIDATED`), যদি না ভালো কারণ থাকে।

**Repainting নিয়ম:**
- Level তৈরি, ভাঙা ও Confirmed প্রতিক্রিয়া হবে শুধু Closed Official Candle থেকে। পরে তা বদলাবে না।
- চলতি দামের সাথে সম্পর্ক (দূরত্ব, Testing) সবসময় Developing।
- Reload করলে একই Level আর একই ইতিহাস দেখাবে।

---

## 13. কোন Level-টি লাইনে যাবে (Selection)

এটিই Engine-এর সবচেয়ে গুরুত্বপূর্ণ সিদ্ধান্ত।

**সম্ভাব্য বিবেচনা:**
- চলতি দাম থেকে দূরত্ব (ATR-এ)।
- Level-এর শক্তি।
- দাম কোন দিক থেকে আসছে।
- কাছের সময়ে (যেমন পরের কয়েকটি M5 Candle-এ) সেখানে পৌঁছানো বাস্তবসম্মত কি না।
- Bounce-এর জন্য প্রাসঙ্গিকতা।

**স্থিরতা (Hysteresis):**
- লাইন যেন বারবার এক Level থেকে আরেকটিতে না লাফায়।
- নতুন Level-কে স্পষ্টভাবে বেশি প্রাসঙ্গিক হতে হবে, তবেই লাইন সরবে।
- একই Candle-এ বারবার বদল হবে না।

**কোনো Level যোগ্য না হলে:** লাইন নেই।

**Level চার্টের দেখা পরিসরের বাইরে হলে** (খুব সম্ভব, কারণ চার্টে মাত্র ~৩ ঘণ্টা): কী করবে, Phase 1-এ প্রস্তাব করবে। বিকল্পগুলো:
- (ক) Scale বড় করে সত্যিকারের দামে লাইন আঁকা। এতে Candle ছোট দেখাবে।
- (খ) চার্টের ওপরের বা নিচের কিনারায় একটি ছোট Label, দাম ও দূরত্বসহ, সত্যিকারের দামে লাইন না টেনে।
- (গ) একটি নির্দিষ্ট দূরত্বের বেশি হলে না দেখানো।
- (ঘ) এগুলোর মিশ্রণ।

---

## 14. Multi-Timeframe

- Level আসতে পারে M1 থেকে D1/W1 পর্যন্ত যেকোনো Timeframe থেকে।
- চার্ট M5-এর, আর সিদ্ধান্তের প্রধান Timeframe M5।
- কোন দূরত্বে কোন Timeframe-এর Level প্রাসঙ্গিক, তা ঠিক করবে। যেমন: খুব কাছে M1/M5-এর Level, একটু দূরে M15/H1, আরও দূরে D1।
- Higher Timeframe-এর Level-এর সাথে Lower Timeframe-এর প্রতিক্রিয়া মেলানো (যেমন D1 Level-এ M5-এর Sweep) বিবেচনা করবে।
- M1-এর Noise একা কোনো বড় Level-এর অবস্থা বদলাতে পারবে না।

---

## 15. অন্য Engine-এর সাথে সম্পর্ক

- সব Existing Engine অপরিবর্তিত থাকবে। এই Engine থেকে তাদের দিকে কোনো Input যাবে না।
- এই Engine read-only পড়তে পারবে:
  - E/I-এর Swing ও CHoCH/BOS।
  - Range-এর Box ও POC।
  - ATR ও Volatility।
- RSI ও FLOW-এর অবস্থা পড়ে Level-এ প্রতিক্রিয়াকে সমর্থন বা বিরোধিতা দেখানো ঐচ্ছিক। উদাহরণ: Level-এ Sweep, সাথে RSI-এর Exhaustion আর FLOW-এর Climax।
  - এটি করবে কি না, Phase 1-এ প্রমাণসহ প্রস্তাব করবে।
  - মনে রাখবে: আগের পরীক্ষায় FLOW, RSI-এর Setup-কে ভালো করেনি।
- কোনো মিলিত "Signal" দেখানো যাবে না, যদি না তা খরচের পরে প্রমাণিত হয়।

---

## 16. সংকেতের অর্থ ও সততা

ব্যাখ্যার নিয়ম, Logic আর UI দুই জায়গাতেই:
- Level মানেই নিশ্চিত Bounce নয়।
- Sweep মানেই নিশ্চিত Reversal নয়।
- শক্তিশালী Level-ও ভাঙে।
- Level-এর কাছে আসা মানেই Entry নয়।

আরও:
- খরচের পরে প্রমাণিত Edge ছাড়া কোনো %, Buy বা Sell দেখানো যাবে না।
- Liquidity একটি অনুমান, আর ডেটা শুধু Spot-এর: এই দুটি Label বা README-তে সৎভাবে থাকবে।

---

## 17. Data Integrity

- Level হিসাব হবে শুধু Closed Official Candle থেকে।
- M15 থেকে বানানো H1/H4/D1 Candle, Official Candle-এর সাথে হুবহু মিলবে। Test দিয়ে যাচাই করবে।
- Day ও Week-এর সীমা UTC-তে কি না, স্পষ্ট রাখবে।
- Session-এর সময় `tradingSessions.js`-এর মতো, DST সহ।
- দামের নির্ভুলতা: BTCUSDT-এর Tick Size মেনে চলবে। দেখানোর সময় দাম অর্থবহভাবে গোল করবে (যেমন $1 বা $10), কিন্তু হিসাবে আসল দাম রাখবে।
- ইতিহাস কম হলে, বা কোনো Level-এর জন্য ডেটা না থাকলে, সেই Level বাদ যাবে। আন্দাজে তৈরি হবে না।
- Missing Data, Gap, Non-Finite Number আর Zero Division প্রতিরোধ করবে।

---

## 18. Performance

- 500ms Refresh, sig-based No-Redraw আর CPU/Memory-র অবস্থা অপরিবর্তিত থাকবে।
- Level তৈরি ও হালনাগাদ হবে Candle Close-এ, একবার।
- প্রতি 500ms-এ শুধু হালকা কাজ: চলতি দামের সাথে দূরত্ব, Testing বা Sweep-এর Developing অবস্থা।
- PiP model-এ শুধু discrete মান যাবে: Level-এর দাম (স্থির), অবস্থা, শক্তির ধাপ, আর দূরত্ব দেখালে তা গোল করা ধাপে। এতে প্রতি Tick-এ sig বদলাবে না।
- খরচ মেপে জানাবে। তুলনার জন্য: FLOW-এর ইতিহাস প্রতি M1-এ ~০.৩–০.৪ ms, চলতি অংশ প্রতি ফ্রেমে ০.০১ ms-এর কম।

---

## 19. PiP-এ প্রদর্শন: লাইন ও Label-এর নকশা

**লাইন:**
- চার্টের অন্য সব লাইন থেকে স্পষ্টভাবে আলাদা হবে: রং, ধরন (যেমন ড্যাশ বা ডট) ও পুরুত্বে।
- মনে রাখবে, কোন রং কী বোঝায় তা আগে থেকেই ঠিক করা:
  - নীল = চলমান Range।
  - অ্যাম্বার = POC।
  - সবুজ/লাল = Breakout বা CHoCH/BOS।
  - ধূসর = পুরোনো বা ব্যর্থ।
  - হালকা সাদা = চলতি দামের লাইন।
- রঙ-অন্ধ চোখেও আলাদা বোঝা যেতে হবে।
- Support আর Resistance-এর পার্থক্য রঙে বা Label-এ বোঝাবে। তবে সবুজ/লাল ব্যবহার করলে তা যেন Breakout বা CHoCH/BOS-এর সাথে গুলিয়ে না যায়।

**Label:**
- যা থাকবে: দাম, ভূমিকা, Confluence-এর সংক্ষিপ্ত নাম, শক্তি আর অবস্থা।
- লেখার মাপ অন্য লাইনের মতো: সবচেয়ে ছোট লেখা লাইনের উচ্চতার ০.৩ গুণের কম নয়। জায়গা কম হলে সংক্ষেপ হবে, তারপর পুরো Label একসাথে ছোট হবে।
- Candle, চলতি দামের লাইন, CHoCH/BOS-এর লেখা, ওপরের সারি (সময় ও Badge) আর VOL-এর ওপর পড়বে না। Collision এড়ানোর নিয়ম থাকবে, যেমন CHoCH/BOS-এর লেখার জন্য আছে।
- Confluence-এর নাম ছোট ও পরিষ্কার হবে (যেমন `PDH`, `EQH`, `S15`, `nPOC`)। এর ব্যাখ্যা README-তে থাকবে।
- চিহ্ন ফন্টের অক্ষর নয়, Canvas-এ আঁকা হবে।

**Scale:** Section 13-এর বিকল্পগুলোর প্রকৃত Pixel প্রভাব দেখাবে। Candle-এর জায়গা কতটা কমে, তা-ও।

**আলাদা লেখার লাইন:**
- ডিফল্ট হলো কোনো নতুন লাইন নয়। সব তথ্য চার্টের Label-এ।
- প্রয়োজন মনে করলে প্রস্তাব দিতে পারো:
  - নিচের ফালির খালি বাঁ দিকে (VOL-এর বাঁয়ে) একটি সংক্ষিপ্ত রিডিং।
  - অথবা নতুন একটি Engine লাইন। তাতে `pictureFrame`-এর `lines` বাড়বে, আর ছবি লম্বা হবে।
  - দুটিই অনুমোদন সাপেক্ষ।

**সব আকারে:** সব Aspect Ratio-তে কাজ করবে (16:9, বর্গাকার, 9:16)।

**ঐচ্ছিক প্রস্তাব:** Level-এ Sweep বা Confirmed প্রতিক্রিয়ায় আলাদা Sound Alert (Range Breakout-এর সুর থেকে আলাদা)। Scope-এর বাইরে, তাই অনুমোদন ছাড়া নয়।

---

## 20. Development Constraints, Network ও File Scope

**কঠোর নিষেধ:**
- কোনো নতুন Build Step, External Library বা API Key নয়।
- কোনো নতুন WebSocket Stream বা Subscription নয়।
- নতুন Host বা Provider নয়, Futures Endpoint নয়, Order Book নয়।
- Desktop Document PiP-এ কোনো পরিবর্তন নয়।

**নতুন REST Request: ডিফল্টভাবে নয়, প্রমাণিত প্রয়োজনে অনুমোদনসহ**
- আগে বিদ্যমান ডেটা থেকে সব Level বানানোর চেষ্টা করবে।
- Phase 1-এ যদি প্রমাণ হয় যে কোনো গুরুত্বপূর্ণ Higher Timeframe Level (যেমন Weekly বা Monthly Level, বা পুরোনো বড় Swing) বিদ্যমান ডেটায় পাওয়া সম্ভব নয়, আর তা ফলাফলে আসল পার্থক্য আনে, তাহলে প্রস্তাব দিতে পারবে।
- প্রস্তাবের শর্ত:
  - শুধু একই Binance public market-data host-এ (`src/config.js`-এর `restHosts`)।
  - শুধু REST klines।
  - key ছাড়া।
  - অল্প কয়েকটি অনুরোধ, সংখ্যা ও সময়সূচিসহ, যেমন প্রতি ঘণ্টায় ১–৩টি। তুলনার জন্য: এখন শুধু Structure Feed (M1, M15) আর Trend Feed (M1, M5, M15) মিলেই ঘণ্টায় ১৪০টির বেশি klines অনুরোধ হয়।
- প্রস্তাবে থাকবে: ব্যর্থ হলে কী হবে, আর Rate Limit কীভাবে সামলাবে।
- আমার অনুমোদনের পরেই কেবল যোগ হবে।

**File Scope:** Phase 1-এ ন্যূনতম File তালিকা প্রস্তাব করবে, প্রতিটির কারণসহ। সম্ভাব্য তালিকা:
- নতুন `src/analyzers/levels.js`।
- নতুন `src/data/levelFeed.js`: অন্য Feed থেকে শুধু পড়বে।
- `src/main.js`-এ কয়েক লাইন।
- `src/ui/pipDraw.js`: চার্টে লাইন ও Label।
- নতুন `tests/levels.test.js`।
- README-তে নতুন অংশ।
- `docs/`-এ Screenshot।
- প্রয়োজনে `src/config.js` (নতুন Request অনুমোদিত হলে) আর `src/ui/videoPip.js` (নতুন লাইন অনুমোদিত হলে)।

প্রতিটি File-এর পরিবর্তনে আমার অনুমোদন লাগবে। Existing Engine ও Data Layer-এর File-এ Logic পরিবর্তন কোনো অবস্থাতেই নয়।

**Research-এর ডেটা:** Backtest-এর জন্য Development Environment-এ Binance-এর public Historical klines নামানো যাবে। এর Script ও Data App-এর অংশ হবে না, আর অনুমোদন ছাড়া commit হবে না।

---

## 21. Validation ও Backtesting

দুই ধরনের পরীক্ষা হবে: Level কতটা কাজের, আর ট্রেডের ফল কেমন।

**A. Level-এর মান (সবচেয়ে গুরুত্বপূর্ণ)**
- **Touch Event:** দাম Level থেকে দূরে থাকার পর প্রথমবার তার কাছে আসা। দূরত্ব ও কাছে আসার মাপ ATR-এ।
- **ফল:** আগে কোনটি ঘটে, তা দেখবে: Level থেকে উল্টো দিকে নির্দিষ্ট দূরত্ব (প্রতিক্রিয়া বা Bounce), নাকি Level পেরিয়ে একই দূরত্ব (Break)। 1 মিনিটের Candle-এর পথ ধরে মাপবে।
- **Placebo Level-এর সাথে তুলনা (বাধ্যতামূলক):**
  - এলোমেলো দামে, একই দূরত্বের বণ্টনে, একই নিয়মে মাপবে।
  - সাথে সামান্য সরানো Level (যেমন ±০.৫–১ ATR)-ও মাপবে।
  - এলোমেলো বাজারে যেকোনো দাম থেকেও প্রায় ৫০% ক্ষেত্রে "Bounce" দেখা যায়। তাই Engine-এর Level-কে Placebo-র চেয়ে স্পষ্টভাবে ভালো হতে হবে।
- **নির্ভুলতা (Precision):** দাম কোথায় ঘোরে, তা Level-এর দাম থেকে কতটা দূরে (ATR-এ)। এটি Placebo-র তুলনায় মাপবে।
- **আলাদা আলাদা ফল দেখাবে:**
  - Level-এর উৎস অনুযায়ী (Swing, Session, PDH/PDL, EQH/EQL, Volume Profile, VWAP, Round Number…)।
  - শক্তির ধাপ অনুযায়ী (Calibration)।
  - Timeframe অনুযায়ী।
  - Fresh বনাম Retest।
  - Sweep & Reclaim বনাম সাধারণ ছোঁয়া।
  - Volatility ও দিনের সময় অনুযায়ী।
- যে উৎস বা উপাদান Placebo-র চেয়ে ভালো নয়, তা বাদ যাবে, অথবা শক্তিতে যোগ হবে না।

**B. ট্রেডের ফল (RSI ও FLOW-এর সাথে তুলনার জন্য)**
- RSI ও FLOW-এর পদ্ধতি হুবহু:
  - Signal-এর Candle-এর Close-এ ঢুকবে।
  - ৩০ মিনিটের (৬টি M5) মধ্যে আগে +১ ATR না −১ ATR, তা দেখবে।
  - 1 মিনিটের পথ ধরে মাপবে। একই মিনিটে দুটোই ছুঁলে ক্ষতি ধরবে।
  - খরচ ০ · ১০ · ২০ bps।
  - 95% CI আর দিনে কয়টি Signal জানাবে।
- একই ডেটা:
  - Hold-out ২০২৫-০৬-০১ → ২০২৫-১১-৩০।
  - Development ২০২৫-১২-০১ → ২০২৬-১২-১৬।
  - মাসে মাসে Walk-forward।
- Hold-out-এ কোনো মান খুঁজে বসানো যাবে না।
- Baseline: Random, RSI 14 30/70, আর RSI ও FLOW-এর Setup একা।
- Level-এর প্রেক্ষাপট যোগ করলে কী হয় (বাড়তি মূল্য), তা দেখাবে।

**C. ঝুঁকি ও সততা**
- অনেক Level-এর ধরন আর অনেক Parameter একসাথে পরীক্ষা করলে কিছু ভাগ্যক্রমে ভালো দেখায় (Multiple Testing)।
  - পরিকল্পনা আগে লিখে রাখবে।
  - Hold-out-এ না মিললে কোনো ফল গ্রহণ করবে না।
- কোনো নিয়ম খরচ পার না করলে তা স্পষ্টভাবে বলবে। তখন Engine বর্ণনামূলক থাকবে: Level কোথায়, কতটা শক্ত, দাম কী করছে।
- Historical Result আর Live Performance আলাদা জিনিস। Unit Test পাস করলেই নির্ভরযোগ্যতা প্রমাণ হয় না।

---

## 22. Development Workflow ও Approval Gate

### PHASE 1: Project Inspection ও Design Research (কোনো Code Modification নয়)

প্রথমে বুঝবে:
1. Project Architecture, আর RSI ও FLOW কীভাবে যুক্ত হয়েছে।
2. `candleChart`: Scale, Range, CHoCH/BOS-এর লাইন ও লেখা, Collision-এর নিয়ম।
3. Data Flow ও প্রতিটি Timeframe-এর ইতিহাস।
4. Higher Timeframe Level-এর জন্য ডেটা যথেষ্ট কি না।
5. sig-based No-Redraw ও 500ms Refresh।
6. সব Aspect Ratio-তে PiP-এর মাপ, আর চার্টে কতটি Candle দেখা যায়।
7. Integration Risk।

তারপর **৩–৫টি পৃথক UI Mockup** তৈরি করবে, একটি লাইনের নিয়মের ভেতরে।
- Mockup বানানোর Script বা ছবি Repository-র বাইরে (Scratch Folder-এ) থাকবে। কোনো commit নয়।
- আসল Resolution-এ বানাবে: 16:9 আর অন্তত একটি লম্বা Aspect।
- Existing সব অংশ আসল `drawPip` দিয়ে আঁকবে, বা আসল Screenshot থেকে।
- প্রতিটি Mockup-এ কয়েকটি বাস্তব পরিস্থিতি দেখাবে:
  - Level চার্টের ভেতরে।
  - Level চার্টের বাইরে।
  - `APPROACHING`।
  - `TESTING`।
  - `SWEPT`।
  - `BROKEN`।
  - `RETEST`।
  - কোনো Level নেই।
  - Range আর CHoCH/BOS লাইনের সাথে একসাথে।

**Mockup Comparison:** প্রতিটি Design-এর সুবিধা ও সীমাবদ্ধতা, এই মাপকাঠিতে:
- চার্ট কতটা পরিষ্কার।
- Label কতটা পড়া যায়।
- Level-এর তথ্য এক নজরে বোঝা যায় কি না।
- অন্য লাইনের সাথে Collision।
- Scale ও Candle-এর জায়গার ওপর প্রভাব।
- Canvas Feasibility।

**Professional Recommendation:** একটি সেরা Design ও Best Combination বেছে নেবে, কারণসহ।

**Phase 1-এ যে সিদ্ধান্ত ও সংঘাতগুলোর সমাধান প্রস্তাব করবে** (আমি Phase 2-এ সিদ্ধান্ত নেব):
1. "একটি লাইন" নীতির চূড়ান্ত ব্যাখ্যা, আর কিনারায় ছোট চিহ্নের মতো কোনো বিকল্প (Section 3)।
2. Level চার্টের দেখা পরিসরের বাইরে হলে কী হবে (Section 13)।
3. দামের Scale-এর নিয়ম: এখন আঁকা লাইনকে Scale ধরে, তাই নতুন লাইন Candle ছোট করতে পারে।
4. লাইন ও Label-এর রং, ধরন আর Collision-এর নিয়ম, বিদ্যমান রঙের অর্থ মেনে।
5. বাড়তি রিডিং লাগবে কি না (ফালির বাঁ দিক বা নতুন লাইন), নাকি সব Label-এই।
6. Higher Timeframe ডেটা: বিদ্যমান ~১০ দিনে কী পাওয়া যায়, আর নতুন REST Request লাগলে তার প্রস্তাব (Section 20)।
7. Correlated উৎস (একই দাম একাধিক নামে): Confluence কীভাবে গুনবে।
8. লাইন যেন বারবার না লাফায় (Hysteresis)।
9. Zone-ভিত্তিক ধারণা (Order Block, FVG, Value Area) একটি দামে নামানোর নিয়ম।
10. Range Engine-এর লাইনের সাথে মিল বা অমিল: একই দামে দুটি লাইন হলে কী হবে।
11. RSI ও FLOW-এর অবস্থা পড়বে কি না (Section 15)।
12. Spot-only ডেটা আর Liquidity অনুমানের সীমাবদ্ধতা কীভাবে জানাবে।
13. Label-এর নাম ও সংক্ষেপ, বিদ্যমান নামের সাথে সংঘাত এড়িয়ে।

### PHASE 2: Design Review ও User Approval

সব Mockup আমাকে দেবে। আমি:
- পছন্দের Design বেছে নেব।
- পরিবর্তন চাইতে পারব।
- একাধিক Mockup মিশিয়ে নতুন Design ঠিক করতে পারব।
- Final Layout অনুমোদন করব।

আমার স্পষ্ট অনুমোদন ছাড়া পরের Phase শুরু হবে না। নীরবতা, সাধারণ সম্মতি বা আলোচনাকে Approval ধরা যাবে না।

### PHASE 3: Implementation Authorization

Design Approval-এর পরও Implementation শুরুর আগে আলাদা করে অনুমতি নেবে। শুধু অনুমোদিত Design ও Scope অনুযায়ী কাজ করবে। নতুন Scope, Dependency, File বা Network Request লাগলে আগে অনুমতি চাইবে।

### PHASE 4: Implementation

অনুমোদনের পর:
1. Level Candidate, Cluster ও Strength যোগ করবে।
2. Liquidity, Sweep ও Breakout-এর নিয়ম যোগ করবে।
3. Level-এর অবস্থা ও জীবনচক্র যোগ করবে।
4. Selection ও Hysteresis যোগ করবে।
5. চার্টে একটি লাইন ও Label আঁকবে, অনুমোদিত নকশায়।
6. sig-based No-Redraw সংরক্ষণ করবে।
7. README-তে প্রজেক্টের রীতিতে বাংলায় নতুন অংশ লিখবে: কোন Level, কীভাবে, শক্তি, অবস্থা, Label-এর সংক্ষেপ, পরীক্ষার ফল, আর কী আঁকা হয় না।

প্রকৃত Data Structure অনুযায়ী Implementation মানিয়ে নিতে পারবে, কিন্তু অনুমোদিত Requirement বদলাতে পারবে না।

### PHASE 5: Testing ও Validation

Test লিখবে প্রজেক্টের রীতিতে (`node --test`, `tests/` ফোল্ডারে)।

**A. Level Tests**
- প্রতিটি Candidate-এর ধরন সঠিক দামে তৈরি হয়।
- Cluster ও Merge।
- Strength।
- M15 থেকে বানানো Higher Timeframe Candle Official-এর সাথে হুবহু মেলে।
- Session ও Day-এর সীমা, DST সহ।
- Insufficient ও Invalid Data।

**B. Liquidity ও State Tests**
- EQH/EQL।
- Untapped ও Swept।
- Sweep & Reclaim বনাম Breakout।
- Retest ও Flip।
- Developing ও Confirmed।
- Invalidation ও Expiry।
- Repaint নেই।

**C. Selection Tests**
- সঠিক Level বাছাই।
- Hysteresis: একই Candle-এ বারবার বদল নেই।
- Level না থাকলে লাইন নেই।
- Level চার্টের বাইরে থাকলে অনুমোদিত আচরণ।

**D. Rendering Tests**
- চার্টে ঠিক একটি লাইন।
- Label-এর Collision নেই।
- সব Aspect Ratio।
- Engine-এর ডেটা না থাকলে চার্ট হুবহু আগের মতো।

**E. Regression Tests**
- পুরো Existing Test Suite (`npm test`, এখন ২৩২টি) পাস করবে।
- চারটি Engine আর চার্টের সব বিদ্যমান অংশ অপরিবর্তিত।
- অনুমোদন ছাড়া কোনো নতুন Network Request নেই।
- 500ms Refresh, sig, Canvas-PiP ও Desktop PiP অক্ষত।
- LICENSE অক্ষত।
- কোনো Existing Test মুছে, skip করে বা দুর্বল করে পাস করানো যাবে না।

**F. Performance Tests:** CPU, Memory, Calculation ও Rendering Cost, No-Redraw, Long-Running Stability।

**G. Validation:** Section 21 অনুযায়ী।

### PHASE 6: Final Review ও Pull Request

সব Test সফল হলে:
- Final Code Review করবে।
- Scope যাচাই করবে।
- কোনো Regression হয়নি, নিশ্চিত করবে।
- Final PR তৈরি করবে।

PR-এ লিখবে:
1. নতুন Feature।
2. চার্টে কী আঁকা হয়, Pixel মাপসহ।
3. Level-এর ধরন ও তাদের গঠন।
4. Strength ও Liquidity-র নিয়ম।
5. Selection ও Hysteresis।
6. অবস্থা ও জীবনচক্র।
7. Test-এর ফল।
8. Placebo-র সাথে তুলনা ও Backtest-এর ফল, RSI ও FLOW-এর সাথে তুলনা।
9. Performance Impact।
10. Network-এ কোনো পরিবর্তন (থাকলে)।
11. Known Limitations।

বাস্তবে PR তৈরি করা সম্ভব না হলে PR তৈরি হয়েছে বলে দাবি করবে না।

---

## 23. License, Copyright ও Ownership

- LICENSE ফাইল অপরিবর্তিত থাকবে।
- সব Copyright ও Ownership Notice অক্ষত থাকবে, README-র শুরুর Notice আর `package.json`-এর author সহ।
- কোনো Ownership তথ্য পরিবর্তন, অপসারণ, স্থানান্তর বা পুনর্লিখন করা যাবে না।

---

## 24. Failure Handling ও Completion Criteria

কাজ সম্পূর্ণ ঘোষণা করা যাবে না, যদি:
- চার্টে একের বেশি লাইন, বা কোনো Box বা Zone আঁকা হয়।
- কোনো Existing Engine বা চার্টের বিদ্যমান অংশ বদলে যায়।
- Engine-এর ডেটা ছাড়া চার্টের আঁকা আগের মতো না থাকে।
- Label কোনো কিছুর ওপর পড়ে, বা পড়া না যায়।
- লাইন বারবার লাফায়।
- Repaint হয়।
- অনুমোদন ছাড়া নতুন Network Request ঢোকে।
- 500ms Refresh বা sig-based No-Redraw নষ্ট হয়।
- Performance উল্লেখযোগ্যভাবে খারাপ হয়।
- কোনো Regression Test ব্যর্থ হয়।

এমন হলে Root Cause বিশ্লেষণ করবে, আর যা পূরণ হয়নি তা স্পষ্টভাবে জানাবে। কোনো Test চালানো না গেলে তাকে Passed দেখাবে না। অসম্পূর্ণ কাজকে Complete বা Production-Ready বলবে না।

---

## 25. Final Success Definition

Project সফল হবে তখনই, যখন:
1. Key Level & Liquidity Engine সফলভাবে যোগ হয়েছে।
2. চার্টে ঠিক একটি Horizontal Line, স্পষ্ট Label সহ। চার্ট পরিষ্কার।
3. Level-গুলো Multi-Timeframe উৎস থেকে নির্ভুলভাবে তৈরি হয়, আর Confluence সঠিকভাবে গোনা হয়।
4. Strength বাস্তব প্রতিক্রিয়ার হারের সাথে মেলে (Calibrated)।
5. Liquidity, Sweep & Reclaim আর Breakout স্পষ্টভাবে আলাদা।
6. Level-এর অবস্থা ও জীবনচক্র কাজ করে, Developing আর Confirmed আলাদা।
7. লাইন স্থির থাকে, বারবার লাফায় না।
8. Placebo-র সাথে তুলনাসহ Level-এর মান সৎভাবে রিপোর্ট করা।
9. Backtest-এর ফল RSI ও FLOW-এর সাথে তুলনাসহ রিপোর্ট করা।
10. চারটি Existing Engine ও চার্টের সব বিদ্যমান অংশ অপরিবর্তিত।
11. Network-এর নিয়ম মানা হয়েছে।
12. 500ms Refresh ও sig-based No-Redraw অক্ষত।
13. Performance নিয়ন্ত্রিত।
14. সব Regression ও Validation Test সফল।
15. README-তে বাংলায় নতুন অংশ আছে।
16. অনুমোদিত Scope-এর বাইরে কোনো পরিবর্তন নেই।
17. যথাযথ PR তৈরি হয়েছে।

---

## 26. এখনই যা করবে (Immediate Execution Instruction)

এই Master Instruction পাওয়ার পর সরাসরি Code Modification শুরু করবে না। প্রথমে Phase 1 সম্পন্ন করবে:
1. Repository পর্যালোচনা করবে, বিশেষ করে `candleChart`, RSI ও FLOW কীভাবে যুক্ত হয়েছে।
2. Section 6-এর তথ্য যাচাই করবে।
3. প্রতিটি Level-এর ধরনের জন্য ডেটা আছে কি না যাচাই করবে।
4. ৩–৫টি পৃথক UI Mockup তৈরি করবে।
5. প্রতিটির Technical ও UI/UX Analysis দেবে।
6. একটি Professional Recommendation ও Best Combination প্রস্তাব করবে।
7. Technical Architecture Proposal দেবে: Level-এর ধরন, Cluster, Strength, Liquidity, State, Selection ও ন্যূনতম File তালিকা।
8. Risk, Constraint আর Section 22-এর সিদ্ধান্তগুলোর সমাধান-প্রস্তাব দেবে।
9. Validation-এর পরিকল্পনা দেবে, Placebo-র নকশাসহ (Section 21)।

**Phase 1-এর Deliverable শুধু:**
- Existing System Analysis
- ৩–৫টি UI Mockup
- Mockup Comparison
- Best Design Recommendation
- Technical Architecture Proposal
- Data ও Network Feasibility
- Risk Analysis
- Validation Plan

তারপর আমার Design Approval-এর জন্য অপেক্ষা করবে।

**আমার স্পষ্ট Design Approval এবং Implementation Authorization পাওয়ার আগে কোনো Source Code পরিবর্তন, File Modification, Refactoring, Implementation, commit বা Pull Request করবে না।**

Repository বা Source Code Access না থাকলে তা স্পষ্টভাবে জানাবে এবং প্রয়োজনীয় File বা Screenshot চাইবে। বিদ্যমান Implementation না দেখে কোনো কাল্পনিক দাবি করবে না।

**সর্বোচ্চ অগ্রাধিকার:** Existing BTC Candle Intelligence System-এর সম্পূর্ণ Integrity রক্ষা করে একটি নির্ভরযোগ্য, সৎভাবে যাচাই করা Key Level & Liquidity Intelligence Engine তৈরি করা। Engine-টি চার্টে একটি মাত্র লাইনে দেখাবে, এখন কোন দামটি সবচেয়ে গুরুত্বপূর্ণ আর সেখানে কী ঘটছে, আর চার্টকে পরিষ্কার রাখবে। প্রতিটি সিদ্ধান্তে সেরা সমাধান বেছে নেবে, কিন্তু User Approval ও Project Constraints কখনো অতিক্রম করবে না।
