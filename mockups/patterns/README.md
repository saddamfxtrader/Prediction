# Head & Shoulders · Flag · Engulfing (M5) — পরীক্ষা ও নোট

> **অবস্থা:** মালিকের কথায় এবার কোনো মকআপ ধাপ নেই; ইঞ্জিন সরাসরি অ্যাপে। Double Top / Bottom-এর অনুমোদিত পরিকল্পনা মেনে: একই শ্যাম্পেন ভাষা, একই জীবনচক্র আর no-repaint নিয়ম, একসাথে একটিই ক্লাসিক প্যাটার্ন (Double আগে), মাপা দূরত্ব শুধু জ্যামিতি, গঠনরত অবস্থা রাখা, নতুন সিল করা hold-out-এ placebo পরীক্ষা।
> - ইঞ্জিন: `src/analyzers/headShoulders.js`, `src/analyzers/flags.js`, `src/analyzers/engulfing.js`।
> - আঁকা: `src/ui/patternDraw.js` (Head & Shoulders, Flag), `src/ui/engulfDraw.js` (Engulfing)।
> - ফিড: `src/data/patternFeed.js` (কোনটি দেখানো হয়; Double আগে)।
> - বিদ্যমান ফাইলে শুধু ছোট যোগ: `src/data/timeframeEngine.js`, `src/main.js`, `src/ui/pipDraw.js`, `sw.js`।
> - সব টেস্ট পাস: আগের ৩৩৪টি অপরিবর্তিত, আর নতুন ৫৪টি।

**এক লাইনে ফল:** তিনটিই বাজারের গঠন দেখায়, পূর্বাভাস নয়।
- প্রধান মাপে (নিশ্চিত হওয়ার পরে ±১ ATR, ৬০ মিনিট) কোনোটিই placebo-র চেয়ে ভালো নয়, development-এ বা hold-out-এ।
- তাই চার্টে কোনো Buy/Sell, entry, SL/TP বা "নির্ভরযোগ্য" দাবি নেই। পুরো সংখ্যা আর ব্যাখ্যা মূল `README.md`-তে।

---

## ক. ডেটা

| ডেটা | সময় | কোথা থেকে | কোথায় রাখা |
|---|---|---|---|
| Development | ২০২৬-০৩-০১ → ২০২৬-১২-১৮ (২৯৩ দিন) | Double-এর একই ডেটা (`mockups/doubles/tools/fetch-archive.mjs`) | `mockups/doubles/.data/dev.json` (git-এ নেই) |
| Hold-out | ২০২৫-০৩-০১ → ২০২৫-০৮-৩১ (১৮৪ দিন, ২৬৪,৯৬০টি M1, ফাঁক ০) | এই কাজের জন্য নতুন নামানো (`tools/fetch-holdout.mjs`) | `.sealed/holdout.json` (git-এ নেই), sha256 `data/sealed.json`-এ |

- দুটিই Binance BTCUSDT spot-এর ১ মিনিটের ক্যান্ডেল, পাবলিক আর্কাইভ থেকে (key ছাড়া)। শুধু পরীক্ষার জন্য; অ্যাপ এগুলো নামায় না।
- Double-এর hold-out (২০২৫-০৯ → ২০২৬-০২) একবার খোলা হয়েছে, তাই আর পরিষ্কার নয়। তাই নতুন সময়ের hold-out।
- M5 = পাঁচটি M1-এর পুরো দল (`mockups/doubles/lib/candles.js`-এর `group`)।

## খ. ধাপগুলো (যে ক্রমে হয়েছে)

