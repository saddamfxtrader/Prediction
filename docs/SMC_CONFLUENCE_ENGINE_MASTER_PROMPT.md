# MASTER INSTRUCTION
# BTC Candle Intelligence: SMC Confluence Engine (M5)
### Structure · Liquidity · Order Flow · Imbalance · Location · M1 + M5 + M15 · একটি সিদ্ধান্ত

> **প্রথমেই পড়ো**
> 1. কাজ শুরু হবে **Phase 1** দিয়ে: প্রজেক্ট বিশ্লেষণ, খসড়া ইঞ্জিন, **৫টি UI Mockup** আর **তোমার নিজের সুপারিশের ১টি Mockup** (মোট ৬টি)।
> 2. আমি স্পষ্ট করে Design অনুমোদন আর কাজ শুরুর অনুমতি না দেওয়া পর্যন্ত `src/`, `tests/`, `README.md`, `sw.js`, `docs/` বদলাবে না।
> 3. **Backtest লাগবে না।** তবে প্রতিটি হিসাব যে SMC-র নিয়ম অনুযায়ী ঠিক, তার প্রমাণ লাগবে (Section 16)।
> 4. এই নির্দেশনার সাথে কোডের অমিল পেলে **কোডই সঠিক**। অমিলটি রিপোর্টে লিখবে।

---

## 1. তোমার ভূমিকা

তুমি একসাথে এই ভূমিকাগুলোতে কাজ করবে:
- Smart Money Concepts (SMC / ICT) বিশেষজ্ঞ, যিনি প্রতিটি ধারণাকে নির্ভুল, পরীক্ষাযোগ্য নিয়মে লিখতে পারেন।
- Multi-Timeframe Trading System Architect।
- JavaScript Engineer (Pure Function, Canvas, Performance)।
- UI/UX Designer, যিনি ভিড়ের চার্টে অল্প জায়গায় অনেক তথ্য দেখাতে পারেন।

**তোমার কাজ:** বিদ্যমান অ্যাপের কিছু না ভেঙে একটি পূর্ণাঙ্গ **SMC Confluence Engine** বানানো। এটি M1, M5 ও M15 পড়বে, আর ফল দেখাবে শুধু M5 চার্টে।

---

## 2. মূল ধারণা: ইঞ্জিনটি একটি ঘটনার ক্রম পড়বে

SMC মানে অনেক ফিচারের তালিকা নয়। SMC একটি **ক্রম**, যেখানে প্রতিটি ধাপ আগেরটির ওপর দাঁড়ায়:

```
① CONTEXT      M15 ও M5-এর কাঠামো কোন দিকে, দাম Premium না Discount-এ
② LIQUIDITY    কোন পক্ষের Liquidity নেওয়া হলো (Sweep / Inducement)
③ SHIFT        নেওয়ার পরে জোরালো চালে কাঠামো ঘুরল বা এগোল (Displacement + MSS / BOS)
④ RETURN       দাম সেই চালের রেখে যাওয়া POI-তে ফিরল (FVG / Order Block / Breaker / Demand-Supply)
⑤ TRIGGER      POI-র ভেতরে M1 একই দিকে ঘুরল
⑥ TARGET       ওই দিকে না-ছোঁয়া Liquidity আছে, পথে বড় বাধা নেই
```

এই ক্রমটিই ইঞ্জিনের মেরুদণ্ড। তিনটি কথা কখনো ভুলবে না:

1. **ক্রম উল্টো হলে তা Setup নয়।** Sweep-এর আগের CHoCH আর Sweep-এর পরের CHoCH এক জিনিস নয়। প্রতিটি ধাপের সময় মিলিয়ে দেখবে।
2. **উপস্থিতি মানেই প্রমাণ নয়।** চার্টে কোথাও একটি FVG আছে, এটি কোনো প্রমাণ নয়। FVG-টি বৈধ, ঠিক জায়গায়, আর দাম এখন সেখানে সাড়া দিচ্ছে: এটি প্রমাণ।
3. **একই ঘটনা দশ নামে এলেও একটি ঘটনা।** একটি জোরালো চাল একসাথে Displacement, FVG, Order Block, Demand Zone আর MSS তৈরি করতে পারে। এগুলোকে পাঁচটি স্বাধীন প্রমাণ ধরলে Score মিথ্যা হবে (Section 9)।

---

## 3. কী স্থির, কী তোমার হাতে

**আমার স্থির সিদ্ধান্ত** (বদলানোর প্রস্তাব দিতে পারো, অনুমতি ছাড়া প্রয়োগ নয়):
1. তিন টাইমফ্রেম: M1, M5, M15। ফল দেখাবে শুধু M5 চার্টে।
2. Signal পাঁচ রকম: `STRONG BUY` · `BUY` · `STRONG SELL` · `SELL` · `NO TRADE`।
3. দেখাতে হবে: Bullish %, Bearish %, `Matched / Total`, কয়টি Bullish আর কয়টি Bearish, কোনটি পক্ষে, কোনটি বিপক্ষে।
4. বিদ্যমান ইঞ্জিনের হিসাব, রং, লেখা, শব্দ কিছুই বদলাবে না। যা আছে তা **পড়ে ব্যবহার** করবে, নতুন করে বানাবে না।
5. নতুন Network Request, WebSocket, Library, Build Step বা API Key নয়।
6. সিদ্ধান্ত শুধু বন্ধ ক্যান্ডেল থেকে। Repaint নেই, ভবিষ্যতের ডেটা নেই।
7. চার্টে কম জায়গা, পরিষ্কার চেহারা।
8. Backtest ও লাভ দেখে মান বসানো (Optimization) নয়।

**তোমার হাতে** (যুক্তি লিখে):
- Section 7-এর সংজ্ঞাগুলো আরও ভালো করা, যদি SMC-র নিয়মে থাকে।
- শুরুর মান, ওজন আর সীমা (Appendix B)।
- দরকারি কিন্তু বাদ পড়া SMC ধারণা যোগ করার প্রস্তাব।
- ভেতরের কোডের গঠন, আর Mockup-এর নকশা।

**একটি বিশেষ অনুমতি:** এই প্রজেক্টের নিয়ম হলো প্রমাণ ছাড়া Buy, Sell বা % না দেখানো। মালিক হিসেবে আমি **শুধু এই ইঞ্জিনের জন্য** SMC-র নিয়মভিত্তিক Signal ও Confluence % দেখানোর অনুমতি দিচ্ছি। শর্ত: % মানে "কতগুলো SMC শর্ত মিলেছে", জেতার সম্ভাবনা নয়। README ও কোডের মন্তব্যে তা স্পষ্ট লেখা থাকবে, আর কোথাও Win Rate বা লাভের দাবি থাকবে না।

---

## 4. বিদ্যমান প্রজেক্ট: যাচাই করা তথ্য

`main`-এর commit `ddb2f36` থেকে নেওয়া। কাজ শুরুর আগে নিজে আবার মিলিয়ে নেবে।

**প্রযুক্তি**
- Vanilla JavaScript ES Modules, কোনো server বা build step নেই। Test: `npm test`, এখন **৮৩৪টি**, সব পাস।
- ভাগ: `src/analyzers/` (শুধু হিসাব, Pure), `src/data/*Feed.js` (কখন কোন ক্যান্ডেলে হিসাব হবে), `src/ui/*Draw.js` (Canvas), `src/main.js` (সব জোড়া লাগায়)।
- প্রতিটি ইঞ্জিনের সব সংখ্যা একটি `Object.freeze` করা ধ্রুবকে থাকে (`SCORE`, `MARKET`, `LIQUIDITY`, `HEAT`)।

**ডেটা (Binance Spot BTCUSDT, শেষ হওয়া ক্যান্ডেল)**

| টাইমফ্রেম | কোথায় | কতটা |
|---|---|---|
| M1 | `structures.state.M1.candles` | ৯৯৯টি, প্রায় ১৬.৬ ঘণ্টা |
| M5 | M5 ইঞ্জিনের `ctx.closed` (Volume সহ) | ৯৯৯টি, প্রায় ৩.৫ দিন |
| M15 | `structures.state.M15.candles` | ৯৯৯টি, প্রায় ১০.৪ দিন |

- ক্যান্ডেলে আছে `t, o, h, l, c, v, n, bv`। H1, H4 ও দিন লাগলে `groupCandles` (`src/analyzers/levels.js`) দিয়ে M15 থেকে বানানো যায়।
- M1 ও M15-এর শেষ ক্যান্ডেল আসে Close-এর ১ থেকে ৪ সেকেন্ড পরে। তিন টাইমফ্রেম এক মুহূর্তে মেলানোর নমুনা: `src/data/patternScoreFeed.js` ও `src/data/marketScoreFeed.js`।
- M5 ইঞ্জিনের নিজে বানানো শেষ ক্যান্ডেলের Open এক্সচেঞ্জের চেয়ে $০.০১ আলাদা হতে পারে। `patternScoreFeed.js` তাই শেষ M5 ক্যান্ডেল পাঁচটি M1 থেকে বানায়। তুমিও তা-ই করবে।

