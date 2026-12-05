# BTC H1 Candle Intelligence

চলমান BTC/USDT H1 ক্যান্ডেলের ওপেন থেকে ক্লোজ পর্যন্ত আচরণ বিশ্লেষণের ড্যাশবোর্ড। কোনো build step, external library বা API key লাগে না।

## চালানো
ES module ব্যবহার করা হয়েছে, তাই ফাইল ডাবল-ক্লিক করে খুললে চলবে না। HTTP সার্ভার লাগবে:

    npm start        # http://localhost:8080
    npm test         # Node 20+

GitHub Pages-এ রিপোজিটরির রুটে ফাইলগুলো দিলেই চলবে।

## পুরোনো রিপোজিটরি থেকে মুছতে হবে
`app.js`, `indicators.js`, `signalEngine.js`, `style.css` (পুরোনো `index.html` প্রতিস্থাপিত হবে)।

## ড্যাশবোর্ডে যা দেখা যায়
1. **Market Master Meter** (সবার উপরে): পুরো ড্যাশবোর্ডের এক নজরের সারসংক্ষেপ।
2. **Overview**: Current vs Open, Open/High/Low, ক্যান্ডেলের সময় ও progress।
3. **দশটি সেকশন, মোট ১৭১টি কার্ড**, Master Meter-এ ওজনের ক্রমে (বেশি ওজন উপরে): VWAP & Value Area (24), Order Flow & Absorption (20), Market Structure (22), Volume (14), Price Behavior (17), High & Low (10), Wick (16), Market Pressure (12), Momentum & Volatility (16), Order Book Liquidity (20)। প্রতিটির হেডারে Bull/Bear মোট, পাশে সংক্ষিপ্ত brief, আর শিরোনামে ক্লিক করলে সেকশন ভাঁজ হয়।
4. **Event Timeline** ও **Candle History** (Export JSON / Clear)।

Window: টানা, resize, Minimize, Maximize এবং **Pop out** (Document Picture-in-Picture) সমর্থিত। Minimize করলে লাইভ প্রাইস ও টাইমারের নিচে compact Master Meter থাকে।

## Market Master Meter
একটি অর্ধবৃত্তাকার গেজ (−100 … +100): বামে লাল (Bearish), মাঝে হলুদ (Balanced), ডানে সবুজ (Bullish)।
**কাঁটা = দশটি সেকশনের ওজনযুক্ত সারাংশ (Consensus Score)** (`src/engine/consensus.js`)। পুরোনো `candleStrength()` আর কাঁটা চালায় না।

### স্কোর কীভাবে তৈরি হয়
1. প্রতিটি factor আগে 0–1 Bull শেয়ারে রূপান্তরিত হয়, তাই $, %, σ ও সংখ্যা কখনো যোগ বা গড় হয় না।
2. সেকশনের শেয়ার = তার factor-গুলোর সমান-ওজন গড় (`sectionBias(id, s, { meter: true })`)।
3. **Score = Σ w × (2 × শেয়ার − 1) × 100 ÷ Σ w**, শুধু যে সেকশনগুলোর ডেটা আছে তাদের ওপর। প্রতিটি সেকশনের "points" যোগ করলে ঠিক Score হয়।

### ওজন (প্রাথমিক, `CONFIG.meter.weights`)
| ক্রম | সেকশন | ওজন | গতি (কোড থেকে) | কেন |
|---|---|---|---|---|
| 1 | VWAP & Value Area | 16 | ধীর | ৭টি factor, বেশিরভাগ জমা-হিসাব; দামের "গ্রহণযোগ্যতা", অন্য সেকশনে নেই |
| 2 | Order Flow & Absorption | 15 | ধীর | প্রতি সেকেন্ডের আক্রমণ ও absorption, স্বতন্ত্র তথ্য |
| 3 | Market Structure | 14 | ধীর-মাঝারি | swing গঠন; অল্প ঘটনায় shrinkage |
| 4 | Volume Intelligence | 12 | খুব ধীর | পুরো ক্যান্ডেলের taker buy % |
| 5 | Price Behavior | 12 | মাঝারি | From Low/High তাৎক্ষণিক, বাকিগুলো জমা-হিসাব |
| 6 | High & Low | 8 | মাঝারি, লাফায় | অল্প গণনা, Structure-এর সাথে আংশিক মিল |
| 7 | Wick | 7 | মাঝারি-দ্রুত | প্রতিটি নতুন high/low-এ বদলায় |
| 8 | Market Pressure | 7 | দ্রুত | ৫ মিনিটের rolling হিসাব |
| 9 | Momentum & Volatility | 5 | দ্রুত | ৩০s / ১m / ৫m blend |
| 10 | Order Book Liquidity | 4 | সবচেয়ে দ্রুত | তাৎক্ষণিক বুক; coverage < ৫০% হলে ০ |

