/**
 * The M5 signal's numbers on the replay (pure: no network, no DOM, so it can be tested;
 * tools/measure-m5.mjs collects the signals). Rule 4 (src/engine/m5Signal.js): during one M5
 * candle the signal tells how the NEXT one will close, trend following in layers. The
 * only measure of success is how often that direction was right: the win rate, and the edge =
 * win rate − 50% (the next candle has not opened when the signal sounds: a coin flip). Beside
 * it: how often it sounds (per hour, per clock hour, hours without a signal), Up and Down apart,
 * the strength, and the simple trend rule at the same moments. A tie (close = open) counts as
 * Down, the project's rule. Nothing here changes the app.
 */
import { blockBootstrapCI } from './sectionStats.js';
import { FORWARD } from './scoreboard.js';
import { SIGNAL } from '../src/config.js';

export const M5_MS = 300_000;
const finite = (x) => x != null && Number.isFinite(x);

/** Wilson 95% range of k wins in n, as [low, high] shares ([null, null] without signals). */
export function wilson(k, n, z = 1.96) {
  if (!n) return [null, null];
  const p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/**
 * The M5 signal's own numbers (each signal tells how the NEXT M5 candle closes).
 * list: the signals as measure-m5 records them:
 *   [{ t (the moment it sounded), m5 (the running candle), target (the candle it is about),
 *      off (seconds of the running candle), side (1 Up, −1 Down), strength (0–100),
 *      run (price − open of the running candle at the signal), y (the target: 1 Up, 0 Down, null tie) }]
 * hoursByHour: replayed hours per UTC hour of the day (24 numbers); days: the UTC days
 * replayed in full (ms of their start): their clock hours are counted (hoursWithout: the share
 * of them without a signal; the rule has no hourly minimum). A tie
 * counts as Down (the project's rule): a Down signal wins it, an Up signal loses it; ties are
 * also counted apart. edge: win rate − 0.5 with its 95% range (day blocks, bootstrap).
 */
export function signalSummary(list, { hoursByHour = null, days = [], reps, seed } = {}) {
  const hours = hoursByHour ? hoursByHour.reduce((a, b) => a + b, 0) : null;
  const won = (s) => (s.y == null ? (s.side === -1 ? 1 : 0) : s.side === 1 ? s.y : 1 - s.y);
  const n = list.length, k = list.reduce((a, s) => a + won(s), 0);
  const [lo, hi] = wilson(k, n);
  const part = (x) => {
    const w = x.reduce((a, s) => a + won(s), 0), [l, h] = wilson(w, x.length);
    return { n: x.length, win: x.length ? w / x.length : null, lo: l, hi: h };
  };
  // the simple rule of the same kind at the same moments: the next candle the running candle's colour so far
  const guess = (s) => (s.run > 0 ? 1 : -1);
  const simple = list.filter((s) => finite(s.run) && s.run !== 0);
  const simpleWon = simple.reduce((a, s) => a + won({ ...s, side: guess(s) }), 0);
  const ci = n >= 2 ? blockBootstrapCI(list.map((s) => won(s) - 0.5), { reps, seed }) : null;
  const perDay = new Map(days.map((d) => [d, 0]));
  const perHour = new Map();
  for (const d of days) for (let h = 0; h < 24; h++) perHour.set(d + h * 3_600_000, 0);
  for (const s of list) {
    const d = Math.floor(s.m5 / 86_400_000) * 86_400_000;
    if (perDay.has(d)) perDay.set(d, perDay.get(d) + 1);
    const h = Math.floor((s.target ?? s.m5 + M5_MS) / 3_600_000) * 3_600_000;
    if (perHour.has(h)) perHour.set(h, perHour.get(h) + 1);
  }
  const counts = Array(24).fill(0);
  for (const s of list) counts[new Date(s.t).getUTCHours()]++;
  const hourCounts = [...perHour.values()];
  const leads = list.map((s) => ((s.target ?? s.m5 + M5_MS) - s.t) / 1000);
  return {
    ruleVersion: SIGNAL.ruleVersion,
    n,
    hours,
    perHour: hours ? n / hours : null,
    byHourUtc: hoursByHour ? counts.map((c, h) => (hoursByHour[h] ? c / hoursByHour[h] : null)) : null,
    perDay: { min: perDay.size ? Math.min(...perDay.values()) : null, max: perDay.size ? Math.max(...perDay.values()) : null, days: perDay.size },
    daysWithout: [...perDay.values()].filter((c) => c === 0).length,
    clockHours: hourCounts.length,
    hoursWithout: hourCounts.length ? hourCounts.filter((c) => c === 0).length / hourCounts.length : null,
    mostInHour: hourCounts.length ? Math.max(...hourCounts) : null,
    win: n ? k / n : null, lo, hi,
    up: part(list.filter((s) => s.side === 1)), down: part(list.filter((s) => s.side === -1)),
    meanStrength: list.some((s) => finite(s.strength)) ? list.filter((s) => finite(s.strength)).reduce((a, s) => a + s.strength, 0) / list.filter((s) => finite(s.strength)).length : null,
    ties: list.filter((s) => s.y == null).length,
    simple: { n: simple.length, win: simple.length ? simpleWon / simple.length : null, agree: simple.length ? simple.filter((s) => guess(s) === s.side).length / simple.length : null },
    edge: { n, edge: ci?.mean ?? null, lo: ci?.lo ?? null, hi: ci?.hi ?? null },
    meanSecond: n ? list.reduce((a, s) => a + s.off, 0) / n : null,
    meanLeadSec: n ? leads.reduce((a, b) => a + b, 0) / n : null,
    minLeadSec: n ? Math.min(...leads) : null,
    maxLeadSec: n ? Math.max(...leads) : null,
  };
}

/**
 * The report: meta (days, period, candles, ties from measure-m5) and the M5 signal's own
 * numbers for the whole period and, apart, from the forward test's start on.
 * signal: { list, hoursByHour, forwardHoursByHour, days } (measure-m5).
 */
export function m5Report(meta = {}, { forwardFrom = Date.parse(FORWARD.from), signal = null, ...opts } = {}) {
  const on = finite(forwardFrom);
  const sig = signal ? {
    whole: signalSummary(signal.list, { hoursByHour: signal.hoursByHour, days: signal.days, ...opts }),
    forward: on ? signalSummary(signal.list.filter((s) => s.t >= forwardFrom), {
      hoursByHour: signal.forwardHoursByHour ?? null, days: (signal.days ?? []).filter((d) => d >= forwardFrom), ...opts,
    }) : null,
  } : null;
  return {
    kind: 'm5',
    ...meta,
    m5Signal: sig,
    forward: on ? { from: new Date(forwardFrom).toISOString() } : null,
  };
}

// ---------- Markdown for the GitHub run page (Bengali, for reading without code) ----------

const pct = (x, d = 1) => (finite(x) ? `${(x * 100).toFixed(d)}%` : '—');
const pts = (x) => (finite(x) ? `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)} পয়েন্ট` : '—');
const day = (iso) => iso.slice(0, 10);
const range = (lo, hi, f = pct) => (finite(lo) && finite(hi) ? ` [${f(lo)}, ${f(hi)}]` : '');

/** The M5 signal's own numbers as a table (signalSummary). */
function m5SignalMarkdown(x, title) {
  const out = [title, ''];
  if (!x?.n) return [...out, 'এই সময়ে কোনো সিগনাল আসেনি।', ''].join('\n');
  const hours = finite(x.hours) ? `, চালু থাকা ${x.hours.toFixed(1)} ঘণ্টায়` : '';
  const side = (t) => `${t.n}টি, ${pct(t.win)}${range(t.lo, t.hi)}`;
  const s = (v) => (finite(v) ? v.toFixed(0) : '—');
  out.push(
    `| মাপ | মান |`, '|---|---|',
    `| সিগনাল (প্রতিটি পরের M5 ক্যান্ডেল নিয়ে) | ${x.n}টি${hours} |`,
    `| প্রতি ঘণ্টায় | ${finite(x.perHour) ? x.perHour.toFixed(2) : '—'} · সিগনাল ছাড়া ঘণ্টা: ${pct(x.hoursWithout)} · এক ঘণ্টায় সবচেয়ে বেশি: ${x.mostInHour ?? '—'} (সর্বোচ্চ ${SIGNAL.maxPerHour}) |`,
    `| দিনে (কম–বেশি) | ${x.perDay.days ? `${x.perDay.min}–${x.perDay.max}` : '—'} · সিগনাল ছাড়া দিন: ${x.daysWithout} |`,
    `| **জেতার হার** [95% সীমা] | **${pct(x.win)}${range(x.lo, x.hi)}** |`,
    `| **এজ** = জেতার হার − ৫০% (পরের ক্যান্ডেল খোলার আগে কয়েন-টস) [95% সীমা] | **${pts(x.edge.edge)}${range(x.edge.lo, x.edge.hi, pts)}** |`,
    `| গড় শক্তি (গুরুত্বের ক্রমের ওজনে, ০–১০০) | ${s(x.meanStrength)} |`,
    `| Up (সবুজ) সিগনাল | ${side(x.up)} |`,
    `| Down (লাল) সিগনাল | ${side(x.down)} |`,
    `| সরল নিয়ম একই মুহূর্তে (চলমান ক্যান্ডেলের রংই) | ${pct(x.simple.win)} (সিগনালের সাথে একমত ${pct(x.simple.agree)}) |`,
    `| চলমান ক্যান্ডেলের কত সেকেন্ডে (গড়) · পরের ক্যান্ডেল খোলার কত আগে (গড়, কম–বেশি) | ${s(x.meanSecond)} s · ${s(x.meanLeadSec)} s (${s(x.minLeadSec)}–${s(x.maxLeadSec)} s) |`,
    `| দাম হুবহু Open-এ বন্ধ (সমান) | ${x.ties}টি: প্রকল্পের নিয়মে Down (Down সিগনাল জেতে, Up হারে) |`,
    '',
  );
  if (x.byHourUtc) {
    const hrs = x.byHourUtc.map((v, h) => `${String(h).padStart(2, '0')}: ${finite(v) ? v.toFixed(1) : '—'}`);
    out.push('<details><summary>দিনের প্রতি ঘণ্টায় (UTC) প্রতি ঘণ্টার সিগনাল</summary>', '', hrs.join(' · '), '', '</details>', '');
  }
  return out.join('\n');
}

/** The M5 part of the run page. */
export function m5Markdown(r) {
  const out = ['# M5 সিগনাল স্কোরবোর্ড (পরের ক্যান্ডেলের দিক; শুধু মাপা: অ্যাপের কিছুই বদলায় না)', ''];
  const when = r.period ? `${day(r.period.from)} থেকে ${day(r.period.to)}` : `${r.days} দিন`;
  out.push(`${r.candles ?? '—'}টি ৫-মিনিটের ক্যান্ডেল, ${when}। দাম হুবহু Open-এ বন্ধ ${r.ties ?? 0}টি (প্রকল্পের নিয়মে Down)।`, '');
  out.push(
    'প্রশ্ন একটাই: **M5 সিগনাল পরের ক্যান্ডেলের দিক কতবার ঠিক বলেছে?**',
    '',
    '- **কীভাবে মাপা:** M15, M5, M1 তিনটি ড্যাশবোর্ড পেজের নিজের কোড দিয়েই (tools/replay.js) অতীতের প্রতিটি সেকেন্ডে আবার চালানো হয়েছে; M5 সিগনালের নিয়ম (src/engine/m5Signal.js, নিয়ম ৪: Trend Following, স্তরে স্তরে) পেজের মতোই চলমান ক্যান্ডেলে চলেছে, প্রতিটি পরের ক্যান্ডেলের জন্য প্রথম সিগনালটি (যখন সাউন্ড বাজত) সেই পরের ক্যান্ডেলের Close দিয়ে মাপা। (Order book-এর ইতিহাস নেই আর Levels তালিকা আবার বানানো হয় না, তাই Liquidity-র উপাদান, Book Imbalance, S/R ব্যাজ আর লেভেল ত্রিভুজ গোনা হয়নি: এগুলো পরিবারের ভোটে থাকে না, তাই পেজের সিগনাল এখানের থেকে কিছুটা আলাদা হতে পারে।)',
    '- **এজ** = জেতার হার − ৫০%: সিগনাল বাজে পরের ক্যান্ডেল খোলার আগে, তখন তার দিক কয়েন-টস। 95% সীমা পুরোটাই শূন্যের উপরে হলে তবেই সিগনাল কয়েন-টসের চেয়ে বেশি জানে।',
    '- **ভরসা শুধু ফরওয়ার্ড টেস্টে** (নিচে): পুরো সময়ের অংশে নিয়ম বাছাইয়ের দিনগুলোও আছে।',
    '',
  );
  const c = r.closest;
  if (c?.candles) out.push(`- **কতটা কাছে এসেছিল:** প্রতিটি ক্যান্ডেলের সিগনাল-সময়ে সবচেয়ে কাছের মুহূর্তে নিয়মের ${c.layers}টি স্তরের কতটি পূরণ: সবচেয়ে বেশি ${c.max}, ১০% ক্যান্ডেলে ${c.p90} বা বেশি, মাঝামাঝি ${c.median}; সব স্তর পূরণ ${c.all}টি ক্যান্ডেলে (${c.candles}টি ক্যান্ডেল)।`, '');
  const ms = r.m5Signal;
  out.push(m5SignalMarkdown(ms?.whole, `## ১. M5 সিগনাল${ms?.whole ? ` (নিয়ম ${ms.whole.ruleVersion})` : ''}: পুরো সময়`));
  const f = r.forward;
  out.push(`## ২. ফরওয়ার্ড টেস্ট${f ? `: ${day(f.from)} থেকে নতুন ক্যান্ডেল (আসল প্রমাণ)` : ''}`, '');
  if (!f) out.push('এই রিপোর্টে বন্ধ ছিল (--forward-from off)।', '');
  else if (!ms?.forward?.n && Date.parse(f.from) > Date.parse(r.period?.to ?? 0)) out.push(`শুরু হবে ${day(f.from)} থেকে; এখনো কোনো নতুন ক্যান্ডেল নেই।`, '');
  else out.push(m5SignalMarkdown(ms?.forward, '### M5 সিগনাল: শুধু নতুন ক্যান্ডেলে'));
  return out.join('\n');
}
