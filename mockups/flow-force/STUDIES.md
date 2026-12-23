# FLOW-এর গবেষণার তালিকা (১৪৭টি)

নতুন FLOW (Pullback Force Engine) বানানোর আগে যা পড়েছি। `mockups/rsi-pullback/STUDIES.md` আর `mockups/research-100/STUDIES.md`-এর কোনো উৎস এখানে আবার নেই (নাম ও লিংক মিলিয়ে দেখা)।

মান: **A** = ভালো জার্নাল, শক্ত তথ্য (৫৩টি) · **B** = মাঝারি (৫৭টি) · **C** = ছোট নমুনা, খসড়া বা শুধু দাবি (৩৭টি)।
"আমাদের ডেটায়" = M1 candle-এর `v bv n` দিয়ে করা যায় কি না: হ্যাঁ ৬৬, আংশিক ৫৫, না ২৬।

**কতটা পড়া, খোলাখুলি:** ১৩৩টির শুধু **সারাংশ** পড়েছি, পুরো লেখা নয়। ওয়েবের পাতার ১১টি পুরো, ৩টি আংশিক বা শুধু README। খোঁজার সময় ৯৬৭টি কাজের নাম এসেছে, বিষয় মিলিয়ে ৬২৮টি রেখেছি, তার ভেতর থেকে এই তালিকা।

পড়তে পারিনি, তাই তালিকায় নেই: Kaiko, nexusfi, medium-এর eliquinox, delphicalpha (টাকা দিয়ে পড়তে হয়), TradingView-এর Low Volume Pullback Detector।

## এক নজরে কী শিখলাম

1. **চাপ (delta) একই মুহূর্তের দাম ভালো বোঝায়, পরের দাম প্রায় বোঝায় না।** A মানের কাজগুলোতে আভাস টেকে কয়েক সেকেন্ড থেকে কয়েক মিনিট। কড়া পরীক্ষায় (বহু চেষ্টার ভাগ্য বাদ দিয়ে) মুদ্রাবাজার ও BTC-তে তা মিলিয়ে গেছে।
2. **একই বড় volume-এর দুই অর্থ।** খবরের জোরে হলে নড়াচড়া চলে, শুধু চাপ সামলানোর হলে ফেরে (Campbell-Grossman-Wang ১৯৯৩ বনাম Llorente ও অন্যরা ২০০২)। তাই volume একা নয়, দামের ফলের সাথে পড়তে হবে।
3. **খবর ছাড়া চাপের প্রভাব পুরো মিলিয়ে যায়** (Bitcoin, দশ লাখ order)। জানা লোক limit order-এ চুপচাপ কেনে, তখন মাপক উল্টো "শান্ত" দেখায়। আপনার ধারা ৫-খ-র সূত্রের তাত্ত্বিক ভিত্তি এটাই।
4. **ট্রেডের সংখ্যা মাপের চেয়ে বেশি কথা বলে,** কিন্তু সেটা অস্থিরতার কথা, দিকের নয়।
5. **VPIN জাতীয় মাপক volume ও অস্থিরতার বাইরে নতুন কিছু দেয় না** (দুটি স্বাধীন কাজ), crypto-তে আগে থেকে নিবন্ধিত পরীক্ষাতেও কৌশল হিসেবে টেকেনি।
6. **VSA ও Wyckoff-এর নাম করা candle-গুলোর পক্ষে মাপা প্রমাণ প্রায় নেই।** যে দুজন সৎভাবে মেপেছেন, দুজনেই কিছু পাননি।
7. **Volume-এর স্বাভাবিক মাপ ঘণ্টা ধরে বদলায়,** আর Bitcoin ETF আসার পর ছাঁচটাই বদলেছে। তাই স্বাভাবিকটা সাম্প্রতিক দিন থেকেই নিতে হবে।
8. **Futures সাধারণত আগে নড়ে, spot পরে।** তাই Futures আলাদা করে মাপা হলো।

## বাছাই করা ১৫টি কৌশল

একই ধারণার ভিন্ন নাম এক করে, একে অপরের থেকে আলাদা এই ১৫টি পরীক্ষায় গেছে (`data/plan.json`, মোট ৯৮টি প্রমাণ, `lib/evidence.js`):

| # | কৌশল | কোন নামগুলো এক করা হলো | কী মাপে |
| --- | --- | --- | --- |
| ১ | Pullback-এ শুকানো (`dry`) | Dry-up, Low-volume pullback, No Supply, Weis wave | Pullback-এর volume ÷ ধাক্কার volume |
| ২ | Effort বনাম Result (`result`) | VSA, Wyckoff | প্রতি একক volume-এ কতটা নামল |
| ৩ | Pullback-এর delta (`delta`) | Order imbalance, OFI | উল্টো পক্ষ কতটা আগ্রাসী |
| ৪ | CVD বনাম দাম (`cvd`) | CVD divergence, hidden divergence | চাপ কতটা ফেরত গেল, দাম কতটা |
| ৫ | শুষে নেওয়া (`absorbed`) | Absorption, iceberg | চাপ যা বোঝায় না, দামের সেই অংশ |
| ৬ | Price impact (`impact`) | Kyle's λ, Amihud | একই চাপে দাম কত নড়ে, বাড়ছে না কমছে |
| ৭ | ফেরার candle (`turn`) | Delta flip, ধারা ৫-খ-র সূত্র | ফেরার candle-এর volume, delta, ফল |
| ৮ | M1-এর ক্রম (`inside`) | Footprint-এর বদলে | চাপ কখন উল্টাল |
| ৯ | ট্রেডের মাপ ও সংখ্যা (`size`) | Stealth trading, trade intensity | কারা আছে |
| ১০ | একতরফা প্রবাহ (`oneway`) | VPIN | এক পক্ষের দখল |
| ১১ | Volume clock (`clock`) | Volume bars | ঘড়ির বদলে volume ধরে |
| ১২ | কেউ আছে তো? (`awake`) | RVOL | বাজার জেগে, না ঘুমিয়ে |
| ১৩ | ধাক্কার জোর (`push`) | Climax, high-volume move | আগের ধাক্কার volume |
| ১৪ | চেনা সূচক (`classic`) | OBV, MFI, VWAP | তুলনার জন্য |
| ১৫ | বড় টাইমফ্রেমের চাপ (`high`) | M15 delta | পেছনের স্রোত |