**ছবি আঁকা**
- `src/ui/pipDraw.js`-এর `drawPip` একটিই ছবি আঁকে; ভাসমান উইন্ডো (`videoPip.js`) আর পেজের চার্ট (`chartBoard.js`) দুটোই এটি ব্যবহার করে।
- ভাসমান উইন্ডো আসলে একটি ভিডিও: **সেখানে স্পর্শ কাজ করে না।** পেজের চার্টে আঙুলে Scroll ও Zoom হয়।
- উইন্ডোর মাপ: 16:9-এ ছবি ১২৮০×৮৬২, লাইনের উচ্চতা (`line`) প্রায় ৭৯ px; লম্বায় ৭২০×১৩৭৭। ফোনে আসল চওড়া মাত্র প্রায় ২৫৬ CSS px, তাই লেখা ছোট হলে পড়া যায় না।
- ছবির model না বদলালে আবার আঁকা হয় না (`sig = JSON.stringify([model, opts])`)। তাই model-এ শুধু গোল করা, স্থির মান যাবে।

**চার্টে এখনই যা আছে** (জায়গা খুব কম):
- ওপরের সারি: `M5`, Midline-এর `BUY` / `SELL` কার্ড, LIVE ব্যাজ, Market Score, সময়।
- বাঁয়ে: Footprint কলাম, Whale, Event টাইল; `VOL`, M1 ও M15-এর Trendline আর Range-এর সারি।
- ডানে ওপরে: Pattern Score (এখন সবসময় থাকে), Overheat, Draw on Liquidity (`BSL` / `SSL`), Close Odds টাইল। চারটি একসাথে থাকলে ওই সারিতে আর জায়গা প্রায় নেই। ডান কিনারায় Expected Move-এর দাগ ও Liquidity-র তির।
- ক্যান্ডেলের ওপর: Range-এর ঘর, E/I CHoCH ও BOS-এর লাইন, ADX-এর তিন লাইন, Key Level-এর বেগুনি লাইন, Trendline, Pattern, Engulfing, Break Watch, DIP ও ৫ মিনিটের সংকেতের ফলক।
- চার্টের নিচে চার সারি: FLOW, RSI, Trend, E/I।

**নামের ফাঁদ:**
- `model.smc`, `smcOf`, `smcLine`, `SMC_H` আগে থেকেই E/I লাইনের। নতুন key হবে আলাদা, যেমন `smcSignal`।
- `tests/smcStructure.test.js` ও `mockups/smc-score/` আগে থেকে আছে, অন্য কাজের।
- `BUY` / `SELL` শব্দ Midline-এ, `BUY SETUP` RSI-তে, `STRONG UP` ৫ মিনিটের সংকেতে আছে। তোমার Signal-এ তাই সবসময় `SMC` শব্দটি থাকবে।

---

## 5. প্রতিটি SMC ফিচার: এখন কোথায় আছে, কী করতে হবে

এটিই ফিচারের পূর্ণ তালিকা। **একটিও বাদ যাবে না।** শেষ কলাম বলে, ফিচারটি Section 9-এর কোন Condition-এ যাবে।

চিহ্ন: ✅ আছে, পড়ে নেবে · 🔶 আংশিক আছে, পাশে নতুন অংশ লাগবে · 🆕 নতুন

### Market Structure

| ফিচার | এখন | করণীয় | Condition |
|---|---|---|---|
| Internal Structure | ✅ `structure.js`, ৫ ক্যান্ডেলের fractal | `structureOf`, `fractalStructure` | 2, 4, 5 |
| External Structure | ✅ `structure.js`, ২১ ক্যান্ডেলের fractal | একই | 1, 3 |
| BOS, CHoCH | ✅ শুধু Close-এ ভাঙে | লেবেল কখনো নিজে বদলাবে না | 1–5 |
| Swing High / Low | ✅ `swingsOf`, `fractalStructure` | একই | 1–5 |
| ভাঙনের জীবন (টিকল, ফেল, Retest) | ✅ `structureScore.js`-এর `scoreAt(…, { detail: true }).ledger` | ভাঙনের মান জানতে পড়বে | 1–4 |
| MSS | 🆕 | CHoCH-এর উন্নত ধাপ, আলাদা ঘটনা নয় | 4, 5 |
| Protected High / Low | 🆕 (কোথাও export করা নেই) | Section 7.1 | 1, 3 |
| Strong / Weak High, Low | 🆕 | Section 7.1 | 1, 3, 9 |

### Liquidity

| ফিচার | এখন | করণীয় | Condition |
|---|---|---|---|
| BSL / SSL | ✅ `poolsOf` (M15-এর না-ছোঁয়া সুইং, ৫ দিন) | পড়বে | 6, 9 |
| EQH / EQL | 🔶 `levels.js`-এর ভেতরে, শুধু M15, export নেই | একই সীমায় (০.২৫ ATR) M5 ও M15-এর জন্য নিজে বের করবে | 6 |
| PDH / PDL | 🔶 `levels.js`-এর ভেতরে | `groupCandles` দিয়ে দিনের High / Low | 6 |
| PDH / PDL Sweep | 🆕 | Section 7.4 | 6 |
| Session High / Low | 🔶 সময় আছে `sessionInstances`-এ | High / Low নিজে বের করবে | 8 |
| Asian · London · New York Liquidity | 🆕 | কোন সেশন কার Liquidity নিল | 8 |
| Liquidity Sweep, Liquidity Grab | 🔶 `levels.js`-এর `track` (export নেই) | একই সীমা (০.১ ATR), ঘটনা হিসেবে রাখবে | 6, 7 |
| Inducement (IDM) | 🆕 | Section 7.4 | 7 |
| Internal ও External Liquidity | 🆕 | Dealing Range-এর ভেতর ও প্রান্ত | 6, 7, 9 |
| Draw on Liquidity (DOL) | ✅ `drawOnLiquidity` | লক্ষ্য ও জায়গা মাপতে পড়বে | 9 |

### Institutional Order Flow

| ফিচার | এখন | করণীয় | Condition |
|---|---|---|---|
| Bullish / Bearish Order Block | 🔶 `zonesOf`: শুধু M15, শুধু একটি কিনারার দাম, কোনো অবস্থা নেই | পুরো Zone ও জীবনচক্রসহ M5 ও M15 | 10, 11 |
| Breaker Block | 🔶 `BRK` আছে, কিন্তু Sweep হয়েছিল কি না দেখে না | Breaker ও Mitigation আলাদা করবে | 10, 11 |
| Mitigation Block | 🆕 | Section 7.3 | 10, 11 |
| Rejection Block | 🆕 | Section 7.3 | 12 |

### Fair Value ও Imbalance

| ফিচার | এখন | করণীয় | Condition |
|---|---|---|---|
| FVG | 🔶 `zonesOf`: শুধু M15, শুধু কাছের কিনারা | পুরো Zone ও জীবনচক্রসহ M5 ও M15 | 13, 14 |
| Inverse FVG (IFVG) | 🆕 | FVG-র পরের ধাপ | 13, 14 |
| Consequent Encroachment (CE) | 🆕 | FVG-র ৫০% | 13, 14 |
| Imbalance | 🆕 | FVG পরিবারের সাধারণ নাম, আলাদা করে গোনা নয় | 13, 14 |
| Volume Imbalance | 🆕 | Section 7.2-এর সতর্কতা দেখো | 14 |
| Liquidity Void | 🆕 | Section 7.2 | 15 |
| Displacement | 🆕 | Section 7.2 | 15 |

### Location, Supply-Demand, Support-Resistance

| ফিচার | এখন | করণীয় | Condition |
|---|---|---|---|
| Premium / Discount, Equilibrium (50%) | 🆕 | Section 7.5 | 16 |
| OTE, Fibonacci Confluence | 🆕 | একই মাপ থেকে, একবারই গোনা | 17 |
| Supply / Demand Zone, Strength | 🆕 (Base খুঁজতে `range.js` পড়া যায়) | Section 7.6 | 18 |
| Zone Mitigation, Zone Invalidation | 🆕 | সব Zone-এর এক নিয়ম, Section 7.3 | 10–14, 18 |
| Major S/R, Swing S/R | ✅ `levelFeed` / `boardsOf` | পড়বে | 19 |
| Role Reversal | ✅ Key Level-এর `BROKEN` → `RETEST` | পড়বে | 19 |
| Dynamic Support / Resistance | ✅ `trendlines.js` (`ctx.tl`) | পড়বে | 20 |

**পড়ার একটি ফাঁদ:** `doubleFeed`, `patternFeed` ও `trendlineFeed` শেষ কথা মনে রাখে। তাদের `value()` দ্বিতীয়বার ডাকলে চার্ট বদলে যায় (`marketScoreFeed.js`-এর মন্তব্য দেখো)। তাই অন্য Feed-এর জমা ফল পড়বে, বা একই Pure Function নিজে ডাকবে; `value()` নয়।

**বিদ্যমান `zonesOf` বদলাবে না।** Key Level সেটির ওপর চলে। নতুন Zone Engine আলাদা ফাইলে হবে। দুই জায়গার সংজ্ঞায় তফাত থাকলে README-তে লিখবে।

---

## 6. তিন টাইমফ্রেমের কাজ ও সময় মেলানো

