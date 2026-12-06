# BTC Candle Intelligence: H8 · H4 · H1 · M15

চলমান BTC/USDT ক্যান্ডেলের ওপেন থেকে ক্লোজ পর্যন্ত আচরণ বিশ্লেষণের ড্যাশবোর্ড, চারটি টাইমফ্রেমে: **H8, H4, H1 ও M15**। প্রতিটির আলাদা ড্যাশবোর্ড, একই কোড (টাইমফ্রেম একটি প্যারামিটার), একটিই WebSocket সংযোগ। কোনো build step, external library বা API key লাগে না।

## চালানো
ES module ব্যবহার করা হয়েছে, তাই ফাইল ডাবল-ক্লিক করে খুললে চলবে না। HTTP সার্ভার লাগবে:

    npm start        # http://localhost:8080
    npm test         # Node 20+

GitHub Pages-এ রিপোজিটরির রুটে ফাইলগুলো দিলেই চলবে।

## পুরোনো রিপোজিটরি থেকে মুছতে হবে
`app.js`, `indicators.js`, `signalEngine.js`, `style.css` (পুরোনো `index.html` প্রতিস্থাপিত হবে)।

## ড্যাশবোর্ডে যা দেখা যায়
উপরে চারটি tab: **H8 · H4 · H1 · M15**। প্রতিটি tab-এ নিজের ক্যান্ডেলের পুরো ড্যাশবোর্ড:

1. **Market Master Meter** (সবার উপরে): পুরো ড্যাশবোর্ডের এক নজরের সারসংক্ষেপ।
2. **Overview**: Current vs Open, Open/High/Low, ক্যান্ডেলের সময় ও progress।
3. **দশটি সেকশন, মোট ১৭১টি কার্ড**, Master Meter-এ ওজনের ক্রমে (বেশি ওজন উপরে): VWAP & Value Area (24), Order Flow & Absorption (20), Market Structure (22), Volume (14), Price Behavior (17), High & Low (10), Wick (16), Market Pressure (12), Momentum & Volatility (16), Order Book Liquidity (20)। প্রতিটির হেডারে Bull/Bear মোট, পাশে সংক্ষিপ্ত brief, আর শিরোনামে ক্লিক করলে সেকশন ভাঁজ হয়।
4. **Event Timeline** ও **Candle History** (Export JSON / Clear)।

Window: টানা, resize, Minimize, Maximize এবং **Pop out** (ডেস্কটপে Document Picture-in-Picture; মোবাইলে অন্য অ্যাপের ওপরে ভাসমান window, নিচে দেখুন) সমর্থিত। Minimize করলে চারটি কার্ড থাকে, উপর থেকে নিচে **H8, H4, H1, M15**: প্রতিটিতে লাইভ প্রাইস, নিজের Open থেকে পরিবর্তন, নিজের চলমান ক্যান্ডেলের টাইমার আর compact Master Meter।

## টাইমফ্রেম: H8, H4, H1, M15
একই কোড চারটি টাইমফ্রেমে চলে; টাইমফ্রেম একটি প্যারামিটার। ক্যান্ডেলের দৈর্ঘ্যের ওপর নির্ভর করে এমন প্রতিটি সংখ্যা `src/config.js`-এর `TIMEFRAMES[id]`-এ আছে (কোডের ভেতরে ছড়ানো নয়): kline interval, ক্যান্ডেলের ms, rolling window, checkpoint, Close Estimate-এর calibration, context, history key ও সীমা, backfill, আর Master Meter-এর ওজন ও সীমা। `CandleSession`, `buildContext`, `probability`, `consensus`, `masterBias`, `HistoryStore`, `backfillHours`, `MasterMeter`, `Dashboard` ও `tools/measure-sections.mjs` সবাই `tf` নেয়; না দিলে H1।

**H1 বদলায়নি।** H1-এর সব সংখ্যা ও key আগের মতোই, আর পুরোনো কোড (git `HEAD`) ও নতুন কোড একই ইনপুটে চালিয়ে মেলানো হয়েছে: context, ক্যালিব্রেশনের নমুনা, backtest, প্রতিটি snapshot, মিটারের মডেল, চূড়ান্ত রেকর্ড, stats ও storage key হুবহু এক।

### ডেটা কীভাবে ভাগ হয়
| কী | চারটি টাইমফ্রেমে |
|---|---|
| WebSocket | **একটিই সংযোগ**: `aggTrade` + `kline_8h` + `kline_4h` + `kline_1h` + `kline_15m` + `depth20@1000ms` (`src/data/socket.js`)। ট্রেড ও বুক একবার আসে, প্রতিটি টাইমফ্রেমের engine-এ যায়; kline শুধু নিজের টাইমফ্রেমে। |
| Feed ও engine | `MarketDataManager` (`src/data/marketData.js`) = শেয়ার করা অংশ: সংযোগ, ঘড়ি, ট্রেডের duplicate/gap, বুক cache, High/Low-ক্রমের cache, ভারী ডাউনলোডের সারি (একটির পর একটি)। প্রতিটি টাইমফ্রেমের জন্য একটি `TimeframeEngine` (`src/data/timeframeEngine.js`): session, sync, calibration, history, backfill। |
| History | আলাদা localStorage key: `btc-h8-history-v1`, `btc-h4-history-v1`, `btc-h1-history-v1` (আগেরটাই, পুরোনো H1 history থেকে যায়), `btc-m15-history-v1`। প্রতিটি রেকর্ডে `timeframe` থাকে; অন্য টাইমফ্রেমের রেকর্ড পড়া হয় না। একটির Clear অন্যগুলো ছোঁয় না। |
| Calibration cache | IndexedDB-তে আলাদা key: `calibration-H8-30m`, `calibration-H4-15m`, `calibration-5m` (H1, আগেরটাই), `calibration-M15-1m`। |
| Order book cache | BTCUSDT-এর বুক একটাই stream, তাই এক সেকেন্ডের বুক চারটিতেই এক; একবার রাখা হয় (সময় অনুযায়ী) এবং সবাই পড়ে। IndexedDB-র নাম আগের (`btc-h1-cache`) রাখা হয়েছে যাতে পুরোনো cache না হারায়। |
| Window | একটি window, ভেতরে চারটি tab (H8 · H4 · H1 · M15), প্রতিটির আলাদা ড্যাশবোর্ড (Master Meter, Overview, দশটি সেকশন, Event Timeline, Candle History, Export/Clear)। শেষ বেছে নেওয়া tab মনে থাকে (`btc-candle-tab-v1`); window-এর অবস্থান/আকার `btc-candle-window-v2`। |
| Minimize | চারটি কার্ড উপর থেকে নিচে **H8, H4, H1, M15**: প্রতিটিতে লাইভ প্রাইস, নিজের Open থেকে পরিবর্তন, নিজের ক্যান্ডেলের টাইমার আর compact Master Meter। |
| Pop out | ডেস্কটপে Document PiP-এ পুরো window (tab সহ)। মোবাইলে একটি ভাসমান window-এ চারটি টাইমফ্রেম একসাথে, চারটি একই দিকে এলে একবার সাউন্ড: নিচের "মোবাইলের ভাসমান window" অংশ দেখুন। |

### প্রতিটি টাইমফ্রেমের সেটিং ও কারণ
| সেটিং | H8 | H4 | H1 | M15 | কেন |
|---|---|---|---|---|---|
| Rolling window short / mid / long | 2m / 5m / 30m | 1m / 3m / 15m | 30s / 1m / 5m | 15s / 30s / 3m | H1-এ long = ক্যান্ডেলের ১/১২। H4/H8-এ long = ১/১৬ এবং ঠিক তাদের calibration bar (15m/30m), তাই "long-window range বনাম গড়" একই দৈর্ঘ্যের bar-এর সাথে তুলনা হয়, আলাদা ডাউনলোড লাগে না। mid পুরো অনুপাতে বাড়ানো হয়নি (H8-এ ৮ মিনিট হতো): Momentum Shift, Wick growth-এর মতো ঘটনা মিনিটের মাপে ঘটে, তাই ৩–৫ মিনিট। M15-এ ১/১২ হলে 75s হতো, যেখানে 1s bar-এর noise বেশি; 3m (১/৫) Binance-এর একটি kline interval, তাই গড় range সরাসরি আনা যায়। |
| Checkpoint (মিনিট) | 120 / 240 / 360 | 60 / 120 / 180 | 15 / 30 / 45 | 4 / 8 / 11 | ক্যান্ডেলের প্রায় ২৫ / ৫০ / ৭৫%; M15-এ 1m calibration bar-এর সাথে মেলে এমন নিকটতম পূর্ণ মিনিট। |
| Close Estimate: bar × প্রতি ক্যান্ডেলে | 30m × 16 | 15m × 16 | 5m × 12 | 1m × 15 | সময়ের ধাপ যথেষ্ট সূক্ষ্ম (১২–১৬টি), আর bar ঠিক ক্যান্ডেলকে ভাগ করে। |
| Close Estimate: ইতিহাস | 730 দিন | 365 দিন | 120 দিন | 30 দিন | প্রায় ২২০০–২৯০০টি ক্যান্ডেল, যাতে kernel-এ কার্যকর নমুনা ≥ ৪০ থাকে আর backtest চলে (≥২০০ fit, ≥৫০ test)। প্রথম ডাউনলোড প্রতিটিতে ~৩৫–৪৪ request, পরে শুধু নতুন bar। |
| σ-এর lookback (bar) | 48 (২৪ ঘণ্টা) | 96 (২৪ ঘণ্টা) | 288 (২৪ ঘণ্টা) | 960 (১৬ ঘণ্টা) | H1-এর মতো ২৪ ঘণ্টা; M15-এ 1m bar-এ ২৪ ঘণ্টা = ১৪৪০, তাই এক request-এ (≤১০০০) আসে এমন ১৬ ঘণ্টা। |
| Context: ক্যান্ডেল / মিনিট | 48 / 480 | 48 / 240 | 48 / 60 | 100 / 60 | ATR(14) ও আগের High/Low নিজের ক্যান্ডেল থেকে। "স্বাভাবিক মিনিট" (median minute volume, σ1s) ক্যান্ডেলের মাপের সময় থেকে (সর্বোচ্চ ৮ ঘণ্টা); M15-এ ১৫ মিনিট খুব কম, তাই ৬০। M15-এ ১০০টি ক্যান্ডেল, যাতে UTC দিনের CVD-তে আজকের সব (≤৯৬) 15m ক্যান্ডেল থাকে। |
| স্কোর শুরু / "Early" পর্যন্ত | 8m / 80m | 4m / 40m | 1m / 10m | 30s / 2.5m | ক্যান্ডেলের অনুপাতে (H1: ১/৬০ ও ১/৬)। M15-এ ১/৬০ = 15s মাত্র একটি short window, তাই 30s। |
| Side: enter / exit | 15 / 10 | 15 / 10 | 15 / 10 | 18 / 10 | M15-এ দ্রুত সেকশনের ওজন বেশি, কাঁটা দ্রুত নড়ে; enter বাড়িয়ে hysteresis চওড়া করা হলো যাতে লেবেল কাঁপে না। H4/H8-এ জমা-হিসাবই প্রধান, স্কোর এমনিতে মসৃণ; H1-এর মাপ রাখলে চারটি মিটার তুলনীয় থাকে। |
| History সীমা | 45 (১৫ দিন) | 60 (১০ দিন) | 168 (৭ দিন) | 96 (১ দিন) | চারটি history একই localStorage (~৫ MB) ভাগ করে; ১২০টি event সহ একটি রেকর্ড ~১২ KB। মোট ≈ ৩.৯ MB। M15 রেকর্ডে ৬০টি event (১৫ মিনিটে এর বেশি কমই হয়)। |
| Backfill | 3 (২৪ ঘণ্টা) | 6 (২৪ ঘণ্টা) | 24 (২৪ ঘণ্টা) | 24 (৬ ঘণ্টা) | বুক cache ২৪ ঘণ্টার, তাই ২৪ ঘণ্টা। M15-এ ৯৬টি পুনর্গঠন + aggTrades যাচাই প্রতি visit-এ শত শত request হতো; ৬ ঘণ্টা history শুরু করতে যথেষ্ট। চারটির backfill একটির পর একটি চলে। |

