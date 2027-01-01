# Key লাইন, আট টাইল ও Breakout লাইন

**এটি এখন অ্যাপে আছে।** মালিক মকআপটি পছন্দ করেছেন, সাথে Breakout ও Fake Breakout-এর ফোঁটা ফোঁটা লাইনও চার্টে ফেরাতে বলেছেন, দুটিই M1 থেকে H4।

![Key লাইন, আট টাইল ও Breakout লাইন](../../docs/pip-key-line.png)

- **Key লাইন** আগের মতোই: বেগুনি কাটা লাইন, লেবেল (নাম, গুরুত্বের বিন্দু, অবস্থা, দাম, ৩০ মিনিটে ছোঁয়ার %), শেষ তিন M5 candle-এর পেছনের দেয়াল।
- **টাইল** M1, M5, M15 থেকে বেড়ে M1, M3, M5, M15, M30, H1, H2, H4। কোড: `src/data/absorbFeed.js`, `src/ui/absorbDraw.js`।
- **Breakout লাইন** (Break Watch) শুধু M5 থেকে বেড়ে M1 থেকে H4। কোড: `src/analyzers/breaks.js`, `src/data/breakFeed.js`, `src/ui/breakDraw.js`।
- মিটার, SMC, trendline, CHoCH/BOS ও range box যেমন ছিল তেমনই।

কীভাবে পড়বেন ও সীমাবদ্ধতা: মূল [`README.md`](../../README.md)-র "Level Absorption" ও "Break Watch" অংশে।

ছবিটি আবার আঁকতে: `node mockups/key-line/tools/pictures.mjs` (আসল অ্যাপ আসল বাজারের দুটি মুহূর্তে চালিয়ে; candle Binance থেকে নামে)।