**এই সংখ্যাগুলো পরিমাপ নয়, কোডের গঠন দেখে দেওয়া।** "ধীর = বেশি ওজন" একা যথেষ্ট নয়: ধীর সেকশন reversal-এ দেরিতে বদলায়, আর স্থির হলেই তথ্যবহুল হয় না। তাই চূড়ান্ত ওজন = **Skill × Persistence × Uniqueness**, যা `tools/measure-sections.mjs` মাপে (নিচে দেখুন)। ড্যাশবোর্ডে সেকশনের ক্রম এই ওজনের ক্রম (`SECTION_ORDER`), তাই ওজন বদলালে ক্রমও বদলায়।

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
| কাঁটা, Score (হাবে), Bias | Consensus Score; ক্যান্ডেলের প্রথম ১০ মিনিটে কাঁটা ঝাপসা |
| গেজের ওপর ছোট ত্রিভুজ ("ghost") | শুধু দ্রুত সেকশনের (Pressure, Momentum, Liquidity) স্কোর। কাঁটা এক দিকে আর ত্রিভুজ উল্টো দিকে থাকলে দিক বদল শুরু হতে পারে |
| বাইরের নিচে Bear % / Bull % | স্কোরের দিকনির্দেশক points-এর ভাগ |
| Bias-এর নিচে | "7/10 · 72% agree" (কয়টি সেকশন ও কত ওজন একমত); Balanced হলে "Bull 40% · Bear 35%" (লড়াই, নাকি শান্ত বাজার) |
| দুই পাশের Weight, Sections, Close Estimate কার্ড | ওই দিকে ঝোঁকা ওজনের %, সেকশনের সংখ্যা, অতীতের close-এর হার |
| হলুদের ওপর কালো % | Neutral close-এর ঐতিহাসিক হার |
| Fast sections, Momentum, Volume স্ট্রিপ | দ্রুত সেকশনের স্কোর; `m60` ও blend; ভলিউম, delta %, pace |
| Sections (ভাঁজ করা তালিকা) | ১০টি রঙিন ঘর ও প্রতিটি সেকশনের ওজন, Bull %, points; নাম ক্লিক করলে সেকশনে যায়; Coverage % |
| সতর্কতা লাইন | Waiting / "Only x% of the meter weight has data" / দ্রুত সেকশন উল্টো দিকে / Volatility expanding / Early in the candle |

### ছোট মিটারে যা দেখায় (Minimize করলে)
ছোট গেজ (কাঁটা ও ghost ত্রিভুজ), BIAS ও ⚠ (সতর্কতা থাকলে, hover করলে লেখা), Score, agreement, **১০টি ঘর** (ড্যাশবোর্ডের ক্রমে, বামে ভারী/ধীর, ডানে হালকা/দ্রুত), আর "Close est." লাল-হলুদ-সবুজ বার। বারটি আলাদা প্রশ্নের উত্তর দেয় (অতীতের অনুরূপ ক্যান্ডেল কীভাবে বন্ধ হয়েছিল) এবং স্কোরে মেশে না।

### ডেটা না থাকলে
| অবস্থা | আচরণ |
|---|---|
| প্রথম ৬০ সেকেন্ড | N/A, কাঁটা লুকানো |
| ১–১০ মিনিট | কাঁটা ঝাপসা, "Early in the candle" |
| কোনো সেকশন N/A | তার ওজন বাকিদের মধ্যে আনুপাতিক হারে ভাগ হয়; ঘর ধূসর |
| ওজনের ৬০%-এর কম ডেটা পেয়েছে | কাঁটা লুকানো, "Only x% of the meter weight has data" |
| বুক coverage < ৫০% | Liquidity-র ওজন ০ (`MIN_BOOK_COVERAGE`); ghost চলে Pressure ও Momentum দিয়ে |
| ±15-এর কাছে | Hysteresis: Bullish/Bearish হয় \|score\| ≥ 15 হলে, থাকে \|score\| < 10 না হওয়া পর্যন্ত |

