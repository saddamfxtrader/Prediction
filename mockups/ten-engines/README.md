# দশ ইঞ্জিন, তিন কার্ডের জায়গায় (মকআপ)

Market Score-এর তিন কার্ড (Bull / Bear / Neutral) সরিয়ে ঠিক সেই জায়গায় দশটি নতুন ইঞ্জিন বসানোর ছয়টি নকশা: A, B, C, D, E ও সুপারিশ **R**। অ্যাপের কোনো ফাইল এখানে বদলায়নি। পাতা: `index.html`।

| ঘর | ইঞ্জিন | | ঘর | ইঞ্জিন |
|---|---|---|---|---|
| TRAP | Breakout Trap | | FUSE | Snap-Back Fusion |
| M15 | M15 Close Filter | | GRND | Grind Exhaustion |
| EXIT | Forced Exit | | FAIR | Fair Price Stretch |
| LADR | Break Ladder | | AREA | Value Area Return |
| BOOK | Order Book Refill | | HIDE | Hidden Accumulation |

- **জায়গা:** PiP-এ (১২৮০ পিক্সেল) ২৯১ থেকে ৩৬৬, উচ্চতা একই। বাড়তিটুকু শুধু LIVE-এর ডানের খালি অংশ আর countdown-এর ৭০% ফন্ট থেকে। এর বাইরে বদলানো পিক্সেল: ০ (`data/check.json`)।
- **R:** আগে উত্তর (কোন দিকে কয়টি বেশি; ৪ থেকে ভরে জ্বলে), তারপর দশ ঘর; ঘরের নিচের দাগ বলে জ্বলতে কতটা বাকি।
- **মুহূর্তগুলো আসল** (২০২৬, `data/ten.json`), অ্যাপের নিজের হিসাবে আঁকা (`data/moments.json`)।
- **বাকি:** শর্ত আগে লিখে ১৩ জুলাই ২০২৬-এর পরের দিনে একবার চূড়ান্ত পরীক্ষা; EXIT, BOOK ও FUSE-এর লাইভ Binance Futures ডেটা।

```bash
node mockups/ten-engines/tools/pictures.mjs         # সব ছবি → png/, জায়গা → data/strips.json
node mockups/ten-engines/tools/pictures.mjs check   # জায়গার বাইরে কিছু বদলায় কিনা → data/check.json
```
