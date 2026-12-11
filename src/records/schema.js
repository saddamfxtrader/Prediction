import { SECTION_ORDER } from '../engine/sectionBias.js';
import { FEATURES } from '../engine/m5Signal.js';

/**
 * The one description of every value the records and the Export file hold: its key (a dot
 * path inside the record), meaning and unit. The records are built to it (recordOf.js), the
 * Export's value list is written from it (exportFile.js), and a test checks that every key
 * of a record is in it and every key in it is in a record (null when there is no value:
 * never left out). FILE_SCHEMA_VERSION (src/core/version.js) is raised when it changes.
 */

const f = (key, meaning, unit = '—') => Object.freeze({ key, meaning, unit });

export const CONDITIONS = Object.freeze(['live', 'fromSec', 'toSec', 'grid', 'sigma', 'minProb', 'minEdge']);
export const MOMENTS = Object.freeze([60, 120, 180, 240]);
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
    ...FEATURES.map((k) => f(`${p}.rule.features.${k}`, `সিগনাল নিয়মের ইনপুট "${k}" (README: M5 সিগনাল)`, k.endsWith('Up') ? 'সম্ভাবনা − 0.5' : k === 'prevPos' ? 'ATR' : k === 'm15Pos' ? 'σ' : '−1…+1')),
    f(`${p}.rule.z`, 'দাম Open থেকে কত σ দূরে (বাকি সময়ের σ-তে)', 'σ'),
    f(`${p}.rule.fairUp`, 'ন্যায্য সম্ভাবনা: শুধু দামের অবস্থান থেকে Up', '0–1'),
    f(`${p}.rule.pUp`, 'নিয়মের মডেলে Up-এর সম্ভাবনা', '0–1'),
  ];
}

const time = (p = '') => [
  f(`${p}id`, 'M5 ক্যান্ডেলের Open সময় (রেকর্ডের চাবি)', 'ms, UTC epoch'),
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
  f('second', 'ক্যান্ডেলের কত সেকেন্ডে সিগনাল', 's'),
  f('direction', 'সিগনালের দিক', 'Up (সবুজ) / Down (লাল)'),
  f('price', 'সিগনালের মুহূর্তে দাম', 'USD'),
  f('open', 'ক্যান্ডেলের Open', 'USD'),
  f('distanceUsd', 'দাম − Open', 'USD'),
  f('distanceSigma', 'দাম Open থেকে কত σ দূরে (বাকি সময়ের σ-তে, = rule.z)', 'σ'),
  f('fairUp', 'ন্যায্য সম্ভাবনা: শুধু দামের অবস্থান থেকে Up', '0–1'),
  f('fairSide', 'সিগনালের দিকের ন্যায্য সম্ভাবনা (বাজার যত দাম চায়)', '0–1'),
  f('modelProb', 'নিয়মের মডেলে সিগনালের দিকের সম্ভাবনা', '0–1'),
  f('expectedEdge', 'modelProb − fairSide', '0–1'),
  f('result.close', 'ক্যান্ডেলের Close', 'USD'),
  f('result.usd', 'Close − Open', 'USD'),
  f('result.sigma', 'ln(Close / Open) ÷ (σ × √5)', 'σ (৫ মিনিটের)'),
  f('result.afterSignalUsd', 'Close − সিগনালের দাম', 'USD'),
  f('result.maxFavorableUsd', 'সিগনালের পর সিগনালের দিকে সবচেয়ে বেশি নড়াচড়া', 'USD'),
  f('result.maxAdverseUsd', 'সিগনালের পর উল্টো দিকে সবচেয়ে বেশি নড়াচড়া', 'USD'),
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
  f('rule.bucket', 'মডেলের কোন সারি (toSec)', 's'),
  ...strategyFields('atClose'),
  f('atCloseNote', 'atClose কখন থাকে: শুধু ব্যর্থ সিগনালে, Live ক্যান্ডেল বন্ধে; অন্যথায় সব null', 'টেক্সট'),
  ...tech,
  f('tech.ranIn', 'সিগনাল কোথায় চলছিল', 'pip / dashboard / both'),
  f('tech.dataGap', 'সিগনালের আগে এই ক্যান্ডেলে সেকেন্ড বাদ পড়েছিল কি না', 'true / false'),
  f('tech.missingSeconds', 'বাদ পড়া সেকেন্ড', 's'),
  f('tech.tab', 'কোন ট্যাব রেকর্ড করেছে', 'id'),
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
  ...MOMENTS.flatMap((s) => [
    f(`moments.s${s}.distanceUsd`, `${s} সেকেন্ডে: দাম − Open`, 'USD'),
    f(`moments.s${s}.z`, `${s} সেকেন্ডে: দাম Open থেকে কত σ দূরে`, 'σ'),
    f(`moments.s${s}.fairUp`, `${s} সেকেন্ডে: ন্যায্য সম্ভাবনা (Up)`, '0–1'),
    f(`moments.s${s}.pUp`, `${s} সেকেন্ডে: নিয়মের মডেলে Up`, '0–1'),
    f(`moments.s${s}.score`, `${s} সেকেন্ডে: M5 মিটারের স্কোর`, '−100…+100'),
    f(`moments.s${s}.m1Side`, `${s} সেকেন্ডে: M1-এর দিক`, 'Bullish / Bearish / Balanced'),
    f(`moments.s${s}.m15Side`, `${s} সেকেন্ডে: M15-এর দিক`, 'Bullish / Bearish / Balanced'),
    f(`moments.s${s}.nearest`, `${s} সেকেন্ডে: নিয়ম কতটা কাছে ছিল (minProb-এর margin)`, '0–1'),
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
  f('summary.fairPct', 'গড় ন্যায্য সম্ভাবনা (সিগনালের দিকের)', '%'),
  f('summary.edgePct', 'এজ = জয়ের হার − গড় ন্যায্য সম্ভাবনা', '% পয়েন্ট'),
  f('summary.simpleRulePct', 'সরল নিয়ম একই মুহূর্তে (দাম Open-এর ওপরে = সবুজ): জয়ের হার', '%'),
  f('summary.signalsPerHour', 'ঘণ্টায় সিগনাল (শুধু চালু সময়)', 'সংখ্যা'),
  f('summary.categories', 'ফলের ভাগ: { veryFor, slightlyFor, slightlyAgainst, notAtAll }', 'সংখ্যা'),
  breakdown('summary.byDirection', 'দিক অনুযায়ী'),
  breakdown('summary.bySession', 'সেশন অনুযায়ী'),
  breakdown('summary.byHourUtc', 'দিনের ঘণ্টা (UTC) অনুযায়ী'),
  breakdown('summary.byWeekdayUtc', 'সপ্তাহের দিন অনুযায়ী'),
  breakdown('summary.byCandlePart', 'ক্যান্ডেলের কোন অংশে সিগনাল (সেকেন্ড)'),
  breakdown('summary.byAppVersion', 'অ্যাপ ও নিয়মের সংস্করণ অনুযায়ী'),
  breakdown('summary.bySource', 'Live ফল বনাম পরে পূরণ করা ফল'),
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
