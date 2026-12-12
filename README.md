# BTC Candle Intelligence: M15 · M5

> ⚠️ **সর্বস্বত্ব সংরক্ষিত: অনুমতি ছাড়া ব্যবহার সম্পূর্ণ নিষিদ্ধ**
>
> এই প্রজেক্টের সবকিছু (কোড, ডিজাইন, হিসাবের নিয়ম, ডকুমেন্ট) এবং এ থেকে তৈরি ওয়েব অ্যাপ [saddamfxtrader](https://github.com/saddamfxtrader)-এর একক সম্পত্তি। মালিকের আগাম লিখিত অনুমতি ছাড়া পুরো বা আংশিক **ব্যবহার, চালানো, কপি, পরিবর্তন, অন্য কাজে লাগানো বা বিতরণ** কপিরাইট আইনের লঙ্ঘন, যার জন্য অপসারণের নোটিশ (DMCA সহ) ও অন্যান্য আইনি ব্যবস্থা নেওয়া হতে পারে। GitHub-এ public থাকায় শুধু দেখা যায়; এতে ব্যবহারের কোনো অনুমতি পাওয়া যায় না। বিস্তারিত: [LICENSE](LICENSE)।
>
> **All rights reserved.** This project and the web app built from it are the sole property of saddamfxtrader. No one may use, run, copy, modify, reuse or distribute any part of it without the owner's prior written permission. Being public on GitHub does not make it free to use. See [LICENSE](LICENSE).

চলমান BTC/USDT M15 ক্যান্ডেলের দিক এক লাইনে, ট্রেডিং সেশনের কার্ড, আর একটি ভাসমান ছোট উইন্ডো (PiP)। শুধু ব্রাউজারে চলে: কোনো সার্ভার, build step, বাইরের লাইব্রেরি বা API key লাগে না।

## পেজে যা আছে
1. **M15 সেকশন**, এক লাইন: `M15 ▲ 62% ▕██████░░░░▏ 38% ▼`
   - পুরোনো ১০টি সেকশনের যে কার্ডগুলো দিক দেখাত (Up বা Down), সেগুলোর প্রতিটি একটি ভোট (`src/session/section.js`)।
   - Bullish/Bearish জোড়া কার্ড মিলে একটি ভোট: যেটি বড় সেটি জেতে; সমান হলে, একটি না থাকলে বা দুটিই ০ হলে ভোট নেই।
   - একক কার্ড ভোট দেয় নিজের চিহ্ন দিয়ে (সবুজ Up, লাল Down); ০ বা না থাকলে ভোট নেই।
   - **Up % = Up ÷ (Up + Down) × 100**, বাকিটা Down। ভোট না থাকলে বা ডেটা লাইভ না হলে `--%`।
2. **ট্রেডিং সেশন**: Asian, London ও New York-এর কার্ড, আপনার সময়ে, London–NY overlap সহ (আগের মতোই)।
3. **Pop out** বোতাম: ভাসমান উইন্ডো।
   - কম্পিউটারে (Document PiP) পুরো উইন্ডোটি আলাদা ভাসমান জানালায় যায়।
   - ফোনে একটি ছবি (video PiP) অন্য অ্যাপের ওপর ভাসে। তাতে শুধু:
     - M5 লাইভ ক্যান্ডেলস্টিক চার্ট,
     - তার নিচে M5-এর E/I কাঠামো: `E CH▲ BOS▲ · I CH▼ BOS▲` (External/Internal-এর শেষ CHoCH ও BOS-এর দিক),
     - M15 সেকশনের বার ও %, আর "M15"-এর ঠিক পাশে একটু ছোট করে M15 ক্যান্ডেল বন্ধ হতে কত সময় বাকি (মিনিট:সেকেন্ড, যেমন `M15 07:42 ▲ 62% ▕বার▏ 38% ▼`)।
   - ডেটা লাইভ না থাকলে ছবিটি ঝাপসা হয়।

## ডেটা
- Binance-এর public market-data (key ছাড়া): একটি WebSocket (aggTrade + depth20), আর REST।
- প্রতি ক্যান্ডেলে (M15 ও M5) দুটি REST অনুরোধ: নিজের ক্যান্ডেল আর আগের ৬০টি 1m bar। এগুলো ক্লোজের আগের মিনিটে আনা হয়, তাই নতুন ক্যান্ডেলের শুরুতে কিছু নামাতে হয় না।
- পেজ খোলার সময় চলতি ক্যান্ডেলের হারানো সেকেন্ডগুলো 1s kline দিয়ে পূরণ হয়; সেকেন্ড আর order book ব্রাউজারে (IndexedDB) ১৫ মিনিট রাখা থাকে, তাই রিলোডে আবার নামাতে হয় না।
- লাইভ সেকেন্ডে জানা থাকে আগে high না low হয়েছিল। পেজ খোলার সময় নামানো সেকেন্ডে তা দরকার হলে সেই সেকেন্ডের aggTrades দেখা হয় (প্রতি টাইমফ্রেমে সর্বোচ্চ ৩০টি, একসাথে ৪টি), আর উত্তরটি রেখে দেওয়া হয়।
- সব মিলিয়ে অনুরোধ খুবই কম, Binance-এর সীমার অনেক নিচে।

## চালানো (শুধু মালিকের জন্য)
ES module, তাই ফাইল ডাবল-ক্লিক করে খুললে চলবে না; একটি HTTP সার্ভার লাগে:

```bash
npm start
```

তারপর http://localhost:8080 খুলুন। GitHub Pages-এ রিপোজিটরির রুটে ফাইলগুলো দিলেই চলে।

টেস্ট (Node 20+):

```bash
npm test
```

## ফাইল
- `index.html`, `styles.css`: পেজ (সেকশনের লাইন, সেশন, Pop out)।
- `sw.js`, `manifest.webmanifest`, `icon.svg`: অফলাইন শেল ও আপডেট, অ্যাপ হিসেবে ইনস্টল।
- `src/config.js`: M15 ও M5-এর সেটিং।
- `src/main.js`: সব জোড়া লাগায়।
- `src/data/`: WebSocket, REST, 1s bar, প্রতিটি টাইমফ্রেমের ক্যান্ডেল।
- `src/store/`: IndexedDB-তে সেকেন্ড ও order book।
- `src/session/`: ক্যান্ডেল (`candleSession.js`), প্রেক্ষাপট, লেভেল, M15 সেকশন (`section.js`), ট্রেডিং সেশন।
- `src/analyzers/`: সেকশনের ভোটের মান (Price, High/Low, Wick, Volume, Momentum, Pressure, Order Flow, Liquidity, Structure, VWAP)।
- `src/ui/`: সেশন কার্ড, ভাসমান উইন্ডো, PiP-এর ছবি।
- `tests/`: `node --test`।
