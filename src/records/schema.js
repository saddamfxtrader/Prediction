import { SECTION_ORDER } from '../engine/sectionBias.js';

/**
 * The one description of every value the records and the Export file hold: its key (a dot
 * path inside the record), meaning and unit. The records are built to it (recordOf.js), the
 * Export's value list is written from it (exportFile.js), and a test checks that every key
 * of a record is in it and every key in it is in a record (null when there is no value:
 * never left out). FILE_SCHEMA_VERSION (src/core/version.js) is raised when it changes.
 */

const f = (key, meaning, unit = '—') => Object.freeze({ key, meaning, unit });

/** The rule's conditions (src/engine/m5Signal.js evaluateSignal, rule 4), in its order. */
export const CONDITIONS = Object.freeze(['live', 'fromSec', 'toSec', 'grid', 'lead', 'cap', 'trend', 'timing', 'families', 'recent', 'stretch', 'quality', 'cautions', 'hold']);
/**
 * Seconds of the decision candle (the one before) at which a candle record keeps what the rule
 * said about the candle: in the signal window (SIGNAL.window), every 30 s.
 */
export const MOMENTS = Object.freeze([180, 210, 240, 270]);
export const CATEGORIES = Object.freeze({
  veryFor: 'খুব ভালোভাবে পক্ষে',
  slightlyFor: 'সামান্য পক্ষে',
  slightlyAgainst: 'সামান্য বিপক্ষে',
  notAtAll: 'একদমই পক্ষে নয়',
});

/** The strategies at one moment (at the signal, and again at the close of a failed signal). */
function strategyFields(p) {
  return [
    ...SECTION_ORDER.map((id) => f(`${p}.sections.${id}`, `M5 মিটারের "${id}" সেকশন: Bullish অংশ (৫০ = সমান)`, '% (0–100)')),
    f(`${p}.score`, 'M5 মিটারের স্কোর (নিডল)', '−100…+100'),
    f(`${p}.side`, 'M5 মিটারের দিক', 'Bullish / Bearish / Balanced'),
    f(`${p}.velocity`, 'স্কোরের গতি: শেষ ছোট উইন্ডোতে স্কোরের বদল', 'পয়েন্ট'),
    f(`${p}.velocityWindowSec`, 'গতির উইন্ডো', 's'),
    f(`${p}.agreePct`, 'মিটারের দিকের সাথে একমত ওজন', '%'),
    f(`${p}.agreeN`, 'একমত সেকশনের সংখ্যা', 'সংখ্যা'),
    f(`${p}.sectionsTotal`, 'ডেটা আছে এমন সেকশনের সংখ্যা', 'সংখ্যা'),
    ...['internal', 'external'].flatMap((k) => [
      f(`${p}.smc.${k}.trend`, `SMC ${k === 'internal' ? 'Internal (I)' : 'External (E)'} ট্রেন্ড`, 'up / down / null'),
      f(`${p}.smc.${k}.bos`, `SMC ${k === 'internal' ? 'I' : 'E'} শেষ BOS-এর দিক`, '+1 / −1'),
      f(`${p}.smc.${k}.choch`, `SMC ${k === 'internal' ? 'I' : 'E'} শেষ CHoCH-এর দিক`, '+1 / −1'),
    ]),
    ...['resistance', 'support'].flatMap((k) => [
      f(`${p}.sr.${k}.distUsd`, `নিকটতম ${k === 'resistance' ? 'Resistance' : 'Support'}-এর দূরত্ব (দাম থেকে)`, 'USD'),
      f(`${p}.sr.${k}.score`, `নিকটতম ${k === 'resistance' ? 'Resistance' : 'Support'}-এর শক্তি (Strength Score)`, '0–100'),
    ]),
    f(`${p}.triangles.white`, 'সাদা ত্রিভুজ: দ্রুত সেকশনগুলোর অবস্থান', '−100…+100'),
    f(`${p}.triangles.cyan`, 'ফিরোজা ত্রিভুজ: নিকটতম Support ও Resistance-এর মাঝে দামের অবস্থান', '−100 (Support) … +100 (Resistance)'),
    f(`${p}.closeEstimate.up`, 'M5 Close Estimate: Up-এর সম্ভাবনা', '0–1'),
    f(`${p}.closeEstimate.n`, 'Close Estimate যত পুরোনো ক্যান্ডেলের ওপর দাঁড়িয়ে', 'সংখ্যা'),
    f(`${p}.cautions.turn`, 'সতর্কতা TURN?', 'true / false'),
    f(`${p}.cautions.conflict`, 'সতর্কতা CONFLICT', 'true / false'),
    f(`${p}.cautions.volUp`, 'সতর্কতা VOL↑', 'true / false'),
    f(`${p}.cautions.early`, 'সতর্কতা EARLY', 'true / false'),
    ...['m1', 'm15'].flatMap((k) => [
      f(`${p}.${k}.side`, `${k.toUpperCase()} মিটারের দিক`, 'Bullish / Bearish / Balanced'),
      f(`${p}.${k}.score`, `${k.toUpperCase()} মিটারের স্কোর`, '−100…+100'),
      f(`${p}.${k}.fast`, `${k.toUpperCase()} সাদা ত্রিভুজ`, '−100…+100'),
      f(`${p}.${k}.up`, `${k.toUpperCase()} Close Estimate: Up-এর সম্ভাবনা`, '0–1'),
    ]),
    ...agreeFields(`${p}.agree`, 'এই মুহূর্তে'),
  ];
}

