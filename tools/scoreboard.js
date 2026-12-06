/**
 * The honest scoreboard of the Master Meter (pure: no network, no DOM, so it can be tested).
 *
 * One question: does the meter know anything about the close that the price itself does not?
 * At every checkpoint of every past candle the meter is compared with the SIMPLE RULE
 * "price above the open = green, below = red". Even on a random market that rule is right
 * about 67% of the time a quarter into the candle, 75% at half and 83% at three quarters
 * (randomWalkHitRate), so a high hit rate alone proves nothing. Four measures:
 *   rule      the simple rule's hit rate on every candle
 *   paired    on the candles where the meter called a side: meter hit rate vs the simple
 *             rule's on the SAME candles, and the difference with its 95% interval
 *   disagree  the candles where the meter and the price point opposite ways: how often the
 *             meter was right. This is where a real edge would show; without one it is
 *             at or below 50%
 *   info      walkForwardSkill: log-loss gain of the score beyond z on unseen candles,
 *             its interval, and whether a bullish meter really means a likelier green
 * Neutral closes are left out (they are neither green nor red). Nothing here changes the app.
 */
import { TIMEFRAME_ORDER } from '../src/config.js';
import { blockBootstrapCI, walkForwardSkill, verdictOf } from './sectionStats.js';

const finite = (x) => x != null && Number.isFinite(x);
const callOf = (side) => (side === 'Bullish' ? 1 : side === 'Bearish' ? 0 : null);
const ruleOf = (z) => (finite(z) && z !== 0 ? (z > 0 ? 1 : 0) : null);

/** Random walk: P(the side of the open at fraction t of the candle = the side at the close) = 1/2 + asin(√t)/π. */
export const randomWalkHitRate = (t) => 0.5 + Math.asin(Math.sqrt(Math.min(1, Math.max(0, t)))) / Math.PI;

const rate = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * One score (meter or strength) at one checkpoint.
 * rows: [{ z, score (−100…100 or null), side ('Bullish' | 'Bearish' | other), y (1 green, 0 red) }], time order.
 */
