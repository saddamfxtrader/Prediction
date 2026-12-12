# BTC Candle Intelligence: M5

> ⚠️ **সর্বস্বত্ব সংরক্ষিত: অনুমতি ছাড়া ব্যবহার সম্পূর্ণ নিষিদ্ধ**
>
> এই প্রজেক্টের সবকিছু (কোড, ডিজাইন, হিসাবের নিয়ম, ডকুমেন্ট) এবং এ থেকে তৈরি ওয়েব অ্যাপ [saddamfxtrader](https://github.com/saddamfxtrader)-এর একক সম্পত্তি। মালিকের আগাম লিখিত অনুমতি ছাড়া পুরো বা আংশিক **ব্যবহার, চালানো, কপি, পরিবর্তন, অন্য কাজে লাগানো বা বিতরণ** কপিরাইট আইনের লঙ্ঘন, যার জন্য অপসারণের নোটিশ (DMCA সহ) ও অন্যান্য আইনি ব্যবস্থা নেওয়া হতে পারে। GitHub-এ public থাকায় শুধু দেখা যায়; এতে ব্যবহারের কোনো অনুমতি পাওয়া যায় না। বিস্তারিত: [LICENSE](LICENSE)।
>
> **All rights reserved.** This project and the web app built from it are the sole property of saddamfxtrader. No one may use, run, copy, modify, reuse or distribute any part of it without the owner's prior written permission. Being public on GitHub does not make it free to use. See [LICENSE](LICENSE).

ট্রেডিং সেশনের কার্ড, আর একটি ভাসমান ছোট উইন্ডো (PiP): BTC/USDT M5-এর লাইভ চার্ট ও E/I কাঠামো। শুধু ব্রাউজারে চলে: কোনো সার্ভার, build step, বাইরের লাইব্রেরি বা API key লাগে না।

## পেজে যা আছে
1. **ট্রেডিং সেশন**: Asian, London ও New York-এর কার্ড, আপনার সময়ে, London–NY overlap সহ।
2. **Pop out** বোতাম: ভাসমান উইন্ডো।
   - কম্পিউটারে (Document PiP) পুরো উইন্ডোটি আলাদা ভাসমান জানালায় যায়।
   - ফোনে একটি ছবি (video PiP) অন্য অ্যাপের ওপর ভাসে। তাতে শুধু:
     - M5 লাইভ ক্যান্ডেলস্টিক চার্ট,
     - তার নিচে M5-এর E/I কাঠামো: `E CH▲ BOS▲ · I CH▼ BOS▲` (External/Internal-এর শেষ CHoCH ও BOS-এর দিক; `src/analyzers/structure.js`)।
   - ডেটা লাইভ না থাকলে ছবিটি ঝাপসা হয়।

## ডেটা
- Binance-এর public market-data (key ছাড়া): একটি WebSocket (শুধু aggTrade), আর REST।
- প্রতি M5 ক্যান্ডেলে একটি REST অনুরোধ: শেষ ৩০০টি M5 ক্যান্ডেল (E/I কাঠামো ও চার্ট)। এটি ক্লোজের আগের মিনিটে আনা হয়, তাই নতুন ক্যান্ডেলের শুরুতে কিছু নামাতে হয় না।
- পেজ খোলার সময় চলতি ক্যান্ডেলের হারানো সেকেন্ডগুলো 1s kline দিয়ে পূরণ হয়; সেকেন্ডগুলো ব্রাউজারে (IndexedDB) ১০ মিনিট রাখা থাকে, তাই রিলোডে আবার নামাতে হয় না।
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
- `index.html`, `styles.css`: পেজ (সেশন, Pop out)।
- `sw.js`, `manifest.webmanifest`, `icon.svg`: অফলাইন শেল ও আপডেট, অ্যাপ হিসেবে ইনস্টল।
- `src/config.js`: M5-এর সেটিং।
- `src/main.js`: সব জোড়া লাগায়।
- `src/data/`: WebSocket, REST, 1s bar, টাইমফ্রেমের ক্যান্ডেল।
- `src/store/`: IndexedDB-তে সেকেন্ড।
- `src/session/`: চলতি ক্যান্ডেল (`candleSession.js`), প্রেক্ষাপট (E/I), ট্রেডিং সেশন।
- `src/analyzers/structure.js`: E/I কাঠামো (CHoCH / BOS)।
- `src/ui/`: সেশন কার্ড, ভাসমান উইন্ডো, PiP-এর ছবি।
- `tests/`: `node --test`।