const σ5 = 'σ (৫ মিনিটের: σ₁ₘ × √5)';

/**
 * The reading of every component (src/engine/agreement.js) at one moment, under `p`.
 * when: the moment in words, at the start of each meaning.
 */
function agreeFields(p, when) {
  return [
    f(`${p}.side`, `${when}: যে দিকে বেশি ওজন (গুরুত্বের ক্রমে)`, 'Up / Down / null'),
    f(`${p}.pct`, `${when}: সেই দিকের উপাদানগুলোর ওজনের ভাগ (গুরুত্বের ক্রমে: M15 E/I ৫, M5 E/I ৪, M1 E/I ৩, কার্ড ২, বাকি ১ ভাগ); ১০০ শুধু যখন প্রতিটি উপাদান একই দিকে`, '% (0–100)'),
    f(`${p}.strength`, `${when}: শক্তি: সেই দিকের প্রতিটি উপাদান কত স্পষ্টভাবে হেলে আছে, একই ওজনে গড় (E/I: CHoCH আর BOS দুটোই সেই দিকে = পূর্ণ, একটি = অর্ধেক; জোড়া কার্ড: দুই বারের পার্থক্য ÷ যোগফল; সেকশনের মোট: Bull − Bear; বাকি: পূর্ণ)`, '0–100'),
    f(`${p}.total`, `${when}: গোনা উপাদান (M1-এর ৫টি গঠনগত N/A আর বন্ধ Futures বাদে)`, 'সংখ্যা'),
    f(`${p}.up`, `${when}: Up (Bullish) দেখানো উপাদান`, 'সংখ্যা'),
    f(`${p}.down`, `${when}: Down (Bearish) দেখানো উপাদান`, 'সংখ্যা'),
    f(`${p}.balanced`, `${when}: Balanced (নিরপেক্ষ) উপাদান`, 'সংখ্যা'),
    f(`${p}.na`, `${when}: দিক নেই এমন উপাদান: ডেটা নেই (N/A), বা কোনো ঘটনা নেই (দুই দিকেই ০; none-এ আলাদা)`, 'সংখ্যা'),
    f(`${p}.none`, `${when}: যে জোড়া কার্ডে দুই দিকেই ০ (কোনো ঘটনা ঘটেনি: প্রমাণ নেই, সমান লড়াই নয়)`, 'সংখ্যা'),
    f(`${p}.cautions`, `${when}: চালু সতর্কতা (WAIT, TURN?, CONFLICT, VOL↑, EARLY; যেকোনো টাইমফ্রেমে)`, 'সংখ্যা'),
    f(`${p}.code`, `${when}: প্রতিটি উপাদানের দিক, একটি অক্ষরে, file.components-এর ক্রমে: U = Up, D = Down, B = Balanced, N = N/A, O = কোনো ঘটনা নেই (দুই দিকেই ০), x = গোনা হয়নি (Futures বন্ধ, বা M1-এ গঠনগতভাবে ডেটা থাকতে পারে না)`, 'টেক্সট'),
    f(`${p}.cautionCode`, `${when}: প্রতিটি সতর্কতা, file.cautions-এর ক্রমে: 1 = চালু, 0 = বন্ধ`, 'টেক্সট'),
    f(`${p}.eiCode`, `${when}: E/I structure-এর দিক (শেষ CHoCH বা BOS), file.ei-এর ক্রমে (M15 E, M15 I, M5 E, M5 I, M1 E, M1 I): U = Up, D = Down, N = এখনো কোনো ভাঙন নেই`, 'টেক্সট'),
    f(`${p}.familyCode`, `${when}: প্রতিটি পরিবারের ভোট (পরিবারের উপাদানগুলোর বেশিরভাগ যে দিকে), file.families-এর ক্রমে: U = Up, D = Down, B = সমান বা প্রমাণ নেই`, 'টেক্সট'),
    f(`${p}.recentNet`, `${when}: M5-এর সাম্প্রতিক উপাদান (20s ও 1m Momentum, Buying/Selling 20s ও 1m, Velocity, White triangle): Up − Down`, 'সংখ্যা'),
  ];
}