| | ভূমিকা | কী দেয় |
|---|---|---|
| **M15** | প্রেক্ষাপট | মূল দিক, Dealing Range, বড় POI, বড় Liquidity |
| **M5** | মূল সিদ্ধান্ত | Sweep, MSS / BOS, POI, Signal |
| **M1** | ট্রিগার | POI-র ভেতরে ঘোরার নিশ্চয়তা, শুধু সময় ঠিক করতে |

**নিয়ম:**
1. **M1 একা কখনো দিক ঠিক করবে না।** M15 ও M5-এ Setup তৈরি না থাকলে M1-এর ঘোরা উপেক্ষা করবে।
2. **কখন হিসাব:** মূল হিসাব প্রতি M5 Close-এ একবার। Setup `ARMED` থাকলে শুধু Trigger দেখা হবে প্রতি M1 Close-এ। ক্যান্ডেলের মাঝখানে কিছুই বদলাবে না।
3. **এক মুহূর্ত T:** T-তে যে M1, M5 ও M15 ক্যান্ডেল শেষ হয়েছে, শুধু সেগুলো। চলতি M15 ক্যান্ডেলের High, Low বা Close কখনো M15-এর তথ্য হিসেবে নয়।
4. **জন্মের সময় (`born`):** প্রতিটি জিনিস সেই মুহূর্ত থেকে আছে, যখন তা **জানা গেছে**:
   - Swing: ডান পাশের ক্যান্ডেলগুলো বন্ধ হওয়ার পর (I-তে ২টি, E-তে ১০টি)।
   - FVG: তৃতীয় ক্যান্ডেল বন্ধ হওয়ার পর।
   - Order Block: যে ক্যান্ডেল কাঠামো ভেঙেছে, আর যেটিতে FVG জানা গেছে, দুটির পরেরটি বন্ধ হওয়ার পর। Order Block-এর নিজের ক্যান্ডেল থেকে নয়।
   - EQH / EQL: দ্বিতীয় Swing জানা যাওয়ার পর।
5. কোনো টাইমফ্রেমের ক্যান্ডেল না এলে আগের ফল সর্বোচ্চ এক মিনিট থাকবে, তারপর "জানা নেই"। আন্দাজ নয়।
6. পেজ Reload করলে একই ক্যান্ডেলে একই ফল আসবে।

---

## 7. SMC-র সংজ্ঞা ও হিসাব

SMC-র এক শব্দের একাধিক মানে চালু আছে। এই প্রজেক্টে নিচের মানে ধরা হবে। সব দৈর্ঘ্য ওই টাইমফ্রেমের **ঠিক আগের ক্যান্ডেল পর্যন্ত ATR(14)** দিয়ে মাপবে (`atrSeries`, `src/analyzers/range.js`)। নিচের উদাহরণ Bullish দিকের; Bearish হুবহু উল্টো।

### 7.1 Structure
- **BOS / CHoCH:** `structure.js` যা বলে তা-ই।
- **Protected Low:** শেষ Bullish BOS যে চালে হয়েছে, সেই চালের শুরুর সবচেয়ে নিচু দাম। এটি অক্ষত থাকা মানে Bullish কাঠামো অক্ষত।
- **Strong Low** = Protected Low। **Weak High** = ওই ট্রেন্ডের না-ভাঙা চূড়া, যা দাম পরে নিতে চাইবে, তাই এটি লক্ষ্য। Bearish-এ উল্টো: Strong High, Weak Low।
- **CHoCH-এর দুই মান:** এই অ্যাপের CHoCH ভাঙে সর্বশেষ Swing, সবসময় Protected Swing নয়। আসল ডেটায় মাত্র ৩৯–৪৯% CHoCH সত্যিকারের Protected Swing ভাঙে (`research/README.md`)। তাই আলাদা করবে:
  - `EARLY`: শুধু সর্বশেষ Swing ভেঙেছে। দুর্বল প্রমাণ।
  - `FULL`: Protected Swing-ও Close-এ ভেঙেছে। পূর্ণ প্রমাণ।
- **MSS:** যে CHoCH-এর ভাঙার চালে Displacement আছে **এবং** চালটি একটি FVG রেখে গেছে। আগে Liquidity Sweep হয়ে থাকলে সেটি সবচেয়ে ভালো মানের MSS। MSS একটি CHoCH-ই, দুবার গোনা যাবে না।
- **Whipsaw:** `run ≥ 2` হলে ওই কাঠামোর নির্ভরতা কমবে।

### 7.2 Displacement ও Imbalance
- **Displacement:** এক দিকের জোরালো চাল। একটি ক্যান্ডেলের body ≥ ১.৫ ATR আর body ÷ range ≥ ০.৬; অথবা একই দিকের পরপর সর্বোচ্চ ৩টি ক্যান্ডেলে মোট ≥ ২ ATR। শেষ Close চালের দিকের ৩০%-এর মধ্যে।
- **Bullish FVG:** ক্যান্ডেল ১-এর High < ক্যান্ডেল ৩-এর Low। ফাঁক ≥ ০.২৫ ATR, মাঝের ক্যান্ডেলের body ≥ ১ ATR। Zone = [ক্যান্ডেল ১-এর High, ক্যান্ডেল ৩-এর Low]।
- **CE:** FVG-র ঠিক মাঝ। Bullish FVG-তে ক্যান্ডেল CE-র ওপরে বন্ধ হলে FVG এখনো শক্ত, নিচে বন্ধ হলে দুর্বল।
- **IFVG:** Bullish FVG-র দূরের কিনারার নিচে **Close** হলে একই Zone তখন Bearish IFVG। Wick-এ হয় না। পরে কাছের কিনারার ওপারে আবার Close হলে IFVG-ও শেষ।
- **Volume Imbalance:** পাশাপাশি দুই ক্যান্ডেলের body-র মাঝে ফাঁক, কিন্তু Wick মিলেছে। **সতর্কতা:** BTC Spot ২৪ ঘণ্টা চলে, তাই এটি প্রায় ঘটেই না। ৪২ দিনে ০.০৫ ATR-এর বড় ফাঁক M5 ও M15-এ **একবারও** পাওয়া যায়নি, M1-এ ৩ দিনে ১ বার। হিসাব রাখবে, কিন্তু আলাদা Condition করবে না, আর না থাকলে জোর করে দেখাবে না।
- **Liquidity Void:** একটানা এক দিকের চাল ≥ ৩ ATR, যার ভেতরে উল্টো দিকের লেনদেন প্রায় নেই। কত % ভরেছে, তা রাখবে। দাম এর ভেতর দিয়ে দ্রুত যায়, তাই এটি বাধা নয়, পথ।

### 7.3 Order Flow Block, আর সব Zone-এর জীবনচক্র
- **Bullish Order Block:** জোরালো ওঠার ঠিক আগের শেষ Bearish ক্যান্ডেল (সর্বোচ্চ ৩ ক্যান্ডেল আগে)। তিনটি শর্তই লাগবে:
  1. পরের চালে Displacement আছে।
  2. চালটি কাঠামো ভেঙেছে (`structure.js`-এর BOS বা CHoCH)।
  3. চালটি FVG রেখে গেছে।

  Zone = ক্যান্ডেলটির Low থেকে High। মাঝ = Mean Threshold। আগে Liquidity Sweep হলে মান বাড়ে।
- **Breaker Block:** একটি Order Block ব্যর্থ হয়ে (দূরের কিনারার ওপারে Close) ভূমিকা উল্টেছে, **আর তার আগে ওই Block থেকে শুরু চাল Liquidity নিয়েছিল** (নতুন High বা Low করেছিল)।
- **Mitigation Block:** একই ঘটনা, কিন্তু চালটি Liquidity **নেয়নি** (Failure Swing)। মান Breaker-এর চেয়ে কম।
- **Rejection Block:** Liquidity Sweep-এর Swing-এ লম্বা Wick (range-এর ≥ ৫০% আর ≥ ০.৫ ATR)। Bullish Zone = [Low, body-র নিচের কিনারা]।

**জীবনচক্র, সব Zone-এর জন্য একই** (FVG, IFVG, OB, Breaker, Mitigation, Rejection, Supply, Demand):

| অবস্থা | মানে | কাজে লাগে? |
|---|---|---|
| `FRESH` | তৈরির পরে দাম আর ফেরেনি | হ্যাঁ, সবচেয়ে ভালো |
| `TAPPED` | দাম ঢুকেছে, কিন্তু মাঝের (৫০%) ওপারে কোনো Close হয়নি; Wick গেলে সমস্যা নেই | হ্যাঁ |
| `MITIGATED` | মাঝের ওপারে Close হয়েছে, দূরের কিনারা টিকে আছে | দুর্বল, একা যথেষ্ট নয় |
| `INVALID` | দূরের কিনারার ওপারে **Close** | না। নিয়ম মিললে উল্টো Zone জন্মায় (IFVG, Breaker, Mitigation) |
| `EXPIRED` | বয়স পেরিয়েছে (M5: ২৪ ঘণ্টা, M15: ৫ দিন) | না |