## Taker delta ও Order flow imbalance (৩৭টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| A | আছে | আংশিক | সারাংশ | [The Price Impact of Order Book Events](https://doi.org/10.1093/jjfinec/nbt003) (২০১৩) | ৫০টি মার্কিন শেয়ার: অল্প সময়ে দাম নড়ায় মূলত ক্রেতা-বিক্রেতার চাপের পার্থক্য (OFI), সম্পর্কটি প্রায় সোজা রেখা; কম গভীর বাজারে একই চাপে দাম বেশি নড়ে |
| A | আছে | আংশিক | সারাংশ | [Cross-impact of order flow imbalance in equity markets](https://doi.org/10.1080/14697688.2023.2236159) (২০২৩) | OFI একই মুহূর্তের দাম ভালো ব্যাখ্যা করে; আগের OFI দিয়ে পরের দাম বলা যায় সামান্য, আর তা দ্রুত মিলিয়ে যায় |
| A | আছে | না | সারাংশ | [Multi-Level Order-Flow Imbalance in a Limit Order Book](https://doi.org/10.1142/s2382626619500114) (২০১৮) | Order book-এর কয়েক স্তরের চাপ একসাথে ধরলে একই মুহূর্তের দাম আরও ভালো ব্যাখ্যা হয় (আমাদের Order Book-এর ইতিহাস নেই) |
| B | আছে | না | সারাংশ | [The Price Impact of Generalized Order Flow Imbalance](https://doi.org/10.48550/arxiv.2112.02947) (২০২১) | চীনের সূচক: OFI-কে স্বাভাবিকের তুলনায় মাপলে (log-OFI) ব্যাখ্যা ভালো হয়। শিক্ষা: কাঁচা সংখ্যা নয়, অনুপাত |
| A | আছে | না | সারাংশ | [Deep order flow imbalance: Extracting alpha at multiple horizons from the limit order book](https://doi.org/10.1111/mafi.12413) (২০২৩) | ১১৫টি শেয়ার: চাপের তথ্য দিয়ে শেখানো মডেল কাঁচা Order book-এর চেয়ে ভালো; লাভ টেকে মাত্র কয়েকবার দাম নড়া পর্যন্ত |
| A | তত্ত্ব | আংশিক | সারাংশ | [Market impact as anticipation of the order flow imbalance](https://doi.org/10.1080/14697688.2015.1013148) (২০১৫) | দাম নড়ে চাপের যে অংশটা আগে থেকে আন্দাজ করা যায়নি শুধু তাতে। শিক্ষা: স্বাভাবিক চাপ বাদ দিয়ে বাকিটা পড়ো |
| A | পর্যালোচনা | আংশিক | সারাংশ | [Order flow and price formation](https://doi.org/10.48550/arxiv.2105.00521) (২০২১) | Order flow থেকে দাম তৈরি হওয়ার গবেষণার সারসংক্ষেপ: চাপ নিজে টানা চলে, দাম চলে না |
| B | আছে | হ্যাঁ | সারাংশ | [Order Flow and the Bitcoin Spot Rate](https://doi.org/10.11114/aef.v3i3.1574) (২০১৬) | Bitcoin: ক্রয়-বিক্রয়ের চাপ একই সময়ের দামের সাথে জোরালোভাবে চলে (Evans-Lyons-এর মডেলে) |
| A | আছে | না | সারাংশ | [Price Discovery of a Speculative Asset: Evidence from a Bitcoin Exchange](https://doi.org/10.3390/jrfm12040164) (২০১৯) | BTC-e-র পুরো Order book: আগ্রাসী order-এ খবর বেশি থাকে, কিন্তু অস্থির সময়ে তা বদলায় |
| A | আছে | হ্যাঁ | সারাংশ | [Order Imbalance and Individual Stock Returns - eScholarship](https://openalex.org/W2765986854) (২০০০) | বড় খেলোয়াড় order ভেঙে দেয়, তাই চাপ টানা থাকে; আগের দিনের চাপের সাথে পরের দামের সম্পর্ক আছে, কিন্তু সেদিনের চাপ বাদ দিলে তা **উল্টে যায়** |
| B | আছে | না | সারাংশ | [ISO order imbalances and individual stock returns](https://doi.org/10.1111/jfir.12233) (২০২১) | আগ্রাসী (ISO) order-এর চাপ দুই মাস পর্যন্ত দাম টানে, মূলত ছোট কোম্পানিতে |
| B | আছে | হ্যাঁ | সারাংশ | [Order Imbalance, Individual Stock Returns and Volatility: Evidence from China](https://doi.org/10.4156/jcit.vol7.issue2.12) (২০১২) | চীন, দৈনিক: একই দিনের চাপ দামে প্রবল, আগের দিনের চাপে **ভবিষ্যৎ বলার ক্ষমতা নেই** |
| A | আছে | আংশিক | সারাংশ | [Order Imbalances and Market Efficiency: Evidence from the Taiwan Stock Exchange](https://doi.org/10.1017/s0022109000003094) (২০০৪) | তাইওয়ান: চাপ দিনের পর দিন টানা থাকে, কিন্তু দামে তার প্রভাব **এক দিনের বেশি থাকে না** |
| B | আছে | হ্যাঁ | সারাংশ | [Forecasting stock returns using first half an hour order imbalance](https://doi.org/10.1002/ijfe.1960) (২০২০) | দিনের প্রথম আধ ঘণ্টার চাপ পুরো দিনের চাপের চেয়ে ভালো আভাস দেয় (চীন) |
| B | আছে | হ্যাঁ | সারাংশ | [Autocorrelated Order-Imbalance and Price Momentum in the Stock Market](https://doi.org/10.5539/ijef.v6n10p39) (২০১৪) | আগের দিনের চাপ ধরে কেনাবেচা লাভ দিত, কিন্তু ১৯৯৮-এর পর থেকে ক্রমে কমেছে |
| C | আছে | হ্যাঁ | সারাংশ | [Profitability and causality of order imbalance based trading strategy in hedge stocks](https://openalex.org/W2276124139) (২০১০) | চাপ ধরে কৌশল: ফল নির্ভর করে চাপটা খবরের, নাকি ঝুঁকি ভাগাভাগির |
| B | আছে | হ্যাঁ | সারাংশ | [Order flow imbalance effects on the German stock market](https://doi.org/10.1007/s40685-015-0025-0) (২০১৫) | জার্মানি, দৈনিক: চাপ একই দিনের দামে প্রবল; পরের দিনের আভাস শুধু আংশিক মেলে |
| A | আছে | না | সারাংশ | [Trade co-occurrence, trade flow decomposition and conditional order imbalance in equity markets](https://doi.org/10.1080/14697688.2024.2358963) (২০২৪) | একা আসা ট্রেড আর দল বেঁধে আসা ট্রেডের খবর আলাদা; আলাদা করে গুনলে চাপের দাম বাড়ে |
| C | আছে | আংশিক | সারাংশ | [Order Flow Imbalance and Price Discovery on Prediction Markets: Evidence from Kalshi](https://doi.org/10.2139/ssrn.7520438) (২০২৬) | Kalshi বাজার, ১৩ দিন: চাপ একই মুহূর্তের দামের সাথে চলে, ব্যাখ্যা অল্প |
| C | পর্যালোচনা | হ্যাঁ | সারাংশ | [Order-Flow Imbalance and Short-Horizon Return Predictability in Cryptocurrency Markets](https://doi.org/10.2139/ssrn.6938742) (২০২৬) | Crypto-তে taker দিক সরাসরি জানা যায়, তাই চাপের হিসাব শেয়ারের চেয়ে পরিষ্কার; আভাস কয়েক সেকেন্ড থেকে মিনিটের |
| B | আছে | হ্যাঁ | সারাংশ | [Order Flow Imbalance and Short-Horizon FX Returns: A Multiple-Testing-Corrected Double Machine Learning Analysis](https://doi.org/10.2139/ssrn.7326538) (২০২৬) | মুদ্রাবাজার: বহু চেষ্টার ভাগ্য বাদ দিলে চাপের আভাস **টেকে না** |
| B | আছে | না | সারাংশ | [Order Flow Imbalance and Short-Horizon BTC/USDT Returns: A Signal That Kept Needing More Scrutiny](https://doi.org/10.2139/ssrn.7227998) (২০২৬) | BTC/USDT, ১–১০ সেকেন্ড: প্রথমে আভাস পাওয়া গিয়েছিল, যত কড়া পরীক্ষা তত মিলিয়ে গেছে |
| B | আছে | আংশিক | সারাংশ | [Order Flow Imbalance and the Decay of Price Impact in CME Ether Future](https://doi.org/10.2139/ssrn.6772279) (২০২৬) | CME Ether, ২০২১–২৬: একই bar-এ চাপ ৩২% ব্যাখ্যা করে; পরের bar-এ প্রভাব দ্রুত ক্ষয় হয় |
| C | আছে | না | সারাংশ | [Predictive Order Flow Imbalance: Cross-Asset Microstructure Alpha](https://doi.org/10.2139/ssrn.7053198) (২০২৬) | ১২টি শেয়ার ও ETF, ১০ সেকেন্ডের bar: আভাস আছে, কিন্তু খুব অল্প সময়ের |
| C | আছে | আংশিক | সারাংশ | [Decomposing High-Frequency Order Flow: Commonality and Idiosyncratic Trade Imbalance](https://doi.org/10.2139/ssrn.6535019) (২০২৬) | পুরো বাজারের চাপ আর একটি সম্পদের নিজের চাপ আলাদা না করলে ভুল বোঝা হয় |
| C | আছে | আংশিক | সারাংশ | [Market Microstructure Analysis of NIFTY50 Stocks using Hawkes Processes and Order Flow Imbalance](https://doi.org/10.2139/ssrn.6897760) (২০২৬) | NIFTY50: চাপ, দামের সাড়া ও ট্রেড আসার গতি একসাথে মাপা; মূলত বর্ণনা |
| B | আছে | না | সারাংশ | [Buy-sell imbalances, market returns and macro-announcement days](https://doi.org/10.2139/ssrn.6447691) (২০২৬) | ব্রাজিল: বড় খেলোয়াড় order ভেঙে লুকায়, তাই তাদের দেখা চাপের চেয়ে খুচরা চাপ বাজার ভালো বোঝায় |
| B | আছে | হ্যাঁ | সারাংশ | [Does Foreign Exchange Volume Activity Predict Foreign Exchange Returns? Evidence from Buy-Sell Volume in the Euro-Dollar Market](https://doi.org/10.11114/afa.v4i2.3169) (২০১৮) | ইউরো-ডলার ২০০৭–১৫: আগের কেনা-বেচার volume পরের দামের সাথে **উল্টো** দিকে চলে |
| A | আছে | আংশিক | সারাংশ | [Returns and Order Flow Imbalances: Intraday Dynamics and Macroeconomic News Effects](http://arxiv.org/abs/2508.06788v4) (২০২৫) | S&P ফিউচার্স, ১ সেকেন্ড: দাম চাপকে টানে, চাপও দামকে টানে; দুটো প্রায় একই মুহূর্তে শেষ |
| B | আছে | না | সারাংশ | [Deep Recurrent Modelling of Stationary Bitcoin Price Formation Using the Order Flow](http://arxiv.org/abs/2004.01499v1) (২০২০) | Bitcoin order-এর ধারা থেকে গভীর মডেল পরের ছোট নড়াচড়ার দিক বলে, মিনিটের হিসাব নয় |
| C | আছে | আংশিক | সারাংশ | [Order Flow, Technical Analysis And Neural Network: Predicting Short-term Direction Of Futures Contract](https://doi.org/10.36227/techrxiv.19154276.v1) (২০২২) | চাপ আর সূচক মিশিয়ে ফিউচার্সের ছোট নড়াচড়ার আন্দাজ; নমুনা ছোট |
| B | আছে | আংশিক | সারাংশ | [High-Frequency Jump Analysis of the Bitcoin Market](http://arxiv.org/abs/1704.08175v2) (২০১৭) | Mt. Gox: দাম লাফানোর আগে চাপ একদিকে জমে, লাফ দলে দলে আসে |
| C | আছে | হ্যাঁ | পুরো | [Order flow imbalance on BTC minute bars (vankyle00)](https://vankyle00.github.io/trading-models/docs/models/03-order-flow-imbalance-btc.html) | BTC-র মিনিট candle, taker delta-র ৫-bar গড় ধরে কৌশল: **লোকসান**। লেখক নিজেই "না-চলা ফল" বলে লিখেছেন; নমুনা মাত্র ৩ দিন |
| C | আছে | না | পুরো | [Order Flow Imbalance – A High Frequency Trading Signal (dm13450)](https://dm13450.github.io/2022/02/02/Order-Flow-Imbalance.html) | Bitcoin, ২৪ ঘণ্টা: OFI পরের মুহূর্তের দামের মাত্র ৩% ব্যাখ্যা করে, লাভ প্রায় শূন্য |
| B | আছে | আংশিক | আংশিক | [Explainable Patterns in Cryptocurrency Microstructure](https://arxiv.org/html/2602.00776) | Binance perpetual, ২০২২–২৫, ১ সেকেন্ড: Order book ও ট্রেডের চাপের খবর সব মুদ্রায় একই ধরনের; আভাস মাত্র কয়েক সেকেন্ডের, Order book লাগে |
| C | সিমুলেশন | না | পুরো | [Order Book Imbalance (hftbacktest)](https://hftbacktest.readthedocs.io/en/latest/tutorials/Market%20Making%20with%20Alpha%20-%20Order%20Book%20Imbalance.html) | Order book-এর চাপ দিয়ে market making; আমাদের সেই তথ্য নেই |
| C | নেই | আংশিক | README | [greysun/Orderflow (ওপেন সোর্স)](https://github.com/greysun/Orderflow) | Footprint ও delta হিসাবের গঠন; ফলের দাবি নেই |

## Volume: নড়াচড়া চলবে, না ফিরবে (১৯টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| A | আছে | হ্যাঁ | সারাংশ | [Trading Volume and Serial Correlation in Stock Returns](https://doi.org/10.2307/2118454) (১৯৯৩) | মৌলিক কাজ: বেশি volume-এর নড়াচড়া পরে বেশি **ফেরে**, কম volume-এরটা কম ফেরে (দৈনিক শেয়ার) |
| A | আছে | হ্যাঁ | সারাংশ | [Dynamic Volume-Return Relation of Individual Stocks](https://doi.org/10.1093/rfs/15.4.1005) (২০০২) | খবরের জোরে বেশি volume হলে নড়াচড়া **চলতে থাকে**, ঝুঁকি ভাগের জন্য হলে ফেরে। একই volume, দুই অর্থ: ধারা ৬-ক-র তাত্ত্বিক ভিত্তি |
| B | আছে | হ্যাঁ | সারাংশ | [Trading volume and serial correlation in stock returns : a threshold regression approach](https://openalex.org/W1504754444) (২০১০) | ১০৬ নম্বরের সম্পর্কটি সোজা রেখা নয়, আগের দামের ওপর নির্ভর করে বদলায় |
| B | আছে | হ্যাঁ | সারাংশ | [International evidence on the relationship between trading volume and serial correlation in stock returns](https://openalex.org/W2120897245) (২০০৮) | নানা দেশে সম্পর্কটি একরকম নয়; যেখানে খবরের ট্রেড বেশি, সেখানে জোরালো |
| B | আছে | হ্যাঁ | সারাংশ | [Trading Volume, Volatility, and the Serial Correlation of Stock Market Returns](https://openalex.org/W167995648) (২০০৯) | নানা দেশের সূচক: ফেরার মাত্রা ঠিক করে **অস্থিরতা, volume নয়**; ১০৬ নম্বরের দাবির বিপক্ষে প্রমাণ |
| A | আছে | না | সারাংশ | [Trading Volume and Cross‐Autocorrelations in Stock Returns](https://doi.org/10.1111/0022-1082.00231) (২০০০) | বেশি volume-এর শেয়ার আগে নড়ে, কম volume-এরগুলো পরে (একটিমাত্র সম্পদে করা যায় না) |
| A | আছে | হ্যাঁ | সারাংশ | [Persistence or reversal? The effects of abnormal trading volume on stock returns](https://doi.org/10.1080/1351847x.2024.2303092) (২০২৪) | অস্বাভাবিক volume টানা থাকলে নড়াচড়া চলে, volume স্বাভাবিকে ফিরলে দামও ফেরে |
| A | আছে | হ্যাঁ | সারাংশ | [Price Momentum and Trading Volume](https://doi.org/10.1111/0022-1082.00280) (২০০০) | Volume বলে দেয় momentum কত দিন টিকবে: বেশি volume-এর momentum আগে ফুরায় (মাসের হিসাব) |
| A | আছে | হ্যাঁ | সারাংশ | [Momentum and Reversals in Equity‐Index Returns During Periods of Abnormal Turnover and Return Dispersion](https://doi.org/10.1111/1540-6261.00576) (২০০৩) | সাপ্তাহিক সূচক: দ্বিতীয় সপ্তাহে volume অপ্রত্যাশিত বেশি হলে দিক **চলে**, কম হলে **ফেরে** |
| B | আছে | হ্যাঁ | সারাংশ | [Predictable patterns following large price changes and volume: Evidence from the Indian stock market](https://doi.org/10.1108/rbf-06-2018-0058) (২০১৯) | ভারত: বড় নড়াচড়া **কম volume-এ হলে ফেরে, বেশি volume-এ হলে চলে** (২০ দিন) |
| A | আছে | হ্যাঁ | সারাংশ | [The High‐Volume Return Premium](https://doi.org/10.1111/0022-1082.00349) (২০০১) | অস্বাভাবিক বেশি volume-এর পর মাসজুড়ে দাম বাড়ার ঝোঁক (শেয়ার) |
| A | আছে | না | সারাংশ | [The Real Side of the High-Volume Return Premium](https://doi.org/10.1287/mnsc.2020.3886) (২০২১) | আগেরটির কারণ খোঁজা: বেশি নজরে আসা |
| C | আছে | হ্যাঁ | সারাংশ | [High-Volume Return Premium on the Warsaw Stock Exchange: evidence, drivers, and strategy design](https://doi.org/10.7494/manage.2025.26.2.265) (২০২৫) | ওয়ারশ, ২০০২–২৩: বেশি volume-এর পরের এক দিনে ঝোঁক আছে, বেশি দিনে দুর্বল হয় |
| C | আছে | আংশিক | সারাংশ | [Sources and Nonlinearity of High Volume Return Premium: An Empirical Study on the Differential Effects of Investor Identity versus Trading Intensity (2020-2024)](https://doi.org/10.48550/arxiv.2512.14134) (২০২৫) | কোরিয়া: কে কিনছে তার ওপর নির্ভর করে একই বেশি volume-এর ফল উল্টে যায় |
| B | আছে | হ্যাঁ | সারাংশ | [Order flow dynamics around extreme price changes on an emerging stock market](http://arxiv.org/abs/1003.0168v1) (২০১০) | শেনঝেন: বড় ধাক্কার পরে দাম কিছুটা ফেরে, পুরোটা নয়; volume আর চাপ ধীরে স্বাভাবিক হয় |
| A | আছে | আংশিক | সারাংশ | [Large stock price changes: volume or liquidity?](http://arxiv.org/abs/cond-mat/0401132v1) (২০০৪) | বড় নড়াচড়ার কারণ বড় volume নয়, **পাতলা order book** |
| B | আছে | হ্যাঁ | সারাংশ | [Cross-correlations between volume change and price change](http://arxiv.org/abs/1011.2674v1) (২০১০) | Volume-এর বদল আর দামের বদলের পরিমাণ একসাথে চলে, দিক নয় |
| A | আছে | হ্যাঁ | সারাংশ | [Short-term market reaction after extreme price changes of liquid stocks](http://arxiv.org/abs/cond-mat/0406696v1) (২০০৪) | NYSE/NASDAQ: দিনের ভেতরের বড় ধাক্কার পরে স্পষ্ট ফেরা, দুই দিকেই |
| A | পর্যালোচনা | না | সারাংশ | [Psychology-based Models of Asset Prices and Trading Volume](https://doi.org/10.3386/w24723) (২০১৮) | মানুষের মনোভাব থেকে বেশি volume আর দামের টান কীভাবে আসে, তার তত্ত্ব |

## Price impact: একই চাপে দাম কতটা নড়ে (১৭টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| A | আছে | আংশিক | সারাংশ | [A Theory for Market Impact: How Order Flow Affects Stock Price](https://doi.org/10.48550/arxiv.0804.3818) (২০০৮) | বড় order ভাঙা হয় বলে চাপ বাড়লে দামের সাড়া সেই হারে বাড়ে না |
| A | আছে | আংশিক | সারাংশ | [A Million Metaorder Analysis of Market Impact on the Bitcoin](https://doi.org/10.1142/s2382626615500082) (২০১৫) | Bitcoin, দশ লাখ বড় order: সাড়া বর্গমূলের মতো; **খবর ছাড়া চাপের প্রভাব পুরো মিলিয়ে যায়** |
| A | আছে | আংশিক | সারাংশ | [Slow Decay of Impact in Equity Markets: Insights from the ANcerno Database](https://doi.org/10.1142/s2382626619500060) (২০১৮) | ৮০ লাখের বেশি বড় order: শেষ হলেই দাম ফেরা শুরু, কয়েক দিন ধরে ক্ষয়, কিছুটা স্থায়ী থাকে |
| A | আছে | না | সারাংশ | [Trading with Concave Price Impact and Impact Decay—Theory and Evidence](https://doi.org/10.1287/opre.2023.0620) (২০২৫) | সাড়া ও ক্ষয় একসাথে ধরে হিসাবের নিয়ম |
| A | তত্ত্ব | আংশিক | সারাংশ | [The subtle interplay between square-root impact, order imbalance & volatility: a unifying framework](https://doi.org/10.1080/14697688.2026.2641766) (২০২৬) | বর্গমূল নিয়ম, চাপ ও অস্থিরতাকে এক কাঠামোয় মেলানো |
| A | পর্যালোচনা | হ্যাঁ | সারাংশ | [Price Impact](https://doi.org/10.48550/arxiv.0903.2428) (২০০৯) | Price impact কী: চাপ আর দামের সম্পর্ক জোরালো, কিন্তু **স্থায়ী নয়** |
| A | আছে | আংশিক | সারাংশ | [The Short-Term Price Impact of Trades is Universal](https://doi.org/10.1142/s2382626618500028) (২০১৭) | কার ট্রেড, তাতে তাৎক্ষণিক সাড়া বদলায় না |
| A | তত্ত্ব | আংশিক | সারাংশ | [Why financial prices exhibit Brownian motion despite predictable order flow: An exactly solvable nonlinear price impact model](https://doi.org/10.48550/arxiv.2502.17906) (২০২৫) | চাপ আগে থেকে আন্দাজ করা গেলেও দাম যায় না: সাড়া নিজেই মানিয়ে নেয় |
| A | আছে | আংশিক | সারাংশ | [The Long Memory of Order Flow in the Foreign Exchange Spot Market](https://doi.org/10.1142/s2382626616500015) (২০১৬) | মুদ্রাবাজার: চাপের দিক অনেকক্ষণ টানা থাকে |
| A | আছে | না | সারাংশ | [Inferring Microscopic Financial Information from the Long Memory in Market-Order Flow: A Quantitative Test of the Lillo-Mike-Farmer Model](https://doi.org/10.1103/physrevlett.131.197401) (২০২৩) | চাপ টানা থাকার কারণ order ভাঙা (টোকিও, ব্যক্তিভিত্তিক তথ্যে প্রমাণ) |
| A | আছে | হ্যাঁ | সারাংশ | [Revisiting the ∪ -shaped patterns in volatility and price impacts: Novel results using trade-time estimates](https://doi.org/10.1016/j.finmar.2025.100971) (২০২৫) | দিনের ভেতরের U আকৃতি ঘড়ি ধরে মাপার ফল; ট্রেড ধরে মাপলে Kyle's λ দিনভর কমে |
| A | আছে | আংশিক | সারাংশ | [Liquidity fluctuations and the latent dynamics of price impact](https://doi.org/10.1080/14697688.2021.1947511) (২০২১) | দামের সাড়া দিনে, ঘণ্টায় ও মুহূর্তে বদলায়; স্থির ধরলে ভুল |
| C | আছে | আংশিক | সারাংশ | [Empirical Study of Market Impact Conditional on Order-Flow Imbalance](https://doi.org/10.2139/ssrn.3589220) (২০২০) | ছোট চাপে সাড়া প্রায় সোজা, বড় চাপে বেঁকে যায় |
| B | আছে | না | সারাংশ | [Market Impact of Small Orders](http://arxiv.org/abs/2201.02983v1) (২০২২) | ফিউচার্স: বড় order-এর ছোট টুকরার প্রভাব মাপা |
| B | আছে | না | সারাংশ | [Non-average price impact in order-driven markets](http://arxiv.org/abs/2110.00771v2) (২০২১) | একটি মাত্র order-এর প্রভাব আলাদা করে মাপার উপায় |
| A | আছে | আংশিক | সারাংশ | [Do Prices Reveal the Presence of Informed Trading?](https://doi.org/10.1111/jofi.12260) (২০১৫) | জানা লোক কিনলে "বিষাক্ততা"-র মাপক **কম** দেখায়, কারণ তারা limit order-এ চুপচাপ কেনে (লুকানো ক্রেতার ধারণার ভিত্তি) |
| B | আছে | না | সারাংশ | [Price Discovery in Bitcoin: The Role of Limit Orders](https://doi.org/10.2139/ssrn.4150979) (২০২২) | Coinbase: একটি market order-এ খবর বেশি, কিন্তু সংখ্যায় বেশি বলে মূল কাজ করে limit order; বেচার order-এ খবর কেনার চেয়ে বেশি |

## ট্রেডের মাপ, সংখ্যা ও Volume clock (১৪টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| A | আছে | হ্যাঁ | সারাংশ | [Transactions, Volume, and Volatility](https://doi.org/10.1093/rfs/7.4.631) (১৯৯৪) | মৌলিক কাজ: অস্থিরতার সাথে সম্পর্ক **ট্রেডের সংখ্যার**, গড় মাপের বাড়তি খবর নেই |
| B | আছে | হ্যাঁ | সারাংশ | [Trade size, trade frequency, and the volatility‐volume relation](https://doi.org/10.1108/15265940510633497) (২০০৫) | চীন: সংখ্যা মূল, মাপের ভূমিকা সামান্য |
| B | আছে | হ্যাঁ | সারাংশ | [Trading Volume and the Number of Trades: A Comparative Study Using High Frequency Data](https://openalex.org/W2138064596) (২০০৭) | Cisco ও Intel: ট্রেডের সংখ্যা volume-এর চেয়ে ভালো মাপক |
| B | আছে | হ্যাঁ | সারাংশ | [The Price-Volume Relation of the CSI 300 Stock Index Futures: Evidences from High Frequency Data](https://openalex.org/W2369115213) (২০১৩) | CSI 300 ফিউচার্স: volume ভেঙে সংখ্যা আর গড় মাপ আলাদা করা; সংখ্যাই মূল |
| A | আছে | হ্যাঁ | সারাংশ | [There's more to volatility than volume](https://doi.org/10.1080/14697680600835688) (২০০৬) | অস্থিরতার বেশির ভাগ volume বা সংখ্যা দিয়ে ব্যাখ্যা হয় **না**, দামের সাড়া দিয়ে হয় |
| B | আছে | আংশিক | সারাংশ | [Number of Trades, Trade Size, Order Imbalance, Order Book Slope and Volatility in Futures Markets](https://doi.org/10.2139/ssrn.1663573) (২০১০) | অস্ট্রেলিয়ার সুদের ফিউচার্স: ট্রেডের সংখ্যা > মাপ > চাপ |
| B | আছে | আংশিক | সারাংশ | [Trade Size Preference of Informed Traders in Indian Equity Markets](https://doi.org/10.1080/1540496x.2017.1392851) (২০১৮) | ভারত: জানা লোকেরা মাঝারি মাপের ট্রেডে লুকায় |
| A | আছে | আংশিক | সারাংশ | [INTRADAY STEALTH TRADING: WHICH TRADES MOVE PRICES DURING PERIODS OF HIGH VOLUME?](https://doi.org/10.1111/j.1475-6803.2008.01240.x) (২০০৯) | ব্যস্ত সময়ে বড় ট্রেড, ফাঁকা সময়ে ছোট ট্রেড দাম নড়ায় |
| B | আছে | আংশিক | সারাংশ | [Price movement and trade size on the National Stock Exchange of India](https://doi.org/10.1080/00036846.2015.1037436) (২০১৫) | NSE ভারত: দামের ৬০–৮০% নড়া আসে ছোট ট্রেড থেকে |
| B | আছে | আংশিক | সারাংশ | [Information Content in Small and Large Trades](https://doi.org/10.1111/j.1468-0300.2011.00232.x) (২০১১) | ছোট ট্রেডে খবরের সম্ভাবনা গড়ে বড় ট্রেডের চেয়ে বেশি |
| B | আছে | আংশিক | সারাংশ | [Which Trades Move Asset Prices? An Analysis of Futures Trading Data](https://doi.org/10.2753/ree1540-496x4603s101) (২০১০) | KOSPI200: মাঝারি ট্রেডে লুকানোর তত্ত্ব এখানে মেলেনি; কে ট্রেড করছে সেটাই বড় (বিদেশি প্রতিষ্ঠান এগিয়ে) |
| C | আছে | হ্যাঁ | সারাংশ | [The Shrinking Trade: Average Trade Size, Retail Dominance, and the CrossSection of Liquidity, Volatility, and Return Dynamics on the Indonesia Stock Exchange](https://doi.org/10.15294/jdm.v17i2.58858) (২০২৬) | ইন্দোনেশিয়া: গড় ট্রেড ছোট মানে খুচরা লোক বেশি, অস্থিরতা বেশি, তারল্য খারাপ; ১৭ মাসেই মাঝামাঝি মাপ ৪২% কমেছে (স্থির সীমা অচল, ধারা ৫-গ-র মতো) |
| B | আছে | আংশিক | সারাংশ | [Large trades and intraday futures price behavior](https://doi.org/10.1002/fut.20366) (২০০৮) | CME: বড় ট্রেডের স্থায়ী ছাপ বাজারের দিকের সাথে মেলে: ওঠা বাজারে বড় কেনার, নামা বাজারে বড় বেচার ছাপ বেশি |
| A | ধারণা | হ্যাঁ | সারাংশ | [The Volume Clock: Insights into the High-Frequency Paradigm](https://doi.org/10.3905/jpm.2012.39.1.019) (২০১২) | Volume clock: ঘড়ির মিনিটে নয়, প্রতি নির্দিষ্ট volume-এ বাজার পড়ো |

## VPIN ও একতরফা চাপ (১২টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| A | আছে | আংশিক | সারাংশ | [Assessing Measures of Order Flow Toxicity via Perfect Trade Classification](https://openalex.org/W181996864) (২০১৩) | VPIN-এ volume ও অস্থিরতার বাইরে **বাড়তি ক্ষমতা নেই** |
| B | আছে | আংশিক | সারাংশ | [Assessing Measures of Order Flow Toxicity and Early Warning Signals for Market Turbulence](https://doi.org/10.2139/ssrn.2292602) (২০১৩) | একই দল, একই ফল: হঠাৎ ধসের আগে VPIN সতর্ক করেনি |
| B | আছে | আংশিক | সারাংশ | [Informed Trading, Flow Toxicity and the Impact on Intraday Trading Factors](https://doi.org/10.14453/aabfj.v7i2.2) (২০১৩) | দিনের ভেতরে VPIN বদলায় আর বাজারের গভীরতার সাথে চলে |
| B | আছে | আংশিক | সারাংশ | [Flow toxicity of high‐frequency trading and its impact on price volatility: Evidence from the KOSPI 200 futures market](https://doi.org/10.1002/fut.22062) (২০১৯) | KOSPI200 ফিউচার্স: VPIN অস্থিরতার আভাস দেয় (দিকের নয়) |
| C | আছে | আংশিক | সারাংশ | [Measuring the Toxicity of Order Flow using High Frequency Data: The Case of KOSPI200 Index Futures](https://doi.org/10.1108/jdqs-01-2014-b0006) (২০১৪) | KOSPI200: VPIN হিসাবের সরল উপায়, volume-এর ঘড়িতে |
| C | ধারণা | আংশিক | সারাংশ | [Detecting Liquidity Stress Before Crises:](https://doi.org/10.2139/ssrn.6301779) (২০২৬) | বড় ধসের আগে একতরফা চাপ বাড়ে, এই দাবির বর্ণনা |
| B | আছে | হ্যাঁ | সারাংশ | [Bitcoin wild moves: Evidence from order flow toxicity and price jumps](https://doi.org/10.1016/j.ribaf.2025.103163) (২০২৫) | Bitcoin: VPIN বাড়লে পরে দাম লাফানোর সম্ভাবনা বেশি (দিক বলে না) |
| B | আছে | আংশিক | সারাংশ | [Order-flow toxicity in cryptocurrency perpetual futures: Order flow signals, price-impact persistence, and the limits of volatility-based metrics](https://doi.org/10.1016/j.iref.2026.105876) (২০২৬) | Bybit perpetual, সেকেন্ডের তথ্য (৬ কোটির বেশি): অস্থিরতা বাদ দিয়েও চাপ থেকে বিষাক্ত মুহূর্ত কিছুটা চেনা যায়; এটি market maker-এর ক্ষতি এড়ানোর মাপ, দিকের নয় |
| B | আছে | আংশিক | সারাংশ | [Does Order-Flow Toxicity Survive Out-of-Sample Validation? A Pre-Registered Walk-Forward Study of Binance Perpetual Futures](https://doi.org/10.5281/zenodo.25453859) (২০২৬) | আগে থেকে নিবন্ধিত পরীক্ষা, Binance perpetual: বিষাক্ততা ধরে কৌশল **না দেখা সময়ে টেকেনি** |
| C | আছে | না | সারাংশ | [Detecting Order Flow Toxicity in Cryptocurrency Perpetual Futures: A LightGBM Approach Using L2 Microstructure Features](https://doi.org/10.2139/ssrn.7704859) (২০২৬) | যন্ত্র দিয়ে বিষাক্ত চাপ চেনা; কৌশল হিসেবে প্রমাণ নেই |
| B | আছে | হ্যাঁ | সারাংশ | [Analysis of the Tick Rule and Bulk Volume Classification Algorithms in the Brazilian Stock Market](https://doi.org/10.15728/bbr.2023.20.1.6.pt) (২০২৩) | Candle থেকে ক্রেতা-বিক্রেতা আন্দাজের নিয়মগুলো কতটা ঠিক (আমাদের লাগে না: Binance নিজেই দেয়) |
| C | আছে | আংশিক | README | [crypto-order-flow-toxicity (ওপেন সোর্স)](https://github.com/ArkadySkv/crypto-order-flow-toxicity) | ৬০ নম্বরের কোড: চেনা যায় মাঝারি ভালো (AUC ০.৭৫), কিন্তু **কৌশল হিসেবে প্রমাণ মেলেনি** |

## তারল্য জোগানো ও ফেরা (৪টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| A | আছে | হ্যাঁ | সারাংশ | [Returns from liquidity provision in cryptocurrency markets](https://doi.org/10.1016/j.jbankfin.2025.107411) (২০২৫) | Crypto-তে ছোট সময়ের উল্টো ফেরার লাভ অস্থির সময়ে বেশি: তারল্য জোগানোর দাম |
| A | আছে | হ্যাঁ | সারাংশ | [Evaporating Liquidity](https://doi.org/10.1093/rfs/hhs066) (২০১২) | শেয়ার: একই কথা, VIX বাড়লে ফেরা বেশি |
| A | আছে | আংশিক | সারাংশ | [Liquidity and Volatility](https://doi.org/10.3386/w27959) (২০২০) | তারল্য জোগানো মানে লুকানো খবরের বিরুদ্ধে বাজি |
| A | আছে | না | সারাংশ | [Industries and Stock Return Reversals](https://doi.org/10.1017/s0022109014000404) (২০১৪) | একই শিল্পের ভেতরে মাসিক ফেরা |

## Bitcoin ও crypto-র volume (১৮টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| B | আছে | আংশিক | সারাংশ | [Informed Trading Through the COVID-19 Pandemic: Evidence from the Bitcoin Market](https://doi.org/10.3390/jrfm19010059) (২০২৬) | Bitcoin-এ জানা লোকের ট্রেড কোভিডের প্রথম ধাক্কায় বেড়েছিল |
| C | আছে | হ্যাঁ | সারাংশ | [Dynamic Asymmetric Causality of Bitcoin’s Price-Volume Relation](https://doi.org/10.1177/21582440231210165) (২০২৩) | Bitcoin, মাসিক: দাম-volume সম্পর্ক সময়ের সাথে বদলায় |
| B | আছে | হ্যাঁ | সারাংশ | [Market efficiency of the cryptocurrencies: Some new evidence based on price–volume relationship](https://doi.org/10.1002/ijfe.2744) (২০২২) | Crypto: volume দিয়ে পরের দাম **বলা যায় না** |
| C | আছে | হ্যাঁ | সারাংশ | [Trading Volume and Cryptocurrency Returns](https://doi.org/10.12691/jfa-10-1-4) (২০২২) | Coinbase-এ থাকা মুদ্রায় volume বদল পরের দামে আভাস দেয়, না থাকাগুলোতে দেয় না |
| B | আছে | হ্যাঁ | সারাংশ | [Rise of the machines? Intraday high-frequency trading patterns of cryptocurrencies](https://doi.org/10.1080/1351847x.2020.1789684) (২০২০) | Crypto-তে ঘণ্টা ধরে volume-এর নিয়মিত ছাঁচ আছে |
| B | আছে | হ্যাঁ | সারাংশ | [Trading to the fixing: Bitcoin’s intraday volume and the New York benchmark window after the spot ETFs](https://doi.org/10.1016/j.frl.2026.110932) (২০২৬) | Bitcoin, ৫ মিনিট, ২০২০–২৬: ETF আসার পর নির্দিষ্ট ঘণ্টায় volume জমে। শিক্ষা: স্বাভাবিকটা ঘণ্টা ধরে, আর সাম্প্রতিক দিন থেকে নিতে হবে |
| A | আছে | না | সারাংশ | [Trading patterns in the bitcoin market](https://doi.org/10.1080/1351847x.2023.2241883) (২০২৩) | ১%-এর কম লোক ৯৫% volume করে |
| A | আছে | হ্যাঁ | সারাংশ | [Periodicity in Cryptocurrency Volatility and Liquidity](https://doi.org/10.1093/jjfinec/nbac034) (২০২২) | Binance-সহ: volume ও অস্থিরতার ঘণ্টা, দিন ও ঘণ্টার-ভেতরের ছাঁচ আছে, বছর বছর বাড়ছে |
| B | আছে | হ্যাঁ | সারাংশ | [Re-Examining Bitcoin’s Price–Volume Relationship: A Time-Varying Spectral Analysis](https://doi.org/10.3390/jrfm16070324) (২০২৩) | দাম-volume সম্পর্ক দীর্ঘ চক্রে, ছোট সময়ে অস্থির |
| B | আছে | হ্যাঁ | সারাংশ | [Temporal mixture ensemble models for probabilistic forecasting of intraday cryptocurrency volume](https://doi.org/10.1007/s10203-021-00344-9) (২০২১) | Crypto volume-এর আন্দাজে সাম্প্রতিক volume-ই সেরা ভিত্তি (আমাদের ৮ ঘণ্টার স্তরের সাথে মেলে) |
| B | আছে | হ্যাঁ | সারাংশ | [Are day-of-the-week effects in cryptocurrencies real? Intraday evidence from active and less active cryptocurrencies](https://doi.org/10.1016/j.frl.2026.110634) (২০২৬) | সপ্তাহের দিনের ছাঁচ আসলে অল্প কয়েকটি ঘণ্টার কাজ, টানা সুযোগ নয় |
| A | আছে | না | সারাংশ | [Direct Evidence of Bitcoin Wash Trading](https://doi.org/10.1287/mnsc.2021.01448) (২০২৪) | Bitcoin exchange-এর ফাঁস হওয়া খাতা: ভুয়া volume-এর সরাসরি প্রমাণ |
| B | আছে | হ্যাঁ | সারাংশ | [Cryptocurrency returns and the volatility of liquidity](https://doi.org/10.1016/j.frl.2021.102031) (২০২১) | তারল্যের অস্থিরতা বেশি হলে গড় ফল বেশি, তবে সময়ের সাথে খুব বদলায় |
| C | আছে | আংশিক | সারাংশ | [Volume Versus Returns: Reevaluating the Predictive Power of Salience Theory in the Cryptocurrency Market](https://doi.org/10.2139/ssrn.4721640) (২০২৪) | চোখে পড়া volume-এর পরে crypto দুর্বল হয় |
| A | আছে | হ্যাঁ | সারাংশ | [Exchange market share, market makers, and murky behavior: The impact of no-fee trading on cryptocurrency market quality](https://doi.org/10.1016/j.jbankfin.2024.107222) (২০২৪) | **Binance-এর শূন্য ফি, জুলাই ২০২২:** volume লাফিয়ে বাড়ে, কিন্তু বাজারের মান বাড়েনি। ওই মাসগুলো শেখা থেকে বাদ দেওয়ার প্রমাণ |
| B | আছে | হ্যাঁ | সারাংশ | [Bar construction, triple-barrier labelling and robust machine-learning prediction in cryptocurrency futures](https://doi.org/10.1080/23322039.2026.2749158) (২০২৬) | Binance ফিউচার্স ২০২০–২৪, ৪৪৩ কোটি ট্রেড: volume-ভিত্তিক candle নিলে আন্দাজ ভালো হয় না (ঘণ্টার candle ০.৫৩৭) |
| C | ধারণা | হ্যাঁ | সারাংশ | [Backtesting trading strategies in the crypto market](https://doi.org/10.5281/zenodo.20750268) (২০২৬) | Crypto-তে backtest কেন লাগে আর কোথায় ঠকায় |
| C | আছে | হ্যাঁ | সারাংশ | [Unraveling the Dynamics of SPY Trading Volumes: A Comprehensive Analysis of Daily and Intraday Liquidity Trends](http://arxiv.org/abs/2406.17198v1) (২০২৪) | SPY: দিনের ভেতরের volume আন্দাজে আগের দিনের ছাঁচ + আজকের স্তর কাজে লাগে |

## Spot, Futures ও অন্য exchange (১২টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| A | আছে | আংশিক | সারাংশ | [The Role of Binance in Bitcoin Volatility Transmission](https://doi.org/10.1080/1350486x.2022.2125885) (২০২২) | অস্থিরতা ছড়ায় মূলত **Binance-এর perpetual** থেকে, বাকিরা নেয় |
| B | আছে | না | সারাংশ | [Trade informativeness and liquidity in Bitcoin markets](https://doi.org/10.1371/journal.pone.0255515) (২০২১) | Bitcoin spot: ট্রেডের খবর আর তারল্যের সম্পর্ক |
| C | আছে | আংশিক | সারাংশ | [Investigating the Efficiency of Bitcoin Futures in Price Discovery](https://doi.org/10.32479/ijefi.12783) (২০২২) | দৈনিক: ফিউচার্স আগে, spot পরে |
| A | আছে | আংশিক | সারাংশ | [Price Discovery in Bitcoin Spot or Futures? The Jury Is Out](https://doi.org/10.1002/fut.22560) (২০২৫) | কে আগে, spot না ফিউচার্স: ফল নির্ভর করে মাপার উপায়ের ওপর |
| C | আছে | আংশিক | সারাংশ | [Price Discovery in Cryptocurrency Markets](https://doi.org/10.48550/arxiv.2506.08718) (২০২৫) | ETH ও BTC: কেন্দ্রীয় exchange-এর ফিউচার্স আগে নড়ে |
| A | আছে | আংশিক | সারাংশ | [The Bitcoin volume-volatility relationship: A high frequency analysis of futures and spot exchanges](https://doi.org/10.1016/j.irfa.2023.103013) (২০২৩) | Bitcoin: অপ্রত্যাশিত volume spot-এর অস্থিরতার ২০% ব্যাখ্যা করে; CME ফিউচার্সের volume প্রায় কিছু না |
| C | আছে | আংশিক | সারাংশ | [Extreme Perpetual Futures Funding and Subsequent Bitcoin Returns: Intraday Evidence from Binance](https://doi.org/10.62127/aijmr.2026.v04i04.1493) (২০২৬) | Binance ২০১৯–২৬: চরম funding-এর পরে ১৫ মিনিট থেকে ২৪ ঘণ্টা spot-এর ফল মাপার কাঠামো |
| B | আছে | না | সারাংশ | [Trading behavior in bitcoin futures: Following the “smart money”](https://doi.org/10.1002/fut.22332) (২০২২) | CME: বড় তহবিলের অবস্থান বদলে সময় ধরার ক্ষমতা দেখা গেছে (সাপ্তাহিক তথ্য) |
| A | আছে | আংশিক | সারাংশ | [High-frequency dynamics of Bitcoin futures: An examination of market microstructure](https://doi.org/10.1016/j.bir.2025.07.016) (২০২৫) | Binance perpetual ২০২০–২৪ (BTC ও ETH): ট্রেড, অস্থিরতা ও চাপের দুটি তত্ত্ব মিলিয়ে দেখা |
| B | আছে | আংশিক | সারাংশ | [Price Discovery in Bitcoin Spot or Futures?](https://doi.org/10.2139/ssrn.3171464) (২০১৮) | ২০১৮-র শুরু: তখন spot আগে নড়ত |
| A | আছে | আংশিক | সারাংশ | [Price Discovery in Bitcoin: The Impact of Unregulated Markets](https://doi.org/10.2139/ssrn.3583843) (২০২০) | মিনিটের তথ্য: নিয়ন্ত্রণের বাইরের perpetual/ফিউচার্স আগে নড়ে |
| B | আছে | আংশিক | সারাংশ | [What Role Do Futures Markets Play in Bitcoin Pricing? Causality, Cointegration and Price Discovery From a Time-Varying Perspective](https://doi.org/10.2139/ssrn.3442706) (২০১৯) | সময়ে সময়ে নেতৃত্ব বদলায়, গড়ে ফিউচার্স বড় |

## চেনা volume সূচক (OBV, MFI, VWAP) (৬টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| B | আছে | হ্যাঁ | সারাংশ | [Profitability of the On-Balance Volume Indicator](https://openalex.org/W2103971978) (২০০৯) | OBV নিয়ম চীন অঞ্চলে লাভজনক দেখিয়েছে; বহু চেষ্টার ভাগ্য বাদ দেওয়া হয়নি |
| B | আছে | হ্যাঁ | সারাংশ | [Technical trading strategies and return predictability: NYSE](https://doi.org/10.1080/09603100010016139) (২০০২) | NYSE ১৯৬২–৯৬: গড়, momentum ও volume নিয়ম কিছু বাড়তি দিত, শেষ দশকে দুর্বল |
| C | আছে | হ্যাঁ | সারাংশ | [Machine Learning-based Intraday Trading Strategy using Simple Moving Average Crossovers, Traded Volume and VWAP Confirmations](https://doi.org/10.71097/ijsat.v17.i1.10390) (২০২৬) | গড়ের ক্রস + volume + VWAP মিলিয়ে দিনের ভেতরের কৌশল; প্রমাণ দুর্বল |
| B | আছে | হ্যাঁ | সারাংশ | [Investor Sentiment by Money Flow Index and Stock Return](https://doi.org/10.5430/ijfr.v12n4p33) (২০২১) | ভিয়েতনাম, ১৩৮ শেয়ার: MFI-র মান পরের বাড়তি ফলের সাথে সম্পর্কিত, দুই প্রান্তে বেশি |
| C | আছে | হ্যাঁ | সারাংশ | [An Empirical Study on the Effectiveness of Money Flow Index (MFI) In Predicting Stock Price Movements in Selected Indian Companies](https://doi.org/10.15680/ijarety.2026.1302019) (২০২৬) | ভারতের চারটি শেয়ার, তিন মাস: MFI অন্য সূচকের সাথে মিলে কাজ করে বলে দাবি; নমুনা খুব ছোট |
| B | আছে | হ্যাঁ | সারাংশ | [Bulkowski-র volume study](https://www.thepatternsite.com/VolumeStudy.html) | ভাঙার সময় বেশি volume গড়ে মাত্র ~১.৮ পয়েন্ট বাড়তি চলা দেয়, কিন্তু পরে ফিরে আসাও বাড়ে (পাতাটি খোলেনি, খোঁজার ফলে দেখা) |

## VSA, Wyckoff ও ট্রেডারদের পদ্ধতি (৮টি)

| মান | নিজের প্রমাণ | আমাদের ডেটায় | পড়া | উৎস | মূল ধারণা ও ফল |
| --- | --- | --- | --- | --- | --- |
| C | আছে | হ্যাঁ | পুরো | [Modern VSA [GBB] (ওপেন সোর্স, নিজের পরিসংখ্যানসহ)](https://www.tradingview.com/script/e8TyzgH9/) | No Supply, No Demand, Climax candle সাধারণ candle-এর চেয়ে **আলাদা কিছু করেনি**; শুধু Spring/Upthrust-এ উল্টো চাপ ৫–৭ পয়েন্ট বেশি |
| C | নেই | হ্যাঁ | পুরো | [No Demand / No Supply bars (LuxAlgo)](https://www.luxalgo.com/library/concept/no-demand-no-supply-bars.md) | উল্টো দিকের সরু, কম volume-এর candle মানে ওই পক্ষ নেই। আমার নিয়ম: dryNoSupply |
| C | নেই | হ্যাঁ | পুরো | [Effort vs Result (LuxAlgo)](https://www.luxalgo.com/library/concept/effort-vs-result.md) | বেশি volume, ছোট নড়াচড়া = শুষে নেওয়া। আমার নিয়ম: result ও absorbed |
| C | নেই | হ্যাঁ | পুরো | [Weis Wave volume (LuxAlgo)](https://www.luxalgo.com/library/concept/weis-wave-volume.md) | ঢেউ ধরে volume যোগ করে ধাক্কা আর Pullback-এর তুলনা। আমার নিয়ম: drySum |
| C | আছে | হ্যাঁ | পুরো | [Wyckoff Spring-এর ৩২৪টি সংস্করণের পরীক্ষা (mql5)](https://www.mql5.com/en/blogs/post/782618) | শেখার সময়ে +০.২৩R, না দেখা সময়ে **−০.২৭R**: বহু চেষ্টার ফাঁদের পরিষ্কার উদাহরণ |
| C | নেই | হ্যাঁ | পুরো | [Low Volume Pullback (Trading Setups Review)](https://www.tradingsetupsreview.com/low-volume-pullback-strategy-expanded) | Pullback-এর volume আগের ধাক্কার চেয়ে কম হলে এন্ট্রি। কোনো পরিসংখ্যান দেয়নি |
| C | নেই | হ্যাঁ | পুরো | [Cumulative Volume Delta (Bitsgap)](https://bitsgap.com/academy/indicators/cumulative-volume-delta.md) | CVD-র ঢাল আর divergence-এর ব্যাখ্যা; প্রমাণ নেই। আমার নিয়ম: cvd |
| C | দাবি | হ্যাঁ | পুরো | [Volume Spread Analysis (takeprofitapp)](https://takeprofitapp.com/en/learn/volume-spread-analysis-vsa) | VSA-র নিয়মের তালিকা, বিক্রেতার নিজের দাবি |