export function scoreCheckpoint(rows, opts = {}) {
  const use = rows.filter((r) => r.y === 0 || r.y === 1);
  const ruled = use.filter((r) => ruleOf(r.z) != null);
  const calls = use.filter((r) => callOf(r.side) != null);
  const both = calls.filter((r) => ruleOf(r.z) != null);
  const disagree = both.filter((r) => callOf(r.side) !== ruleOf(r.z));
  const hit = (r) => (callOf(r.side) === r.y ? 1 : 0);
  const ruleHit = (r) => (ruleOf(r.z) === r.y ? 1 : 0);
  const d = blockBootstrapCI(both.map((r) => hit(r) - ruleHit(r)), opts);
  const dis = blockBootstrapCI(disagree.map(hit), opts);
  const info = walkForwardSkill(use.map((r) => ({ z: r.z, x: finite(r.score) ? r.score / 100 : null, y: r.y })), opts);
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
 * candles: measure-sections' candles ({ y, samples: [{ t, z, meter, meterSide, strength, strengthSide }] }), time order.
 * checkpoints: seconds into the candle. candleSec: the candle length.
 */
export function scoreboard(candles, checkpoints, candleSec, opts = {}) {
  return {
    neutral: candles.filter((c) => c.y == null).length,
    checkpoints: checkpoints.map((cp) => {
      const at = candles.map((c) => ({ c, s: c.samples.find((x) => x.t >= cp) })).filter((x) => x.s);
      const rows = (key) => at.map(({ c, s }) => ({ z: s.z, score: s[key], side: s[`${key}Side`], y: c.y }));
      return {
        minute: cp / 60,
        fraction: cp / candleSec,
        randomWalk: randomWalkHitRate(cp / candleSec),
        meter: scoreCheckpoint(rows('meter'), opts),
        strength: scoreCheckpoint(rows('strength'), opts),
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

/** The one-line verdict of a timeframe from its checkpoint verdicts. */
export function headline(verdicts) {
  const v = verdicts.filter(Boolean);
  if (!v.length) return '— মাপার মতো যথেষ্ট ক্যান্ডেল নেই।';
  const count = (k) => v.filter((x) => x === k).length;
  const tally = Object.keys(MARK).filter((k) => count(k)).map((k) => `${MARK[k]} ${count(k)}`).join(' · ');
  if (count('helps') === v.length) {
    return `✅ **প্রতিটি checkpoint-এ মিটার দামের বাইরে নতুন তথ্য দিয়েছে** (${tally})। পরপর কয়েক সপ্তাহ একই ফল এলে তবেই ভরসা করুন।`;
  }
  if (count('hurts') || count('reversed')) {
    return `❌ **সতর্কতা: কোথাও মিটার ক্ষতি করে বা উল্টো দিক দেখায়** (${tally})। এই টাইমফ্রেমে মিটার দেখে ট্রেড করবেন না।`;
  }
  return `➖ **প্রমাণিত নয়** (${tally}): মিটারের পার্থক্য ভাগ্যের সীমার ভেতরে। এখানে মিটারকে পূর্বাভাস নয়, বর্ণনা হিসেবে দেখুন।`;
}

function timeframeMarkdown(r) {
  const out = [`## ${r.timeframe}: ${r.candles}টি ক্যান্ডেল, ${r.days} দিন`];
  const sb = r.scoreboard;
  if (!sb) return [...out, '', 'এই রিপোর্টে স্কোরবোর্ড নেই (পুরোনো রিপোর্ট)। workflow আবার চালান।', ''].join('\n');
  out.push('', `**রায়:** ${headline(sb.checkpoints.map((c) => c.meter.verdict))}`, '');
  out.push(`Neutral ক্লোজ ${sb.neutral}টি, হিসাবের বাইরে।`, '');
  out.push('| Checkpoint | সরল নিয়ম (সব ক্যান্ডেল) | এলোমেলো বাজারে প্রত্যাশা | মিটার দিক বলেছে | মিটার ঠিক | সরল নিয়ম ঠিক (একই ক্যান্ডেলে) | পার্থক্য (%-পয়েন্ট) | মিটার ও দাম উল্টো হলে মিটার ঠিক | নতুন তথ্য (log-loss) | রায় |');
  out.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const c of sb.checkpoints) {
    const m = c.meter;
    const dis = m.disagree.n ? `${pct(m.disagree.rate)}${range(m.disagree.lo, m.disagree.hi, plain)} (${m.disagree.n} বার)` : '— (০ বার)';
    out.push(`| ${at(c)} | ${pct(m.rule.rate)} | ${pct(c.randomWalk)} | ${m.calls.n} (${pct(m.calls.share)}) | ${pct(m.paired.score)} | ${pct(m.paired.rule)} | ${pp(m.paired.diff?.mean)}${range(m.paired.diff?.lo, m.paired.diff?.hi, pp)} | ${dis} | ${signed(m.info?.gain, 4)}${range(m.info?.lo, m.info?.hi, (x) => signed(x, 4))} | ${m.verdict ? `${MARK[m.verdict]} ${WORD[m.verdict]}` : '—'} |`);
  }
  out.push('', '<details><summary>পুরোনো Strength score, আর প্রতিটি সেকশন আলাদাভাবে</summary>', '');
  out.push('| Checkpoint | Strength ঠিক | সরল নিয়ম (একই ক্যান্ডেলে) | পার্থক্য | নতুন তথ্য | রায় |', '|---|---|---|---|---|---|');
  for (const c of sb.checkpoints) {
    const s = c.strength;
    out.push(`| ${at(c)} | ${pct(s.paired.score)} | ${pct(s.paired.rule)} | ${pp(s.paired.diff?.mean)}${range(s.paired.diff?.lo, s.paired.diff?.hi, pp)} | ${signed(s.info?.gain, 4)}${range(s.info?.lo, s.info?.hi, (x) => signed(x, 4))} | ${s.verdict ? MARK[s.verdict] : '—'} |`);
  }
  const ids = Object.keys(r.sections ?? {}).filter((id) => r.sections[id].walkForward);
  if (ids.length) {
    const cps = Object.keys(r.sections[ids[0]].walkForward);
    out.push('', `| সেকশন | ${cps.join(' | ')} | এখনকার ওজন |`, `|---|${cps.map(() => '---|').join('')}---|`);
    for (const id of ids) {
      const cells = cps.map((k) => {
        const w = r.sections[id].walkForward[k];
        const v = verdictOf(w);
        return w ? `${v ? MARK[v] : ''} ${signed(w.gain, 4)}` : '—';
      });
      out.push(`| ${id} | ${cells.join(' | ')} | ${r.currentWeights?.[id] ?? '—'} |`);
    }
  }
  out.push('', '</details>', '');
  return out.join('\n');
}

/** The whole run page: how to read it, then one block per timeframe (H8, H4, H1, M15). */
export function scoreboardMarkdown(reports) {
  const sorted = [...reports].sort((a, b) => TIMEFRAME_ORDER.indexOf(a.timeframe) - TIMEFRAME_ORDER.indexOf(b.timeframe));
  return [
    '# Master Meter স্কোরবোর্ড (শুধু মাপা: অ্যাপের কিছুই বদলায় না)',
    '',
    'প্রশ্ন একটাই: **মিটার কি ক্যান্ডেলের ক্লোজ সম্পর্কে এমন কিছু জানে, যা দাম নিজে জানায় না?**',
    '',
    '- **সরল নিয়ম:** checkpoint-এ দাম Open-এর উপরে থাকলে "Green", নিচে থাকলে "Red"। এলোমেলো বাজারেও এটি ক্যান্ডেলের ২৫ / ৫০ / ৭৫%-এ প্রায় ৬৭ / ৭৫ / ৮৩% ঠিক হয় ("এলোমেলো বাজারে প্রত্যাশা" কলাম)। তাই মিটারের হিট-রেট বেশি দেখালেই সে ভালো নয়: তাকে **একই ক্যান্ডেলে সরল নিয়মের চেয়ে** ভালো হতে হবে।',
    '- **মিটার ও দাম উল্টো হলে:** যখন মিটার এক দিক আর দাম অন্য দিক দেখায়, তখন কে ঠিক হলো। মিটারের নিজস্ব দক্ষতা থাকলে শুধু এখানেই ধরা পড়ে (৫০%-এর উপরে হতে হবে)।',
    '- **নতুন তথ্য (log-loss):** অদেখা ক্যান্ডেলে, সময়ের ক্রমে (আগের ডেটা দিয়ে পরেরটা), দামের সাথে মিটার যোগ করলে পূর্বাভাস কতটা ভালো হয়। ধনাত্মক = সাহায্য করে।',
    '- **[a, b]** = 95% নিশ্চয়তার সীমা। পুরো সীমা শূন্যের এক পাশে থাকলে তবেই ফলাফল "প্রমাণিত"; সীমার ভেতরে শূন্য থাকলে ফলটি ভাগ্য থেকে আলাদা করা যায় না।',
    '- **রায়:** ✅ নতুন তথ্য আছে, সঠিক দিকে · ⚠️ তথ্য আছে কিন্তু উল্টো দিকে (মিটার Bullish হলে Green-এর সম্ভাবনা কমে) · ❌ ক্ষতি করে · ➖ প্রমাণিত নয়।',
    '- একটি ✅ একা প্রমাণ নয় (অনেকগুলো পরীক্ষা একসাথে চলে)। ভরসা করা যায় যখন একটি টাইমফ্রেমের **তিনটি checkpoint-এই ✅** এবং **পরপর কয়েক সপ্তাহ** একই থাকে।',
    '',
    ...sorted.map(timeframeMarkdown),
  ].join('\n');
}