- যে ক্যান্ডেলে Zone তৈরি, সেই ক্যান্ডেল Zone-কে ছুঁতে পারে না।
- `MITIGATED` আর `INVALID` আলাদা জিনিস; চার্টেও আলাদা দেখাবে।
- FVG থাকা মানেই ভরসা নয়: ৪২ দিনে M5-এর বৈধ FVG-র **৮৮%** পরের ২৪ ঘণ্টায় উল্টো দিকে Close হয়ে শেষ হয়েছে। তাই অবস্থা ও প্রেক্ষাপট ছাড়া FVG গোনা যাবে না।

### 7.4 Liquidity
- **External Liquidity:** Dealing Range-এর প্রান্ত, PDH / PDL, শেষ হওয়া সেশনের High / Low, M15-এর EQH / EQL আর না-ছোঁয়া Swing।
- **Internal Liquidity:** Dealing Range-এর ভেতরের M5 Swing, M5-এর EQH / EQL, আর না-ভরা FVG।
- **Sweep বনাম ভাঙা:** ক্যান্ডেল বন্ধ হওয়ার মুহূর্তেই ঠিক হবে, পরে লেবেল বদলাবে না।

| ঘটনা | নিয়ম | মানে |
|---|---|---|
| **Grab** | Wick ≥ ০.১ ATR ওপারে, একই ক্যান্ডেল ভেতরে বন্ধ | Liquidity নেওয়া হয়েছে, দ্রুত ফেরত |
| **Sweep** | ১–২টি Close ওপারে, তারপর ভেতরে Close | Liquidity নেওয়া হয়েছে, দেরিতে ফেরত |
| **BREAK** | ≥ ০.৫ ATR ওপারে একটি Close, বা পরপর ৩টি Close | দাম ওপারে টিকেছে। এটি Sweep **নয়** |

  সীমাগুলো `levels.js` ও `range.js`-এর নিজের (`SWEEP_ATR`, `BREAK_MARGIN`, `BREAK_CLOSES`)। Grab ও Sweep একই পরিবারের একটি ঘটনা।
- `structure.js` যেকোনো Close-এ BOS বলে। তাই BOS-এর পরে দাম ৩ ক্যান্ডেলের মধ্যে ভেতরে ফিরলে, BOS লেবেল থাকবে, কিন্তু তোমার ইঞ্জিনে ওই ভাঙনের মান `FAILED` হবে আর একটি Sweep ঘটনা জন্ম নেবে, ফিরে আসার ক্যান্ডেল থেকে।
- **Inducement (IDM):** BOS-এর পরে POI-র **আগে** তৈরি হওয়া প্রথম ছোট Pullback-এর Low (Bullish-এ)। POI কাজের হয় IDM নেওয়ার পরে। IDM না নিয়েই দাম POI-তে এলে মান কমবে। অবস্থা: `NONE` · `WAITING` · `TAKEN`।
- **কার Liquidity নেওয়া হলো, তার মানে উল্টো:** SSL (নিচের) Sweep = Bullish প্রমাণ। BSL (ওপরের) Sweep = Bearish প্রমাণ।
- **Sweep-এর বয়স:** ২৪টি M5 ক্যান্ডেল পর্যন্ত, বয়সের সাথে জোর কমবে।
- **DOL লক্ষ্য, দিক নয়:** এই প্রজেক্টের মাপে Liquidity দামকে টানে না; কাছেরটি আগে ছোঁয় শুধু কাছে বলে (README, Draw on Liquidity)। তাই DOL দিয়ে মাপবে সামনে কত জায়গা আছে।
- **সেশনের গল্প:** London বা New York শুরুতে Asian Range-এর এক পাশ Sweep করে উল্টো দিকে গেলে, Sweep-এর উল্টো দিকের প্রমাণ। শনি ও রবিবার সেশন নেই, তাই তখন Neutral।

### 7.5 Location
- **Dealing Range:** ইচ্ছেমতো "শেষ N ক্যান্ডেল" নয়। Bullish M15 External কাঠামোয় = Protected Low থেকে তারপরের সবচেয়ে উঁচু High পর্যন্ত, বন্ধ ক্যান্ডেলে। Protected Low ভাঙলে Range শেষ, নতুনটি না হওয়া পর্যন্ত "জানা নেই"।
- **অবস্থান** = (Close − Low) ÷ (High − Low)। ০.৪৫-এর নিচে Discount (Buy-এর জায়গা), ০.৫৫-এর ওপরে Premium (Sell-এর জায়গা), মাঝে Equilibrium (কারও পক্ষে নয়)।
- **OTE:** শেষ M5 Displacement চালের ৬২%–৭৯% Retracement; ৭০.৫% সবচেয়ে ভালো। Fibonacci-র ৫০%, ৬১.৮% ও ৭৮.৬% **একই মাপ থেকে**, তাই এগুলো আলাদা প্রমাণ নয়; POI কোনো স্তরে পড়লে শুধু মান বাড়ে।

### 7.6 Supply ও Demand
- **Demand Zone:** ১–৬টি ছোট ক্যান্ডেলের Base (প্রতিটির body ≤ ০.৫ ATR), তারপর ওপরে Displacement। Zone = Base-এর সবচেয়ে নিচু Low থেকে সবচেয়ে উঁচু body। ধরন: Rally-Base-Rally বা Drop-Base-Rally।
- **Strength ১–৩:** বেরোনোর জোর, কাঠামো ভেঙেছে কি না, কতবার ছোঁয়া হয়েছে, Base কত ছোট।
- একই চাল থেকে Order Block আর Demand Zone দুটোই হলে সেটি **একটি** ঘটনা।

### 7.7 ঐচ্ছিক, শুধু প্রস্তাব হিসেবে
Phase 1-এ যুক্তিসহ বলতে পারো, অনুমতি ছাড়া যোগ নয়: SMT Divergence (ETH-এর M5 ক্যান্ডেল Midline ইঞ্জিন আগেই আনে), Power of Three (Accumulation → Manipulation → Distribution), Balanced Price Range, বড় ঘটনার (CPI, FOMC) সময় নতুন Signal বন্ধ রাখা (`eventClock.js`)।

---

## 8. Setup-এর দুটি মডেল

দুই মডেল একই ছয় ধাপ মানে, কিন্তু প্রেক্ষাপট আলাদা। দুটিকে মেশাবে না।

| ধাপ | **REVERSAL** (বড় Liquidity নিয়ে ঘোরা) | **CONTINUATION** (ট্রেন্ডের দিকে Pullback) |
|---|---|---|
| ① Context | Sweep হয়েছে M15 Dealing Range-এর প্রান্তের ২৫%-এর মধ্যে বা তার বাইরে; M15 এখনো উল্টো দিকে হতে পারে | M15 ও M5 External একই দিকে, Protected Swing অক্ষত |
| ② Liquidity | **External** Liquidity Sweep বাধ্যতামূলক | Internal Liquidity বা Inducement নেওয়া |
| ③ Shift | M5-এ MSS | M5-এ ট্রেন্ডের দিকে CHoCH বা BOS, Displacement সহ |
| ④ Return | ওই চালের FVG / OB / Breaker-এ ফেরা | M5 বা M15-এর POI-তে ফেরা |
| ⑤ Trigger | POI-তে M1 CHoCH বা MSS | একই |
| ⑥ Target | উল্টো প্রান্তের Liquidity | ট্রেন্ডের দিকে Weak High / Low |
| Location মাপার জায়গা | M15 Dealing Range | M5-এর শেষ চাল (M15 Range নয়) |

**সময়ের ক্রম বাধ্যতামূলক:** Sweep ≤ Shift < Return ≤ Trigger, প্রতিটি `born` ধরে। Shift হতে হবে Sweep-এর ১২টি M5 ক্যান্ডেলের মধ্যে, Return হতে হবে Shift-এর ২৪টির মধ্যে, Trigger হতে হবে POI ছোঁয়ার ৩০ মিনিটের মধ্যে।

---

## 9. Confluence Score

### 9.1 বিশটি Condition

প্রতিটি Condition একটি আলাদা প্রশ্ন। Section 5-এর প্রতিটি ফিচার এগুলোর কোনো একটিতে আছে।

| # | গ্রুপ | Condition | প্রশ্ন | ওজন |
|---|---|---|---|---|
| 1 | STRUCTURE | M15 External | মূল দিক কোনটি, Protected Swing অক্ষত? | 10 |
| 2 | STRUCTURE | M15 Internal | মাঝারি দিক কোনটি? | 4 |
| 3 | STRUCTURE | M5 External | M5-এর বড় দিক কোনটি? | 8 |
| 4 | STRUCTURE | M5 Internal / MSS | শেষ ঘোরা কোন দিকে, কতটা জোরালো? | 5 |
| 5 | STRUCTURE | M1 Shift | POI-তে M1 ঘুরেছে? | 3 |
| 6 | LIQUIDITY | External Sweep | বড় Liquidity নেওয়া হয়েছে? | 8 |
| 7 | LIQUIDITY | Inducement / Internal Sweep | POI-র আগের ফাঁদ নেওয়া হয়েছে? | 5 |
| 8 | LIQUIDITY | Session | কোন সেশন কার Liquidity নিল? | 4 |
| 9 | LIQUIDITY | Draw ও জায়গা | কোন দিকে লক্ষ্য ও জায়গা আছে? | 3 |
| 10 | ORDER FLOW | M15 Block | দাম বৈধ OB / Breaker / Mitigation-এ সাড়া দিচ্ছে? | 7 |
| 11 | ORDER FLOW | M5 Block | একই, M5-এ | 5 |
| 12 | ORDER FLOW | Rejection | Sweep-এর Wick-এ প্রত্যাখ্যান? | 3 |
| 13 | IMBALANCE | M15 FVG / IFVG | বৈধ, আর CE টিকেছে? | 5 |
| 14 | IMBALANCE | M5 FVG / IFVG | একই, M5-এ | 5 |
| 15 | IMBALANCE | Displacement | শেষ জোরালো চাল কোন দিকে? | 3 |
| 16 | LOCATION | Premium / Discount | M15 Range-এর কোন পাশে? | 7 |
| 17 | LOCATION | OTE / Fibonacci | M5 চালের ঠিক জায়গায়? | 5 |
| 18 | ZONES | Supply / Demand | বৈধ Zone-এ সাড়া? | 4 |
| 19 | ZONES | Major S/R ও Role Reversal | Key Level কার পক্ষে? | 4 |
| 20 | ZONES | Dynamic S/R | Trendline কার পক্ষে? | 2 |