/** The rule's layers at one look, under `p` (rule 4: src/engine/m5Signal.js LAYERS). */
function layerFields(p, when) {
  return [
    f(`${p}.trend`, `${when}: ট্রেন্ড (M15 ও M5-এর E আর I structure সব একই দিকে হলে সেই দিক)`, 'Up / Down / null'),
    f(`${p}.layers`, `${when}: নিয়মের ৮টি স্তরের কতটি পূরণ হয়েছিল (trend, timing, families, recent, stretch, quality, cautions, hold)`, 'সংখ্যা (0–8)'),
    f(`${p}.failed`, `${when}: যে স্তরগুলো পূরণ হয়নি, কমা দিয়ে`, 'টেক্সট'),
    f(`${p}.familiesAgainst`, `${when}: ট্রেন্ডের বিপক্ষে থাকা পরিবার (M15 ও M5), কমা দিয়ে`, 'টেক্সট'),
  ];
}

const time = (p = '') => [
  f(`${p}id`, 'M5 ক্যান্ডেলের Open সময় (রেকর্ডের চাবি): সিগনালের রেকর্ডে সেই ক্যান্ডেল, যার দিক সিগনাল বলেছে (সিগনাল বাজে তার আগের ক্যান্ডেলে)', 'ms, UTC epoch'),
  f(`${p}candle`, 'ক্যান্ডেল, স্থানীয় সময়ে', 'HH:MM'),
  f(`${p}candleOpenUtc`, 'ক্যান্ডেলের Open', 'ISO 8601 UTC'),
  f(`${p}weekdayUtc`, 'সপ্তাহের দিন (UTC)', 'Mon…Sun'),
  f(`${p}hourUtc`, 'দিনের ঘণ্টা (UTC)', '0–23'),
  f(`${p}session`, 'ট্রেডিং সেশন', 'নাম'),
  f(`${p}sessionId`, 'ট্রেডিং সেশনের id', 'asia / london / ny / overlap / off / weekend'),
  f(`${p}volatility.sigma1mPct`, 'ক্যান্ডেলের আগের ৬০ মিনিটের সাধারণ ১-মিনিট নড়াচড়া (σ)', '% of price'),
  f(`${p}volatility.sigma1mUsd`, 'একই σ, ডলারে', 'USD'),
  f(`${p}volatility.atrUsd`, 'M5-এর ATR', 'USD'),
  f(`${p}volatility.state`, 'Volatility অবস্থা (Contracting / Normal / Expanding)', 'নাম'),
  f(`${p}regime`, 'M5 মিটারের regime', 'TREND / RANGE / EXPANSION / null'),
];

const tech = [
  f('tech.appVersion', 'অ্যাপের সংস্করণ', 'টেক্সট'),
  f('tech.commit', 'git commit (জানা থাকলে)', 'টেক্সট / null'),
  f('tech.ruleVersion', 'সিগনাল-নিয়মের সংস্করণ (SIGNAL.ruleVersion)', 'সংখ্যা'),
  f('tech.schemaVersion', 'ফাইলের গঠনের সংস্করণ', 'সংখ্যা'),
  f('tech.live', 'ডেটা Live ছিল কি না', 'true / false'),
];

