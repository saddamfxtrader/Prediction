/**
 * The honest scoreboard of the Master Meter (pure: no network, no DOM, so it can be tested).
 *
 * One question: does the meter know anything about the close that the price itself does not?
 * The outcome follows the Binance Up/Down rule: close above the open = Up (1), below = Down (0),
 * exactly equal = a tie (refunded 50-50 there), left out here. At every checkpoint of every past
 * candle the meter is compared with the SIMPLE RULE "price above the open = Up". On a random
 * market that rule is right about 67% of the time a quarter into the candle, 75% at half and
 * 83% at three quarters (randomWalkHitRate), so a high hit rate alone proves nothing. Measures:
 *   rule      the simple rule's hit rate on every candle
 *   paired    on the candles where the meter called a side: meter hit rate vs the simple
 *             rule's on the SAME candles, and the difference with its 95% interval
 *   disagree  the candles where the meter and the price point opposite ways: how often the
 *             meter was right (a real edge would show here; without one it is ≤ 50%)
 *   info      log-loss gain of the score beyond z, its interval, and whether a bullish meter
 *             really means a likelier Up: walk-forward over the whole period, and
 *   forward   the same on the candles after FORWARD.from only, with models fitted only on the
 *             candles before it. This is the real test: nobody had seen those candles when
 *             the date and the hypotheses (README, "Forward test") were set.
 * Nothing here changes the app.
 */
import { TIMEFRAME_ORDER } from '../src/config.js';
import { blockBootstrapCI, walkForwardSkill, forwardSkill, verdictOf } from './sectionStats.js';

/**
 * The forward test starts at `from`: the day after the timeframes became M15, M5 and M1
 * (12 December 2026, after every candle this version was built and checked on; the earlier
 * one, from 7 December, measured H8 / H4 / H1 / M15).
 * `weights` are the meter weights it tests. They must not change during the test: a test
 * fails if src/config.js no longer matches, so a change is always a conscious decision
 * (then set a new `from` and these weights together, and the forward test starts over).
 */
export const FORWARD = Object.freeze({
  from: '2026-12-12T00:00:00Z',
  weights: Object.freeze({
    M15: { vwap: 14, flow: 15, structure: 10, volume: 15, price: 11, levels: 4, wick: 7, pressure: 7, momentum: 11, liquidity: 6 },
    M5: { vwap: 12, flow: 15, structure: 8, volume: 15, price: 11, levels: 3, wick: 7, pressure: 8, momentum: 13, liquidity: 8 },
    M1: { vwap: 10, flow: 15, structure: 6, volume: 15, price: 11, levels: 2, wick: 7, pressure: 9, momentum: 15, liquidity: 10 },
  }),
});

const finite = (x) => x != null && Number.isFinite(x);
const callOf = (side) => (side === 'Bullish' ? 1 : side === 'Bearish' ? 0 : null);
const ruleOf = (z) => (finite(z) && z !== 0 ? (z > 0 ? 1 : 0) : null);

/** Binance Up/Down outcome of a candle: 1 Up, 0 Down, null for an exact tie (or no data). */
export const outcomeOf = (o, c) => (finite(o) && finite(c) && c !== o ? (c > o ? 1 : 0) : null);

/** Random walk: P(the side of the open at fraction t of the candle = the side at the close) = 1/2 + asin(√t)/π. */
export const randomWalkHitRate = (t) => 0.5 + Math.asin(Math.sqrt(Math.min(1, Math.max(0, t)))) / Math.PI;

const rate = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const asX = (rows) => rows.map((r) => ({ z: r.z, x: finite(r.score) ? r.score / 100 : null, y: r.y }));

/**
 * One score (meter or strength) at one checkpoint.
 * rows: [{ z, score (−100…100 or null), side ('Bullish' | 'Bearish' | other), y (1 Up, 0 Down, null tie) }], time order.
 * train: rows of the earlier candles; given = forward test (info fitted on train only).
 */