ওজনের মোট ১০০। এগুলো SMC-র যুক্তিতে ঠিক করা, মেপে নয়। বদলাতে চাইলে Phase 1-এ **ফল দেখার আগে** যুক্তিসহ লিখবে।

### 9.2 প্রতিটি Condition কী বলে
- `d`: দিক, +১ Bullish, −১ Bearish, ০ কারও পক্ষে নয়।
- `r`: ০ থেকে ১, এখন কতটা নির্ভরযোগ্য (বৈধতা, অবস্থা, বয়স, প্রেক্ষাপট)।
- `state`: `BULL` · `BEAR` · `NEUTRAL` · `SHARED` · `MISSING`।
- `why`: ছোট কারণ, যেমন `SSL SWEPT 6 AGO`, `FVG MITIGATED`।
- `root`: যে ঘটনা থেকে এসেছে, যেমন `LEG:M5:<সময়>` বা `SWEEP:<দাম>:<সময়>`।

`r < ০.৩৫` হলে Condition-টি `NEUTRAL`: আছে, কিন্তু গোনার মতো নয়।

### 9.3 একই ঘটনা বারবার গোনা ঠেকানো
একই `root`-এর একাধিক Condition একই দিকে বললে: সবচেয়ে ভারীটি পুরো (`u` = ১), দ্বিতীয়টি অর্ধেক (`u` = ০.৫), তৃতীয়টি থেকে শূন্য আর অবস্থা `SHARED`। `SHARED` কখনো Matched-এ গোনা হবে না।

### 9.4 সংখ্যাগুলো
```
B = Σ w·u·r  (Bullish)        S = Σ w·u·r  (Bearish)        K = 15
Bullish % = 100 × (B + K) ÷ (B + S + 2K)        Bearish % = 100 − Bullish %
Evidence % = 100 × (B + S) ÷ (জানা Condition-এর মোট ওজন)
Total    = MISSING ছাড়া সব Condition
Matched  = এগিয়ে থাকা দিকের BULL (বা BEAR) সংখ্যা
Events   = Matched-এর ভেতরে আলাদা root-এর সংখ্যা
```
- `K` থাকায় অল্প প্রমাণে % ৫০-এর কাছে থাকে: একটিমাত্র Condition মিলে ৯০% দেখাবে না।
- Bullish, Bearish, Neutral (`SHARED` সহ) মিলে সবসময় Total হবে।
- জানা ওজন ৮০%-এর কম হলে কোনো % নয়, `--`।
- বাজার উল্টে দিলে (সব দাম আয়নায়) Bullish ও Bearish হুবহু জায়গা বদলাবে।
- সংখ্যাগুলো কোথা থেকে এলো, তার পূর্ণ খাতা দেবে একটি `explain()`।

---

## 10. Final Signal

**শুধু % দেখে কখনো Signal নয়।** আগে গেট, তারপর বাধা, তারপর Score।

### 10.1 গেট

| গেট | শর্ত (Buy) | BUY | STRONG BUY |
|---|---|---|---|
| G0 | ডেটা LIVE, জানা ওজন ≥ ৮০% | লাগবে | লাগবে |
| G1 | মডেল অনুযায়ী Context ঠিক | লাগবে | লাগবে, আর M15 External-ও Bullish |
| G2 | মডেল অনুযায়ী SSL Sweep বা IDM নেওয়া | লাগবে | লাগবে, **External** Sweep |
| G3 | Sweep-এর পরে Displacement সহ Shift | লাগবে | লাগবে, MSS বা `FULL` ভাঙন |
| G4 | দাম `FRESH` বা `TAPPED` POI-তে ফিরেছে, Zone টিকেছে | লাগবে | লাগবে |
| G5 | Location: Discount বা OTE | G5–G7-এর অন্তত **একটি** | লাগবে |
| G6 | POI-তে M1 Shift | ″ | লাগবে |
| G7 | লক্ষ্য পর্যন্ত জায়গা ≥ ২ × বাতিলের দূরত্ব | ″ | লাগবে |
| Score | Bullish % / Evidence % | ≥ ৬২ / ≥ ৩০ | ≥ ৭৫ / ≥ ৪৫ |
| Events | আলাদা ঘটনা | ≥ ৩ | ≥ ৫ |

**M15-এর উল্টো দিকে REVERSAL কখনো STRONG হবে না।**

Score-এর সীমা বেশি উঁচু নয়, ইচ্ছে করেই। একই `root` দুবার গোনা হয় না আর `r` সাধারণত ১-এর কম, তাই সবকিছু মিলে গেলেও Evidence মোটামুটি ৬৫%, আর Bullish প্রায় ৮৫%। এর বেশি চাইলে Signal কখনোই আসবে না।

### 10.2 বাধা (Veto): গেট পাস করলেও `NO TRADE`
- Shift-এর পরে M5-এ উল্টো দিকের MSS হয়েছে।
- উল্টো দিকের External Sweep আমাদেরটির চেয়ে **নতুন**।
- লক্ষ্যের পথে ১ × বাতিলের দূরত্বের মধ্যে M15-এর `FRESH` উল্টো POI।
- লক্ষ্যের Liquidity ইতিমধ্যে নেওয়া হয়ে গেছে।
- M5 ও M15 দুটোতেই Whipsaw (`run ≥ 2`)।

### 10.3 বিপরীত গুরুত্বপূর্ণ Condition-এর প্রভাব
গুরুত্বপূর্ণ: 1, 3, 6, 10, 16। এগুলোর একটি জোরালোভাবে (`r ≥ ০.৬`) বিপক্ষে থাকলে সর্বোচ্চ `BUY`, `STRONG` নয়। দুটি বিপক্ষে থাকলে `NO TRADE`। তারপরও Score-এ তাদের পুরো ওজন বিপক্ষে যাবে।

### 10.4 Signal-এর জীবনচক্র
```
NONE → WATCH → ARMED → BUY → STRONG BUY
         │        │       └──────┴→ REACHED · INVALID · EXPIRED
         └────────┴→ NONE (Setup ভেঙে গেলে)
```
- `WATCH`: Context ও Liquidity হয়েছে। `ARMED`: Shift ও POI তৈরি, শুধু ফেরা বা Trigger বাকি।
- চার্টে `WATCH` ও `ARMED` দুটোই **`NO TRADE`**, তবে সাথে বলে দেবে কী বাকি: `WAITS RETURN`, `WAITS M1 SHIFT`।
- **বাতিলের দাম:** Sweep-এর Low আর POI-র দূরের কিনারার মধ্যে যেটি নিচে, তার ০.১ ATR নিচে। ওই দামের ওপারে M5 Close হলে `INVALID`।
- **Signal চলাকালে উল্টো প্রমাণ:** 10.2-এর প্রথম দুটি বাধার কোনোটি নতুন করে এলে, বাতিলের দাম না ভাঙলেও Signal `INVALID` হবে, কারণসহ (যেমন `OPPOSITE MSS`)।
- **মেয়াদ:** Signal-এর পর ৬টি M5 ক্যান্ডেল। তারপর `EXPIRED`।
- **Setup-এর পরিচয়:** `মডেল : দিক : Sweep-এর root : Shift-এর সময়`। এক Setup থেকে একটিই Signal; পরে শুধু BUY থেকে STRONG BUY হতে পারে, উল্টোটা নয়।
- একবার দেওয়া Signal ইতিহাস থেকে মোছা যাবে না। ভুল হলে `INVALID` লেখা থাকবে।
- এক সময়ে একটিই সক্রিয় Signal। উল্টো Signal আসতে হলে নিজের পুরো ক্রম লাগবে।

### 10.5 কতবার Signal আসার কথা
গেটের কড়াকড়ি বোঝার জন্য একটি মোটা গোনা (BTCUSDT Spot, ২০ মে – ৩০ জুন ২০২৬, ৪২ দিন; শুধু M5-এর FVG-কে POI ধরে, লাভ-ক্ষতি দেখা হয়নি):

