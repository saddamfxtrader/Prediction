# Pin Bar, Morning / Evening Star, Inside Bar ও প্যাটার্নের নাম: পরীক্ষা ও টুল
আলাদা মকআপ নেই (মালিকের কথায়)। নিয়ম, ছবি আর ফল মূল `README.md`-এর "Pin Bar, Morning / Evening Star ও Inside Bar" আর "প্যাটার্নের নাম" অংশে।

- `data/plan.json`: ফল দেখার আগে লেখা প্রশ্ন, মাপ, placebo ও শর্ত। `data/dev.json`, `data/holdout.json`: একবারের ফল।
- `tools/test.mjs dev|holdout`: পরীক্ষা। hold-out একবারই পড়া হয়েছে; আবার চালালে শুধু আগের ফল ছাপে।
- `tools/repaint.mjs`: অ্যাপের ৯৯৯ ক্যান্ডেলের জানালা বনাম পুরো ইতিহাস, আর কোনটি কত সময় চার্টে থাকে → `data/repaint.json`।
- `tools/names.mjs`: নাম কতবার বসে, অন্য লেখার ওপর পড়ে কি না, পেছনে কতটা ক্যান্ডেল থাকে → `data/names.json`।
- `tools/make-docs.mjs`: `docs/pip-candles.png` (`data/moments.json`-এর ছয়টি আসল মুহূর্ত)।

ডেটা `mockups/divergence-rows/tools/fetch.sh` দিয়ে নামে (Binance-এর পাবলিক আর্কাইভ, ১ মিনিটের ক্যান্ডেল)। অ্যাপ এর কিছুই ব্যবহার করে না।