export function scoreCheckpoint(rows, opts = {}, train = null) {
  const use = rows.filter((r) => r.y === 0 || r.y === 1);
  const ruled = use.filter((r) => ruleOf(r.z) != null);
  const calls = use.filter((r) => callOf(r.side) != null);
  const both = calls.filter((r) => ruleOf(r.z) != null);
  const disagree = both.filter((r) => callOf(r.side) !== ruleOf(r.z));
  const hit = (r) => (callOf(r.side) === r.y ? 1 : 0);
  const ruleHit = (r) => (ruleOf(r.z) === r.y ? 1 : 0);
  const d = blockBootstrapCI(both.map((r) => hit(r) - ruleHit(r)), opts);
  const dis = blockBootstrapCI(disagree.map(hit), opts);
  const info = train ? forwardSkill(asX(train), asX(use), opts) : walkForwardSkill(asX(use), opts);
  return {
    candles: use.length,
    rule: { n: ruled.length, rate: rate(ruled.map(ruleHit)) },
    calls: { n: calls.length, share: use.length ? calls.length / use.length : null },
    paired: {
      n: both.length, score: rate(both.map(hit)), rule: rate(both.map(ruleHit)),
      diff: d ? { mean: d.mean, lo: d.lo, hi: d.hi } : null,
    },
    disagree: { n: disagree.length, rate: dis?.mean ?? null, lo: dis?.lo ?? null, hi: dis?.hi ?? null },
    info,
    verdict: verdictOf(info),
  };
}

/**
 * The scoreboard of one measured timeframe.
 * candles: measure-sections' candles ({ openTime, y, samples: [{ t, z, meter, meterSide, strength, strengthSide }] }), time order.
 * checkpoints: seconds into the candle. candleSec: the candle length.
 * forwardFrom: ms; candles opening at or after it form the forward test (default FORWARD.from;
 * null = no forward test).
 */
export function scoreboard(candles, checkpoints, candleSec, { forwardFrom = Date.parse(FORWARD.from), ...opts } = {}) {
  const on = Number.isFinite(forwardFrom);
  const after = (c) => c.openTime >= forwardFrom;
  return {
    ties: candles.filter((c) => c.y == null).length,
    forward: on ? {
      from: new Date(forwardFrom).toISOString(),
      candles: candles.filter((c) => after(c) && c.y != null).length,
    } : null,
    checkpoints: checkpoints.map((cp) => {
      const at = candles.map((c) => ({ c, s: c.samples.find((x) => x.t >= cp) })).filter((x) => x.s);
      const rows = (key, pick = () => true) => at.filter(({ c }) => pick(c))
        .map(({ c, s }) => ({ z: s.z, score: s[key], side: s[`${key}Side`], y: c.y }));
      return {
        minute: cp / 60,
        fraction: cp / candleSec,
        randomWalk: randomWalkHitRate(cp / candleSec),
        meter: scoreCheckpoint(rows('meter'), opts),
        strength: scoreCheckpoint(rows('strength'), opts),
        forward: on ? scoreCheckpoint(rows('meter', after), opts, rows('meter', (c) => !after(c))) : null,
      };
    }),
  };
}

// ---------- Markdown for the GitHub run page (Bengali, for reading without code) ----------

const MARK = { helps: '✅', reversed: '⚠️', hurts: '❌', unproven: '➖' };
const WORD = {
  helps: 'নতুন তথ্য আছে, সঠিক দিকে',
  reversed: 'তথ্য আছে, কিন্তু উল্টো দিকে',
  hurts: 'ক্ষতি করে',
  unproven: 'প্রমাণিত নয়',
};
const pct = (x) => (finite(x) ? `${(x * 100).toFixed(1)}%` : '—');
const signed = (x, d) => (finite(x) ? `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(d)}` : '—');
const pp = (x) => signed(finite(x) ? x * 100 : null, 1);
const range = (lo, hi, f) => (finite(lo) && finite(hi) ? ` [${f(lo)}, ${f(hi)}]` : '');
const plain = (x) => (finite(x) ? (x * 100).toFixed(0) : '—');
const at = (c) => `${+c.minute.toFixed(2)}m (${Math.round(c.fraction * 100)}%)`;
const gainText = (i) => `${signed(i?.gain, 4)}${range(i?.lo, i?.hi, (x) => signed(x, 4))}`;
const verdictText = (v) => (v ? `${MARK[v]} ${WORD[v]}` : '—');
const day = (iso) => iso.slice(0, 10);