| ধাপ (দিনে গড়ে) | REVERSAL | CONTINUATION |
|---|---:|---:|
| Sweep | 7.0 | 18.6 |
| Context ঠিক | 7.0 | 9.0 |
| তারপর কাঠামো ভাঙল | 1.8 | 2.3 |
| Displacement ও FVG সহ | 1.0 | 1.1 |
| FVG-তে ফিরল | 0.64 | 0.71 |
| M15 Discount / Premium-ও ঠিক | 0.43 | 0.19 |
| M1-ও ঘুরল | 0.29 | 0.05 |

অর্থাৎ **সব শর্ত একসাথে চাইলে প্রায় ৩ দিনে ১টি Signal আসে।** এজন্যই `STRONG` পুরো ক্রম চায়, আর `BUY` / `SELL` মূল ক্রমের সাথে G5–G7-এর একটি। POI-র ধরন বাড়লে সংখ্যা বাড়বে। তুমি নিজের ইঞ্জিনে একই গোনা করবে (Section 16)। কোনো শর্ত কখনো না মিললে বা সবসময় মিললে সংজ্ঞায় ভুল আছে কি না দেখবে; **লাভ দেখে শর্ত বদলাবে না**।

---

## 11. Sound Alert

`src/ui/sound.js`-এর `Sound` class ও একই `Speaker` ব্যবহার করবে। পুরোনো শব্দের সুর ও আচরণ বদলাবে না।

- `BUY` ও `SELL`-এর আলাদা সুর, `STRONG`-এ আরও জোরালো রূপ। বিদ্যমান চার ধরনের সুরের সাথে গুলিয়ে যাবে না।
- বাজবে শুধু নতুন Signal-এর ক্যান্ডেল বন্ধ হওয়ার প্রথম মিনিটে, ডেটা LIVE থাকলে।
- একই Setup-এর Signal দ্বিতীয়বার বাজবে না। শুধু `BUY` থেকে `STRONG BUY` হলে আরেকবার।
- `NO TRADE`, `WATCH`, `ARMED`, `INVALID`, `EXPIRED`-এ শব্দ নেই।
- Reload বা সংযোগ ফিরলে পুরোনো Signal বাজবে না।
- **ফাঁদ:** `Sound.once()` শুধু সর্বশেষ key মনে রাখে। `STRONG` থেকে আবার `BUY` দেখালে সেটি নতুন ভেবে আবার বাজবে। তাই প্রতিটি Setup-এর সর্বোচ্চ বাজা ধাপ মনে রাখতে হবে।

---

## 12. চার্টে দেখানো

### 12.1 নীতি
1. **এক নজরে উত্তর:** ১ সেকেন্ডে বোঝা যাবে Signal কী। ৩ সেকেন্ডে বোঝা যাবে কেন, বা কী বাকি।
2. **যা চার্টে আছে তা আবার আঁকবে না।** CHoCH / BOS-এর লাইন, Key Level, BSL / SSL-এর তির, Range আগে থেকেই আছে। দরকার হলে শুধু সেদিকে ইশারা করবে।
3. **নতুন আঁকা সীমিত:** এক সময়ে সর্বোচ্চ একটি Bullish আর একটি Bearish POI (সবচেয়ে কাছের বৈধ), একটি Sweep-এর চিহ্ন, একটি Signal-এর চিহ্ন। বাকিরা হিসাবে থাকবে, ছবিতে নয়।
4. ক্যান্ডেলের মাপ কমবে না, দামের Scale নতুন Zone-এর জন্য বড় হবে না। POI চার্টের বাইরে হলে কিনারায় ছোট চিহ্ন।
5. `NO TRADE`-এ ইঞ্জিন শান্ত ও ম্লান থাকবে।

### 12.2 কী কী দেখা যাবে
- Signal, আর `NO TRADE` হলে কী বাকি।
- Bullish % ও Bearish %।
- `Matched / Total`।
- **বিশটি Condition-এর অবস্থা, খুব ছোট ২০ ঘরের সারিতে**: ছয় গ্রুপে ভাগ, সবুজ ▲, লাল ▼, ধূসর –, জানা নেই ফাঁকা। এতে কম জায়গায় সব ফিচারের অবস্থা দেখা যায়।
- M1 · M5 · M15 কোনটি কোন দিকে।
- সক্রিয় POI: ধরন, টাইমফ্রেম, অবস্থা (যেমন `M5 OB+FVG · TAPPED`)।
- Premium / Discount-এ দামের অবস্থান, খুব ছোট মাপকাঠিতে।
- Signal থাকলে বাতিলের দাম ও লক্ষ্যের দাম।

**পেজের চার্টে** SMC-র অংশে স্পর্শ করলে পূর্ণ তালিকা খুলবে: প্রতিটি Condition-এর নাম, দিক, কারণ, ওজন, কোনটি পক্ষে, কোনটি বিপক্ষে, আর Section 5-এর প্রতিটি ফিচারের অবস্থা। ভাসমান উইন্ডোতে স্পর্শ কাজ করে না, তাই সেখানে জরুরি সবকিছু না ছুঁয়েই দেখা যেতে হবে।

### 12.3 রং ও আকার
- Bullish `#22c58b`, Bearish `#ff5367`, লেখা `#eef1f7`, ম্লান `#8a93a6`, পটভূমি `#05070b` (`COLORS`, `pipDraw.js`)।
- আগে থেকেই ব্যবহৃত মানে: বেগুনি Key Level, নীল চলতি Range, অ্যাম্বার ট্রেন্ডের ঝুঁকি, টিল ও কোরাল Trend, কমলা Overheat।
- **ভাঙা Range-এর ঘর আগে থেকেই হালকা সবুজ বা লাল ভরাট।** তাই POI ভরাট বাক্স হলে গুলিয়ে যাবে। POI আঁকবে অন্যভাবে, যেমন পাশে সরু বন্ধনী আর দুটি হালকা কিনারা।
- রঙ-অন্ধ চোখের জন্য দিক সবসময় আকারেও বোঝাবে (▲ ▼)।
- লেখা `line`-এর ০.৩ গুণের কম নয়। চিহ্ন Canvas-এ আঁকা, ফন্টের অক্ষর নয়।
- DIP, DON'T CHASE বা ৫ মিনিটের ফলকের জায়গায় SMC কিছু আঁকবে না। দুটি একসাথে এলে কে কোথায় বসবে, Mockup-এ দেখাবে।

---

## 13. Mockup: ৫টি নকশা + তোমার সুপারিশ

**পাঁচটি সত্যিই আলাদা ধারণা চাই**, একই নকশার পাঁচ রং নয়। শুরুর দিক:

| | ধারণা | মূল কথা |
|---|---|---|
| **SM1 · Signal Line** | চার্টের নিচে RSI ও FLOW-এর মতো একটি নতুন সারি | বাঁয়ে Signal, মাঝে দুই %, ডানে ২০ ঘর। ক্যান্ডেলের জায়গা অক্ষত, ছবি এক সারি লম্বা |
| **SM2 · Corner Tile** | চার্টের এক কোণে একটি ছোট টাইল | সবচেয়ে কম জায়গা, চার্টে শুধু সক্রিয় POI। ডানে ওপরের সারি প্রায় ভরা, তাই কোন কোণে সত্যিই জায়গা আছে তা মেপে বাছবে |
| **SM3 · Condition Strip** | চার্টের তলায় ২০ ঘরের সরু ফিতা, দুই প্রান্তে % | সব ফিচার একসাথে দেখা যায় |
| **SM4 · Story Path** | ছয় ধাপের পথ: CONTEXT → LIQUIDITY → SHIFT → RETURN → TRIGGER → TARGET | কোন ধাপ হয়েছে, কোনটি বাকি, এক নজরে |
| **SM5 · Zone First** | তথ্য POI-র গায়ে লেখা | চোখ ক্যান্ডেল থেকে সরে না |
| **SMR · তোমার সুপারিশ** | ওপরের পাঁচটির সেরা অংশ মিলিয়ে, বা সম্পূর্ণ নতুন | কেন এটিই সেরা, মেপে দেখাবে |

**কীভাবে বানাবে**
- `mockups/smc-confluence/`-এ, প্রজেক্টের রীতিতে: `README.md`, `lib/`, `tools/`, `data/`, `png/`। নমুনা: `mockups/pattern-score/` ও `mockups/liquidity-draw/`।
- আসল `drawPip` দিয়ে, আসল BTCUSDT ক্যান্ডেলে। বাকি সব ইঞ্জিন চালু রেখে, যাতে আসল ভিড় দেখা যায়।
- Signal, % ও Condition আসবে **খসড়া ইঞ্জিনের হিসাব থেকে**, হাতে বসানো নয়। খসড়াটিও `mockups/smc-confluence/lib/`-এ থাকবে।
- ক্যান্ডেল নেবে ১৪ জুলাই ২০২৬-এর **আগের** দিন থেকে। পরের দিনগুলো প্রজেক্টের অন্য পরীক্ষার জন্য তোলা আছে।

**প্রতিটি নকশায় যা দেখাবে**
- ভাসমান উইন্ডো চওড়া (১২৮০×৮৬২) ও লম্বা (৭২০×১৩৭৭), পেজের চার্ট, আর ফোনের আসল ছোট মাপ (২৫৬ CSS px)।
- আটটি আসল মুহূর্ত: `STRONG BUY`, `BUY`, `STRONG SELL` বা `SELL`, `NO TRADE` (দুই পক্ষ সমান), `ARMED`, `INVALID`, সবচেয়ে ভিড়ের মুহূর্ত (DIP ও Pattern সহ), আর ডেটা নেই।

