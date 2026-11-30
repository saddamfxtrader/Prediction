# BTC H1 Candle Intelligence

চলমান BTC/USDT H1 ক্যান্ডেলের ওপেন থেকে ক্লোজ পর্যন্ত আচরণ বিশ্লেষণের ড্যাশবোর্ড। কোনো build step বা API key লাগে না।

## চালানো
ES module ব্যবহার করা হয়েছে, তাই ফাইল ডাবল-ক্লিক করে খুললে চলবে না। HTTP সার্ভার লাগবে:

    npm start        # http://localhost:8080
    npm test         # Node 20+

GitHub Pages-এ রিপোজিটরির রুটে ফাইলগুলো দিলেই চলবে।

## পুরোনো রিপোজিটরি থেকে মুছতে হবে
`app.js`, `indicators.js`, `signalEngine.js`, `style.css` (পুরোনো `index.html` প্রতিস্থাপিত হবে)।

## মূল প্রম্পটে যা সংশোধন করা হয়েছে
| প্রম্পটে ছিল | সমস্যা | এখন যা করা হয়েছে |
|---|---|---|
| সাইটে ঢুকলেই Always-on-top popup | ব্রাউজার ক্লিক ছাড়া এটি করতে দেয় না; মোবাইলে সাপোর্ট নেই | পেজের ভেতরের floating window নিজে খোলে; OS-level-এর জন্য **Pop out** বোতাম |
| সব percentage Open-এর ভিত্তিতে | Wick/Body/Volume অনুপাতে এটি অর্থহীন | দামের পরিবর্তন Open-ভিত্তিক; গঠন Range-ভিত্তিক; ভলিউম Total-ভিত্তিক |
| Bullish/Bearish/Neutral probability | Historical data ছাড়া সংখ্যাটি বানানো হয় | ১২০ দিনের ডেটা থেকে historical frequency + unseen-data Brier test |
| Volume Delta ও CVD | এক ক্যান্ডেলের মধ্যে দুটি একই জিনিস | Delta = এই ক্যান্ডেল; CVD = UTC দিনের শুরু থেকে |
| Max Up Move ও Highest Distance from Open | পুনরাবৃত্তি | একবার দেখানো হয় |
| Breakout (কোন লেভেল বলা নেই) | মাপা যায় না | আগের H1 ক্যান্ডেলের High/Low |

## সংজ্ঞা
- **ডেটা:** Binance Spot BTCUSDT (aggTrade, kline_1h, depth20, REST 1s klines)।
- **হিসাবের একক:** ১-সেকেন্ড বার। মাঝপথে খুললে বা সংযোগ কাটলে ওপেন থেকে আবার তৈরি হয়। ১ সেকেন্ডের ভেতরে High আগে না Low আগে, তা অনুমান করা হয়।
- **Tolerance** (ATR = ১৪ ঘণ্টার গড় true range): touch 3% ATR, leave 10%, rejection 20%, open cross 1%।
- **Momentum σ:** সরানো দূরত্ব ÷ ওই সময়ে স্বাভাবিক নড়াচড়া।
- **Neutral close:** |Close−Open| ≤ 0.15 × ঘণ্টার প্রত্যাশিত σ।
- **Strength score:** ৭টি factor, মোট weight ১০০ (`src/engine/strength.js`)। weight-গুলো যুক্তিভিত্তিক পছন্দ, ডেটা দিয়ে optimize করা নয়।
- **Probability:** `src/engine/probability.js`। এটি শুধু দূরত্ব, সময় ও volatility ব্যবহার করে; strength score ব্যবহার করে না।

## সীমাবদ্ধতা
- History শুধু এই ব্রাউজারে থাকে (সর্বোচ্চ ১৬৮ ক্যান্ডেল); Export JSON দিয়ে ব্যাকআপ রাখুন।
- পেজ বন্ধ থাকা সময়ের ক্যান্ডেল history-তে যোগ হয় না।
- Order book spoof হতে পারে, তাই weight কম।
- MEXC বা অন্য এক্সচেঞ্জের দাম/ভলিউম আলাদা হতে পারে।
- কিছু দেশ/নেটওয়ার্কে Binance বন্ধ থাকতে পারে।

## কাঠামো
    src/data/       REST, WebSocket, 1s bar, sync
    src/session/    প্রতি ক্যান্ডেলের session ও baseline
    src/analyzers/  price, highLow, wick, volume, momentum, volatility, pressure
    src/engine/     strength, probability
    src/store/      events, history
    src/ui/         dashboard, cards, floating window
