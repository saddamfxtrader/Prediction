/**
 * The M5 scoreboard: BTC Up or Down 5m (Binance Prediction), measured the way it is traded
 * (pure: no network, no DOM, so it can be tested; tools/measure-m5.mjs collects the rows).
 *
 * On Binance the share price moves with the market: when the price is $80 above the open
 * with two minutes left, "Up" costs about 93¢, so being right 93% of the time only breaks
 * even. The question is therefore never "how often is it right" but:
 *   does a signal win MORE often than the price it would have cost?
 * The price is modelled by the FAIR probability: how often the 5-minute candle closed Up in
 * the past when the price stood where it stands now against the open (z, in sigmas of the
 * time left), fitted only on earlier candles: the random-walk Φ(z) corrected by history
 * (fitCalibrated). BTC's moves have fat tails, so Φ is too low for a moderate lead and too
 * high for a big one (calibration below); a plain logistic curve on z misfits the same way,
 * which once gave "buy the side the price is on" a false edge of 2–4¢. A market that prices
 * shares from the same information charges about this much (plus its spread).
 *   edge   = win rate − average fair price paid (in cents per 1-dollar share); > 0 means the
 *            signal knew something the price did not
 *   ev     = average return of 1 USDT bought at the fair price + SPREAD (after the spread)
 * Signals are what the floating window (PiP) shows: each timeframe's side, "ALL 4", and the
 * moment the "all four agree" sound rings; "price" (buy the side the price is on) is the
 * reference, which by construction has an edge of about 0.
 * Nothing here changes the app.
 */
import { fitLogistic, blockBootstrapCI } from './sectionStats.js';
import { FORWARD } from './scoreboard.js';

export const M5_MS = 300_000;
/** Entry moments shown, in seconds after the 5-minute open (rows exist every 30 s). */
export const OFFSETS = [0, 60, 120, 180, 240, 270];
/** Cents added to the fair price for the EV (Binance's spread: about 0.5–2.5¢ in the screenshots). */
export const SPREAD = 0.01;
export const FRAMES = ['H8', 'H4', 'H1', 'M15'];
const MIN_TRAIN = 50, MIN_TRADES = 30;

const finite = (x) => x != null && Number.isFinite(x);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Standard normal CDF (Abramowitz & Stegun 26.2.17, error < 1e-7). */
export function phi(z) {
  if (!finite(z)) return null;
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}

/** 1 Bullish, −1 Bearish, 0 Balanced, null no reading yet (the PiP's side of one timeframe). */
export const sideCode = (side) => (side === 'Bullish' ? 1 : side === 'Bearish' ? -1 : side === 'Balanced' ? 0 : null);
/** "ALL 4" banner: 1 / −1 when every timeframe shows that side, else 0. */
export const allOf = (sides) => (sides.length && sides.every((x) => x === 1) ? 1 : sides.length && sides.every((x) => x === -1) ? -1 : 0);

/** The signals scored, in table order. side(row) → 1 buy Up, −1 buy Down, 0 no trade. */
export const SIGNALS = [
  { id: 'price', label: 'দাম যেদিকে (তুলনা)', side: (r) => Math.sign(r.z) },
  { id: 'all4', label: 'ALL 4 একমত', side: (r) => allOf(r.sides) },
  { id: 'chime', label: 'সাউন্ড বাজার মুহূর্তে', side: (r) => r.chime ?? 0, anyOffset: true },
  ...FRAMES.map((id, i) => ({ id, label: `${id} মিটার`, side: (r) => r.sides[i] ?? 0 })),
];

const usable = (r) => finite(r.z) && (r.y === 0 || r.y === 1);

const L_MAX = 9; // logit of Φ(3.7): beyond it the 30-second rows say nothing more
/** logit(Φ(z)), kept within ±L_MAX. */
export function logitPhi(z) {
  const u = Math.min(1 - 1e-12, Math.max(1e-12, phi(z)));
  return Math.max(-L_MAX, Math.min(L_MAX, Math.log(u / (1 - u))));
}

