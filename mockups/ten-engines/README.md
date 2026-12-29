# দশ ইঞ্জিন, তিন কার্ডের জায়গায় (মকআপ)

Market Score-এর তিন কার্ড (Bull / Bear / Neutral) সরিয়ে ঠিক সেই জায়গায় দশটি নতুন ইঞ্জিন বসানোর ছয়টি নকশা: A, B, C, D, E ও সুপারিশ **R**। পাতা: `index.html`।

**R অ্যাপে এসেছে** (`src/ui/tenDraw.js`), তিন কার্ড আর নেই। এখানকার টুলগুলো পুরনো কার্ডের জায়গায় আঁকে, তাই চলে `d255d2d` সংস্করণে।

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
- **শেষ পরীক্ষা** (১৩ জুলাই ২০২৬-এর পরের দিনে, একবার): দশটিই পাস, [`research/ten/`](../../research/ten/README.md)। FUSE-এর আর Binance Futures লাগে না; EXIT ও BOOK-এর লাগে। ফোনে করা যায় এমন হিসাবে নেওয়ায় ছবির কয়েকটি ঘর অ্যাপের থেকে একটু আলাদা।

```bash
node mockups/ten-engines/tools/pictures.mjs         # সব ছবি → png/, জায়গা → data/strips.json
node mockups/ten-engines/tools/pictures.mjs check   # জায়গার বাইরে কিছু বদলায় কিনা → data/check.json
```