export const SIGNAL_FIELDS = Object.freeze([
  ...time(),
  f('signalAtUtc', 'সিগনালের মুহূর্ত', 'ISO 8601 UTC'),
  f('signalAtLocal', 'সিগনালের মুহূর্ত, স্থানীয় সময়', 'ISO 8601 + offset'),
  f('timeZone', 'স্থানীয় সময় অঞ্চল', 'IANA নাম'),
  f('utcOffsetMin', 'UTC থেকে স্থানীয় সময়ের পার্থক্য', 'মিনিট'),
  f('second', 'আগের (চলমান) ক্যান্ডেলের কত সেকেন্ডে সিগনাল বাজল', 's'),
  f('leadSec', 'সিগনালের কত সেকেন্ড পরে এই ক্যান্ডেল খুলল', 's'),
  f('direction', 'সিগনালের দিক: এই ক্যান্ডেল কোন রঙে বন্ধ হবে (নিয়ম ৪: M15 ও M5-এর E/I ট্রেন্ডের দিক)', 'Up (সবুজ) / Down (লাল)'),
  f('strength', 'সিগনালের শক্তি (= atSignal.agree.strength): গুরুত্বের ক্রমের ওজনে উপাদানগুলো কত স্পষ্টভাবে এই দিকে', '0–100'),
  f('price', 'সিগনালের মুহূর্তে দাম', 'USD'),
  f('open', 'এই ক্যান্ডেলের Open (ফলের সাথে লেখা হয়: সিগনালের সময় ক্যান্ডেল খোলেনি)', 'USD'),
  f('running.open', 'সিগনালের সময়ের চলমান ক্যান্ডেলের Open', 'USD'),
  f('running.moveUsd', 'সিগনালের মুহূর্তে চলমান ক্যান্ডেল: দাম − তার Open', 'USD'),
  f('running.moveSigma', 'একই, ৫ মিনিটের σ-তে: ln(দাম ÷ Open) ÷ (σ × √5)', σ5),
  f('fairUp', 'ন্যায্য সম্ভাবনা: পরের ক্যান্ডেল খোলার আগে দামের অবস্থান কিছু বলে না, তাই ০.৫', '0–1'),
  f('fairSide', 'সিগনালের দিকের ন্যায্য সম্ভাবনা (খোলার মুহূর্তে বাজার যত দাম চায়: ০.৫)', '0–1'),
  f('hour.count', 'এই ঘণ্টায় (UTC) আগের ক্যান্ডেলগুলোর জন্য আগেই কতটি সিগনাল (ঘণ্টায় সর্বোচ্চ SIGNAL.maxPerHour; কোনো ন্যূনতম নেই)', 'সংখ্যা'),
  f('result.close', 'ক্যান্ডেলের Close', 'USD'),
  f('result.usd', 'Close − Open', 'USD'),
  f('result.sigma', 'ln(Close / Open) ÷ (σ × √5)', 'σ (৫ মিনিটের)'),
  f('result.afterSignalUsd', 'Close − সিগনালের মুহূর্তের দাম', 'USD'),
  f('result.maxFavorableUsd', 'ক্যান্ডেলের Open থেকে সিগনালের দিকে সবচেয়ে বেশি নড়াচড়া', 'USD'),
  f('result.maxAdverseUsd', 'ক্যান্ডেলের Open থেকে উল্টো দিকে সবচেয়ে বেশি নড়াচড়া', 'USD'),
  f('result.outcome', 'ফল: পক্ষে / বিপক্ষে / সমান (Close = Open)', 'for / against / tie'),
  f('result.won', 'জিতেছে কি না (প্রজেক্টের নিয়মে সমান = Down)', 'true / false'),
  f('result.category', 'ফলের ভাগ (σ দিয়ে): veryFor ≥ +0.5σ, slightlyFor > 0, slightlyAgainst > −0.5σ, notAtAll', 'veryFor / slightlyFor / slightlyAgainst / notAtAll'),
  f('result.categoryBn', 'ফলের ভাগ, বাংলায়', 'টেক্সট'),
  f('result.source', 'ফল কোথা থেকে: Live ক্যান্ডেল, না পরে Binance থেকে পূরণ', 'live / filledLater / null (ক্যান্ডেল চলছে)'),
  f('result.closedAtUtc', 'ক্যান্ডেল বন্ধের সময়', 'ISO 8601 UTC'),
  ...strategyFields('atSignal'),
  ...CONDITIONS.flatMap((c) => [
    f(`rule.conditions.${c}.value`, `শর্ত "${c}": মান`, 'শর্তের একক'),
    f(`rule.conditions.${c}.threshold`, `শর্ত "${c}": সীমা`, 'শর্তের একক'),
    f(`rule.conditions.${c}.margin`, `শর্ত "${c}": মান − সীমা (০ বা বেশি = পূরণ)`, 'শর্তের একক'),
    f(`rule.conditions.${c}.ok`, `শর্ত "${c}" পূরণ হয়েছে কি না`, 'true / false'),
  ]),
  ...strategyFields('atClose'),
  f('atCloseNote', 'atClose কখন থাকে: শুধু ব্যর্থ সিগনালে, Live ক্যান্ডেল বন্ধে; অন্যথায় সব null', 'টেক্সট'),
  ...tech,
  f('tech.ranIn', 'সিগনাল কোথায় চলছিল', 'pip / dashboard / both'),
  f('tech.dataGap', 'সিগনালের আগে চলমান ক্যান্ডেলে সেকেন্ড বাদ পড়েছিল কি না (= missingSeconds > 0; অ্যাপ 40-এ ডেটা এক মুহূর্ত Live না থাকলেও true হতো, সেকেন্ড বাদ না পড়লেও)', 'true / false'),
  f('tech.missingSeconds', 'বাদ পড়া সেকেন্ড', 's'),
  f('tech.notLiveSec', 'সিগনালের আগে চলমান ক্যান্ডেলে (প্রথম Live দেখা থেকে সিগনাল পর্যন্ত) কত সেকেন্ড ডেটা Live দেখা যায়নি: stale, syncing, offline বা পাতা থেমে থাকা; ০ = পুরো সময় Live', 's / null (অ্যাপ 41-এর আগের রেকর্ড)'),
  f('tech.tab', 'কোন ট্যাব রেকর্ড করেছে', 'id'),
  f('tech.sound.played', 'সাউন্ড আসলে বেজেছিল কি না (যেকোনো ট্যাবে বা ভাসমান window-এ)', 'true / false / null (জানা নেই: সংস্করণ ৪০-এর আগের রেকর্ড)'),
  f('tech.sound.muted', 'যে ট্যাব লিখেছে, সেখানে ড্যাশবোর্ডে সাউন্ড বন্ধ করা ছিল কি না', 'true / false / null'),
  f('tech.sound.locked', 'সাউন্ড চালু হয়নি: কোনো ট্যাপে সাউন্ড চালু করা হয়নি, বা ব্রাউজার অডিও থামিয়ে রেখেছিল', 'true / false / null'),
  f('tech.sound.where', 'বাজার (বা বাজাতে চাওয়ার) মুহূর্তে অ্যাপ কোথায় দেখা যাচ্ছিল', 'pip / dashboard / both / null'),
]);