/**
 * The random walk Φ(z), corrected by history: logit P(Up) = a + b · L / (1 + |L|/K) with
 * L = logit Φ(z), fitted on the rows (K from a short list, by likelihood). A random walk
 * gives a = 0, b = 1, K = ∞. BTC gives b > 1 and a finite K: a moderate lead holds more
 * often than Φ says, a big lead less often (fat tails; calibration table). The curve always
 * rises with z and levels off gently, whatever the sample.
 * Returns predict(z) → probability, or null for too few rows.
 */
export const K_GRID = [Infinity, 24, 12, 8, 6, 4, 3, 2];
export function fitCalibrated(rows) {
  const use = rows.filter((r) => finite(r.z) && (r.y === 0 || r.y === 1));
  if (use.length < MIN_TRAIN) return null;
  const Ls = use.map((r) => logitPhi(r.z)), ys = use.map((r) => r.y);
  let best = null;
  for (const K of K_GRID) {
    const x = Ls.map((L) => [L / (1 + Math.abs(L) / K)]);
    const w = fitLogistic(x, ys);
    if (!w || !(w[1] > 0)) continue;
    let ll = 0;
    for (let i = 0; i < x.length; i++) {
      const p = 1 / (1 + Math.exp(-(w[0] + w[1] * x[i][0])));
      ll += ys[i] ? Math.log(Math.max(p, 1e-12)) : Math.log(Math.max(1 - p, 1e-12));
    }
    if (!best || ll > best.ll) best = { K, w, ll };
  }
  if (!best) return null;
  const { K, w } = best;
  const predict = (z) => {
    if (!finite(z)) return null;
    const L = logitPhi(z);
    return 1 / (1 + Math.exp(-(w[0] + (w[1] * L) / (1 + Math.abs(L) / K))));
  };
  predict.params = { a: w[0], b: w[1], K };
  return predict;
}

/**
 * Adds the fair P(Up) to every row, separately for each entry moment (offset):
 *   fair   walk-forward over all rows (5 time-ordered folds, each fitted on the folds before
 *          it; the first fold gets none)
 *   fairF  forward test: fitted on the rows before forwardFrom, for the rows after it
 * rows: [{ t, off, z, y, … }] (any order). Returns new rows in time order.
 */
export function withFair(rows, { folds = 5, forwardFrom = null } = {}) {
  const groups = new Map();
  for (const r of rows.filter(usable)) {
    if (!groups.has(r.off)) groups.set(r.off, []);
    groups.get(r.off).push(r);
  }
  const out = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.t - b.t);
    const fair = new Array(list.length).fill(null);
    const size = Math.floor(list.length / folds);
    for (let f = 1; f < folds && size >= MIN_TRAIN; f++) {
      const fit = fitCalibrated(list.slice(0, f * size));
      const to = f === folds - 1 ? list.length : (f + 1) * size;
      if (fit) for (let i = f * size; i < to; i++) fair[i] = fit(list[i].z);
    }
    const on = finite(forwardFrom);
    const fit = on ? fitCalibrated(list.filter((r) => r.t < forwardFrom)) : null;
    list.forEach((r, i) => out.push({
      ...r, fair: fair[i], fairF: fit && r.t >= forwardFrom ? fit(r.z) : null,
    }));
  }
  return out.sort((a, b) => a.t - b.t || a.off - b.off);
}

/** One signal's trades scored: { n, win, pay, edge, lo, hi, ev, verdict }, or { n } when too few. */
export function edgeOf(trades, { spread = SPREAD, reps, seed } = {}) {
  const n = trades.length;
  if (n < MIN_TRADES) return { n };
  const ci = blockBootstrapCI(trades.map((x) => x.won - x.pay), { reps, seed });
  const ev = mean(trades.map((x) => x.won / Math.min(0.99, x.pay + spread))) - 1;
  return {
    n,
    win: mean(trades.map((x) => x.won)),
    pay: mean(trades.map((x) => x.pay)),
    edge: ci.mean, lo: ci.lo, hi: ci.hi,
    ev,
    verdict: ci.lo > 0 ? 'helps' : ci.hi < 0 ? 'hurts' : 'unproven',
  };
}