যা বদলায় না (সব টাইমফ্রেমে এক): order book-এর 60s window (বুক প্রতি সেকেন্ডে আসে; depth change ও flow-vs-depth quoting আচরণ মাপে, ক্যান্ডেলের দৈর্ঘ্য নয়; টাইমফ্রেম অনুযায়ী তার **ওজন** বদলায়), Structure ও Order Flow-এর ১-মিনিট block (কার্ডের নাম "Rising/Green Minutes"; বেশি block হলে shrinkage নিজেই সামলায়), 10s shock, ৩× median minute volume spike, event cooldown (৩০s/২০s), `EVENT_PRIOR`, `LEAN_BAND`, বুকের ৫০% coverage gate, Neutral band (0.15 × নিজের ক্যান্ডেলের প্রত্যাশিত σ), সেকশনের ক্রম (সব ড্যাশবোর্ডে একই বিন্যাস; কার্ডের লেখায় শুধু window-এর নাম বদলায়, যেমন M15-এ "15s / 30s / 3m Momentum")।

### Master Meter-এর ওজন, প্রতিটি টাইমফ্রেমে (`TIMEFRAMES[id].meter.weights`)
| সেকশন | H8 | H4 | H1 | M15 | কেন এভাবে |
|---|---|---|---|---|---|
| VWAP & Value Area | 17 | 16 | 15 | 12 | জমা-হিসাব: দীর্ঘ ক্যান্ডেলে দাম কোথায় "গৃহীত" হলো তার সবচেয়ে ভালো বর্ণনা। M15-এ value area পাতলা (অল্প price level), তাই কম। |
| Order Flow & Absorption | 15 | 14 | 14 | 15 | প্রতি সেকেন্ড পুরো ক্যান্ডেল জুড়ে গোনে; সব দৈর্ঘ্যে সমান তথ্যবহুল। H4/H1-এ ১ কমিয়ে Volume ও Momentum-কে দেওয়া। |
| Market Structure | 15 | 15 | 14 | 10 | ১-মিনিট block-এর ওপর: H8-এ ৪৮০টি (সমৃদ্ধ swing গঠন), M15-এ মাত্র ১৫টি (অল্প ঘটনা, shrinkage-এ ৫০%-এর কাছে থাকে)। |
| Volume Intelligence | 15 | 15 | 14 | 13 | পুরো ক্যান্ডেলের taker buy %, খুব ধীর; M15-এ একটি ঝটকা পুরোটা ঠিক করে দেয়। মিটারের নিচের Volume লাইন সরানোর সময় প্রতিটি টাইমফ্রেমে +২। |
| Price Behavior | 12 | 11 | 11 | 10 | বেশিরভাগ জমা-হিসাব; দীর্ঘ ক্যান্ডেলে সামান্য বেশি। |
| High & Low | 8 | 8 | 7 | 6 | নতুন high/low-এর episode দীর্ঘ ক্যান্ডেলে বেশি, M15-এ কম। |
| Wick | 7 | 7 | 7 | 7 | ক্যান্ডেলের নিজস্ব গঠন, সব দৈর্ঘ্যে একই অর্থ। |
| Market Pressure | 5 | 6 | 7 | 10 | mid/long rolling window H8-এর ১/১৬ কিন্তু M15-এর ১/৫: ছোট ক্যান্ডেলে "সাম্প্রতিক চাপ" ক্যান্ডেলের বড় অংশ। |
| Momentum & Volatility | 5 | 6 | 7 | 11 | short-window σ-move H8-এর তুলনায় noise; M15-এ শেষ ৩ মিনিট ক্যান্ডেলের এক-পঞ্চমাংশ। মিটারের নিচের Momentum লাইন সরানোর সময় প্রতিটি টাইমফ্রেমে +২। |
| Order Book Liquidity | 1 | 2 | 4 | 6 | তাৎক্ষণিক বুক; ক্যান্ডেলের ≥৫০% সময় পেজ খোলা না থাকলে গোনা হয় না, যা ৮ ঘণ্টায় প্রায় হয় না; M15-এ সহজে হয়, আর ছোট দিগন্তে বুকের প্রাসঙ্গিকতা বেশি। |
| **দ্রুত সেকশন মোট** (Pressure + Momentum + Liquidity) | **11** | **14** | **18** | **27** | টেস্ট নিশ্চিত করে: H8 < H4 < H1 < M15। |

প্রতিটি কলামের মোট ১০০ (টেস্টে যাচাই)। H1-এর মতোই এগুলো **প্রাথমিক**, কোডের গঠন ও ক্যান্ডেলের দৈর্ঘ্য থেকে যুক্তি দিয়ে বসানো, মাপা নয়। প্রতিটি টাইমফ্রেমের জন্য `tools/measure-sections.mjs --tf <id>` চালিয়ে প্রস্তাবিত ওজন দেখে `src/config.js`-এ বসান।

## Market Master Meter
একটি অর্ধবৃত্তাকার গেজ (−100 … +100): বামে লাল (Bearish), মাঝে হলুদ (Balanced), ডানে সবুজ (Bullish)।
**কাঁটা = দশটি সেকশনের ওজনযুক্ত সারাংশ (Consensus Score)** (`src/engine/consensus.js`)। পুরোনো `candleStrength()` আর কাঁটা চালায় না।

### স্কোর কীভাবে তৈরি হয়
1. প্রতিটি factor আগে 0–1 Bull শেয়ারে রূপান্তরিত হয়, তাই $, %, σ ও সংখ্যা কখনো যোগ বা গড় হয় না।
2. সেকশনের শেয়ার = তার factor-গুলোর সমান-ওজন গড় (`sectionBias(id, s, { meter: true })`)।
3. **Score = Σ w × c × (2 × শেয়ার − 1) × 100 ÷ Σ w**, যেখানে Σ w = **দশটি সেকশনেরই** মোট ওজন। প্রতিটি সেকশনের "points" যোগ করলে ঠিক Score হয়।
   - ডেটা না থাকা সেকশন সমান (Even) ধরা হয়: তার ওজন অন্যদের মধ্যে ভাগ হয় না, তাই কোনো সেকশন চালু/বন্ধ হলে কাঁটা লাফ দেয় না।
   - c = সেকশনের ভরসা (`sectionConfidence`)। Liquidity ছাড়া সবার ১; Liquidity-র c = বুক coverage ÷ ৫০% (সর্বোচ্চ ১), অর্থাৎ ৫০%-এ এক লাফে চালু না হয়ে ধীরে ধীরে পুরো ওজন পায়। সেকশনের হেডার আগের মতো ৫০% gate মানে।

### স্থিরতা, দেরি ছাড়া (`src/engine/sectionBias.js`)
কাঁটায় কোনো EMA বা সময়ভিত্তিক smoothing নেই; শুধু যে নড়াচড়া বাজার থেকে আসে না তা কমানো হয়েছে:
- **ছোট নমুনার prior (`AMOUNT_PRIOR`, `RATE_PRIOR`):** `versus()`-এর প্রতিটি দিকে একটি ছোট কাল্পনিক পরিমাণ যোগ হয়, এক short window (H1-এ ৩০s, M15-এ ১৫s) সমান প্রমাণ (`s.scales`, `amountScales()`): সেকেন্ড, $ (open × sigma1s × √short), ₿ (median minute volume)। ফলে ৩ সেকেন্ড বা কয়েক ডলারের প্রমাণে শেয়ার ১০০/০ হয় না; প্রমাণ জমলে prior নিজেই মিলিয়ে যায় (`EVENT_PRIOR`-এর একই ধারণা)। হার ও গড় ($/min, $/₿, Avg Swing) আগে ঘোরে এবং তাদের prior মিলায় না, তাই তাদের prior ছোট (`RATE_PRIOR` = 0.25)। Near Depth আর Buying vs Ask-এ prior নেই।
- **নরম dead-zone (`softShare`, `SOFT_ZONE`):** Momentum, Top-of-Book Lean আর VWAP Distance প্রতি সেকেন্ডে বদলায়; শূন্যের কাছে (পূর্ণ মানের ১০%) তাদের ঝিকিমিকি শেয়ার প্রায় নড়ায় না, আর ±পূর্ণ মান আগের মতোই পুরো এক দিক।
- **গতির তীর:** গোলের সংখ্যার পাশে (আর compact মিটারে) Score-এর গত short window-এর পরিবর্তন, যেমন `▼-20`। কাঁটা এখনো এক দিকে থাকলেও তীর আগে মোড় দেখায় (`scoreVelocity`, `CandleSession.netTrail`, প্রতি সেকেন্ডে একটি বিন্দু)।