নিয়ম:
- **এটি সম্ভাবনা নয়, বর্তমান অবস্থার বর্ণনা।**
- সেকশন তখনই একদিকে ঝোঁকে যখন তার Bull শেয়ার ৫৫% বা বেশি (Bull), ৪৫% বা কম (Bear) (`LEAN_BAND`)। এটা প্রদর্শনের পছন্দ, পরিসংখ্যানের ফল নয়।
- ডেটা না থাকলে `N/A`। ভুয়া 50/50 বা `undefined / NaN / null / Infinity` দেখানো হয় না।
- History-তে প্রতিটি checkpoint (15/30/45m) ও চূড়ান্ত রেকর্ডে `consensus` (নতুন মিটার) আর `strength` (পুরোনো স্কোর) দুটোই থাকে। Candle History-তে দুটোর hit-rate পাশাপাশি দেখায় ("meter 5/8, strength 4/8 right")। কয়েক সপ্তাহের তুলনায় নতুনটি খারাপ না হলে পুরোনোটা মুছে ফেলা যাবে।

### ওজন মাপা: `tools/measure-sections.mjs`
    node tools/measure-sections.mjs --days 30          # নিজের কম্পিউটারে, Binance-এ পৌঁছানো যায় এমন নেটওয়ার্কে

গত N দিনের প্রতিটি ঘণ্টা 1s kline থেকে একই `CandleSession` দিয়ে replay হয় (backfill-এর মতো), প্রতি ১০ সেকেন্ডে নমুনা নেওয়া হয়। ঘণ্টায় ৪টি request; ডাউনলোড `.measure-cache/`-এ রাখা হয়, তাই দ্বিতীয়বার চালালে আর ডাউনলোড লাগে না। প্রতিটি সেকশনের জন্য মাপা হয়:

| মাপ | সংজ্ঞা |
|---|---|
| Flip rate | প্রতি ১০ মিনিটে Bull থেকে Bear বা উল্টো (১–১০, ১০–২০, ২০–৪০, ৪০–৬০ মিনিট আলাদা) |
| Persistence | এখন যেদিকে, ১০ মিনিট পরেও সেদিকে থাকার সম্ভাবনা |
| Noise | Var(১ মিনিটের পরিবর্তন) ÷ (2 × Var); ০ = স্থির, ≈১ = শুধু noise |
| Skill | ১৫/৩০/৪৫ মিনিটে walk-forward log-loss লাভ, শুধু `z`-এর তুলনায় (৭০% fit, ৩০% অদেখা) |
| Correlation | প্রতিটি সেকশন বনাম অন্যগুলো, আর বনাম `z` (Spearman) |

ফলাফল: টেবিল আর `tools/measure-report.json`, যাতে প্রস্তাবিত ওজন থাকে (কোনো সেকশন ২৫%-এর বেশি নয়, skill ≤ ০ হলে ০)। নতুন মিটার ও পুরোনো Strength-এর skill-ও তুলনার জন্য থাকে। **অ্যাপ নিজে বদলায় না**: রিপোর্ট পড়ে `src/config.js`-এ হাতে বসাতে হয়। Liquidity মাপা যায় না, কারণ অতীতের order book REST-এ নেই, তাই তার ওজন যেমন আছে তেমন থাকে। নির্ভরযোগ্য সংখ্যার জন্য কমপক্ষে ৩০ দিন (প্রায় ৭০০ ক্যান্ডেল) ব্যবহার করুন।