1. **Hold-out নামানো ও সিল করা:** `node mockups/patterns/tools/fetch-holdout.mjs <zip রাখার ফোল্ডার>` → `.sealed/holdout.json` আর তার sha256 `data/sealed.json`-এ। এরপর ফ্রিজের আগে কোনো টুল এটি পড়েনি।
2. **ইঞ্জিন লেখা ও development-এ সংখ্যা দেখা:** `node mockups/patterns/tools/scan.mjs`। শুধু কতগুলো প্যাটার্ন আর কোন অবস্থায় শেষ হয়; ভাঙার পরে দাম কোথায় গেল, তা দেখা হয়নি। এর ওপর দুটি বদল:
   - Engulfing-এর বডি ০.৬ → ০.৮ ATR আর পা ১.৫ → ২ ATR (দিনে ৮.৫টি থেকে ৬টি)।
   - Flag-এর ব্যর্থ নিয়ম: ভাঙনের দামে ফেরা → ওপরের কিনারায় (তার ঢালে) ফেরা। আগের নিয়মে চারটি নিশ্চিত পতাকার তিনটিই কয়েক ডলারের ঝাঁকুনিতে "ব্যর্থ" হতো।
3. **পরিকল্পনা লেখা, ফল দেখার আগে:** `data/plan.json`। প্রশ্ন, প্রধান ও গৌণ মাপ, placebo, বাঁধা নিয়ম (তিনটি প্রধান পরীক্ষা, Bonferroni ৯৮.৩% CI), খরচ; আর আগে কী দেখা হয়েছে, তা খোলাখুলি।
4. **Development-এ পরীক্ষা:** `node mockups/patterns/tools/test.mjs` → `data/test-dev.json`। পরীক্ষার আগে placebo-র নিয়ম যাচাই: placebo-র লাইন ০ ATR সরালে তা ইঞ্জিনের নিজের নিশ্চিত হওয়া হুবহু দেয় (Head & Shoulders ৫০২/৫০২, তৃতীয় কাঁধে বাতিল ৭০টি বাদে; Flag ৯৬৮/৯৬৮)।
5. **ফ্রিজ:** `node mockups/patterns/tools/freeze.mjs` → `data/freeze.json`। তিনটি ইঞ্জিন, `range.js`, `structure.js`, ক্যান্ডেল দল করার কোড, পরীক্ষা আর পরিকল্পনার sha256।
6. **Hold-out একবার:** `node mockups/patterns/tools/holdout.mjs` → `data/holdout.json`। সিল আর ফ্রিজের hash না মিললে চলে না; দ্বিতীয়বার চালালে শুধু রাখা ফল দেখায়, hold-out আর পড়ে না।

## গ. ফল (সংক্ষেপে)

প্রধান মাপ: যে ক্লোজে অ্যাপ প্রথম "নিশ্চিত" দেখায় (Engulfing-এ তার নিজের ক্লোজ), সেখান থেকে ১২টি M5-এ আগে +১ ATR তার দিকে, নাকি আগে −১ ATR। ফারাক = আসল − placebo।

| ইঞ্জিন | Development: ফারাক [৯৮.৩% CI] | Hold-out: ফারাক [৯৮.৩% CI] | রায় |
|---|---|---|---|
| Head & Shoulders | −৩.৩ pp [−৮.৭, +২.৯] (২৪০টি) | −৩.৪ pp [−৯.০, +৩.৫] (১৮৯টি) | পূর্বাভাস নয় |
| Flag | −২.৯ pp [−৮.৪, +১.২] (৫৬০টি) | −১.৩ pp [−৭.৩, +৬.৭] (২৬৪টি) | পূর্বাভাস নয় |
| Engulfing | −০.২ pp [−৩.৪, +২.৯] (১,৭৩৬টি) | −০.২ pp [−৪.২, +৩.৭] (১,৩১৬টি) | পূর্বাভাস নয় |

প্রতিটি placebo আলাদা করে, ২:১ আর প্যাটার্নের নিজের পরিণতি: `data/test-dev.json`, `data/holdout.json`, আর মূল `README.md`।

## ঘ. যাচাই

