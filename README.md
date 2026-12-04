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
3. **দশটি সেকশন, মোট ১৭১টি কার্ড**: Price Behavior (17), High & Low (10), Wick (16), Volume (14), Momentum & Volatility (16), Market Pressure (12), এবং নতুন Order Flow & Absorption (20), Order Book Liquidity (20), Market Structure (22), VWAP & Value Area (24)। প্রতিটির হেডারে Bull/Bear মোট, পাশে সংক্ষিপ্ত brief, আর শিরোনামে ক্লিক করলে সেকশন ভাঁজ হয়।
4. **Event Timeline** ও **Candle History** (Export JSON / Clear)।

Window: টানা, resize, Minimize, Maximize এবং **Pop out** (Document Picture-in-Picture) সমর্থিত। Minimize করলে লাইভ প্রাইস ও টাইমারের নিচে compact Master Meter থাকে।

## Market Master Meter
একটি অর্ধবৃত্তাকার গেজ (−100 … +100): বামে লাল (Bearish), মাঝে হলুদ (Balanced), ডানে সবুজ (Bullish)।

| অংশ | কী দেখায় | উৎস |
|---|---|---|
| কাঁটা, **Score** (কাঁটার গোল হাবের ভেতরে), **Bias** (BULLISH / BEARISH / BALANCED) | বর্তমান অবস্থা | `candleStrength()`-এর `net` ও `side`, কোনো বাড়তি হিসাব নেই |
| গেজের হলুদ অংশের ওপর কালো `%` | Neutral close-এর ঐতিহাসিক হার | `probability.neutral` |
| দুই প্রান্তের নিচে Bearish % ও Bullish % | Strength স্কোরের দিকনির্দেশক প্রমাণের ভাগ: `bear ÷ (bull + bear)` | `strength.bull`, `strength.bear` |
| দুই পাশের **Strength** কার্ড | Bull / Bear স্কোর (0–100) | `strength.bull`, `strength.bear` |
| দুই পাশের **Sections** কার্ড | দশ সেকশনের কয়টি ওই দিকে ঝুঁকে (যেমন 7/10; ডেটা নেই এমন সেকশন বাদ, তাই লাইভ বুক না থাকলে x/9) | `sectionBias()` |
| দুই পাশের **Close Estimate** কার্ড | অতীতে একই রকম অবস্থায় ক্যান্ডেল Red / Green-এ ক্লোজ হওয়ার হার | `probability.bear`, `probability.bull` |
| নিচের **Momentum**, **Volume** স্ট্রিপ | `m60` (σ) ও blend; মোট ভলিউম, delta %, pace | `momentum`, `volume` |
| সতর্কতা লাইন | "Early in the candle" (প্রথম ১০ মিনিট) বা "Volatility is expanding" | `volatility.regime`, `elapsedSec` |

নিয়ম:
- **এটি সম্ভাবনা নয়, বর্তমান অবস্থার বর্ণনা।** Score শুধু `candleStrength()` থেকে আসে। Sections, Close Estimate, Neutral % ও স্ট্রিপ সমর্থনকারী তথ্য, স্কোরে মেশে না, তাই কিছু দুইবার গোনা হয় না।
- Balanced = স্কোর ±15-এর মধ্যে (`SIDE_THRESHOLD`, `strength.js`)। গেজের রঙিন অঞ্চলও একই সীমা ব্যবহার করে।
- সেকশন তখনই একদিকে ঝোঁকে যখন তার Bull শেয়ার ৫৫% বা বেশি (Bull), ৪৫% বা কম (Bear)। এই ±৫ পয়েন্টের dead-zone একটি প্রদর্শনগত পছন্দ, পরিসংখ্যানগত ফলাফল নয় (`LEAN_BAND`, `masterBias.js`)।
- $, %, σ ও সংখ্যা কখনো যোগ বা গড় করা হয় না।
- ডেটা না থাকলে `N/A`, কাঁটা লুকানো। ভুয়া 50/50 বা `undefined / NaN / null / Infinity` দেখানো হয় না।
- সতর্কতা লাইনের উচ্চতা স্থির ও এক লাইনের, তাই লেখা আসা-যাওয়ায় মিটার নড়ে না।
- Candle Strength-এর বিস্তারিত বক্স, Close estimate বক্স ও "How the score is built" স্ক্রিন থেকে সরানো হয়েছে। ইঞ্জিনে হিসাব আগের মতোই চলে এবং মিটারের মান একই থাকে।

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
**ডেটা উৎস:** বর্তমানের `depth20@1000ms` stream (নতুন endpoint নেই)। আগে শুধু top-20 যোগফল রাখা হতো; এখন `parseDepth()` প্রতিটি level পড়ে। অতীতের order book REST থেকে পুনর্গঠন করা যায় না, তাই হিসাব শুরু হয় পেজ লাইভ হওয়ার পর থেকে; **Book Coverage** কার্ড দেখায় কত সেকেন্ডের বুক আছে। বুক না থাকলে পুরো সেকশন `N/A`, Master Meter-এ বাদ যায়।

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
- Master Meter: `masterBias.js` সেকশনের তালিকা `BIAS_FACTORS` থেকে নেয়, তাই Sections কার্ড (x/10), "x of y sections agree" ও ±5 dead-zone নতুন সেকশনেও একইভাবে প্রযোজ্য।
- Candle Strength score: অপরিবর্তিত, নতুন সেকশন যোগ হয় না।
- Toggle, brief-এর `--fit`, ResizeObserver, stale অবস্থায় ঝাপসা, মোবাইল/Minimize/Pop out: একই কোড ও CSS।