## মূল প্রম্পটে যা সংশোধন করা হয়েছে
| প্রম্পটে ছিল | সমস্যা | এখন যা করা হয়েছে |
|---|---|---|
| সাইটে ঢুকলেই Always-on-top popup | ব্রাউজার ক্লিক ছাড়া এটি করতে দেয় না; মোবাইলে সাপোর্ট নেই | পেজের ভেতরের floating window নিজে খোলে; OS-level-এর জন্য **Pop out** বোতাম |
| সব percentage Open-এর ভিত্তিতে | Wick/Body/Volume অনুপাতে এটি অর্থহীন | দামের পরিবর্তন Open-ভিত্তিক; গঠন Range-ভিত্তিক; ভলিউম Total-ভিত্তিক |
| Bullish/Bearish/Neutral probability | Historical data ছাড়া সংখ্যাটি বানানো হয় | ১২০ দিনের ডেটা থেকে historical frequency + unseen-data Brier test |
| Volume Delta ও CVD | এক ক্যান্ডেলের মধ্যে দুটি একই জিনিস | Delta = এই ক্যান্ডেল; CVD = UTC দিনের শুরু থেকে |
| Max Up Move ও Highest Distance from Open | পুনরাবৃত্তি | একবার দেখানো হয় |
| Breakout (কোন লেভেল বলা নেই) | মাপা যায় না | আগের H1 ক্যান্ডেলের High/Low |
| Master Meter-এর Total Sell Risk, Strong Buy, Final Confirm ইত্যাদি | প্রজেক্টে এগুলোর ডেটা নেই; যোগ করলে একই তথ্য দুইবার গোনা হতো | বিদ্যমান ডেটা থেকে Strength, Sections ও Close Estimate কার্ড |

## নতুন ৪টি সেকশন (৮৬টি কার্ড)
সব হিসাব শুধু চলমান H1 ক্যান্ডেলের 1s bar ও লাইভ depth20 থেকে। আগের ক্যান্ডেলের ডেটা শুধু scale হিসেবে (median minute volume, ATR থেকে tolerance)। প্রতিটি analyzer প্রতি bar-এ O(1) কাজ করে (VWAP-এর value area: O(price level সংখ্যা), সাধারণত ৫০-এর কম)। ডেটা না থাকলে `N/A`।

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
**ডেটা উৎস:** বর্তমানের `depth20@1000ms` stream (নতুন endpoint নেই)। আগে শুধু top-20 যোগফল রাখা হতো; এখন `parseDepth()` প্রতিটি level পড়ে। অতীতের order book REST থেকে পুনর্গঠন করা যায় না, তাই হিসাবে থাকে শুধু সেই সেকেন্ডগুলো যখন পেজ খোলা ছিল (২৪ ঘণ্টার cache থেকে আগের visit-এর বুকও ফেরত আসে)। **Book Coverage** কার্ড দেখায় কত সেকেন্ড ও ক্যান্ডেলের কত %। Coverage ৫০%-এর কম হলে কার্ডে মান দেখা যায় কিন্তু সেকশনটি Bull/Bear Total ও Master Meter-এ বাদ যায় (`MIN_BOOK_COVERAGE`, `sectionBias.js`)। বুক না থাকলে পুরো সেকশন `N/A`।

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
| Bullish / Bearish BOS | শেষ swing high-এর ওপরে / swing low-এর নিচে close | 1s c | Bullish = Bull | T | Breakout আগের H1 ক্যান্ডেলের লেভেল; এটি এই ক্যান্ডেলের swing |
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
- Master Meter: `consensus.js` সেকশনের তালিকা ও ক্রম `CONFIG.meter.weights` থেকে নেয়, তাই ওজন, Sections কার্ড (x/10), agreement ও ±5 dead-zone দশটি সেকশনেই একইভাবে প্রযোজ্য।
- Candle Strength score: অপরিবর্তিত; কাঁটায় আর ব্যবহার হয় না, শুধু history-তে তুলনার জন্য রাখা হয়।
- Toggle, brief-এর `--fit`, ResizeObserver, stale অবস্থায় ঝাপসা, মোবাইল/Minimize/Pop out: একই কোড ও CSS।

## মাঝপথে খুললে: ২৪ ঘণ্টার cache
সার্ভার ছাড়া, ব্রাউজারের IndexedDB-তে (না পেলে memory-তে) রাখা হয়। ২৪ ঘণ্টার পুরোনো ডেটা নিজে মুছে যায়।