একটি synthetic H1 ক্যান্ডেলে (৬টি ভিন্ন seed) ৩ পয়েন্টের বেশি এক-সেকেন্ডের লাফ ৬৯–৭৭% কমেছে; মোড়ের পর শূন্য পার হওয়া আগের সমান বা আগে (সর্বোচ্চ +৩s), −15 পর্যন্ত পৌঁছাতে ০–৪০s বেশি। বাস্তব ক্যান্ডেলে মাপতে `tools/measure-sections.mjs` চালান।

### H1-এর শুরুর ওজন (`TIMEFRAMES.H1.meter.weights` = `CONFIG.meter.weights`)
নিচের টেবিল শুরুর আন্দাজি ওজন; এখন এগুলো প্রতি সপ্তাহে মেপে পুল রিকুয়েস্টে আসে ("ওজন স্বয়ংক্রিয়ভাবে" দেখুন), তাই চলতি মান `src/config.js`-এ।
অন্য তিনটি টাইমফ্রেমের ওজন ও কারণ উপরের "টাইমফ্রেম" অংশে।

| ক্রম | সেকশন | ওজন | গতি (কোড থেকে) | কেন |
|---|---|---|---|---|
| 1 | VWAP & Value Area | 15 | ধীর | ৭টি factor, বেশিরভাগ জমা-হিসাব; দামের "গ্রহণযোগ্যতা", অন্য সেকশনে নেই |
| 2 | Order Flow & Absorption | 14 | ধীর | প্রতি সেকেন্ডের আক্রমণ ও absorption, স্বতন্ত্র তথ্য |
| 3 | Market Structure | 14 | ধীর-মাঝারি | swing গঠন; অল্প ঘটনায় shrinkage |
| 4 | Volume Intelligence | 14 | খুব ধীর | পুরো ক্যান্ডেলের taker buy % |
| 5 | Price Behavior | 11 | মাঝারি | From Low/High তাৎক্ষণিক, বাকিগুলো জমা-হিসাব |
| 6 | High & Low | 7 | মাঝারি, লাফায় | অল্প গণনা, Structure-এর সাথে আংশিক মিল |
| 7 | Wick | 7 | মাঝারি-দ্রুত | প্রতিটি নতুন high/low-এ বদলায় |
| 8 | Market Pressure | 7 | দ্রুত | ৫ মিনিটের rolling হিসাব |
| 9 | Momentum & Volatility | 7 | দ্রুত | ৩০s / ১m / ৫m blend |
| 10 | Order Book Liquidity | 4 | সবচেয়ে দ্রুত | তাৎক্ষণিক বুক; ওজন coverage-এর সাথে বাড়ে (৫০%-এ পুরো) |

**এই সংখ্যাগুলো পরিমাপ নয়, কোডের গঠন দেখে দেওয়া।** "ধীর = বেশি ওজন" একা যথেষ্ট নয়: ধীর সেকশন reversal-এ দেরিতে বদলায়, আর স্থির হলেই তথ্যবহুল হয় না। তাই চূড়ান্ত ওজন = **Skill × Persistence × Uniqueness**, যা `tools/measure-sections.mjs` মাপে (নিচে দেখুন)। ড্যাশবোর্ডে সেকশনের ক্রম H1-এর ওজনের ক্রম (`SECTION_ORDER`), তাই H1-এর ওজন বদলালে ক্রমও বদলায়; চারটি ড্যাশবোর্ডের বিন্যাস একই থাকে।

### একই তথ্য একবার
| Factor | মিটারে কোথায় | মিটার থেকে বাদ (হেডারে থাকে) | কারণ |
|---|---|---|---|
| Body (with direction) | — | Wick | দাম বনাম Open; Close Estimate-এর `z` এটাই মাপে |
| Book Imbalance | Order Book Liquidity | Market Pressure | একই top-20 বুক |

প্রতিটি factor-এর নিজস্ব `id` আছে; `meter: false` চিহ্নিত factor শুধু মিটার থেকে বাদ যায়। Test নিশ্চিত করে যে কোনো id দুইবার নেই। `candleStrength()` আর Close Estimate কাঁটায় মেশে না, কারণ তাদের তথ্য সেকশনগুলোর ভেতরে আগেই আছে।

**অল্প ঘটনায় shrinkage:** BOS, CHoCH, New High, Rejection, Stacks/Pulls, Divergence, Holds ইত্যাদি গণনায় দুই পাশে ২টি করে কাল্পনিক ঘটনা যোগ হয় (`EVENT_PRIOR`)। ১টি ঘটনা = ৬০%, ৫ বনাম ০ = ৭৯%, ২০ বনাম ০ = ৯২%। সময় ও $ পরিমাণে এটা প্রযোজ্য নয়।

### বড় মিটারে যা দেখায়
| অংশ | কী দেখায় |
|---|---|
| কাঁটা, Score (হাবে), Bias | Consensus Score; গেজের কোথাও glow, blur বা ঝাপসা ভাব নেই, সব দাগ সবসময় স্পষ্ট |
| গেজের ওপর ছোট ত্রিভুজ ("ghost") | শুধু দ্রুত সেকশনের (Pressure, Momentum, Liquidity) স্কোর। কাঁটা এক দিকে আর ত্রিভুজ উল্টো দিকে থাকলে দিক বদল শুরু হতে পারে |
| দুই প্রান্তের ঠিক নিচে Bear % / Bull %, তার নিচে ছোট করে W % | বড় সংখ্যা: স্কোরের দিকনির্দেশক points-এর ভাগ (দুটো মিলে ১০০)। W: ওই দিকে ঝোঁকা সেকশনগুলোর মোট ওজন (মাঝামাঝি সেকশন বাদ, তাই দুটো মিলে ১০০ না-ও হতে পারে) |
| Bias-এর নিচে | "7/10 · 72% agree" (কয়টি সেকশন ও কত ওজন একমত); Balanced হলে "Bull 40% · Bear 35%" (লড়াই, নাকি শান্ত বাজার) |
| দুই পাশের Sections ও Close Estimate কার্ড | ওই দিকে ঝোঁকা সেকশনের সংখ্যা, অতীতের close-এর হার |
| হলুদের ওপর কালো % | Neutral close-এর ঐতিহাসিক হার |
| Sections (ভাঁজ করা তালিকা) | ১০টি রঙিন ঘর ও প্রতিটি সেকশনের ওজন, Bull %, points; নাম ক্লিক করলে সেকশনে যায়; Coverage % |
| সতর্কতা লাইন | Waiting / "Only x% of the meter weight has data" / দ্রুত সেকশন উল্টো দিকে / Volatility expanding / Early in the candle |

### ছোট মিটারে যা দেখায় (Minimize করলে)
ছোট গেজ (কাঁটা ও ghost ত্রিভুজ), BIAS ও ⚠ (সতর্কতা থাকলে, hover করলে লেখা), Score, agreement, **১০টি ঘর** (ড্যাশবোর্ডের ক্রমে, বামে ভারী/ধীর, ডানে হালকা/দ্রুত), আর "Close est." লাল-হলুদ-সবুজ বার। বারটি আলাদা প্রশ্নের উত্তর দেয় (অতীতের অনুরূপ ক্যান্ডেল কীভাবে বন্ধ হয়েছিল) এবং স্কোরে মেশে না।

### ডেটা না থাকলে
| অবস্থা | আচরণ |
|---|---|
| প্রথম ৬০ সেকেন্ড | N/A, কাঁটা লুকানো |
| ১–১০ মিনিট | "Early in the candle" সতর্কতা (কাঁটা স্পষ্টই থাকে) |
| কোনো সেকশন N/A | তার ওজন বাকিদের মধ্যে আনুপাতিক হারে ভাগ হয়; ঘর ধূসর |
| ওজনের ৬০%-এর কম ডেটা পেয়েছে | কাঁটা লুকানো, "Only x% of the meter weight has data" |
| বুক coverage < ৫০% | Liquidity-র ওজন ০ (`MIN_BOOK_COVERAGE`); ghost চলে Pressure ও Momentum দিয়ে |
| ±15-এর কাছে | Hysteresis: Bullish/Bearish হয় \|score\| ≥ 15 হলে, থাকে \|score\| < 10 না হওয়া পর্যন্ত |

নিয়ম:
- **এটি সম্ভাবনা নয়, বর্তমান অবস্থার বর্ণনা।**
- সেকশন তখনই একদিকে ঝোঁকে যখন তার Bull শেয়ার ৫৫% বা বেশি (Bull), ৪৫% বা কম (Bear) (`LEAN_BAND`)। এটা প্রদর্শনের পছন্দ, পরিসংখ্যানের ফল নয়।
- ডেটা না থাকলে `N/A`। ভুয়া 50/50 বা `undefined / NaN / null / Infinity` দেখানো হয় না।
- History-তে প্রতিটি checkpoint (H1-এ 15/30/45m; অন্যগুলোর উপরের টেবিলে) ও চূড়ান্ত রেকর্ডে `consensus` (নতুন মিটার) আর `strength` (পুরোনো স্কোর) দুটোই থাকে। Candle History-তে দুটোর hit-rate পাশাপাশি দেখায় ("meter 5/8, strength 4/8 right")। কয়েক সপ্তাহের তুলনায় নতুনটি খারাপ না হলে পুরোনোটা মুছে ফেলা যাবে।

### ওজন মাপা: `tools/measure-sections.mjs`
প্রতিটি টাইমফ্রেমের জন্য আলাদাভাবে (`--tf`, না দিলে H1), নিজের কম্পিউটারে, Binance-এ পৌঁছানো যায় এমন নেটওয়ার্কে:

    node tools/measure-sections.mjs --tf H8 --days 60 --step 60     # → tools/measure-report-h8.json
    node tools/measure-sections.mjs --tf H4 --days 45 --step 30     # → tools/measure-report-h4.json
    node tools/measure-sections.mjs --tf H1 --days 30               # → tools/measure-report.json (আগের মতো)
    node tools/measure-sections.mjs --tf M15 --days 10 --step 5     # → tools/measure-report-m15.json