**তুলনার ছক:** চার্টের কত % ঢাকে · ক্যান্ডেলের উচ্চতা কত px কমে · সবচেয়ে ছোট লেখা কত · ২৫৬ px-এ পড়া যায় কি না · রঙ-অন্ধ পরীক্ষা · কোনো কিছুর ওপর পড়ে কি না · সুবিধা ও অসুবিধা।

আমাকে দেবে: ছয়টি নকশা পাশাপাশি একটি ছবিতে (`png/designs.png`), সুপারিশটি বড় করে (`png/best.png`), আর বাংলায় ছোট ব্যাখ্যা।

---

## 14. কোডের গঠন

প্রস্তাবিত ফাইল (Phase 1-এ চূড়ান্ত তালিকা দেবে):

| ফাইল | কাজ |
|---|---|
| `src/analyzers/smcContext.js` | Protected / Strong / Weak, `EARLY` / `FULL`, Displacement, MSS, Dealing Range, OTE |
| `src/analyzers/smcZones.js` | FVG, IFVG, OB, Breaker, Mitigation, Rejection, Supply / Demand; সবার এক জীবনচক্র |
| `src/analyzers/smcLiquidity.js` | Pool, EQH / EQL, PDH / PDL, সেশন, Grab / Sweep / BREAK, Inducement |
| `src/analyzers/smcConfluence.js` | ২০ Condition, `root`, Score, গেট, বাধা, Setup, `explain()` |
| `src/data/smcFeed.js` | কখন হিসাব হবে, তিন টাইমফ্রেম মেলানো, শেষ ফল রাখা |
| `src/ui/smcDraw.js` | অনুমোদিত নকশা আঁকা |
| `src/ui/sound.js` | শুধু নতুন একটি class যোগ |
| `src/main.js`, `src/ui/pipDraw.js` | অল্প কয়েক লাইন, জোড়া লাগাতে |
| `src/ui/videoPip.js`, `src/ui/chartBoard.js` | শুধু নতুন সারি বা স্পর্শের দরকার হলে |
| `sw.js` | নতুন ফাইল `SHELL`-এ যোগ, `CACHE`-এর সংখ্যা এক বাড়ানো |

**নিয়ম**
- `src/analyzers/`-এর কোড Pure: ঘড়ি, Network বা জমা অবস্থা নেই। ক্যান্ডেল ও সময় ঢুকবে, ফল বেরোবে।
- Setup-এর অবস্থাও ক্যান্ডেল থেকে আবার চালিয়ে বের হবে, যেমন `levels.js` শেষ ১২টি Close আবার চালায়। মেমরিতে জমা অবস্থার ওপর নির্ভর করলে Reload-এ ফল বদলে যাবে।
- সব সংখ্যা একটি frozen `SMC` ধ্রুবকে, প্রতিটির পাশে এক লাইনে কারণ।
- নতুন ইঞ্জিনের ফল Market Score বা অন্য কোনো ইঞ্জিনে যাবে না।
- `model.smcSignal` না থাকলে, বা ডেটা LIVE না হলে, ছবি আগের অ্যাপের **হুবহু** সমান হবে।
- **খরচ:** M5 Close-এ ২৫ ms-এর কম, M1 Close-এ ৩ ms-এর কম, প্রতি ৫০০ ms-এ শুধু জমা ফল পড়া।

**আউটপুটের গঠন** (উদাহরণ):
```js
{
  t: 1782000000000, signal: 'BUY', stage: 'SIGNAL', model: 'REVERSAL', setup: 'REVERSAL:1:SWEEP…:1781998500000',
  bull: 72, bear: 28, evidence: 48, matched: 11, total: 20, bullish: 11, bearish: 3, neutral: 6, events: 5,
  waits: null, invalid: 89120, target: 90480,
  tf: { M1: 1, M5: 1, M15: 0 },
  poi: { kind: 'OB', tf: 'M5', side: 1, lo: 89210, hi: 89355, state: 'TAPPED', with: ['FVG'] },
  conditions: [{ id: 6, group: 'LIQUIDITY', d: 1, r: 0.8, u: 1, state: 'BULL', why: 'PDL SWEPT 6 AGO', root: 'SWEEP:…' }, /* … ২০টি */],
}
```

---

## 15. যে ভুলগুলো হতে দেওয়া যাবে না

1. Swing, FVG বা Order Block-কে জানার আগেই ব্যবহার করা (Look-ahead)।
2. চলতি M15 ক্যান্ডেলকে শেষ হওয়া ধরে নেওয়া।
3. Close দিয়ে ভাঙাকে Sweep বলা, বা Wick-কে BOS বলা।
4. কাঠামো না ভেঙেই Order Block ধরা।
5. প্রতিটি CHoCH-কে MSS বলা।
6. Breaker ও Mitigation Block-কে এক করে ফেলা।
7. `MITIGATED` বা `INVALID` Zone-কে বৈধ POI ধরা।
8. Dealing Range "শেষ ৫০ ক্যান্ডেল" দিয়ে মাপা।
9. FVG + OB + Demand + Displacement-কে চারটি আলাদা প্রমাণ ধরা।
10. ক্রম না দেখে শুধু কয়টি মিলেছে গোনা।
11. `NO TRADE`-কে ব্যর্থতা ভাবা। বেশির ভাগ সময় `NO TRADE`-ই ঠিক উত্তর।
12. Signal বেশি আনার জন্য চুপচাপ শর্ত ঢিলা করা।
13. না থাকা ডেটাকে Neutral ধরা। Neutral মানে "দেখা হয়েছে, কারও পক্ষে নয়"; `MISSING` মানে "জানা নেই"।

---

## 16. শুদ্ধতার পরীক্ষা (Backtest নয়)

লাভ, Win Rate বা RR মাপবে না। প্রমাণ করবে হিসাব ঠিক:

1. **সংজ্ঞার টেস্ট:** Section 7-এর প্রতিটি ধারণার জন্য হাতে বানানো ছোট ক্যান্ডেল: একটি বৈধ, একটি প্রায়-বৈধ যা বাদ যাবে, আর প্রতিটি অবস্থার বদল।
2. **ভবিষ্যৎ না দেখার টেস্ট:** T পর্যন্ত ক্যান্ডেলে যা বলে, পরে আরও ক্যান্ডেল যোগ করলেও T-এর উত্তর হুবহু এক থাকবে। অন্তত ৩০০টি T-তে।
3. **আয়নার টেস্ট:** দাম উল্টে দিলে Buy হবে Sell, Bullish % হবে Bearish %।
4. **ক্রমের টেস্ট:** একই ঘটনাগুলো উল্টো ক্রমে সাজালে Signal আসবে না।
5. **দুবার না গোনার টেস্ট:** একটিমাত্র চাল দিয়ে `matched` ২-এর বেশি হবে না।
6. **গেট ও বাধা:** প্রতিটি গেট একা সরালে, আর প্রতিটি বাধা একা যোগ করলে কী হয়।
7. **স্বাধীন মিল:** FVG, OB, Sweep ও Protected Swing দ্বিতীয়বার আলাদা কোডে লিখে আসল ক্যান্ডেলে মেলানো, অমিল ০।
8. **জানালার টেস্ট:** ৯৯৯ আর ১৫০০ ক্যান্ডেলের ইতিহাসে এখনকার উত্তর এক।
9. **শব্দ:** একই Setup, উন্নতি, Reload, LIVE না থাকা, `STRONG` থেকে `BUY` দেখা।
10. **ছবি:** নতুন key ছাড়া হুবহু আগের ছবি; সব মাপে কোনো কিছুর ওপর না পড়া।
11. **আচরণ গোনা:** ৬ সপ্তাহের ক্যান্ডেলে প্রতিটি Condition কত % সময় Bullish, Bearish, Neutral; দিনে কয়টি `WATCH`, `ARMED`, `BUY`, `STRONG`; Buy ও Sell-এর অনুপাত। কোনো Condition সবসময় একই কথা বললে বা কখনো না বললে কারণ বের করবে।
12. **আসল অ্যাপে:** লাইভ ডেটায় অন্তত ৩০ মিনিট, এক্সচেঞ্জের নিজের ক্যান্ডেলের সাথে মিলিয়ে।
13. পুরোনো ৮৩৪টি টেস্ট পাস। কোনো টেস্ট মুছে, skip করে বা দুর্বল করে নয়।

---

## 17. কাজের ধাপ

### Phase 1: বিশ্লেষণ, খসড়া ও Mockup
`mockups/smc-confluence/` ছাড়া কিছুই বদলাবে না। দেবে:
1. **যাচাই রিপোর্ট:** Section 4 ও 5-এর তথ্য ঠিক আছে কি না, অমিল কী।
2. **চূড়ান্ত সংজ্ঞা, ওজন ও সীমা**, ফল দেখার আগে লেখা, প্রতিটির কারণসহ।
3. **খসড়া ইঞ্জিন**, আর তার Section 16-এর ১, ২, ৩, ১১ নম্বর পরীক্ষার ফল।
4. **৫টি Mockup + ১টি সুপারিশ**, তুলনার ছকসহ।
5. **ফাইলের তালিকা, খরচ ও ঝুঁকি।**
6. আমার সিদ্ধান্ত লাগবে এমন প্রশ্ন, প্রতিটির সাথে তোমার সুপারিশ।