export const CANDLE_FIELDS = Object.freeze([
  ...time(),
  f('ohlc.open', 'Open', 'USD'),
  f('ohlc.high', 'High', 'USD'),
  f('ohlc.low', 'Low', 'USD'),
  f('ohlc.close', 'Close', 'USD'),
  f('result.usd', 'Close − Open', 'USD'),
  f('result.sigma', 'ln(Close / Open) ÷ (σ × √5)', 'σ (৫ মিনিটের)'),
  f('result.direction', 'ক্যান্ডেলের রং', 'Up / Down / tie'),
  f('result.source', 'ফল কোথা থেকে', 'live / filledLater'),
  f('decided', 'আগের ক্যান্ডেলে নিয়ম এই ক্যান্ডেল নিয়ে Live সিদ্ধান্ত নিয়েছিল কি না (সিগনাল দেয়নি)', 'true / false'),
  f('closest.second', 'আগের ক্যান্ডেলের সিগনাল-সময়ের (SIGNAL.window) যে সেকেন্ডে নিয়ম সিগনালের সবচেয়ে কাছে ছিল: সবচেয়ে বেশি স্তর পূরণ, তারপর সবচেয়ে কম উপাদান দিকের বাইরে (Live দেখা; সমান হলে প্রথমটি)', 's'),
  ...layerFields('closest', 'সেই সেকেন্ডে (closest.second)'),
  ...agreeFields('closest', 'সেই সেকেন্ডে (closest.second)'),
  ...MOMENTS.flatMap((s) => [
    f(`moments.s${s}.runningMoveUsd`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: দাম − সেই ক্যান্ডেলের Open`, 'USD'),
    f(`moments.s${s}.agreeSide`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: যে দিকে বেশি ওজন`, 'Up / Down / null'),
    f(`moments.s${s}.agreePct`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: সেই দিকের ওজনের ভাগ (১০০ = সব একমত)`, '% (0–100)'),
    f(`moments.s${s}.offSide`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: দিকের বাইরে থাকা উপাদান (বিপক্ষে + Balanced + N/A)`, 'সংখ্যা'),
    f(`moments.s${s}.cautions`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: চালু সতর্কতা`, 'সংখ্যা'),
    f(`moments.s${s}.layers`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: নিয়মের ৮টি স্তরের কতটি পূরণ (PiP-এর % = এর ভাগ)`, 'সংখ্যা (0–8)'),
    f(`moments.s${s}.score`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: M5 মিটারের স্কোর`, '−100…+100'),
    f(`moments.s${s}.m1Side`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: M1-এর দিক`, 'Bullish / Bearish / Balanced'),
    f(`moments.s${s}.m15Side`, `আগের ক্যান্ডেলের ${s} সেকেন্ডে: M15-এর দিক`, 'Bullish / Bearish / Balanced'),
  ]),
  f('coveragePct', 'ক্যান্ডেলের কত অংশ Live দেখা গেছে', '%'),
  ...tech,
]);