গত N দিনের প্রতিটি ক্যান্ডেল 1s kline থেকে একই `CandleSession` (সেই টাইমফ্রেমের) দিয়ে replay হয় (backfill-এর মতো), প্রতি `--step` সেকেন্ডে নমুনা নেওয়া হয়। H1-এ ঘণ্টায় ৪টি request (H8-এ ক্যান্ডেলে ~২৯টি); ডাউনলোড `.measure-cache/`-এ রাখা হয় (H1 আগের নামে, অন্যগুলো `<tf>-` prefix দিয়ে), তাই দ্বিতীয়বার চালালে আর ডাউনলোড লাগে না। সব সময়-মাপ ক্যান্ডেলের অনুপাতে বাড়ে-কমে (H1-এর মান দেখানো): bucket ১–১০ / ১০–২০ / ২০–৪০ / ৪০–৬০ মিনিট = ক্যান্ডেলের শুরু (স্কোর শুরুর সময়) থেকে ১/৬, ১/৬–১/৩, ১/৩–২/৩, ২/৩–শেষ; persistence-এর ব্যবধান ১/৬ (১০ মিনিট); noise-এর ব্যবধান ১/৬০ (১ মিনিট); skill টাইমফ্রেমের checkpoint-এ। প্রতিটি সেকশনের জন্য মাপা হয়:

| মাপ | সংজ্ঞা |
|---|---|
| Flip rate | প্রতি ১০ মিনিটে Bull থেকে Bear বা উল্টো (১–১০, ১০–২০, ২০–৪০, ৪০–৬০ মিনিট আলাদা) |
| Persistence | এখন যেদিকে, ১০ মিনিট পরেও সেদিকে থাকার সম্ভাবনা |
| Noise | Var(১ মিনিটের পরিবর্তন) ÷ (2 × Var); ০ = স্থির, ≈১ = শুধু noise |
| Skill | ১৫/৩০/৪৫ মিনিটে walk-forward log-loss লাভ, শুধু `z`-এর তুলনায় (৭০% fit, ৩০% অদেখা) |
| Correlation | প্রতিটি সেকশন বনাম অন্যগুলো, আর বনাম `z` (Spearman) |

ফলাফল: টেবিল আর রিপোর্ট ফাইল, যাতে প্রস্তাবিত ওজন থাকে (কোনো সেকশন ২৫%-এর বেশি নয়, skill ≤ ০ হলে ০)। নতুন মিটার ও পুরোনো Strength-এর skill-ও তুলনার জন্য থাকে। **অ্যাপ নিজে বদলায় না**: ওজন বসে একটি পুল রিকুয়েস্টের মাধ্যমে (নিচে দেখুন), অথবা হাতে `src/config.js`-এ। Liquidity মাপা যায় না, কারণ অতীতের order book REST-এ নেই, তাই তার ওজন যেমন আছে তেমন থাকে। নির্ভরযোগ্য সংখ্যার জন্য কমপক্ষে ৩০ দিন (প্রায় ৭০০ ক্যান্ডেল) ব্যবহার করুন।

### ওজন স্বয়ংক্রিয়ভাবে: GitHub Actions (`.github/workflows/measure-weights.yml`)
নিজের কম্পিউটারে কিছু চালাতে হয় না। প্রতি শনিবার ভোর ২:৪১-এ (ঢাকা) GitHub-এর মেশিন চারটি টাইমফ্রেম আলাদা আলাদা মাপে (H8 ১২০ দিন, H4 ৯০, H1 ৩০, M15 ১০), তারপর `tools/apply-weights.mjs` নতুন ওজন বসায়, সব টেস্ট চালায় আর একটি **পুল রিকুয়েস্ট খোলে**: পুরোনো → প্রস্তাবিত → নতুন ওজন, প্রতিটি সেকশনের skill ও persistence, আর টেস্টের ফল। মার্জ করলে নতুন ওজন চালু; বন্ধ করলে পুরোনোটাই থাকে। এখনই চালাতে: GitHub → Actions → "Measure Master Meter weights" → Run workflow।

সুরক্ষা (`apply-weights.mjs`):
- এক দফায় কোনো সেকশনের ওজন বর্তমানের সর্বোচ্চ ৩০% বদলায় (পূর্ণসংখ্যায় গোল করায় ±১)। আসল পার্থক্য কয়েক সপ্তাহে পৌঁছায়, এক সপ্তাহের কাকতালীয় ফল মিটারের চরিত্র বদলাতে পারে না।
- কম ক্যান্ডেল মাপা হলে (H8 < 120, H4 < 180, H1 < 300, M15 < 500) সেই টাইমফ্রেম বাদ।
- যে সেকশনের skill মাপা যায়নি, আর Liquidity, ওজন যেমন আছে তেমন থাকে।
- **নয়েজ-রক্ষা:** একটি সেকশনের ওজন বদলায় শুধু যদি তার skill অন্তত ১০০টি অদেখা ক্যান্ডেলে মাপা হয় **এবং** তিনটি checkpoint-এই একই দিকে থাকে (সব জায়গায় সাহায্য করে, বা সব জায়গায় ক্ষতি করে)। মিশ্র ফল = নয়েজ থেকে আলাদা করা যায় না, ওজন থাকে। যে সেকশন সাহায্য করে তার ওজন কখনো কমে না, যে ক্ষতি করে তার কখনো বাড়ে না। তাই H8 মাপা হয় ১২০ দিনে, H4 ৯০ দিনে।
- পূর্ণসংখ্যা, প্রতিটি অন্তত ১, মোট ঠিক ১০০; H1-এর ওজন বড় থেকে ছোট লেখা হয় (ড্যাশবোর্ডের সেকশনের ক্রম এখান থেকেই আসে)।
- একটি টাইমফ্রেম ব্যর্থ হলে (নেটওয়ার্ক) বাকিগুলো দিয়েই প্রস্তাব হয়।

একবারের সেটিং, যাতে workflow পুল রিকুয়েস্ট খুলতে পারে: Settings → Actions → General → Workflow permissions → "Read and write permissions" আর "Allow GitHub Actions to create and approve pull requests"। প্রতিটি রিপোর্ট `tools/reports/`-এ পুল রিকুয়েস্টের সাথে রাখা হয়। Scheduled workflow শুধু default branch (main) থেকে চলে।

## মোবাইলের ভাসমান window (Pop out)
মোবাইলে Document PiP নেই, তাই **Pop out** একটি ভাসমান video খোলে যা অন্য অ্যাপের ওপরে থাকে (Android Chrome, iOS Safari)। একটি পেজ একবারে একটিই ভাসমান video রাখতে পারে, তাই চারটি টাইমফ্রেম একই ছবিতে আঁকা হয়। ছবিটি ছোঁয়া যায় না; বন্ধ করলে পেজে ফেরে। ডেস্কটপের Pop out আগের মতোই।

ফাইল: `src/ui/pipModel.js` (কী দেখাবে, DOM নেই), `src/ui/pipDraw.js` (canvas-এ আঁকা), `src/ui/chime.js` (সাউন্ড), `src/ui/videoPip.js` (ভাসমান video)। ডেটা আসে প্রতিটি ড্যাশবোর্ডের `Dashboard.pipInfo()` থেকে (Master Meter-এর মডেল, Open থেকে পরিবর্তন, বাকি সময়), DOM-এর লেখা পড়ে নয়।

### কী দেখায় ও কেন
উপরের সারি: **BTC লাইভ প্রাইস · চারটির সারাংশ · সংযোগ ও সাউন্ড**।

| অংশ | উদাহরণ | কেন |
|---|---|---|
| চারটির সারাংশ (banner) | `▲ ALL 4 BULLISH`, `▼ ALL 4 BEARISH`, `MIXED ▲2 ▼1 =1` | চারটি টাইমফ্রেম এক দিকে কি না, এক নজরে। ▲ Bullish, ▼ Bearish, = Balanced, ? এখনো রিডিং নেই। |
| সংযোগ | `LIVE` / `SYNCING` / `STALE` / `OFFLINE` | চারটির মধ্যে সবচেয়ে খারাপটি। Live না হলে ঘরগুলো ঝাপসা হয় (ডেটা জমে আছে)। |
| স্পিকার | ঢেউ = সাউন্ড চালু, ✕ = ব্রাউজার সাউন্ড আটকেছে | |

প্রতিটি টাইমফ্রেমের ঘর (H8 H4 / H1 M15):