তারপর **থামবে**।

### Phase 2: আমার অনুমোদন
আমি নকশা বাছব, বা কয়েকটি মেশাতে বলব। চুপ থাকা বা সাধারণ কথা অনুমোদন নয়।

### Phase 3: বাস্তবায়ন
অনুমোদিত নকশা ও ফাইলের মধ্যে থেকে। ক্রম: Context → Zones → Liquidity → Confluence → Feed → ছবি → শব্দ। প্রতিটি ধাপে টেস্ট পাস করিয়ে পরেরটি।

### Phase 4: যাচাই
Section 16-এর সব কটি।

### Phase 5: README ও Pull Request
- README-তে বাংলায় নতুন অংশ, অন্য ইঞ্জিনগুলোর রীতিতে: কীভাবে পড়তে হয়, প্রতিটি Condition-এর মানে, Signal-এর শর্ত, আর সীমাবদ্ধতা।
- `docs/pip-smc-confluence.png`।
- PR-এ থাকবে: কী যোগ হলো, টেস্টের ফল, আচরণ গোনার ফল, খরচ, আর যা করা যায়নি।

`LICENSE`, Copyright-এর নোটিশ আর `package.json`-এর author অপরিবর্তিত থাকবে।

---

## 18. সীমাবদ্ধতা: README-তে সৎভাবে যা থাকবে

- Confluence % মানে কতটা SMC শর্ত মিলেছে, **জেতার সম্ভাবনা নয়**। মালিকের সিদ্ধান্তে Backtest করা হয়নি, তাই লাভ হবে কি না জানা নেই।
- এই প্রজেক্টের আগের মাপে Key Level সরানো বা এলোমেলো দামের চেয়ে বেশি Bounce দেয়নি, একা Sweep-এর পরের ফল ছিল প্রায় ৫০%, আর Structure Score-এ FVG, Order Block ও Sweep যোগ করে লাভ পাওয়া যায়নি। এই ইঞ্জিন আলাদা, কারণ এটি একা কোনো ফিচার নয়, **ঘটনার ক্রম** দেখে। কিন্তু তাতে ফল ভালো হয় কি না, তা মাপা হয়নি।
- Liquidity দাম থেকে অনুমান। আসল Stop Order দেখা যায় না।
- ডেটা শুধু Binance Spot-এর।

---

## 19. কখন কাজ সম্পূর্ণ

সব কটি সত্য হলে তবেই:
- [ ] Section 5-এর প্রতিটি ফিচার হিসাবে আছে, আর তার অবস্থা দেখা যায়।
- [ ] Internal ও External, Sweep ও Break, Mitigated ও Invalid আলাদা।
- [ ] M1, M5 ও M15 এক মুহূর্তে মেলে; Look-ahead ও Repaint নেই।
- [ ] একই ঘটনা দুবার গুনে Score বাড়ে না।
- [ ] Signal শুধু ঠিক ক্রমে, সব গেট পার করে আসে।
- [ ] বিপরীত গুরুত্বপূর্ণ Condition Signal-কে কমায় বা আটকায়।
- [ ] শব্দ এক Setup-এ একবার, উন্নতিতে আরেকবার।
- [ ] ভাসমান উইন্ডোর ছোট মাপেও Signal, % ও `Matched / Total` পড়া যায়।
- [ ] ক্যান্ডেলের জায়গা কমেনি, কোনো কিছুর ওপর কিছু পড়েনি।
- [ ] পুরোনো ইঞ্জিন, ছবি ও টেস্ট অক্ষত; নতুন Network Request নেই।
- [ ] README-তে বাংলা ব্যাখ্যা ও সীমাবদ্ধতা আছে।

কোনোটি পূরণ না হলে তা স্পষ্ট বলবে। না চালানো টেস্টকে পাস বলবে না, অসম্পূর্ণ কাজকে সম্পূর্ণ বলবে না।

---

## 20. এখনই যা করবে

1. Repository পড়ো: `README.md`, `src/main.js`, `src/analyzers/{structure,structureScore,levels,liquidity,range,trendlines}.js`, `src/data/{structureFeed,patternScoreFeed,marketScoreFeed,levelFeed}.js`, `src/ui/{pipDraw,videoPip,chartBoard,sound}.js`, `src/session/tradingSessions.js`।
2. `npm test` চালিয়ে শুরুর অবস্থা লিখে রাখো।
3. **Phase 1** শেষ করো, আর রিপোর্ট ও ছয়টি Mockup দাও।
4. আমার অনুমোদনের জন্য থামো।

Repository দেখতে না পেলে আন্দাজে কিছু লিখবে না; আমাকে জানাবে।

**সর্বোচ্চ অগ্রাধিকার:** ফিচারের সংখ্যা নয়। প্রতিটি ধারণার সঠিক নিয়ম, তাদের ঠিক ক্রম, আর এমন একটি উত্তর যা অল্প জায়গায় এক নজরে বোঝা যায়।

---

## Appendix A · ছোট শব্দকোষ

| শব্দ | মানে |
|---|---|
| POI | Point of Interest: যে Zone-এ দামের সাড়া আশা করা হয় |
| Leg | এক দিকের একটি চাল, শুরু থেকে শেষ পর্যন্ত |
| Dealing Range | যে High ও Low-এর মধ্যে এখন লেনদেন হচ্ছে |
| `root` | যে মূল ঘটনা থেকে একটি প্রমাণ এসেছে |
| `born` | যে মুহূর্তে জিনিসটি প্রথম জানা গেছে |
| R / বাতিলের দূরত্ব | Signal-এর দাম থেকে বাতিলের দাম পর্যন্ত |

## Appendix B · শুরুর মান

⚙ চিহ্নের মানগুলো বিদ্যমান কোড থেকে নেওয়া, তাই কারণ ছাড়া বদলাবে না। বাকিগুলো SMC-র যুক্তিতে শুরুর প্রস্তাব।

| বিষয় | মান |
|---|---|
| Internal / External fractal | প্রতি পাশে ২ / ১০ ক্যান্ডেল ⚙ |
| ATR | Wilder ১৪ ⚙ |
| Displacement | body ≥ ১.৫ ATR, body ÷ range ≥ ০.৬; বা ≤ ৩ ক্যান্ডেলে ≥ ২ ATR |
| FVG | ফাঁক ≥ ০.২৫ ATR ⚙, মাঝের body ≥ ১ ATR ⚙ |
| OB খোঁজা | সর্বোচ্চ ৩ ক্যান্ডেল আগে ⚙ |
| EQH / EQL | ০.২৫ ATR-এর মধ্যে ⚙, ৪–৬০ ক্যান্ডেল দূরে ⚙ |
| Sweep | Wick ≥ ০.১ ATR ⚙ |
| BREAK | ≥ ০.৫ ATR ওপারে Close, বা পরপর ৩ Close ⚙ |
| Sweep কতক্ষণ প্রমাণ | ২৪ M5 ক্যান্ডেল |
| Sweep → Shift / Shift → Return | ≤ ১২ / ≤ ২৪ M5 ক্যান্ডেল |
| POI ছোঁয়া → M1 Trigger | ≤ ৩০ মিনিট |
| Zone-এর মেয়াদ | M5 ২৪ ঘণ্টা, M15 ৫ দিন |
| Equilibrium | ০.৪৫–০.৫৫ |
| OTE | ০.৬২–০.৭৯, সেরা ০.৭০৫ |
| Score | K ১৫; একই `root`: ১, ০.৫, ০ |
| BUY / STRONG BUY | Bullish ৬২% / ৭৫%; Evidence ৩০% / ৪৫%; Events ৩ / ৫ |
| Signal-এর মেয়াদ | ৬ M5 ক্যান্ডেল |

**এই মানগুলোতে ঘটনা কত ঘন ঘন ঘটে** (BTCUSDT Spot, ২০ মে – ৩০ জুন ২০২৬, দিনে গড়ে; M15-এ আগের ১১ দিন সহ; Displacement এখানে শুধু এক-ক্যান্ডেলের নিয়মে)। তোমার ইঞ্জিনের সংখ্যা এর কাছাকাছি না হলে কারণ খুঁজবে:

| | M1 | M5 | M15 |
|---|---:|---:|---:|
| Displacement | 148 | 14.8 | 4.0 |
| বৈধ FVG | 220 | 25.8 | 7.3 |
| যেকোনো তিন-ক্যান্ডেল ফাঁক | 544 | 77 | 23 |
| Internal CHoCH / BOS | 74 / 69 | 13.3 / 11.7 | 4.3 / 3.6 |
| External CHoCH / BOS | 19 / 17 | 3.7 / 3.1 | 1.1 / 0.9 |
| CHoCH-এ Displacement আছে (I / E) | 46% / 67% | 27% / 47% | 27% / 66% |
| CHoCH Protected Swing ভেঙেছে (I / E) | 46% / 49% | 39% / 43% | 38% / 41% |