export const UPTIME_FIELDS = Object.freeze([
  f('start', 'অংশের শুরু', 'ISO 8601 UTC'),
  f('end', 'অংশের শেষ', 'ISO 8601 UTC'),
  f('state', 'অবস্থা: live (চালু, ডেটা Live), offline, stale (নতুন trade নেই), syncing, paused (পাতা থেমে ছিল), closed (কোনো পাতা খোলা ছিল না)', 'নাম'),
  f('seconds', 'দৈর্ঘ্য', 's'),
]);

const breakdown = (key, meaning) => f(key, `${meaning}: { ভাগ: { signals, won, winRatePct } }`, 'সংখ্যা, %');

export const SUMMARY_FIELDS = Object.freeze([
  f('summary.periodFrom', 'প্রথম রেকর্ড', 'ISO 8601 UTC'),
  f('summary.periodTo', 'শেষ রেকর্ড', 'ISO 8601 UTC'),
  f('summary.lastReset', 'শেষ Reset', 'ISO 8601 UTC / null'),
  f('summary.uptimeHours', 'অ্যাপ চালু (Live ডেটা) মোট', 'ঘণ্টা'),
  f('summary.signals', 'মোট সিগনাল (ফল জানা)', 'সংখ্যা'),
  f('summary.pending', 'ফল এখনও জানা নেই', 'সংখ্যা'),
  f('summary.for', 'পক্ষে', 'সংখ্যা'),
  f('summary.against', 'বিপক্ষে', 'সংখ্যা'),
  f('summary.tie', 'সমান (Close = Open; প্রজেক্টের নিয়মে Down)', 'সংখ্যা'),
  f('summary.won', 'জয় (সমান = Down ধরে)', 'সংখ্যা'),
  f('summary.winRatePct', 'জয়ের হার', '%'),
  f('summary.winRateLowPct', 'জয়ের হারের ৯৫% পরিসর: নিচ (Wilson)', '%'),
  f('summary.winRateHighPct', 'জয়ের হারের ৯৫% পরিসর: ওপর (Wilson)', '%'),
  f('summary.fairPct', 'গড় ন্যায্য সম্ভাবনা (সিগনালের দিকের; পরের ক্যান্ডেল খোলার আগে ৫০)', '%'),
  f('summary.edgePct', 'এজ = জয়ের হার − গড় ন্যায্য সম্ভাবনা', '% পয়েন্ট'),
  f('summary.simpleRulePct', 'সরল নিয়ম, সিগনালের নিয়মের ধরনেই: নিয়ম ৩ ও ৪-এর (trend following) রেকর্ডে সিগনালের মুহূর্তে চলমান ক্যান্ডেল যে রঙে, পরের ক্যান্ডেলও সেই রঙে বন্ধ হবে; নিয়ম ২-এর রেকর্ডে তার উল্টো রঙে; নিয়ম ১-এর পুরোনো রেকর্ডে দাম Open-এর ওপরে = সবুজ: জয়ের হার', '%'),
  f('summary.signalsPerHour', 'ঘণ্টায় সিগনাল (শুধু চালু সময়)', 'সংখ্যা'),
  f('summary.categories', 'ফলের ভাগ: { veryFor, slightlyFor, slightlyAgainst, notAtAll }', 'সংখ্যা'),
  breakdown('summary.byDirection', 'দিক অনুযায়ী'),
  breakdown('summary.byStrength', 'শক্তি (strength) অনুযায়ী: <60 / 60–69 / 70–79 / 80–89 / 90–100'),
  breakdown('summary.bySession', 'সেশন অনুযায়ী'),
  breakdown('summary.byHourUtc', 'দিনের ঘণ্টা (UTC) অনুযায়ী'),
  breakdown('summary.byWeekdayUtc', 'সপ্তাহের দিন অনুযায়ী'),
  breakdown('summary.byCandlePart', 'আগের (চলমান) ক্যান্ডেলের কোন অংশে সিগনাল বাজল (সেকেন্ড)'),
  breakdown('summary.byAppVersion', 'অ্যাপ ও নিয়মের সংস্করণ অনুযায়ী'),
  breakdown('summary.bySource', 'Live ফল বনাম পরে পূরণ করা ফল'),
  f('summary.bySmc', 'SMC E/I (atSignal.smc) সিগনালের দিকের সাথে একমত (agree), বিপক্ষে (oppose) বা মান নেই (none) থাকলে জয়ের হার: { "I trend" / "I BOS" / "I CHoCH" / "E trend" / "E BOS" / "E CHoCH": { agree, oppose, none: { signals, won, winRatePct } } }', 'সংখ্যা, %'),
  f('summary.byStrategy', 'প্রতিটি কৌশল (M5 সেকশন, মিটারের স্কোর, সাদা ত্রিভুজ, Close Estimate, M1/M15-এর দিক, SMC ট্রেন্ড) সিগনালের মুহূর্তে সিগনালের সাথে একমত, বিপক্ষে বা মান ছাড়া থাকলে জয়ের হার: { কৌশল: { agree, oppose, none: { signals, won, winRatePct } } }', 'সংখ্যা, %'),
  f('summary.hours', 'এখনকার নিয়মের (SIGNAL.ruleVersion) পুরো Live ঘড়ির ঘণ্টা (UTC; ঘণ্টার ১২টি পরের ক্যান্ডেলের সবকটির সিদ্ধান্ত Live): { fullHours (এমন ঘণ্টা), maxPerHour (SIGNAL.maxPerHour; কোনো ন্যূনতম নেই), withoutSignal (একটিও সিগনাল না আসা ঘণ্টা), overMax (maxPerHour-এর বেশি), mean, perHour: { "YYYY-MM-DDTHH:00Z": সিগনাল } }', 'সংখ্যা'),
  f('summary.leadSec', 'পরের ক্যান্ডেল খোলার কত সেকেন্ড আগে সিগনাল বেজেছে (leadSec): { n, mean, min, max }', 's'),
  f('summary.closest', 'সিগনাল না আসা ক্যান্ডেল (এখনকার নিয়ম, closest আছে): নিয়মের সিগনাল-সময়ে সবচেয়ে কাছের মুহূর্তে ৮টি স্তরের কতটি পূরণ হয়েছিল: { candles, min, median, max, all7 (hold ছাড়া বাকি ৭টি পূরণ হয়েছিল এমন ক্যান্ডেল) }', 'সংখ্যা'),
  f('summary.blockers', 'সিগনাল আটকানো স্তর: সিগনাল না আসা ক্যান্ডেলের সবচেয়ে কাছের মুহূর্তে (closest) কোন স্তর কতবার পূরণ হয়নি: [{ layer, times, sharePct (ক্যান্ডেলের কত %-এ) }]', 'তালিকা'),
  f('summary.familyBlockers', 'সিগনাল আটকানো পরিবার: সবচেয়ে কাছের মুহূর্তে ট্রেন্ডের বিপক্ষে থাকা পরিবার কতবার: [{ family ("টাইমফ্রেম পরিবার"), times, sharePct }]', 'তালিকা'),
  f('summary.mostFlipped', 'ব্যর্থ সিগনালে সবচেয়ে বেশিবার উল্টে যাওয়া কৌশল: { strategy, times, failures }', 'নাম, সংখ্যা'),
  f('summary.longestLosingStreak', 'টানা সবচেয়ে বেশি হার', 'সংখ্যা'),
  f('summary.nonSignalCandles', 'সিগনাল না আসা ক্যান্ডেলের রেকর্ড', 'সংখ্যা'),
  f('summary.trimmedCandles', 'জায়গা বাঁচাতে মুছে ফেলা পুরোনো সিগনাল-ছাড়া ক্যান্ডেলের রেকর্ড', 'সংখ্যা'),
  f('summary.tieRule', 'সমান ফলের নিয়ম', 'টেক্সট'),
]);