| অংশ | উদাহরণ | কেন |
|---|---|---|
| উপরের নীল বার | ক্যান্ডেলের কত অংশ গেছে | একই স্কোরের অর্থ ক্যান্ডেলের শুরুতে আর শেষে আলাদা |
| টাইমফ্রেম · **Bias** · বাকি সময় | `H8 BULLISH 3h12m`, `M15 BEARISH 06:40` | মিটারের রায় (hysteresis সহ) আর ক্যান্ডেল শেষ হতে কত বাকি। এক ঘণ্টার বেশি হলে `3h12m`, কম হলে `mm:ss`। |
| ছোট মিটার | লাল · হলুদ · সবুজ গেজ, কাঁটা, ত্রিভুজ; দুই প্রান্তের নিচে Bear/Bull % ও ছোট করে W % (বড় মিটারের মতোই) | কাঁটা = Score। ত্রিভুজ = শুধু দ্রুত সেকশন (Pressure, Momentum, Book): কাঁটার উল্টো দিকে থাকলে দিক ঘোরা শুরু হতে পারে। ক্যান্ডেলের শুরুতে সতর্কতা হিসেবে EARLY লেখা দেখায়, কাঁটা ঝাপসা হয় না। হলুদ অঞ্চল = Balanced (±15, M15-এ ±18)। |
| **Score** | `+42` | −100 … +100, দশটি সেকশনের ওজনযুক্ত সারাংশ |
| সতর্কতা (থাকলে) | `TURN?` `VOL↑` `EARLY` `WAIT` | ড্যাশবোর্ডের সতর্কতা লাইনের একই ক্রমে সবচেয়ে জরুরিটি: দ্রুত সেকশন উল্টো দিকে / volatility বাড়ছে / ক্যান্ডেলের শুরু, কম নির্ভরযোগ্য / যথেষ্ট ডেটা নেই। এটি ছাড়া দুর্বল আর মজবুত রিডিং দেখতে এক। |
| ১০টি রঙিন ঘর (সতর্কতা না থাকলে) | ▪▪▪▪▪▪▪▪▪▪ | কোন সেকশন কোন দিকে (ড্যাশবোর্ডের ক্রমে, বামে ভারী) |
| একমত | `7/10 agree · 72%`; Balanced হলে `Bull 40% · Bear 35%` | কয়টি সেকশন ও ওজনের কত % রায়ের সাথে একমত। একই স্কোর ৪/১০ একমত হলে ভাগাভাগি, ৯/১০ হলে ঐকমত্য। Balanced হলে: লড়াই, নাকি শান্ত বাজার। |
| Open থেকে পরিবর্তন | `+$456 · +0.68%` | ক্যান্ডেল এখন কোন রঙে, কতটা |
| Close Estimate | `R 21%` ▕লাল·হলুদ·সবুজ▏ `G 64%` | অতীতের অনুরূপ ক্যান্ডেল কীভাবে বন্ধ হয়েছিল (হলুদ = Neutral)। ঐতিহাসিক ডেটায় যাচাই করা একমাত্র অংশ, আর স্কোরে মেশে না, তাই আলাদা প্রশ্নের উত্তর। |

যা রাখা হয়নি: ১৭১টি কার্ড, Event Timeline, Candle History। এগুলোর তথ্য মিটারে আগেই সংক্ষেপে আছে, আর আলাদা একক ($, %, σ) ছোট জায়গায় বোঝা যায় না। **Entry বা Stop কোথায় বসাবেন** (VWAP, value area, আগের High/Low, বুকের wall), তার জন্য ড্যাশবোর্ডের কার্ড লাগে।

### বিন্যাস
- চাওয়া আকার 16:9, ছবি ~0.9 megapixel (16:9-এ 1280 × 720), তাই window বড় করলেও লেখা ঝকঝকে।
- ফোন অন্য আকার দিলে (window-এর মাপ জানালে) ছবি সেই আকারেই আঁকা হয়, তাই **ডানে-বামে বা ওপরে-নিচে খালি পট্টি থাকে না**। যে বিন্যাসে লেখা বড় হয় সেটি বেছে নেওয়া হয়: চওড়া/16:9-এ 2×2, বর্গাকার বা লম্বা window-এ পুরো প্রস্থের চার সারি। লেখার মাপ ঘরের মাপের অনুপাতে।
- **চওড়া সারি** (যেমন OPPO/ColorOS-এর বর্গাকার window): বাম থেকে ডানে তিন লাইন, লেখা 2×2-এর চেয়ে ~৩০% বড়।
  1. `H8 ‹মিটার›  BULLISH [TURN?] ........ 3h12m`
  2. `7/10 agree · 72% ........ +$456 · +0.68%`
  3. `R 21% ▕লাল·হলুদ·সবুজ▏ G 64%` (পুরো প্রস্থ জুড়ে)

  মিটারের নিচে Score আর ১০টি রঙিন ঘর। ডানের খালি জায়গা এভাবে কাজে লাগে।
- লম্বা (portrait) window-এর সারিতে প্রস্থ বাকি থাকলে লেখা ২৫% পর্যন্ত বড় হয়।
- **গোল কোনা:** ফোন window-এর কোনা গোল করে। ব্যাসার্ধ r হলে r × (1 − 1/√2) মার্জিন রাখলে লেখার আয়তক্ষেত্রের কোনাও বৃত্তের ভেতরে থাকে, তাই কিছু কাটে না।
  - r ধরা হয় ২৮ CSS px। OPPO A6-এ (ColorOS 17) মাপা: 513 px window-এ ~44 device px = ~22 CSS px। Android সাধারণত ~১৬–২৪, iPhone ~১২।
  - Android Chrome window-এর প্রস্থ জানায় **device pixel-এ** (2× স্ক্রিনে 256 CSS px-এর window = 512)। তাই সেটিকে devicePixelRatio দিয়ে ভাগ করে CSS px-এ নেওয়া হয় (`windowCssWidth`)। আগে ভাগ না করায় মার্জিন অর্ধেক হতো আর কোনায় `BTC`-এর `B` ও স্পিকার কেটে যেত।
- প্রতিটি লেখা মেপে নিজের জায়গায় বসানো হয়; বেশি লম্বা হলে ছোট হয়, কাটে না বা অন্যটির ওপর পড়ে না (টেস্টে যাচাই)।
- ফোনের ডিফল্ট ভাসমান window খুব ছোট। পড়ার জন্য দুই আঙুলে বড় করুন; Android-এ সাধারণত ডাবল-ট্যাপেও বড় হয়।

### চারটি একমত হলে সাউন্ড
- চারটিই **Bullish** হলে উঠতি তিনটি সুর, চারটিই **Bearish** হলে নামতি তিনটি সুর (না তাকিয়েও দিক বোঝা যায়)। Banner ৮ সেকেন্ড সাদা রেখায় ঘেরা থাকে।
- **একবারই বাজে।** যতক্ষণ চারটি একই দিকে থাকে, আর বাজে না।
- **দিক বদলে আবার এক হলে আবার বাজে:** কোনো টাইমফ্রেম অন্তত ৩০ সেকেন্ড Balanced বা উল্টো দিকে থাকলে সতর্কতা আবার প্রস্তুত হয়। এক-দুই সেকেন্ডের কাঁপুনিতে দ্বিতীয়বার বাজে না। চারটি সরাসরি উল্টো দিকে এক হলে (সব Bullish → সব Bearish) সাথে সাথে বাজে।
- নতুন ক্যান্ডেলের শুরুর কয়েক সেকেন্ডে মিটারের রিডিং থাকে না (N/A); এটাকে দিক বদল ধরা হয় না, তাই প্রতিটি M15 ক্যান্ডেল বদলে অযথা বাজে না।
- ডেটা Live না থাকলে (Offline, Stale, Syncing) বাজে না।
- Pop out খোলার সময় চারটি আগে থেকেই এক দিকে থাকলে একবার বাজে (সাউন্ড চলছে কি না সেটাও বোঝা যায়)। প্রতিবার খুললে নতুন করে শুরু।
- সাউন্ড Web Audio দিয়ে তৈরি (ফাইল নেই), ফোনের **মিডিয়া ভলিউমে** বাজে। ব্রাউজার শুধু ট্যাপের পর সাউন্ড চালু করতে দেয়, তাই Pop out ট্যাপেই সাউন্ড চালু হয়; এরপর ভাসমান window খোলা রেখে অন্য অ্যাপ চালালেও বাজে। ছবি প্রতি আধা সেকেন্ডে আর প্রতিটি নতুন ডেটায় আঁকা হয়, তাই ফোন timer ধীর করলেও চলতে থাকে।
- সাউন্ড বন্ধ রাখতে: মিডিয়া ভলিউম কমান বা ভাসমান window বন্ধ করুন।

## মূল প্রম্পটে যা সংশোধন করা হয়েছে
| প্রম্পটে ছিল | সমস্যা | এখন যা করা হয়েছে |
|---|---|---|
| সাইটে ঢুকলেই Always-on-top popup | ব্রাউজার ক্লিক ছাড়া এটি করতে দেয় না; মোবাইলে সাপোর্ট নেই | পেজের ভেতরের floating window নিজে খোলে; OS-level-এর জন্য **Pop out** বোতাম |
| সব percentage Open-এর ভিত্তিতে | Wick/Body/Volume অনুপাতে এটি অর্থহীন | দামের পরিবর্তন Open-ভিত্তিক; গঠন Range-ভিত্তিক; ভলিউম Total-ভিত্তিক |
| Bullish/Bearish/Neutral probability | Historical data ছাড়া সংখ্যাটি বানানো হয় | ১২০ দিনের ডেটা থেকে historical frequency + unseen-data Brier test |
| Volume Delta ও CVD | এক ক্যান্ডেলের মধ্যে দুটি একই জিনিস | Delta = এই ক্যান্ডেল; CVD = UTC দিনের শুরু থেকে |
| Max Up Move ও Highest Distance from Open | পুনরাবৃত্তি | একবার দেখানো হয় |
| Breakout (কোন লেভেল বলা নেই) | মাপা যায় না | একই টাইমফ্রেমের আগের ক্যান্ডেলের High/Low |
| Master Meter-এর Total Sell Risk, Strong Buy, Final Confirm ইত্যাদি | প্রজেক্টে এগুলোর ডেটা নেই; যোগ করলে একই তথ্য দুইবার গোনা হতো | বিদ্যমান ডেটা থেকে Strength, Sections ও Close Estimate কার্ড |

## নতুন ৪টি সেকশন (৮৬টি কার্ড)
সব হিসাব শুধু চলমান ক্যান্ডেলের (যে টাইমফ্রেমের ড্যাশবোর্ড) 1s bar ও লাইভ depth20 থেকে। আগের ক্যান্ডেলের ডেটা শুধু scale হিসেবে (median minute volume, ATR থেকে tolerance)। প্রতিটি analyzer প্রতি bar-এ O(1) কাজ করে (VWAP-এর value area: O(price level সংখ্যা), সাধারণত ৫০-এর কম)। ডেটা না থাকলে `N/A`।

চিহ্ন: **T** = সেকশনের Bull/Bear Total-এ গোনা (`sectionBias.js`), **B** = শুধু brief-এ (`briefs.js`)। জোড়ায় বামে Bull, ডানে Bear।
সাধারণ শব্দ: *led second* = যে সেকেন্ডে taker buy > taker sell (buy-led) বা উল্টো (sell-led); কোনো ট্রেড নেই বা ঠিক সমান হলে সেকেন্ডটি বাদ। *typical 1s volume* = আগের ৬০ মিনিটের median minute volume ÷ ৬০।