/** The one-line verdict of a timeframe from its checkpoint verdicts. */
export function headline(verdicts) {
  const v = verdicts.filter(Boolean);
  if (!v.length) return '— মাপার মতো যথেষ্ট ক্যান্ডেল নেই।';
  const count = (k) => v.filter((x) => x === k).length;
  const tally = Object.keys(MARK).filter((k) => count(k)).map((k) => `${MARK[k]} ${count(k)}`).join(' · ');
  if (count('helps') === v.length) {
    return `✅ **প্রতিটি checkpoint-এ মিটার দামের বাইরে নতুন তথ্য দিয়েছে** (${tally})।`;
  }
  if (count('hurts') || count('reversed')) {
    return `❌ **সতর্কতা: কোথাও মিটার ক্ষতি করে বা উল্টো দিক দেখায়** (${tally})। এই টাইমফ্রেমে মিটার দেখে ট্রেড করবেন না।`;
  }
  return `➖ **প্রমাণিত নয়** (${tally}): মিটারের পার্থক্য ভাগ্যের সীমার ভেতরে। এখানে মিটারকে পূর্বাভাস নয়, বর্ণনা হিসেবে দেখুন।`;
}

const sameWeights = (a, b) => Boolean(a && b) && Object.keys(b).length === Object.keys(a).length
  && Object.keys(b).every((k) => a[k] === b[k]);

function forwardMarkdown(r, sb) {
  const fw = sb.forward;
  if (!fw) return '### ফরওয়ার্ড টেস্ট\n\nএই রিপোর্টে বন্ধ ছিল (--forward-from off)।\n';
  const out = [`### ফরওয়ার্ড টেস্ট: ${day(fw.from)} থেকে নতুন ক্যান্ডেল (আসল প্রমাণ)`, ''];
  const frozen = FORWARD.weights[r.timeframe];
  if (r.currentWeights && frozen && !sameWeights(r.currentWeights, frozen)) {
    out.push('⚠️ **ফরওয়ার্ড টেস্ট শুরুর পর মিটারের ওজন বদলেছে।** এই অংশ আর আগের মিটারকে মাপছে না; নতুন তারিখ থেকে আবার শুরু করতে হবে।', '');
  }
  if (!sb.checkpoints.some((c) => c.forward.info)) {
    out.push(fw.candles
      ? `এখনো ${fw.candles}টি নতুন ক্যান্ডেল; রায়ের জন্য অন্তত ৩০টি লাগবে, আর নির্ভরযোগ্য সীমার জন্য কয়েকশো। প্রতি সপ্তাহে বাড়বে।`
      : `শুরু হবে ${day(fw.from)} থেকে; এখনো কোনো নতুন ক্যান্ডেল নেই।`, '');
    return out.join('\n');
  }
  out.push(`**রায়:** ${headline(sb.checkpoints.map((c) => c.forward.verdict))}`, '');
  out.push(`${fw.candles}টি নতুন ক্যান্ডেল। মডেল শিখেছে শুধু ${day(fw.from)}-এর আগের ক্যান্ডেল থেকে।`, '');
  out.push('| Checkpoint | নতুন ক্যান্ডেল | মিটার ঠিক | সরল নিয়ম ঠিক (একই ক্যান্ডেলে) | নতুন তথ্য (log-loss) | রায় |', '|---|---|---|---|---|---|');
  for (const c of sb.checkpoints) {
    const f = c.forward;
    out.push(`| ${at(c)} | ${f.candles} | ${pct(f.paired.score)} | ${pct(f.paired.rule)} | ${gainText(f.info)} | ${verdictText(f.verdict)} |`);
  }
  out.push('');
  return out.join('\n');
}