/** The Export file's own facts (its JSON block "file", beside the summary). */
export const FILE_FIELDS = Object.freeze([
  f('file.schemaVersion', 'ফাইলের গঠনের (এই মানের তালিকার) সংস্করণ', 'সংখ্যা'),
  f('file.appVersion', 'অ্যাপের সংস্করণ', 'নাম'),
  f('file.commit', 'অ্যাপের commit (জানা থাকলে)', 'নাম / null'),
  f('file.ruleVersion', 'সিগনাল-নিয়মের সংস্করণ (src/config.js SIGNAL.ruleVersion)', 'সংখ্যা'),
  f('file.instructionsVersion', 'AI-এর নির্দেশনার সংস্করণ', 'সংখ্যা'),
  f('file.exportedAt', 'Export-এর সময়', 'ISO 8601 UTC'),
  f('file.lastReset', 'শেষ Reset-এর সময়', 'ISO 8601 UTC / null (কখনো নয়)'),
  f('file.backup', 'ফাইলটি অ্যাপের স্বয়ংক্রিয় ব্যাকআপ ফাইল (true; Export-এর মতোই পূর্ণ) নাকি ব্যবহারকারীর নেওয়া Export (false)', 'true / false'),
  f('file.components', 'সব দিক-নির্দেশক উপাদান, agree.code-এর অক্ষরের ক্রমে: [{ id ("টাইমফ্রেম নাম"), group (গুরুত্বের ক্রম: ১ M15 E/I, ২ M5 E/I, ৩ M1 E/I, ৪ সব কার্ড ও সেকশনের মোট, ৫ বাকি: মিটার, S/R ব্যাজ, লেভেল ত্রিভুজ), family (পরিবার; E/I-এর নেই: ওটাই ট্রেন্ড), structural (true: এই টাইমফ্রেমে গঠনগতভাবে ডেটা থাকতে পারে না, গোনা হয় না) }]', 'তালিকা'),
  f('file.cautions', 'সতর্কতাগুলো, agree.cautionCode-এর ক্রমে (M15 বা M5-এ চালু থাকলে সিগনাল নয়)', 'তালিকা'),
  f('file.ei', 'E/I structure-গুলো, agree.eiCode-এর অক্ষরের ক্রমে', 'তালিকা'),
  f('file.families', 'পরিবারগুলো, agree.familyCode-এর অক্ষরের ক্রমে ("টাইমফ্রেম পরিবার")', 'তালিকা'),
  f('file.events', 'শেষ Reset-এর পর রেকর্ডের ঘটনা: [{ at, type, file, signals, candles }]। type: newStorage (অ্যাপ খোলার সময় ব্রাউজারে কোনো রেকর্ড ছিল না: প্রথমবার, বা আগেই ব্রাউজারের ডেটা মোছা হয়েছিল), storageCleared (অ্যাপ চালু থাকা অবস্থায় ব্রাউজারের ডেটা মোছা হয়েছিল), restored (file নামের ফাইল থেকে signals ও candles সংখ্যক রেকর্ড ফেরানো হয়েছে), backupStarted (file নামের ব্যাকআপ ফাইল চালু হয়েছে)', 'তালিকা; at: ISO 8601 UTC'),
]);