### ৭. Order Flow & Absorption (`src/analyzers/orderFlow.js`, ২০টি কার্ড)
প্রশ্ন: প্রতি সেকেন্ডে কে আক্রমণ করছে, আর আক্রমণে দাম আসলে নড়ছে কি না? (Volume সেকশন মোট পরিমাণ দেখায়; এখানে সেকেন্ড-ধরে আচরণ।)

| কার্ড | সূত্র | উৎস | Bull / Bear অর্থ | | বর্তমান কার্ড থেকে পার্থক্য |
|---|---|---|---|---|---|
| Buy-Led / Sell-Led Seconds | buy-led ও sell-led সেকেন্ডের সংখ্যা | 1s v, bv | বেশি buy-led = Bull | T | Taker Buy/Sell হলো ₿-এ পরিমাণ; এটি কত সেকেন্ড নেতৃত্ব (সময়ভিত্তিক) |
| Longest Buy / Sell Run | একটানা সবচেয়ে বেশি buy-led / sell-led সেকেন্ড | 1s v, bv | দীর্ঘ buy run = Bull | B | ধারাবাহিকতা; কোনো কার্ডে নেই |
| Current Run | শেষ সেকেন্ডগুলোতে কোন দিক কত সেকেন্ড ধরে নেতৃত্বে | 1s v, bv | Buy = সবুজ, Sell = লাল | B | এখনকার অবস্থা; Longest শুধু সর্বোচ্চ |
| Heavy Buy / Sell Seconds | buy-led / sell-led সেকেন্ড যার v ≥ 5 × typical 1s volume | 1s v, bv + context | বেশি heavy buy = Bull | T | Spikes মিনিটভিত্তিক ও দিকহীন; এটি সেকেন্ড ও দিকসহ |
| Biggest Buy / Sell Second | এক সেকেন্ডে সর্বোচ্চ taker buy / taker sell (₿) | 1s v, bv | বড় buy burst = Bull | B | Busiest Minute মিনিটের মোট; এটি একক সেকেন্ডের আক্রমণ |
| Sells Absorbed / Buys Absorbed | sell-led সেকেন্ডে দাম উঠেছে / buy-led সেকেন্ডে দাম নেমেছে (v ≥ typical হলে) | 1s c, v, bv + context | বিক্রি শুষে নেওয়া = Bull; কেনা শুষে নেওয়া = Bear | T | আক্রমণকারী হেরে যাওয়া; Volume/Pressure-এ নেই |
| Buy Push / Sell Push | buy-led সেকেন্ডের মোট দাম বৃদ্ধি ÷ ওই সেকেন্ডগুলোর net buy delta ($/₿); sell-এর জন্য উল্টো | 1s c, v, bv | যে দিক কম ভলিউমে বেশি দাম নাড়ায়, সে এগিয়ে | T | Speed হলো $/min; এটি প্রতি ₿ আক্রমণে দামের সাড়া |
| Bullish / Bearish Divergence | সম্পূর্ণ মিনিট: দাম নেমেছে কিন্তু delta ধনাত্মক / দাম উঠেছে কিন্তু delta ঋণাত্মক | 1s o, c, v, bv | Bullish = Bull | T | Absorption সেকেন্ড-স্তরে; এটি মিনিট-স্তরের delta divergence |
| Up-Tick / Down-Tick Activity | যে সেকেন্ডে দাম উঠেছে / নেমেছে, সেখানে গড় trade সংখ্যা | 1s n, c | উঠার সময় বেশি ব্যস্ততা = Bull | B | Total Volume-এর trades মোট সংখ্যা; এটি দিক অনুযায়ী ঘনত্ব |
| Up-Tick / Down-Tick Volume | যে সেকেন্ডে দাম উঠেছে / নেমেছে, তার মোট ভলিউম | 1s v, c | উঠার সেকেন্ডে বেশি ভলিউম = Bull | T | Taker Buy আক্রমণকারীর দিক; এটি দামের দিক (tick rule) |
| Flow Persistence | পরপর দুই led সেকেন্ডে একই দিক নেতৃত্বে থাকার হার (%) | 1s v, bv | দিকহীন (নীল) | B | প্রবাহ একমুখী না দোদুল্যমান |

### ৮. Order Book Liquidity (`src/analyzers/liquidity.js`, ২০টি কার্ড)
প্রশ্ন: দামের কাছে কে বেশি অপেক্ষমাণ তারল্য রাখছে, আর তা সরানো বা যোগ হচ্ছে কি না?
**ডেটা উৎস:** বর্তমানের `depth20@1000ms` stream (নতুন endpoint নেই)। আগে শুধু top-20 যোগফল রাখা হতো; এখন `parseDepth()` প্রতিটি level পড়ে। অতীতের order book REST থেকে পুনর্গঠন করা যায় না, তাই হিসাবে থাকে শুধু সেই সেকেন্ডগুলো যখন পেজ খোলা ছিল (২৪ ঘণ্টার cache থেকে আগের visit-এর বুকও ফেরত আসে)। **Book Coverage** কার্ড দেখায় কত সেকেন্ড ও ক্যান্ডেলের কত %। Coverage ৫০%-এর কম হলে কার্ডে মান দেখা যায় কিন্তু সেকশনটি Bull/Bear Total-এ বাদ যায় (`MIN_BOOK_COVERAGE`, `sectionBias.js`); Master Meter-এ তার ওজন coverage-এর অনুপাতে (`sectionConfidence`), ৫০%-এ পুরো। বুক না থাকলে পুরো সেকশন `N/A`।

| কার্ড | সূত্র | উৎস | Bull / Bear অর্থ | | বর্তমান কার্ড থেকে পার্থক্য |
|---|---|---|---|---|---|
| Near Bid / Ask Depth | সেরা ৫টি bid / ask level-এর মোট পরিমাণ (₿) | depth20 | কাছে বেশি bid = Bull | T | Book Imbalance top-20-এর অনুপাত; এটি দামের একদম কাছের পরিমাণ |
| Bid Wall / Ask Wall | top-20-এর মধ্যে সবচেয়ে বড় একক level (₿, দামসহ) | depth20 | বড় bid wall = Bull | B | একক বড় অর্ডার; যোগফল নয় |
| Bid-Heavy / Ask-Heavy Time | যত বুক আপডেটে top-20 bid > ask / ask > bid (≈ সেকেন্ড) | depth20 | Bid-heavy বেশি সময় = Bull | T | Book Imbalance শুধু এই মুহূর্তের; এটি ক্যান্ডেল জুড়ে সময় |
| Bid Stacks / Ask Stacks | এক আপডেটে top-5 depth ≥ +30%, আর mid দাম touch tolerance-এর বেশি নড়েনি | depth20 | Bid stack = Bull | T | তারল্য যোগ হওয়া (ঘটনা গণনা) |
| Ask Pulls / Bid Pulls | এক আপডেটে top-5 depth ≤ −30%, দাম না নড়ে | depth20 | Ask সরানো = Bull; Bid সরানো = Bear | T | তারল্য তুলে নেওয়া / spoof চিহ্ন |
| Buying vs Ask / Selling vs Bid | শেষ ৬০s taker buy ÷ near ask depth; taker sell ÷ near bid depth (×) | aggTrade/1s bv + depth20 | আক্রমণ বিপরীত তারল্যের চেয়ে বড় = ওই দিক এগিয়ে | T | Buying 1m শুধু % ভাগ; এটি আক্রমণ বনাম অপেক্ষমাণ তারল্য |
| Bid / Ask Depth Change | top-20 bid / ask এখন বনাম ৬০s আগে (%) | depth20 | Bid বাড়া = Bull; Ask বাড়া = Bear | B | পরিবর্তনের গতি |
| Bid / Ask Density | top-20 পরিমাণ ÷ ওই ২০ level-এর দামের বিস্তার × $10 (₿ প্রতি $10) | depth20 | ঘন bid = Bull | B | পরিমাণ নয়, দামের প্রতি এককে পুরুত্ব |
| Avg / Widest Spread | best ask − best bid, গড় ও সর্বোচ্চ | depth20 | দিকহীন | B | তারল্য-চাপের সংকেত |
| Top-of-Book Lean | (best bid size − best ask size) ÷ যোগফল (%) | depth20 | ধনাত্মক = Bull | T | Book Imbalance ২০ level; এটি শুধু প্রথম level |
| Book Coverage | এই ক্যান্ডেলে পাওয়া বুক আপডেটের সংখ্যা (≈ সেকেন্ড) | depth20 | দিকহীন | B | সেকশনের নির্ভরযোগ্যতা |

### ৯. Market Structure (`src/analyzers/structure.js`, ২২টি কার্ড)
প্রশ্ন: ক্যান্ডেলের ভেতরের গঠন কোন দিকে যাচ্ছে?
Swing: 1s close-এর zig-zag; একটি leg শেষ হয় `rejectDist` (20% ATR, কমপক্ষে $5) বিপরীত চলনে। HH/LH ও HL/LL তুলনায় `touchTol` (3% ATR)-এর ভেতরে "সমান"। BOS = শেষ swing high/low-এর বাইরে close (`crossTol`)। CHoCH = আগের BOS-এর উল্টো দিকের প্রথম BOS।