## সংজ্ঞা
- **ডেটা:** Binance Spot BTCUSDT (aggTrade, kline_1h, depth20, REST 1s klines)।
- **হিসাবের একক:** ১-সেকেন্ড বার। মাঝপথে খুললে বা সংযোগ কাটলে ওপেন থেকে আবার তৈরি হয়। ১ সেকেন্ডের ভেতরে High আগে না Low আগে, তা অনুমান করা হয়।
- **Tolerance** (ATR = ১৪ ঘণ্টার গড় true range): touch 3% ATR, leave 10%, rejection 20%, open cross 1%।
- **Momentum σ:** সরানো দূরত্ব ÷ ওই সময়ে স্বাভাবিক নড়াচড়া।
- **Neutral close:** |Close−Open| ≤ 0.15 × ঘণ্টার প্রত্যাশিত σ।
- **Strength score:** ৭টি factor, মোট weight ১০০: Price vs open 20, Taker volume delta 22, Momentum + acceleration 18, Time above/below 12, Wick rejection 12, Structure 10, Order book 6 (`src/engine/strength.js`)। weight-গুলো যুক্তিভিত্তিক পছন্দ, ডেটা দিয়ে optimize করা নয়। প্রথম মিনিটে বা যথেষ্ট ডেটা না থাকলে "Insufficient data"।
- **Section Bull/Bear:** প্রতিটি সেকশনের কার্ড-ফ্যাক্টরকে 0–১ Bull শেয়ারে রূপান্তর করে সমান ওজনে গড় (`src/engine/sectionBias.js`)। এটি সম্ভাবনা নয়। দশটি সেকশনেই একই নিয়ম; নতুন সেকশনও Strength score-এ যোগ হয় না (`strength.js` অপরিবর্তিত)।
- **Probability:** `src/engine/probability.js`। এটি শুধু দূরত্ব, সময় ও volatility ব্যবহার করে; strength score ব্যবহার করে না।
- **Master Meter:** `src/engine/masterBias.js` (হিসাব, DOM নেই) ও `src/ui/masterMeter.js` (আঁকা)।

## সীমাবদ্ধতা
- History শুধু এই ব্রাউজারে থাকে (সর্বোচ্চ ১৬৮ ক্যান্ডেল); Export JSON দিয়ে ব্যাকআপ রাখুন।
- পেজ বন্ধ থাকা সময়ের ক্যান্ডেল history-তে যোগ হয় না।
- Order book spoof হতে পারে, তাই weight কম।
- MEXC বা অন্য এক্সচেঞ্জের দাম/ভলিউম আলাদা হতে পারে।
- কিছু দেশ/নেটওয়ার্কে Binance বন্ধ থাকতে পারে।
- Close Estimate ক্যালিব্রেশনের ডেটা লোড না হওয়া বা অল্প সংখ্যক অনুরূপ ঘটনা থাকলে `N/A` দেখায়।

## Service Worker
শুধু অ্যাপের ফাইল ক্যাশ হয় (network-first, অফলাইনে ক্যাশ)। মার্কেট ডেটা কখনো ক্যাশ হয় না। নতুন ফাইল যোগ করলে `sw.js`-এর `SHELL` তালিকায় যোগ করুন এবং `CACHE` সংস্করণ (বর্তমানে `btc-h1-v8`) বাড়ান। পুরোনো ফাইল আসতে থাকলে DevTools → Application → Service Workers → Unregister করুন।

## টেস্ট
`npm test` চালায় `tests/*.test.js`: `engine`, `cards`, `briefs`, `sectionBias`, `masterBias`, `regressions`, `newSections` (নতুন ৪টি analyzer, Master Meter-এর x/10, পুরো ঘণ্টার গতি)। ডেটা না থাকলে `N/A`, দিক সঠিক কি না, গেজের সীমা, section lean-এর dead-zone ইত্যাদি এর মধ্যে আছে।

## কাঠামো
    index.html, styles.css, sw.js, manifest.webmanifest, icon.svg
    src/data/       REST, WebSocket, 1s bar, sync
    src/session/    প্রতি ক্যান্ডেলের session ও baseline
    src/analyzers/  price, highLow, wick, volume, momentum, volatility, pressure,
                    orderFlow, liquidity, structure, vwap
    src/engine/     strength, probability, sectionBias, masterBias
    src/store/      events, history
    src/ui/         dashboard, cards, briefs, masterMeter, icons, format, floating window
    tests/          engine, cards, briefs, sectionBias, masterBias, regressions, newSections