export const SCHEMA = Object.freeze({ file: FILE_FIELDS, signal: SIGNAL_FIELDS, candle: CANDLE_FIELDS, uptime: UPTIME_FIELDS, summary: SUMMARY_FIELDS });

/** Every leaf key of an object as a dot path (arrays and null are leaves). */
export function leafKeys(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) out.push(...leafKeys(v, key));
    else out.push(key);
  }
  return out;
}

/** An object with every key of `fields` (nested by the dots) set to null. */
export function emptyOf(fields) {
  const o = {};
  for (const { key } of fields) {
    const parts = key.split('.');
    let x = o;
    for (const p of parts.slice(0, -1)) x = x[p] ??= {};
    x[parts.at(-1)] = null;
  }
  return o;
}

/** Sets a dot-path value. */
export function setPath(o, key, value) {
  const parts = key.split('.');
  let x = o;
  for (const p of parts.slice(0, -1)) x = x[p] ??= {};
  x[parts.at(-1)] = value === undefined ? null : value;
}

/** Reads a dot-path value (undefined when the path is missing). */
export function getPath(o, key) {
  return key.split('.').reduce((x, p) => (x == null ? undefined : x[p]), o);
}

/**
 * Fills `fields` from `values` (a flat { dotKey: value }): every key present, null when the
 * value is missing. Keys not in the schema throw, so a record can never hold an unlisted value.
 */
export function shaped(fields, values) {
  const known = new Set(fields.map((x) => x.key));
  for (const k of Object.keys(values)) if (!known.has(k)) throw new Error(`not in the schema: ${k}`);
  const o = emptyOf(fields);
  for (const [k, v] of Object.entries(values)) setPath(o, k, v);
  return o;
}