| কী | কীভাবে | ফাইল |
|---|---|---|
| Order book | প্রতিটি লাইভ বুক আপডেট (~১৫টি সংখ্যা) ২৪ ঘণ্টা রাখা হয়। রিলোড বা resync-এ 1s bar-এর সাথে সময়ক্রমে replay হয়, তাই আগের visit-এর বুক হারায় না। পেজ বন্ধ থাকার সময়ের বুক নেই, বানানোও হয় না। | `store/bookStore.js`, `replay()` in `candleSession.js` |
| Book Imbalance | ৫ সেকেন্ডের বেশি পুরোনো বুক "এখনকার" বুক হিসেবে ধরা হয় না। | `candleSession.js` |
| Checkpoint (15/30/45m) | replay-এ সেই সময়ের বুক দেখে; বুক না থাকলে `book:false` (History-তে "(no book)")। `z` ও `elapsedSec` রাখা হয়, তাই calibration পরে এলে probability পরে বসানো হয়, শুধু ক্যান্ডেলের আগের ঘণ্টার ডেটা দিয়ে (look-ahead নেই)। | `candleSession.js`, `history.js` |
| Calibration (১২০ দিন 5m) | cache থেকে সাথে সাথে চালু; ২৪ ঘণ্টার মধ্যে শুধু নতুন bar (সাধারণত ১টি request); ২৪ ঘণ্টা পর পুরোটা আবার। | `store/calibrationCache.js` |
| History | প্রথম লাইভ ক্যান্ডেলের আগের ২৪টি শেষ ঘণ্টা 1s kline থেকে background-এ পুনর্গঠন (~১০০ request, ধীরে), "rebuilt from exchange data" চিহ্নসহ। লাইভ রেকর্ড কখনো overwrite হয় না। | `data/backfill.js` |
| 1s-এর ভেতরে High আগে না Low | লাইভ bar এখন ট্রেড থেকে জানে (`hFirst`)। REST bar-এ শুধু যেসব সেকেন্ডে ক্রম touch/rejection বদলাতে পারে (দুই দিকে ≥ touchTol, extreme-এর কাছে), সেগুলো aggTrades দিয়ে যাচাই: প্রতি sync-এ সর্বোচ্চ ৩০, backfill-এ ঘণ্টায় ১০। বাকিগুলোতে আগের মতো অনুমান। | `data/tradeOrder.js` |

## সংজ্ঞা
- **ডেটা:** Binance Spot BTCUSDT (aggTrade, kline_1h, depth20, REST 1s klines)।
- **হিসাবের একক:** ১-সেকেন্ড বার। মাঝপথে খুললে বা সংযোগ কাটলে ওপেন থেকে আবার তৈরি হয়। ১ সেকেন্ডের ভেতরে High আগে না Low আগে: লাইভে জানা, REST bar-এ জরুরি সেকেন্ডগুলো যাচাই করা, বাকিগুলো অনুমান।
- **Tolerance** (ATR = ১৪ ঘণ্টার গড় true range): touch 3% ATR, leave 10%, rejection 20%, open cross 1%।
- **Momentum σ:** সরানো দূরত্ব ÷ ওই সময়ে স্বাভাবিক নড়াচড়া।
- **Neutral close:** |Close−Open| ≤ 0.15 × ঘণ্টার প্রত্যাশিত σ।
- **Strength score (পুরোনো, এখন শুধু history-তে তুলনার জন্য):** ৭টি factor, মোট weight ১০০: Price vs open 20, Taker volume delta 22, Momentum + acceleration 18, Time above/below 12, Wick rejection 12, Structure 10, Order book 6 (`src/engine/strength.js`)। weight-গুলো যুক্তিভিত্তিক পছন্দ, ডেটা দিয়ে optimize করা নয়। প্রথম মিনিটে বা যথেষ্ট ডেটা না থাকলে "Insufficient data"।
- **Section Bull/Bear:** প্রতিটি সেকশনের কার্ড-ফ্যাক্টরকে 0–১ Bull শেয়ারে রূপান্তর করে সমান ওজনে গড় (`src/engine/sectionBias.js`)। এটি সম্ভাবনা নয়। অল্প ঘটনার গণনায় shrinkage (`EVENT_PRIOR`)। হেডার সব factor দেখায়; মিটার ডুপ্লিকেট factor বাদ দেয় (`meter: false`)।
- **Probability:** `src/engine/probability.js`। এটি শুধু দূরত্ব, সময় ও volatility ব্যবহার করে; strength score ব্যবহার করে না।
- **Master Meter:** `src/engine/consensus.js` (ওজনযুক্ত স্কোর), `src/engine/masterBias.js` (মিটারের মডেল, DOM নেই) ও `src/ui/masterMeter.js` (আঁকা); সব সীমা ও ওজন `CONFIG.meter`-এ।

