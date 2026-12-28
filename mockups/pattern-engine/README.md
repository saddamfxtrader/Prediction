# PSC (Engine 32): কার্ডের তিন মকআপ ও ইঞ্জিনের পরিকল্পনা

ধাপ ১-এর কাজ, ইঞ্জিন তৈরির আগে। চার্ট ও অন্য সব কার্ড আসল মুহূর্তের (`data/moments.json`, Binance-এর public ক্যান্ডেল থেকে); **শুধু নতুন কার্ডের লেখা হাতে বসানো নমুনা** (`lib/sample.js`)।

`index.html`-এ সব নকশা, অবস্থা ও মাপ পাশাপাশি দেখা যায়। ছবির নাম: `png/নকশা-অবস্থা-মাপ.webp`। নকশা `A B C` (`0`: এখনকার অ্যাপ), অবস্থা `bull bear clash calm old wait`, মাপ `wide` (PiP), `tall` (সরু PiP), `board` (পেজ), `card` ও `slim` (শুধু কার্ড)।

## তিন নকশা

| | A সিঁড়ি (সাজেস্ট করা) | B দড়ি টানাটানি | C দামের রেল |
|---|---|---|---|
| Bullish | ![](png/A-bull-card.webp) | ![](png/B-bull-card.webp) | ![](png/C-bull-card.webp) |
| Bearish | ![](png/A-bear-card.webp) | ![](png/B-bear-card.webp) | ![](png/C-bear-card.webp) |
| দ্বন্দ্ব | ![](png/A-clash-card.webp) | ![](png/B-clash-card.webp) | ![](png/C-clash-card.webp) |
| প্যাটার্ন নেই | ![](png/A-calm-card.webp) | ![](png/B-calm-card.webp) | ![](png/C-calm-card.webp) |
| LIVE নয় | ![](png/A-old-card.webp) | ![](png/B-old-card.webp) | ![](png/C-old-card.webp) |
| সুবিধা | ঘর নড়ে না, বড় থেকে ছোট ক্রমে পড়া যায়, M5 সবচেয়ে বড় | দুই পক্ষের জোর ও দ্বন্দ্ব সবচেয়ে স্পষ্ট | Trigger ও Invalidation থেকে দামের দূরত্ব সবচেয়ে স্পষ্ট |
| অসুবিধা | দামের দূরত্ব শুধু সরু দাগে | ঘর জায়গা বদলায়, M5 ও তার নাম আলাদা জায়গায় | টাইমফ্রেমের লেখা সবচেয়ে ছোট |

**সাজেশন A:** ট্রেডার যেভাবে বড় টাইমফ্রেম থেকে ছোটটিতে নামেন, ঘরগুলো সেই ক্রমে সাজানো এবং কখনো জায়গা বদলায় না।

## জায়গা

`tools/pictures.mjs` প্রতিটি ছবির আগের ও পরের লেখা মেলায় (`data/lost.json`)। PiP-র ছবি এক সারি লম্বা হলে (1280×862 → 1280×941) কোনো নকশাতেই অন্য কার্ডের লেখা হারায় না, শুধু PSC-এর পুরোনো % টাইলটি সরে। মাপ একই রাখলে চওড়া PiP-তে চার্ট ১৭% নিচু হয় এবং ৪টি মুহূর্তের ২টিতে অন্য ইঞ্জিনের লেখা হারায়। এর জন্য `src/ui/videoPip.js`-এ এক লাইন বদলাতে হবে, তাই অনুমতি লাগবে।

## ইঞ্জিনের পরিকল্পনা

- **টাইমফ্রেম:** H4, H1, M30, M15, M5, M1। M3 ও H2 পাশের টাইমফ্রেমের একই চাল আবার দেখায়, তাই বাদ।
- **প্যাটার্ন (১৫):** Pin Bar, Engulfing, Morning/Evening Star, Inside Bar; Double, Triple, Head & Shoulders; Flag, Pennant, Triangle, Wedge; Compression, Breakout, Failed Breakout, Liquidity Sweep। প্রথম ১১টি পুরোনো Detector থেকে (না বদলে import), শেষ ৪টি PSC-এর নিজের।
- **বাদ:** Doji, Harami, Tweezer, Three Soldiers/Crows, Piercing/Dark Cloud, Kicker, Island, Abandoned Baby, Cup & Handle, Rounding, Harmonic, Diamond, Broadening। কারণ: গ্যাপ লাগে, স্পষ্ট পক্ষ নেই, চোখের আন্দাজে চেনা হয়, বা অন্যটির আরেক রূপ।
- **স্কোর (০–১০০, জেতার সম্ভাবনা নয়):** M5 প্যাটার্ন ৪০ (গড়ন × অবস্থা × টাটকা ভাব), প্রেক্ষাপট ২৫ (আগের চাল ১০, অবস্থান ১০, Volume ৫), টাইমফ্রেমের মিল ৩৫ (M15 ১৩, M30 ৬, H1 ৬, M1 ৬, H4 ৪; বিপরীত হলে বিয়োগ)।
- **দ্বন্দ্ব:** M15 বা বড় টাইমফ্রেম স্পষ্ট উল্টো হলে দিক নেই, স্কোর সর্বোচ্চ ৪৯।
- **জীবনচক্র:** তৈরি হচ্ছে → প্রস্তুত → নিশ্চিত / ব্যর্থ / মেয়াদ শেষ। নিশ্চিত শুধু বন্ধ ক্যান্ডেলে, পরে বদলায় না।

## যা তৈরি হলো: নকশা A

আসল অ্যাপ একই মুহূর্তে, আগে (`fbe2cf1`) ও পরে। ছবির নাম: `real/before|after-মুহূর্ত-মাপ.webp`; মুহূর্ত `bull bear clash calm hint` (চলতি ক্যান্ডেলের আভাস) `old` (LIVE নয়) `wait` (ডেটা আসার আগে), মাপ `wide tall board`।

| | আগে | পরে |
|---|---|---|
| Bullish, PiP | ![](real/before-bull-wide.webp) | ![](real/after-bull-wide.webp) |
| দ্বন্দ্ব, পেজ | ![](real/before-clash-board.webp) | ![](real/after-clash-board.webp) |

মকআপ থেকে যা বদলেছে: আভাস থাকলে বাক্সে `NOT YET`, দাম আটকে থাকলে `NO SIDE YET`। নিয়ম ও স্কোরের বিস্তারিত মূল `README.md`-এ।

## আবার আঁকা

```
node mockups/pattern-engine/tools/past.mjs       # আসল মুহূর্ত → data/moments.json
git worktree add ../before fbe2cf1               # মকআপের ছবি ইঞ্জিনের আগের অ্যাপের ওপর আঁকা
ROOT=../before node mockups/pattern-engine/tools/pictures.mjs   # সব ছবি → png/
node mockups/pattern-engine/tools/real.mjs . after mockups/pattern-engine/real            # আসল অ্যাপ, এখন
node mockups/pattern-engine/tools/real.mjs ../before before mockups/pattern-engine/real   # আগে
```