/** The trades of one signal: buy its side at the fair price of that side. key: 'fair' or 'fairF'. */
export function tradesOf(rows, signal, key = 'fair') {
  const out = [];
  for (const r of rows) {
    const p = r[key];
    if (!finite(p) || !(r.y === 0 || r.y === 1)) continue;
    const s = signal.side(r);
    if (s !== 1 && s !== -1) continue;
    out.push({ t: r.t, won: s === 1 ? r.y : 1 - r.y, pay: s === 1 ? p : 1 - p });
  }
  return out;
}

/** Every signal at every entry moment (the chime: wherever it rang). key: 'fair' or 'fairF'. */
export function signalTable(rows, key = 'fair', opts = {}) {
  return SIGNALS.map((sig) => ({
    id: sig.id,
    label: sig.label,
    cells: sig.anyOffset
      ? { any: edgeOf(tradesOf(rows, sig, key), opts) }
      : Object.fromEntries(OFFSETS.map((off) => [off, edgeOf(tradesOf(rows.filter((r) => r.off === off), sig, key), opts)])),
  }));
}

const BINS = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.98, 1.000001];

/**
 * Is the random-walk probability Φ(z) right? Folded on the side the price is on: when
 * Φ said the leading side wins with p, how often did it? rows: with z and y, offsets > 0.
 */
export function calibration(rows, opts = {}) {
  const lead = rows.filter((r) => usable(r) && r.off > 0 && r.z !== 0)
    .map((r) => ({ t: r.t, p: phi(Math.abs(r.z)), won: r.z > 0 ? r.y : 1 - r.y }));
  return BINS.slice(0, -1).map((lo, i) => {
    const hi = BINS[i + 1];
    const x = lead.filter((r) => r.p >= lo && r.p < hi);
    const ci = x.length >= MIN_TRADES ? blockBootstrapCI(x.map((r) => r.won), opts) : null;
    return { lo, hi: Math.min(1, hi), n: x.length, said: mean(x.map((r) => r.p)), was: mean(x.map((r) => r.won)), ciLo: ci?.lo ?? null, ciHi: ci?.hi ?? null };
  });
}

/** A round dollar step near x (1, 2, 5 × 10^k). */
export function niceDollars(x) {
  if (!(x > 0)) return null;
  const k = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 5, 10].map((m) => m * k).reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
}

/**
 * The fair-price table in dollars: with `sigmaUsd` (typical 1-minute move in $, recent),
 * P(Up) when the price is +$d above the open with T left, from the corrected-Φ fit on z of
 * every row at that entry moment, and the smallest One-Tap "Win" for 1 USDT worth buying (1/P).
 * The fit is made symmetric (every row also mirrored: −z, Down), so the same table reads for
 * Down when the price is below the open.
 */
export function dollarTable(rows, sigmaUsd) {
  if (!(sigmaUsd > 0)) return null;
  const dollars = [...new Set([0.25, 0.5, 1, 1.5, 2, 3].map((k) => niceDollars(k * sigmaUsd)))];
  const lines = OFFSETS.filter((off) => off > 0).map((off) => {
    const at = rows.filter((r) => usable(r) && r.off === off);
    const fit = fitCalibrated([...at, ...at.map((r) => ({ z: -r.z, y: 1 - r.y }))]);
    const left = (M5_MS / 1000 - off) / 60;
    return {
      off, left,
      cells: dollars.map((d) => {
        if (!fit) return null;
        const p = fit(d / (sigmaUsd * Math.sqrt(left)));
        return { p, win: 1 / p };
      }),
    };
  });
  return { sigmaUsd, dollars, lines };
}

/**
 * The whole report from the measured rows.
 * rows: [{ t, m5, off, z, y, sides: [H8, H4, H1, M15] codes, chime: 1 | −1 | null }].
 * meta: { days, candles, ties, sigmaUsd, period, … } from measure-m5.
 */
export function m5Report(rows, meta = {}, { forwardFrom = Date.parse(FORWARD.from), ...opts } = {}) {
  const on = finite(forwardFrom);
  const fair = withFair(rows, { forwardFrom: on ? forwardFrom : null });
  const after = on ? fair.filter((r) => r.t >= forwardFrom) : [];
  return {
    kind: 'm5',
    ...meta,
    spread: SPREAD,
    offsets: OFFSETS,
    calibration: calibration(rows, opts),
    dollars: dollarTable(rows, meta.sigmaUsd),
    signals: signalTable(fair, 'fair', opts),
    forward: on ? {
      from: new Date(forwardFrom).toISOString(),
      candles: new Set(after.map((r) => r.m5)).size,
      signals: signalTable(after, 'fairF', opts),
    } : null,
  };
}