| কার্ড | সূত্র | উৎস | Bull / Bear অর্থ | | বর্তমান কার্ড থেকে পার্থক্য |
|---|---|---|---|---|---|
| Higher Highs / Lower Lows | swing high আগেরটির চেয়ে উঁচু / swing low আগেরটির চেয়ে নিচু | 1s c | HH = Bull, LL = Bear | T | New Highs ক্যান্ডেলের সর্বোচ্চ; এটি যেকোনো swing pivot |
| Higher Lows / Lower Highs | swing low উঁচু / swing high নিচু | 1s c | HL = Bull, LH = Bear | T | একই |
| Bullish / Bearish BOS | শেষ swing high-এর ওপরে / swing low-এর নিচে close | 1s c | Bullish = Bull | T | Breakout আগের ক্যান্ডেলের লেভেল; এটি এই ক্যান্ডেলের swing |
| Bullish / Bearish CHoCH | আগের BOS-এর উল্টো দিকের BOS | 1s c | Bullish = Bull | T | দিক বদলের সংকেত |
| Structure | শেষ swing high ও low: HH+HL = Uptrend, LH+LL = Downtrend, অন্য = Range, যথেষ্ট swing নেই = Forming | 1s c | Uptrend সবুজ, Downtrend লাল, অন্য হলুদ | B | সারাংশ লেবেল |
| Above Swing Low / Below Swing High | দাম − শেষ swing low; শেষ swing high − দাম ($) | 1s c + লাইভ দাম | দিকহীন | B | From Low/High ক্যান্ডেলের চরম বিন্দু থেকে; এটি শেষ swing থেকে |
| Avg Up / Down Leg | সম্পূর্ণ up / down leg-এর গড় সময় | 1s c, t | দীর্ঘ up leg = Bull | B | Avg Swing হলো $ আকার ও ছোট threshold; এটি সময় |
| Pullback / Bounce Depth | down leg ÷ আগের up leg; up leg ÷ আগের down leg (%) | 1s c | দিকহীন (কম pullback শক্ত uptrend বোঝায়) | B | retracement গভীরতা |
| Active Leg | শেষ swing pivot থেকে এখন পর্যন্ত ($, সময়সহ); প্রথম pivot-এর আগে N/A | 1s c | ধনাত্মক = Bull | B | "Current vs Open" নয়, শেষ pivot থেকে |
| Rising / Falling Minutes | সম্পূর্ণ মিনিট: high ও low দুটোই আগের মিনিটের চেয়ে উঁচু / নিচু | 1s h, l | Rising = Bull | T | মিনিট-স্তরের গঠন |
| Green / Red Minutes | সম্পূর্ণ মিনিট: close > open / close < open | 1s o, c | Green = Bull | T | Time Above/Below সেকেন্ড ও open-ভিত্তিক; এটি প্রতিটি মিনিটের নিজের open |
| Longest Green / Red Run | একটানা সবচেয়ে বেশি green / red মিনিট | 1s o, c | দীর্ঘ green run = Bull | B | ধারাবাহিকতা |

### ১০. VWAP & Value Area (`src/analyzers/vwap.js`, ২৪টি কার্ড)
প্রশ্ন: এই ক্যান্ডেলের "ন্যায্য দাম" কোথায়, আর দাম তা মেনে নিচ্ছে না প্রত্যাখ্যান করছে?
VWAP = Σ(typical price × v) ÷ Σv, typical price = (h + l + c) ÷ 3। σ = volume-weighted standard deviation। Value Area = এই ক্যান্ডেলের volume profile-এর POC থেকে দুই দিকে বাড়িয়ে ৭০% ভলিউম (bucket = "Top Price Level"-এর একই priceBin, তাই POC একই)। ±1σ ও Stretch গণনা শুরু হয় প্রথম ৬০ সেকেন্ডের পর।

| কার্ড | সূত্র | উৎস | Bull / Bear অর্থ | | বর্তমান কার্ড থেকে পার্থক্য |
|---|---|---|---|---|---|
| Candle VWAP | ওপরের সূত্র | 1s h, l, c, v | দিকহীন | B | নতুন রেফারেন্স দাম |
| VWAP σ Band | volume-weighted σ ($) | 1s | দিকহীন | B | Range নয়, ভলিউম অনুযায়ী বিস্তার |
| Time Above / Below VWAP | VWAP-এর ওপরে / নিচে close হওয়া সেকেন্ড | 1s c | ওপরে বেশি = Bull | T | Time Above/Below Open স্থির open-এর সাপেক্ষে; এটি চলমান VWAP |
| Above +1σ / Below −1σ Band | VWAP ± 1σ-এর বাইরে close হওয়া সেকেন্ড | 1s c | +1σ-এর ওপরে = Bull | T | প্রসারিত অবস্থায় থাকার সময় |
| VWAP Distance | (দাম − VWAP) ÷ σ | লাইভ দাম + 1s | ধনাত্মক = Bull | T | $ দূরত্ব নয়, VWAP σ-তে |
| VWAP Slope | VWAP এখন − ৫ মিনিট আগে, ÷ ৫ ($/min) | 1s | ধনাত্মক = Bull | B | ন্যায্য দামের গতি |
| VWAP Holds / Rejections | ওপর থেকে VWAP ছুঁয়ে (touchTol) rejectDist ওপরে ফেরত / নিচ থেকে ছুঁয়ে নিচে ফেরত; cross হলে গোনা হয় না | 1s c | Hold = Bull | T | High/Low Rejections ক্যান্ডেলের চরম বিন্দুতে; এটি VWAP-এ |
| Volume Above / Below VWAP | VWAP-এর ওপরে / নিচে থাকাকালীন ভলিউম (₿, আগের সেকেন্ডের VWAP সাপেক্ষে) | 1s c, v | ওপরে বেশি = Bull (বেশি দামে গ্রহণযোগ্যতা) | T | মোট ভলিউম নয়, অবস্থান অনুযায়ী |
| Buying Above / Selling Below VWAP | ওপরে থাকাকালীন taker buy ভাগ; নিচে থাকাকালীন taker sell ভাগ (%) | 1s v, bv | Buy বেশি = Bull (রং দুই মানের তুলনায়) | B | Taker Buy পুরো ক্যান্ডেলের; এটি অবস্থান অনুযায়ী |
| Max Stretch Above / Below | VWAP থেকে সর্বোচ্চ দূরত্ব ওপরে / নিচে (σ) | 1s c | ওপরে বেশি = Bull | B | চরম প্রসারণ |
| Value Area High / Low | ৭০% ভলিউম অঞ্চলের ওপর / নিচ | 1s c, v | দিকহীন | B | POC একটি level; এটি অঞ্চল |
| Time Above / Below Value | VAH-এর ওপরে / VAL-এর নিচে close হওয়া সেকেন্ড | 1s c, v | ওপরে = Bull | T | value-এর বাইরে গ্রহণযোগ্যতা |
| POC Shifts Up / Down | Top Price Level কতবার ওপরে / নিচে সরেছে | 1s c, v | ওপরে সরা = Bull | T | POC কার্ড শুধু বর্তমান মান; এটি স্থানান্তরের দিক |
| VWAP Crosses | crossTol band পেরিয়ে VWAP অতিক্রম | 1s c | দিকহীন | B | Open Crosses open-এর সাপেক্ষে |
| Price vs Value | লাইভ দাম VAH-এর ওপরে / ভেতরে / VAL-এর নিচে | লাইভ দাম | Above সবুজ, Below লাল, Inside হলুদ | B | অবস্থান লেবেল |

### সব জায়গায় সমান অধিকার
- সেকশন হেডার: নিজস্ব Bull/Bear Total (`BIAS_FACTORS`), Bull + Bear = 100, ডেটা না থাকলে N/A।
- Brief: শুধু T-চিহ্নহীন কার্ডের সারাংশ।
- Master Meter: `consensus.js` সেকশনের তালিকা ও ক্রম `SECTION_ORDER` থেকে নেয়, ওজন snapshot-এর টাইমফ্রেম থেকে (`TIMEFRAMES[s.timeframe].meter`), তাই ওজন, Sections কার্ড (x/10), agreement ও ±5 dead-zone দশটি সেকশনেই একইভাবে প্রযোজ্য।
- Candle Strength score: অপরিবর্তিত; কাঁটায় আর ব্যবহার হয় না, শুধু history-তে তুলনার জন্য রাখা হয়।
- Toggle, brief-এর `--fit`, ResizeObserver, stale অবস্থায় ঝাপসা, মোবাইল/Minimize/Pop out: একই কোড ও CSS।

## মাঝপথে খুললে: ২৪ ঘণ্টার cache
সার্ভার ছাড়া, ব্রাউজারের IndexedDB-তে (না পেলে memory-তে) রাখা হয়। ২৪ ঘণ্টার পুরোনো ডেটা নিজে মুছে যায়।

| কী | কীভাবে | ফাইল |
|---|---|---|
| Order book | প্রতিটি লাইভ বুক আপডেট (~১৫টি সংখ্যা) ২৪ ঘণ্টা রাখা হয়। রিলোড বা resync-এ 1s bar-এর সাথে সময়ক্রমে replay হয়, তাই আগের visit-এর বুক হারায় না। পেজ বন্ধ থাকার সময়ের বুক নেই, বানানোও হয় না। | `store/bookStore.js`, `replay()` in `candleSession.js` |
| Book Imbalance | ৫ সেকেন্ডের বেশি পুরোনো বুক "এখনকার" বুক হিসেবে ধরা হয় না। | `candleSession.js` |
| Checkpoint (H1: 15/30/45m) | replay-এ সেই সময়ের বুক দেখে; বুক না থাকলে `book:false` (History-তে "(no book)")। `z` ও `elapsedSec` রাখা হয়, তাই calibration পরে এলে probability পরে বসানো হয়, শুধু ক্যান্ডেলের আগের ঘণ্টার ডেটা দিয়ে (look-ahead নেই)। | `candleSession.js`, `history.js` |
| Calibration (H1: ১২০ দিন 5m; অন্যগুলো টাইমফ্রেম টেবিলে) | প্রতিটি টাইমফ্রেম নিজের key-তে। cache থেকে সাথে সাথে চালু; ২৪ ঘণ্টার মধ্যে শুধু নতুন bar (সাধারণত ১টি request); ২৪ ঘণ্টা পর পুরোটা আবার। চারটির ডাউনলোড একটির পর একটি, H1 প্রথমে। | `store/calibrationCache.js`, `data/timeframeEngine.js` |
| History | প্রথম লাইভ ক্যান্ডেলের আগের শেষ ক্যান্ডেলগুলো (H1: ২৪টি ঘণ্টা; H8: ৩, H4: ৬, M15: ২৪) 1s kline থেকে background-এ পুনর্গঠন (ধীরে, এক টাইমফ্রেমের পর আরেকটি), "rebuilt from exchange data" চিহ্নসহ। লাইভ রেকর্ড কখনো overwrite হয় না। | `data/backfill.js` |
| 1s-এর ভেতরে High আগে না Low | লাইভ bar এখন ট্রেড থেকে জানে (`hFirst`)। REST bar-এ শুধু যেসব সেকেন্ডে ক্রম touch/rejection বদলাতে পারে (দুই দিকে ≥ touchTol, extreme-এর কাছে), সেগুলো aggTrades দিয়ে যাচাই: প্রতি sync-এ সর্বোচ্চ ৩০, backfill-এ ক্যান্ডেলে ১০ (ফলাফলের cache চারটি টাইমফ্রেম ভাগ করে)। বাকিগুলোতে আগের মতো অনুমান। | `data/tradeOrder.js` |