function timeframeMarkdown(r) {
  const when = r.period ? `${day(r.period.from)} থেকে ${day(r.period.to)}` : `${r.days} দিন`;
  const out = [`## ${r.timeframe}: ${r.candles}টি ক্যান্ডেল, ${when}`];
  const sb = r.scoreboard;
  if (!sb) return [...out, '', 'এই রিপোর্টে স্কোরবোর্ড নেই (পুরোনো রিপোর্ট)। workflow আবার চালান।', ''].join('\n');
  if (sb.ties == null) return [...out, '', 'এই রিপোর্ট আগের সংস্করণের (Up/Down নিয়ম ও ফরওয়ার্ড টেস্টের আগে)। workflow আবার চালান।', ''].join('\n');
  out.push('', '### পুরো সময় (walk-forward)', '');
  out.push(`**রায়:** ${headline(sb.checkpoints.map((c) => c.meter.verdict))}`, '');
  out.push(`দাম হুবহু Open-এ বন্ধ হয়েছে (tie, Binance-এ 50-50 ফেরত) ${sb.ties}টি, হিসাবের বাইরে।`, '');
  out.push('| Checkpoint | সরল নিয়ম (সব ক্যান্ডেল) | এলোমেলো বাজারে প্রত্যাশা | মিটার দিক বলেছে | মিটার ঠিক | সরল নিয়ম ঠিক (একই ক্যান্ডেলে) | পার্থক্য (%-পয়েন্ট) | মিটার ও দাম উল্টো হলে মিটার ঠিক | নতুন তথ্য (log-loss) | রায় |');
  out.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const c of sb.checkpoints) {
    const m = c.meter;
    const dis = m.disagree.n ? `${pct(m.disagree.rate)}${range(m.disagree.lo, m.disagree.hi, plain)} (${m.disagree.n} বার)` : '— (০ বার)';
    out.push(`| ${at(c)} | ${pct(m.rule.rate)} | ${pct(c.randomWalk)} | ${m.calls.n} (${pct(m.calls.share)}) | ${pct(m.paired.score)} | ${pct(m.paired.rule)} | ${pp(m.paired.diff?.mean)}${range(m.paired.diff?.lo, m.paired.diff?.hi, pp)} | ${dis} | ${gainText(m.info)} | ${verdictText(m.verdict)} |`);
  }
  out.push('', forwardMarkdown(r, sb));
  out.push('<details><summary>পুরোনো Strength score, আর প্রতিটি সেকশন আলাদাভাবে</summary>', '');
  out.push('| Checkpoint | Strength ঠিক | সরল নিয়ম (একই ক্যান্ডেলে) | পার্থক্য | নতুন তথ্য | রায় |', '|---|---|---|---|---|---|');
  for (const c of sb.checkpoints) {
    const s = c.strength;
    out.push(`| ${at(c)} | ${pct(s.paired.score)} | ${pct(s.paired.rule)} | ${pp(s.paired.diff?.mean)}${range(s.paired.diff?.lo, s.paired.diff?.hi, pp)} | ${gainText(s.info)} | ${s.verdict ? MARK[s.verdict] : '—'} |`);
  }
  const table = (title, key) => {
    const ids = Object.keys(r.sections ?? {}).filter((id) => Object.values(r.sections[id][key] ?? {}).some(Boolean));
    if (!ids.length) return;
    const cps = Object.keys(r.sections[ids[0]][key]);
    out.push('', title, '', `| সেকশন | ${cps.join(' | ')} | এখনকার ওজন |`, `|---|${cps.map(() => '---|').join('')}---|`);
    for (const id of ids) {
      const cells = cps.map((k) => {
        const w = r.sections[id][key][k];
        const v = verdictOf(w);
        return w ? `${v ? MARK[v] : ''} ${signed(w.gain, 4)}` : '—';
      });
      out.push(`| ${id} | ${cells.join(' | ')} | ${r.currentWeights?.[id] ?? '—'} |`);
    }
  };
  table('সেকশন, পুরো সময় (walk-forward):', 'walkForward');
  if (sb.forward) table(`সেকশন, ফরওয়ার্ড টেস্ট (${day(sb.forward.from)} থেকে):`, 'forward');
  out.push('', '</details>', '');
  return out.join('\n');
}

/**
 * The whole run page: how to read it, then one block per timeframe (M15, M5, M1). A report
 * of a timeframe the app no longer has (H8, H4, H1: an old artifact) is only named.
 */