| কী | কীভাবে | ফল |
|---|---|---|
| No-repaint | `node mockups/patterns/tools/repaint.mjs 1 --write` → `data/repaint.json`: development-এর প্রতিটি ক্লোজে শেষ ৯৯৯টি ক্যান্ডেল বনাম পুরো ইতিহাস | ৮৩,৩৮৬টি জানালা; Head & Shoulders ৫,৭০৯, Flag ১৪,৯০৯, Engulfing ২২,৭৬৩ বার তুলনা; অমিল ০, হারানো ০ |
| প্যাটার্ন না থাকলে ছবি হুবহু আগের মতো | `node mockups/patterns/tools/pixel-check.mjs` → `data/pixel-check.json`: `main`-এর `pipDraw.js` বনাম এখনকার, কী ছাড়া, null, ফাঁকা আর ভাঙা reading, তিন আকার, লাইভ ও ঝাপসা | ৫,৯৭৬টি ছবি, প্রায় ১০৪ কোটি পিক্সেল, ০ বাইট আলাদা; নিয়ন্ত্রণ: প্যাটার্নসহ ৭০টির ৭০টিই আলাদা |
| নতুন অনুরোধ নেই | `node mockups/patterns/tools/live.mjs 4` → `data/live.json`: আসল Chromium-এ লাইভ Binance ডেটায় পুরোনো আর নতুন অ্যাপ একসাথে | নতুনটি নতুন কোনো পথ, সংযোগ বা subscription চায়নি; চার্টে আসল গঠনরত Bull Flag এসেছিল |
| সময় | ঐ টুল, সাধারণ আর ৬ গুণ ধীর CPU-তে | প্রতি ক্যান্ডেলে Head & Shoulders ~১ ms, Flag ০.৩, Engulfing ০.২ (৬×: ২.৯, ২.২, ০.৮); প্রতি ফ্রেমে ~০.০০১ ms; আঁকায় +০ থেকে +০.৯ ms |

## ঙ. ছবি

- `node mockups/patterns/tools/find-moments.mjs` → `data/moments.json`: রাখা আসল ক্যান্ডেলে প্রতিটি ধরন আর অবস্থার মুহূর্ত।
- `node mockups/patterns/tools/shots.mjs <out.png> <key[:n]> ... [--before] [--css=260]`: সেই মুহূর্তগুলো অ্যাপের নিজের কোডে, দেখার জন্য।
- `png/00-before-after.png`: তিনটি আসল মুহূর্ত (Head & Shoulders Top নিশ্চিত, Bear Flag নিশ্চিত, Bearish Engulfing), প্রতি সারিতে বাঁয়ে আগের অ্যাপ, ডানে নতুন; `node mockups/patterns/tools/shots.mjs mockups/patterns/png/00-before-after.png hs-confirmed:1 flag-confirmed:1 eg-fresh:1 --before --w=860`।
- `node mockups/patterns/tools/make-docs.mjs`: `docs/pip-patterns.png`, `docs/pip-patterns-marks.png`, `docs/pip-engulfing.png`, `docs/pip-engulfing-marks.png`। আসল মুহূর্তের ছবি অ্যাপের আঁকার কোডে; চিহ্নের ছোট ছবি (`lib/legend.js`) বানানো ক্যান্ডেলে, কিন্তু অ্যাপের আসল `patternBack`/`patternFront`/`engulfBack` দিয়ে আঁকা।

## চ. ফাইল

- `png/`: আগে ও পরে।
- `data/`: ফল আর পরিকল্পনা (git-এ আছে)। `plan.json`, `sealed.json`, `freeze.json`, `test-dev.json`, `holdout.json`, `repaint.json`, `pixel-check.json`, `live.json`, `moments.json`।
- `tools/`: ওপরের সব টুল। `test.mjs` placebo-সহ পরীক্ষা (development আর hold-out দুটোতেই একই `run()`)।
- `lib/`: `pictures.js` (মুহূর্তের model), `legend.js` (চিহ্নের ছোট ছবি)।
- git-এ নেই (`.gitignore`): `.data/`, `.sealed/` (hold-out), `.pixel-check/`, `.live/` (ছবি আর বড় ফাইল)।