## সংজ্ঞা
- **ডেটা:** Binance Spot BTCUSDT (একটি সংযোগে aggTrade, kline_8h, kline_4h, kline_1h, kline_15m, depth20; REST 1s klines)।
- **হিসাবের একক:** ১-সেকেন্ড বার। মাঝপথে খুললে বা সংযোগ কাটলে ওপেন থেকে আবার তৈরি হয়। ১ সেকেন্ডের ভেতরে High আগে না Low আগে: লাইভে জানা, REST bar-এ জরুরি সেকেন্ডগুলো যাচাই করা, বাকিগুলো অনুমান।
- **Tolerance** (ATR = নিজের টাইমফ্রেমের ১৪টি ক্যান্ডেলের গড় true range; H1-এ ১৪ ঘণ্টা): touch 3% ATR, leave 10%, rejection 20%, open cross 1%।
- **Momentum σ:** সরানো দূরত্ব ÷ ওই সময়ে স্বাভাবিক নড়াচড়া।
- **Neutral close:** |Close−Open| ≤ 0.15 × ক্যান্ডেলের প্রত্যাশিত σ (calibration bar-এর σ × √(প্রতি ক্যান্ডেলে bar); H1-এ 5m σ × √12)।
- **Strength score (পুরোনো, এখন শুধু history-তে তুলনার জন্য):** ৭টি factor, মোট weight ১০০: Price vs open 20, Taker volume delta 22, Momentum + acceleration 18, Time above/below 12, Wick rejection 12, Structure 10, Order book 6 (`src/engine/strength.js`)। weight-গুলো যুক্তিভিত্তিক পছন্দ, ডেটা দিয়ে optimize করা নয়। প্রথম মিনিটে বা যথেষ্ট ডেটা না থাকলে "Insufficient data"।
- **Section Bull/Bear:** প্রতিটি সেকশনের কার্ড-ফ্যাক্টরকে 0–১ Bull শেয়ারে রূপান্তর করে সমান ওজনে গড় (`src/engine/sectionBias.js`)। এটি সম্ভাবনা নয়। অল্প ঘটনার গণনায় shrinkage (`EVENT_PRIOR`)। হেডার সব factor দেখায়; মিটার ডুপ্লিকেট factor বাদ দেয় (`meter: false`)।
- **Probability:** `src/engine/probability.js`। এটি শুধু দূরত্ব, সময় ও volatility ব্যবহার করে; strength score ব্যবহার করে না।
- **Master Meter:** `src/engine/consensus.js` (ওজনযুক্ত স্কোর), `src/engine/masterBias.js` (মিটারের মডেল, DOM নেই) ও `src/ui/masterMeter.js` (আঁকা); সব সীমা ও ওজন প্রতিটি টাইমফ্রেমের `TIMEFRAMES[id].meter`-এ (H1-এরটাই `CONFIG.meter`)।

## সীমাবদ্ধতা
- History শুধু এই ব্রাউজারে থাকে (H8 ৪৫, H4 ৬০, H1 ১৬৮, M15 ৯৬টি ক্যান্ডেল); প্রতিটি ড্যাশবোর্ডের Export JSON দিয়ে ব্যাকআপ রাখুন।
- পেজ বন্ধ থাকা সময়ের ক্যান্ডেল history-তে যোগ হয় না।
- Order book spoof হতে পারে, তাই weight কম।
- Master Meter-এর ওজন শুরুতে আন্দাজি; সাপ্তাহিক GitHub Actions workflow মেপে পুল রিকুয়েস্ট খোলে (এক দফায় সর্বোচ্চ ৩০% বদল)।
- H8/H4-এ পেজ ক্যান্ডেলের অর্ধেক সময় খোলা না থাকলে Order Book Liquidity মিটারে গোনা হয় না (তাই তার ওজনও কম)।
- প্রথম visit-এ চারটি calibration ডাউনলোড হয় (মোট ~১৫০ request, একটির পর একটি); পরে cache থেকে।
- MEXC বা অন্য এক্সচেঞ্জের দাম/ভলিউম আলাদা হতে পারে।
- কিছু দেশ/নেটওয়ার্কে Binance বন্ধ থাকতে পারে।
- Close Estimate ক্যালিব্রেশনের ডেটা লোড না হওয়া বা অল্প সংখ্যক অনুরূপ ঘটনা থাকলে `N/A` দেখায়।

## Service Worker
শুধু অ্যাপের ফাইল ক্যাশ হয় (network-first, অফলাইনে ক্যাশ)। মার্কেট ডেটা কখনো ক্যাশ হয় না। নতুন ফাইল যোগ করলে `sw.js`-এর `SHELL` তালিকায় যোগ করুন এবং `CACHE` সংস্করণ (বর্তমানে `btc-candle-v15`) বাড়ান। পুরোনো ফাইল আসতে থাকলে DevTools → Application → Service Workers → Unregister করুন।

## টেস্ট
`npm test` চালায় `tests/*.test.js`: `engine`, `cards`, `briefs`, `sectionBias`, `consensus`, `masterBias`, `masterMeter`, `sectionStats`, `persistence`, `regressions`, `newSections`, `timeframes`, `pip`। এর মধ্যে আছে:
- চারটি টাইমফ্রেম (`timeframes.test.js`): config-এর সামঞ্জস্য (ওজন মোট ১০০, window ক্রম, checkpoint ক্যান্ডেলের ভেতরে, calibration bar ক্যান্ডেলকে ঠিক ভাগ করে, H1-এর মান অপরিবর্তিত), একটি WebSocket-এ সব stream, শেয়ার করা feed ট্রেড ও বুক সবাইকে আর kline শুধু নিজের টাইমফ্রেমকে দেয়, প্রতিটি টাইমফ্রেমের পুরো ক্যান্ডেল replay (checkpoint, coverage, নিজের ওজন, পরিষ্কার লেখা), প্রতিটির নিজের Close Estimate ক্যালিব্রেশন ও backtest, **চারটি history ও calibration cache আলাদা থাকে** (আলাদা key, আলাদা সীমা, একটির Clear অন্যগুলো ছোঁয় না, অন্য টাইমফ্রেমের রেকর্ড উপেক্ষা), M15 backfill শুধু নিজের history-তে লেখে, আর `measure()` M15-এ চলে।
- ডেটা না থাকলে `N/A`, দিক সঠিক কি না, গেজের সীমা, section lean-এর dead-zone।
- ওজনের মোট ১০০, ক্রম = ড্যাশবোর্ডের ক্রম, প্রতিটি factor একবার, shrinkage।
- উল্টো ক্যান্ডেলে উল্টো স্কোর, N/A সেকশন Even (ওজন ভাগ হয় না), coverage ও বুক ramp, hysteresis, দিক বদলের সতর্কতা।
- `tests/meterStability.test.js`: prior ও তার স্কেল, নরম dead-zone, Liquidity ramp-এ লাফ নেই, গতির তীর।
- History-তে consensus ও strength দুটোই থাকে।
- পরিমাপের পরিসংখ্যান (flip rate, persistence, noise, Spearman, logistic skill, ওজনের প্রস্তাব) আর কৃত্রিম exchange দিয়ে পুরো `measure()`।
- `sw.js`-এর SHELL-এ `src/`-এর প্রতিটি ফাইল আছে কি না।
- ছোট কৃত্রিম DOM-এ মিটার আঁকা: কোনো error নেই, ভুল লেখা (undefined/NaN) নেই, ১০টি ঘর, কাঁটার কোণ। (চেহারা যাচাইয়ের জন্য আসল browser লাগে।)
- মোবাইলের ভাসমান window (`pip.test.js`): replay করা ক্যান্ডেল থেকে Bias, Score, একমত, Close Estimate, বাকি সময়; সতর্কতার ক্রম; ডেটা না থাকলে N/A; banner; **সাউন্ড একবারই বাজে**, কাঁপুনিতে আবার নয়, সত্যিকারের দিক বদলের পর আবার, উল্টো দিকে সাথে সাথে, N/A দিক বদল নয়, Live না হলে নয়; সাউন্ড ট্যাপেই চালু হয়, উঠতি/নামতি সুর; ৯টি আকারে (2.39:1 থেকে 1:2.39) ছবি কিনারা পর্যন্ত ভরা, কোনা-নিরাপদ মার্জিন, প্রতিটি লেখা মার্জিনের ভেতরে এবং কোনো দুটি লেখা একটির ওপর আরেকটি নয়; ফোন অন্য আকার দিলে ছবি সেই আকারে; Android-এর device pixel থেকে CSS px; OPPO A6-এর বর্গাকার window (44 px কোনা, 2×) পুনর্গঠন করে প্রতিটি লেখা গোল কোনার ভেতরে, চার সারি, ডানের লেখা ডান কিনারায় আর বড়।

## কাঠামো
    index.html, styles.css, sw.js, manifest.webmanifest, icon.svg
    src/config.js   TIMEFRAMES: প্রতিটি টাইমফ্রেমের সব মান
    src/data/       REST, WebSocket (একটি), শেয়ার করা feed (marketData), প্রতি টাইমফ্রেমের engine
                    (timeframeEngine), 1s bar, backfill
    src/session/    প্রতি ক্যান্ডেলের session ও baseline
    src/analyzers/  price, highLow, wick, volume, momentum, volatility, pressure,
                    orderFlow, liquidity, structure, vwap
    src/engine/     consensus, sectionBias, masterBias, probability, strength
    src/store/      events, history (টাইমফ্রেম অনুযায়ী key), db, bookStore, calibrationCache
    src/ui/         dashboard, cards, briefs, masterMeter, icons, format, floating window,
                    মোবাইলের ভাসমান window: videoPip, pipModel, pipDraw, chime
    tools/          measure-sections.mjs (ওজন মাপা), sectionStats.js
    tests/          engine, cards, briefs, sectionBias, consensus, masterBias, sectionStats,
                    masterMeter, persistence, regressions, newSections, timeframes, pip