// ---------- Markdown for the GitHub run page (Bengali, for reading without code) ----------

const MARK = { helps: '✅', hurts: '❌', unproven: '➖' };
const pct = (x, d = 1) => (finite(x) ? `${(x * 100).toFixed(d)}%` : '—');
const cents = (x) => (finite(x) ? `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}¢` : '—');
const usd = (x) => `$${Math.round(x).toLocaleString('en-US')}`;
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const day = (iso) => iso.slice(0, 10);
const prob = (p) => (p > 0.995 ? '>99%' : p < 0.005 ? '<1%' : `${Math.round(p * 100)}%`);
const winText = (w) => (w > 99 ? '>99' : w.toFixed(2));
const at = (off) => (off === 'any' ? 'যেকোনো সময়' : `${clock(off)} (বাকি ${clock(M5_MS / 1000 - off)})`);

function cell(c) {
  if (!c?.verdict) return c?.n ? `— (${c.n})` : '—';
  return `${MARK[c.verdict]} ${cents(c.edge)} (${c.n})`;
}

/**
 * The plain-language findings: every proven cell (✅ or ❌) of the PiP's signals, strongest
 * first (the "price" row is only the reference and is left out). At most `max` lines.
 */
export function findings(signals, max = 6) {
  const all = [];
  for (const s of signals ?? []) {
    if (s.id === 'price') continue;
    for (const [k, c] of Object.entries(s.cells)) if (c?.verdict === 'helps' || c?.verdict === 'hurts') all.push({ s, k, c });
  }
  all.sort((a, b) => Math.abs(b.c.edge) - Math.abs(a.c.edge));
  return all.slice(0, max).map(({ s, k, c }) => {
    const when = k === 'any' ? 'যেকোনো মিনিটে' : `ক্যান্ডেলের ${clock(Number(k))}-এ (বাকি ${clock(M5_MS / 1000 - Number(k))})`;
    const head = `**${s.label}, ${when} সেই দিকে কিনলে:** জিতেছে ${pct(c.win)}, দাম পড়ত গড়ে ${(c.pay * 100).toFixed(1)}¢, এজ ${cents(c.edge)} [${cents(c.lo)}, ${cents(c.hi)}]`;
    return c.verdict === 'helps'
      ? `- ✅ ${head}। স্প্রেড (০.৫–২.৫¢) বাদে যা থাকে, সেটাই আসল সুবিধা।`
      : `- ❌ ${head}। মানে **উল্টো দিকে** কিনলে স্প্রেডের আগে প্রায় ${cents(-c.edge)} এজ হতো।`;
  });
}

function findingsMarkdown(signals, title) {
  const lines = findings(signals);
  return [title, '', ...(lines.length ? lines : ['- কোনো সংকেতই ন্যায্য দামের চেয়ে প্রমাণিতভাবে ভালো বা খারাপ নয়: PiP দেখে কেনা আর দাম দেখে কেনা একই।']), ''].join('\n');
}

function signalMarkdown(signals, title) {
  const out = [title, '', `| সংকেত | ${OFFSETS.map((o) => clock(o)).join(' | ')} |`, `|---|${OFFSETS.map(() => '---|').join('')}`];
  for (const s of signals) {
    const cells = s.cells.any ? [`${cell(s.cells.any)}, যেকোনো মিনিটে`, ...OFFSETS.slice(1).map(() => '')] : OFFSETS.map((o) => cell(s.cells[o]));
    out.push(`| ${s.label} | ${cells.join(' | ')} |`);
  }
  out.push('', '<details><summary>পুরো সংখ্যা</summary>', '',
    '| সংকেত | ঢোকা | ট্রেড | জেতার হার | গড় ন্যায্য দাম | এজ [95% সীমা] | ১ USDT করে ১০০ ট্রেডে (স্প্রেড ১¢) |', '|---|---|---|---|---|---|---|');
  for (const s of signals) {
    for (const [k, c] of Object.entries(s.cells)) {
      if (!c?.verdict) continue;
      const pnl = c.ev * 100;
      out.push(`| ${s.label} | ${at(k === 'any' ? 'any' : Number(k))} | ${c.n} | ${pct(c.win)} | ${(c.pay * 100).toFixed(1)}¢ | ${cents(c.edge)} [${cents(c.lo)}, ${cents(c.hi)}] | ${pnl >= 0 ? '+' : '−'}${Math.abs(pnl).toFixed(1)} USDT |`);
    }
  }
  out.push('', '</details>', '');
  return out.join('\n');
}

