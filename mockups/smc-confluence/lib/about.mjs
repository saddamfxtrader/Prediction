/* What each design is, for the sheets and the README. blind: how the colour-blind check came out (looked at in png/designs.png, the row under each design). */
export const BEST = 'SMR';
export const ABOUT = {
  SM1: { name: 'Signal Line', short: 'চার্টের নিচে নতুন সারি', idea: 'RSI ও FLOW-এর মতো একটি নতুন সারি: বাঁয়ে সংকেত, মাঝে দুই %, ডানে ১০ ঘর।', good: 'চার্টে প্রায় কিছু পড়ে না, আর সব সময় এক জায়গায়।', bad: 'ছবি এক সারি লম্বা হয়, তাই ভাসমান উইন্ডোয় ক্যান্ডেল আর সব লেখা ৮% ছোট হয়ে যায়।' },
  SM2: { name: 'Corner Tile', short: 'বাঁয়ে নিচের কোণে টাইল', idea: 'এক টাইলে সংকেত, %, ১০ ঘর। বাঁয়ে নিচের কোণে, কারণ ওপরের দুই কোণে আগে থেকেই লেখা আছে।', good: 'সব এক জায়গায়, সহজে চোখে পড়ে।', bad: 'বছরে ৫০% সময় ওই কোণে ক্যান্ডেল থাকে, তখন টাইল ক্যান্ডেল ঢেকে দেয়।' },
  SM3: { name: 'Layer Strip', short: 'চার্টের তলায় ১০ ঘরের ফিতা', idea: 'চার্টের তলায় নামসহ ১০ ঘর, দুই প্রান্তে দুই %।', good: 'দশটি স্তর সব সময় নামসহ দেখা যায়।', bad: 'সবচেয়ে বেশি জায়গা নেয়, কিছু না ঘটলেও ৬%।' },
  SM4: { name: 'Layer Ladder', short: '১০ ধাপের সিঁড়ি', idea: 'দশ ধাপের সিঁড়ি; স্তর পূর্ণ হলে ধাপ ভরে।', good: 'কতটা এগিয়েছে, এক নজরে বোঝা যায়।', bad: 'সিঁড়ি দেখে মনে হয় স্তরগুলো ক্রমে পূর্ণ হয়, অথচ তা নয়। চার্টের দামের দাগের সাথেও গুলিয়ে যায়।' },
  SM5: { name: 'Zone First', short: 'সব কথা POI-র গায়ে', idea: 'সংকেত, %, স্তর, সব POI-র পাশে লেখা।', good: 'চোখ ক্যান্ডেল থেকে সরে না।', bad: 'দাম যেখানে, লেখাও সেখানে: ভিড় সেখানেই বাড়ে। প্রতিবার জায়গা বদলায়, আর POI না থাকলে লেখার ঠিকানা থাকে না।' },
  SMR: { name: 'সুপারিশ', short: 'কথা চার্টের বাইরে, চার্টে শুধু POI', idea: 'গোনা ও % ক্যান্ডেলের বাঁয়ের খালি ফিতায়, ১০ স্তর চার্টের ঠিক নিচের খালি ফাঁকে। নতুন সংকেত এলেই শুধু একটি ফলক।', good: 'সংকেত না থাকলে চার্টে কিছুই পড়ে না, ক্যান্ডেলও ছোট হয় না। সব মাপে জায়গার সীমার ভেতরে।', bad: 'লেখা ছোট। চওড়া উইন্ডোয় সব স্তরের নাম আঁটে না, তখন শুধু অপূর্ণ স্তরের নাম লেখা হয়।' },
};
/** The nine moments the prompt asks for, and two more. */
export const MOMENTS = [['ten', 'চূড়ান্ত 10/10 · STRONG SELL'], ['sbuy', 'STRONG BUY'], ['buy', 'BUY'], ['ssell', 'STRONG SELL'], ['none', 'NO TRADE, দুই পক্ষ সমান'], ['armed', 'ARMED: M1-এর অপেক্ষা'], ['invalid', 'INVALID'], ['crowd', 'সবচেয়ে ভিড়: DIP ও ৫ মিনিটের ফলক, Pattern'], ['off', 'ডেটা নেই']];
/** Which conditions stand in which layer of the list that opens on a touch. */
export const GROUPS = { HTF: [21, 22], STRUCT: [1, 3, 2, 28], LIQ: [6, 7, 12], SHIFT: [4, 15], POI: [10, 11, 13, 14], LOC: [16, 17], TIME: [8], M1: [5, 27], PROOF: [18, 19, 20, 23, 24, 25, 26], TARGET: [9] };
export const LAYER_BN = { HTF: 'H4 ও H1 কোন দিকে', STRUCT: 'M15 ও M5-এর কাঠামো', LIQ: 'Liquidity নেওয়া হয়েছে', SHIFT: 'M5 ঘুরেছে, জোরালো চালে', POI: 'বৈধ Zone-এ ফিরেছে', LOC: 'Premium / Discount, OTE', TIME: 'সেশন ও Killzone', M1: 'Zone-এ M1 ঘুরেছে', PROOF: 'বাড়তি প্রমাণ', TARGET: 'লক্ষ্য ও জায়গা' };