export function scoreboardMarkdown(reports) {
  const known = reports.filter((r) => TIMEFRAME_ORDER.includes(r.timeframe));
  const gone = reports.filter((r) => !TIMEFRAME_ORDER.includes(r.timeframe)).map((r) => r.timeframe);
  const sorted = [...known].sort((a, b) => TIMEFRAME_ORDER.indexOf(a.timeframe) - TIMEFRAME_ORDER.indexOf(b.timeframe));
  return [
    '# Master Meter স্কোরবোর্ড (শুধু মাপা: অ্যাপের কিছুই বদলায় না)',
    '',
    'প্রশ্ন একটাই: **মিটার কি ক্যান্ডেলের ক্লোজ সম্পর্কে এমন কিছু জানে, যা দাম নিজে জানায় না?**',
    '',
    '- **ফল Binance Up/Down-এর নিয়মে:** ক্লোজ Open-এর উপরে = Up, নিচে = Down। হুবহু সমান হলে (tie) হিসাবের বাইরে।',
    '- **সরল নিয়ম:** checkpoint-এ দাম Open-এর উপরে থাকলে "Up", নিচে থাকলে "Down"। এলোমেলো বাজারেও এটি ক্যান্ডেলের ২৫ / ৫০ / ৭৫%-এ প্রায় ৬৭ / ৭৫ / ৮৩% ঠিক হয় ("এলোমেলো বাজারে প্রত্যাশা" কলাম)। তাই মিটারের হিট-রেট বেশি দেখালেই সে ভালো নয়: তাকে **একই ক্যান্ডেলে সরল নিয়মের চেয়ে** ভালো হতে হবে।',
    '- **মিটার ও দাম উল্টো হলে:** যখন মিটার এক দিক আর দাম অন্য দিক দেখায়, তখন কে ঠিক হলো। মিটারের নিজস্ব দক্ষতা থাকলে এখানে ধরা পড়ে (৫০%-এর উপরে হতে হবে)।',
    '- **নতুন তথ্য (log-loss):** দামের সাথে মিটার যোগ করলে অদেখা ক্যান্ডেলে পূর্বাভাস কতটা ভালো হয়। ধনাত্মক = সাহায্য করে। Binance Up/Down-এ share-এর দাম বাজার আগে থেকেই দামের অবস্থান দিয়ে ঠিক করে, তাই **লাভের সম্ভাবনা আসতে পারে শুধু এই নতুন তথ্য থেকে**।',
    '- **[a, b]** = 95% নিশ্চয়তার সীমা। পুরো সীমা শূন্যের এক পাশে থাকলে তবেই ফলাফল "প্রমাণিত"; সীমার ভেতরে শূন্য থাকলে ফলটি ভাগ্য থেকে আলাদা করা যায় না।',
    '- **রায়:** ✅ নতুন তথ্য আছে, সঠিক দিকে · ⚠️ তথ্য আছে কিন্তু উল্টো দিকে (মিটার Bullish হলে Up-এর সম্ভাবনা কমে) · ❌ ক্ষতি করে · ➖ প্রমাণিত নয়।',
    `- **"পুরো সময়"** প্রতি সপ্তাহে প্রায় একই ক্যান্ডেল আবার মাপে, তাই সপ্তাহের পর সপ্তাহ একই ফল এলেও নতুন প্রমাণ যোগ হয় না। **ভরসা করা যায় শুধু ফরওয়ার্ড টেস্টের ✅-এ:** ${day(FORWARD.from)}-এর পরের ক্যান্ডেল, যা তারিখটা ঠিক করার সময় কেউ দেখেনি। M1-এ কয়েক দিন, M5-এ এক-দুই সপ্তাহ, M15-এ কয়েক সপ্তাহ লাগবে।`,
    '',
    ...(gone.length ? [`${[...new Set(gone)].join(', ')}: এই টাইমফ্রেম অ্যাপে আর নেই (পুরোনো রিপোর্ট), তাই দেখানো হলো না।`, ''] : []),
    ...sorted.map(timeframeMarkdown),
  ].join('\n');
}