/** The M5 part of the run page. */
export function m5Markdown(r) {
  const out = ['# M5 Up/Down স্কোরবোর্ড (BTC Up or Down 5m, শুধু মাপা: অ্যাপের কিছুই বদলায় না)', ''];
  const when = r.period ? `${day(r.period.from)} থেকে ${day(r.period.to)}` : `${r.days} দিন`;
  out.push(`${r.candles ?? '—'}টি ৫-মিনিটের ক্যান্ডেল, ${when}। দাম হুবহু Open-এ বন্ধ (tie, 50-50 ফেরত) ${r.ties ?? 0}টি, হিসাবের বাইরে।`, '');
  out.push(
    'প্রশ্ন একটাই: **PiP যা দেখায়, তা দেখে Binance-এর দামে কিনলে কি লাভ হতো?**',
    '',
    '- **কীভাবে মাপা:** H8, H4, H1, M15 চারটি ড্যাশবোর্ড পেজের নিজের কোড দিয়েই অতীতের প্রতিটি সেকেন্ডে আবার চালানো হয়েছে। প্রতি ৩০ সেকেন্ডে PiP যা দেখাত (প্রতিটির দিক, ALL 4, সাউন্ড) আর সেই মুহূর্তের ৫ মিনিটের ক্যান্ডেল রেকর্ড করা হয়েছে। (Order book-এর ইতিহাস নেই, তাই Liquidity সেকশন বাদে।)',
    '- **ন্যায্য দাম:** অতীতে দাম যখন Open থেকে একই দূরত্বে ছিল (বাকি সময়ের অস্থিরতার এককে), তখন কত বার Up হয়েছে। Binance-এর share-এর দাম মোটামুটি এভাবেই চলে (যেমন ২:০১ বাকি, Open থেকে +$79 উপরে: Up 93%)। মডেল শেখে শুধু আগের ক্যান্ডেল থেকে। এলোমেলো বাজারের সূত্র (Φ) সরাসরি নেওয়া হয় না, কারণ BTC-তে সেটা মেলে না (অংশ ২): মাঝারি এগিয়ে থাকা বেশি টেকে, অনেক এগিয়ে থাকা কম। তাই Φ-কে ইতিহাস দিয়ে ঠিক করা হয়।',
    '- **এজ (¢)** = জেতার হার − যে দামে কেনা হতো। **ধনাত্মক হলেই কেবল লাভ সম্ভব**, তাও Binance-এর স্প্রেড (screenshot অনুযায়ী প্রায় ০.৫–২.৫¢) বাদ দেওয়ার পরে। জেতার হার বেশি দেখালেই ভালো নয়: দাম যেদিকে, সেদিকে কিনলে প্রায়ই জেতা যায়, কিন্তু দামও ততটাই বেশি।',
    '- **রায়:** ✅ 95% সীমা পুরোটাই শূন্যের উপরে (ন্যায্য দামের চেয়ে বেশি জিতেছে) · ❌ পুরোটাই নিচে (সেই দিকে কেনায় ক্ষতি; উল্টো দিকে কিনলে স্প্রেডের আগে ততটুকু লাভ) · ➖ ভাগ্য থেকে আলাদা করা যায় না। বন্ধনীতে ট্রেডের সংখ্যা। অনেক ঘর একসাথে মাপা হয়, তাই একটি ✅ একা প্রমাণ নয়: **ভরসা শুধু ফরওয়ার্ড টেস্টের ✅-এ** (নিচে)।',
    '',
  );

  out.push(findingsMarkdown(r.signals, '## সংক্ষেপে: PiP দেখে কেনার প্রমাণিত ফল (পুরো সময়)'));
  const d = r.dollars;
  if (d) {
    out.push('## ১. ন্যায্য দামের টেবিল (এখনই ব্যবহার করা যায়)', '');
    out.push(`দাম Open-এর **উপরে** থাকলে Up জেতার সম্ভাবনা, আর One-Tap-এ **১ USDT-এর "Win" অন্তত কত হলে** কেনা ন্যায্য। দাম নিচে থাকলে একই টেবিল Down-এর জন্য। অস্থিরতা ধরা হয়েছে শেষ ৭ দিনের গড়ে, ১ মিনিটে প্রায় ${usd(d.sigmaUsd)}; বাজার বেশি অস্থির হলে একই দূরত্বে সম্ভাবনা কম।`, '');
    out.push(`| বাকি সময় | ${d.dollars.map((x) => `+${usd(x)}`).join(' | ')} |`, `|---|${d.dollars.map(() => '---|').join('')}`);
    for (const l of d.lines) out.push(`| ${clock(l.left * 60)} | ${l.cells.map((c) => (c ? `${prob(c.p)} · ${winText(c.win)}` : '—')).join(' | ')} |`);
    out.push('', 'উদাহরণ: ঘরে "93% · 1.08" মানে ইতিহাসে এমন অবস্থায় ১০০ বারে প্রায় ৯৩ বার Up হয়েছে, আর One-Tap-এ ১ USDT-এ Win **1.08 বা বেশি** দেখালে তবেই কেনা ন্যায্য। কম দেখালে (যেমন 1.01) দাম বেশি: না কেনাই ভালো।', '');
  }

  out.push('## ২. বাজারের দাম কি ঠিক থাকে? ইতিহাসে যা হয়েছে', '');
  out.push('এলোমেলো বাজারের হিসাব (Φ) যখন বলেছে দাম যেদিকে আছে সেদিক জিতবে p সম্ভাবনায়, আসলে কত বার জিতেছে (১ম থেকে ৪:৩০ মিনিটের সব মুহূর্ত)। "বাস্তবে" অনুমানের চেয়ে কম হলে শেষ মুহূর্তে দাম বেশি উল্টায়: দামি share (৯০¢+) কেনা তখন আরও ঝুঁকির।', '');
  out.push('| Φ বলেছে | গড়ে | বাস্তবে [95% সীমা] | মুহূর্ত |', '|---|---|---|---|');
  for (const b of r.calibration ?? []) {
    out.push(`| ${Math.round(b.lo * 100)}–${Math.round(b.hi * 100)}% | ${pct(b.said)} | ${pct(b.was)}${finite(b.ciLo) ? ` [${pct(b.ciLo)}, ${pct(b.ciHi)}]` : ''} | ${b.n} |`);
  }
  out.push('');

  out.push(signalMarkdown(r.signals ?? [], '## ৩. PiP দেখে কিনলে: এজ (¢), পুরো সময় (ক্যান্ডেলে ঢোকার মিনিট)'));

  const f = r.forward;
  out.push(`## ৪. ফরওয়ার্ড টেস্ট${f ? `: ${day(f.from)} থেকে নতুন ক্যান্ডেল (আসল প্রমাণ)` : ''}`, '');
  if (!f) out.push('এই রিপোর্টে বন্ধ ছিল (--forward-from off)।', '');
  else if (!f.candles) out.push(`শুরু হবে ${day(f.from)} থেকে; এখনো কোনো নতুন ক্যান্ডেল নেই।`, '');
  else {
    out.push(`${f.candles}টি নতুন ক্যান্ডেল। ন্যায্য দামের মডেল শিখেছে শুধু ${day(f.from)}-এর আগের ক্যান্ডেল থেকে। প্রতিটি ঘরে অন্তত ৩০টি ট্রেড লাগে।`, '');
    out.push(findingsMarkdown(f.signals, '### সংক্ষেপে: নতুন ক্যান্ডেলে প্রমাণিত ফল'));
    out.push(signalMarkdown(f.signals, '### PiP দেখে কিনলে: এজ (¢), শুধু নতুন ক্যান্ডেলে'));
  }
  return out.join('\n');
}