## সীমাবদ্ধতা
- History শুধু এই ব্রাউজারে থাকে (সর্বোচ্চ ১৬৮ ক্যান্ডেল); Export JSON দিয়ে ব্যাকআপ রাখুন।
- পেজ বন্ধ থাকা সময়ের ক্যান্ডেল history-তে যোগ হয় না।
- Order book spoof হতে পারে, তাই weight কম।
- Master Meter-এর ওজন এখনো প্রাথমিক (পরিমাপ নয়); `tools/measure-sections.mjs` চালিয়ে যাচাই করুন।
- MEXC বা অন্য এক্সচেঞ্জের দাম/ভলিউম আলাদা হতে পারে।
- কিছু দেশ/নেটওয়ার্কে Binance বন্ধ থাকতে পারে।
- Close Estimate ক্যালিব্রেশনের ডেটা লোড না হওয়া বা অল্প সংখ্যক অনুরূপ ঘটনা থাকলে `N/A` দেখায়।

## Service Worker
শুধু অ্যাপের ফাইল ক্যাশ হয় (network-first, অফলাইনে ক্যাশ)। মার্কেট ডেটা কখনো ক্যাশ হয় না। নতুন ফাইল যোগ করলে `sw.js`-এর `SHELL` তালিকায় যোগ করুন এবং `CACHE` সংস্করণ (বর্তমানে `btc-h1-v10`) বাড়ান। পুরোনো ফাইল আসতে থাকলে DevTools → Application → Service Workers → Unregister করুন।

## টেস্ট
`npm test` চালায় `tests/*.test.js`: `engine`, `cards`, `briefs`, `sectionBias`, `consensus`, `masterBias`, `masterMeter`, `sectionStats`, `persistence`, `regressions`, `newSections`। এর মধ্যে আছে:
- ডেটা না থাকলে `N/A`, দিক সঠিক কি না, গেজের সীমা, section lean-এর dead-zone।
- ওজনের মোট ১০০, ক্রম = ড্যাশবোর্ডের ক্রম, প্রতিটি factor একবার, shrinkage।
- উল্টো ক্যান্ডেলে হুবহু উল্টো স্কোর, N/A হলে renormalization, coverage ও বুক gate, hysteresis, দিক বদলের সতর্কতা।
- History-তে consensus ও strength দুটোই থাকে।
- পরিমাপের পরিসংখ্যান (flip rate, persistence, noise, Spearman, logistic skill, ওজনের প্রস্তাব) আর কৃত্রিম exchange দিয়ে পুরো `measure()`।
- `sw.js`-এর SHELL-এ `src/`-এর প্রতিটি ফাইল আছে কি না।
- ছোট কৃত্রিম DOM-এ মিটার আঁকা: কোনো error নেই, ভুল লেখা (undefined/NaN) নেই, ১০টি ঘর, কাঁটার কোণ। (চেহারা যাচাইয়ের জন্য আসল browser লাগে।)

## কাঠামো
    index.html, styles.css, sw.js, manifest.webmanifest, icon.svg
    src/data/       REST, WebSocket, 1s bar, sync
    src/session/    প্রতি ক্যান্ডেলের session ও baseline
    src/analyzers/  price, highLow, wick, volume, momentum, volatility, pressure,
                    orderFlow, liquidity, structure, vwap
    src/engine/     consensus, sectionBias, masterBias, probability, strength
    src/store/      events, history
    src/ui/         dashboard, cards, briefs, masterMeter, icons, format, floating window
    tools/          measure-sections.mjs (ওজন মাপা), sectionStats.js
    tests/          engine, cards, briefs, sectionBias, consensus, masterBias, sectionStats,
                    masterMeter, persistence, regressions, newSections
