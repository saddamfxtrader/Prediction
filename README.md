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
3. **ছয়টি সেকশন, মোট ৮৫টি কার্ড**: Price Behavior, High & Low, Wick, Volume, Momentum & Volatility, Market Pressure। প্রতিটির হেডারে Bull/Bear মোট, পাশে সংক্ষিপ্ত brief, আর শিরোনামে ক্লিক করলে সেকশন ভাঁজ হয়।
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
| দুই পাশের **Sections** কার্ড | ছয় সেকশনের কয়টি ওই দিকে ঝুঁকে (যেমন 4/6) | `sectionBias()` |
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

## সংজ্ঞা
- **ডেটা:** Binance Spot BTCUSDT (aggTrade, kline_1h, depth20, REST 1s klines)।
- **হিসাবের একক:** ১-সেকেন্ড বার। মাঝপথে খুললে বা সংযোগ কাটলে ওপেন থেকে আবার তৈরি হয়। ১ সেকেন্ডের ভেতরে High আগে না Low আগে, তা অনুমান করা হয়।
- **Tolerance** (ATR = ১৪ ঘণ্টার গড় true range): touch 3% ATR, leave 10%, rejection 20%, open cross 1%।
- **Momentum σ:** সরানো দূরত্ব ÷ ওই সময়ে স্বাভাবিক নড়াচড়া।
- **Neutral close:** |Close−Open| ≤ 0.15 × ঘণ্টার প্রত্যাশিত σ।
- **Strength score:** ৭টি factor, মোট weight ১০০: Price vs open 20, Taker volume delta 22, Momentum + acceleration 18, Time above/below 12, Wick rejection 12, Structure 10, Order book 6 (`src/engine/strength.js`)। weight-গুলো যুক্তিভিত্তিক পছন্দ, ডেটা দিয়ে optimize করা নয়। প্রথম মিনিটে বা যথেষ্ট ডেটা না থাকলে "Insufficient data"।
- **Section Bull/Bear:** প্রতিটি সেকশনের কার্ড-ফ্যাক্টরকে 0–১ Bull শেয়ারে রূপান্তর করে সমান ওজনে গড় (`src/engine/sectionBias.js`)। এটি সম্ভাবনা নয়।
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
শুধু অ্যাপের ফাইল ক্যাশ হয় (network-first, অফলাইনে ক্যাশ)। মার্কেট ডেটা কখনো ক্যাশ হয় না। নতুন ফাইল যোগ করলে `sw.js`-এর `SHELL` তালিকায় যোগ করুন এবং `CACHE` সংস্করণ (বর্তমানে `btc-h1-v5`) বাড়ান। পুরোনো ফাইল আসতে থাকলে DevTools → Application → Service Workers → Unregister করুন।

## টেস্ট
`npm test` চালায় `tests/*.test.js`: `engine`, `cards`, `briefs`, `sectionBias`, `masterBias`। ডেটা না থাকলে `N/A`, দিক সঠিক কি না, গেজের সীমা, section lean-এর dead-zone ইত্যাদি এর মধ্যে আছে।

## কাঠামো
    index.html, styles.css, sw.js, manifest.webmanifest, icon.svg
    src/data/       REST, WebSocket, 1s bar, sync
    src/session/    প্রতি ক্যান্ডেলের session ও baseline
    src/analyzers/  price, highLow, wick, volume, momentum, volatility, pressure
    src/engine/     strength, probability, sectionBias, masterBias
    src/store/      events, history
    src/ui/         dashboard, cards, briefs, masterMeter, icons, format, floating window
    tests/          engine, cards, briefs, sectionBias, masterBias
