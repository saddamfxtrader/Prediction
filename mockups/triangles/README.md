# Triangle, Wedge, Triple Top / Bottom ও Pennant: পরীক্ষা ও টুল
নকশা আগের প্যাটার্নগুলোরই (মালিকের কথায় আলাদা মকআপ নেই)। নিয়ম, ছবি আর ফল মূল `README.md`-এর "Triangle, Wedge, Triple Top / Bottom ও Pennant কীভাবে খোঁজা ও আঁকা হয়" অংশে।

- `data/plan.json`: ফল দেখার আগে লেখা প্রশ্ন, মাপ, placebo ও শর্ত। `data/dev.json`, `data/holdout.json`: একবারের ফল।
- `tools/test.mjs dev|holdout`: পরীক্ষা। hold-out একবারই পড়া হয়েছে; আবার চালালে শুধু আগের ফল ছাপে।
- `tools/repaint.mjs`: অ্যাপের ৯৯৯ ক্যান্ডেলের জানালা বনাম পুরো ইতিহাস → `data/repaint.json`।
- `tools/shown.mjs`: চার্টে কোন প্যাটার্ন কত সময় থাকে, আগে ও এখন → `data/shown.json`।
- `tools/make-docs.mjs`: `docs/pip-triangles.png` ও `docs/pip-triangles-marks.png` (`data/moments.json`-এর চারটি আসল মুহূর্ত, আর টেস্টের বানানো ক্যান্ডেল)।

প্রথম তিনটির ডেটা `mockups/divergence-rows/tools/fetch.sh` দিয়ে নামে (Binance-এর পাবলিক আর্কাইভ, ১ মিনিটের ক্যান্ডেল)। অ্যাপ এর কিছুই ব্যবহার করে না।
