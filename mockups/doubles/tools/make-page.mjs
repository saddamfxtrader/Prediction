#!/usr/bin/env node
/*
 * Builds a folder that can be published as one page for viewing on a phone:
 *   node mockups/doubles/tools/make-page.mjs <out-dir>
 * index.html is replay.html (the interactive before / after replay, unchanged in what it does) with
 * its paths pointed into the folder, a row of section links in its header, and below the replay a
 * short summary in Bengali: the test result against placebo, the key figures, the change made after
 * the freeze, the decisions needed, the phase-2 plan, the six PNG sheets and the full notes (README,
 * rendered on request). Every other file is copied as it is, at its path in the repository, so the
 * replay's own imports (src/, mockups/trendlines/lib/sim.js, ./lib/) work unchanged.
 * Nothing in the app is touched; the folder is not part of the repository.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const out = path.resolve(process.argv[2] ?? '');
if (!process.argv[2]) { console.error('usage: make-page.mjs <out-dir>'); process.exit(1); }

/** Every module the replay loads, followed from its imports. */
function graph(entry) {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = fs.readFileSync(file, 'utf8');
    const re = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(src))) { const s = m[1] || m[2]; if (s.startsWith('.')) walk(path.resolve(path.dirname(file), s)); }
  };
  walk(entry);
  return [...seen];
}

const replay = path.join(ROOT, 'mockups/doubles/replay.html');
const files = [
  ...graph(replay).filter((f) => f !== replay),
  ...['candles.json', 'stories.json', 'pixel-check.json'].map((f) => path.join(ROOT, 'mockups/doubles/data', f)),
  ...fs.readdirSync(path.join(ROOT, 'mockups/doubles/png')).filter((f) => f.endsWith('.png')).map((f) => path.join(ROOT, 'mockups/doubles/png', f)),
  path.join(ROOT, 'mockups/doubles/README.md'),
];
fs.rmSync(out, { recursive: true, force: true });
for (const f of files) {
  const to = path.join(out, path.relative(ROOT, f));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(f, to);
}

// ---------- the summary under the replay ----------
const bn = (s) => String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const sgn = (x) => (x > 0 ? `+${x.toFixed(1)}` : x < 0 ? `−${Math.abs(x).toFixed(1)}` : '0.0');
const AX = [-7, 13]; // the confidence bars' axis, percentage points
const pos = (x) => (((x - AX[0]) / (AX[1] - AX[0])) * 100).toFixed(2);
/** [label, which data, difference, low, high] from data/holdout.json and the README's table (development). */
const CI = [
  ['প্রধান মাপ · development', 'dev', 1.1, -3.0, 4.2],
  ['প্রধান মাপ · hold-out (সিল করা, একবার চালানো)', 'hold', 1.0, -3.3, 6.4],
  ['শুধু neckline সরানো placebo · hold-out', 'hold', 0.4, -3.9, 5.7],
  ['শুধু সময়ে সরানো placebo · hold-out', 'hold', 3.3, -3.2, 12.5],
  ['২:১ (২ ATR বনাম ১ ATR, ২ ঘণ্টা) · hold-out', 'hold', -1.2, -4.5, 2.9],
  ['প্যাটার্নের নিজের মাপা দূরত্ব · hold-out', 'hold', -1.9, -5.2, 2.9],
];
const ciRows = CI.map(([label, kind, v, lo, hi]) => `
      <li class="${kind}"><div class="ct"><span>${label}</span><b>${bn(sgn(v))} pp <small>[${bn(sgn(lo))}, ${bn(sgn(hi))}]</small></b></div>
        <div class="tr"><i class="z" style="left:${pos(0)}%"></i><i class="bar" style="left:${pos(lo)}%;width:${(pos(hi) - pos(lo)).toFixed(2)}%"></i><i class="dot" style="left:${pos(v)}%"></i></div></li>`).join('');

const FIGS = [
  ['৪.৮৯', 'প্রতিদিন নতুন প্যাটার্নের জন্ম (মোট ১,৪৩২)'],
  ['৩০.১%', 'নিশ্চিত হয় (৪৩১টি)'],
  ['৫৩.১%', 'নিশ্চিত হওয়াগুলোর পরে ব্যর্থ হয়'],
  ['৪৫.৯%', 'নিশ্চিত হওয়াগুলো মাপা দূরত্ব ছোঁয়'],
  ['৮৪.২%', 'ক্লোজে চার্টে কোনো প্যাটার্ন নেই; একসাথে কখনো একটির বেশি নয়'],
  ['০', 'রিপেইন্ট অমিল: ৮৩,৩৮৬টি ক্লোজ, ১৪,২৬৫ বার তুলনা'],
  ['০', 'ভিন্ন বাইট প্যাটার্ন না থাকলে: ৫,১৬৬টি ছবি, আজকের অ্যাপের সাথে'],
  ['০.৩৯ ms', 'প্রতি ক্লোজে পুরো হিসাব (প্রতি ফ্রেমে শুধু হালকা আঁকা)'],
];
const figs = FIGS.map(([n, t]) => `<div class="fig"><b>${n}</b><span>${t}</span></div>`).join('');

const DECIDE = [
  ['মকআপ অনুমোদন', 'চেহারা (শ্যাম্পেন রঙে M / W কঙ্কাল আর আভা, "=" দাগ, শেভরন), আচরণ আর জীবনচক্র।'],
  ['মাপা দূরত্ব', 'রাখব শুধু জ্যামিতি হিসেবে, নাকি পুরো বাদ? <b>আমার সুপারিশ: রাখা</b>। এটি প্যাটার্নের সংজ্ঞার অংশ; নিশ্চিতগুলোর ৪৬% তা ছোঁয়, বর্ণনা হিসেবে, কোনো দাম বা "লক্ষ্য" লেখা ছাড়া।'],
  ['গঠনরত অবস্থা (চলতি ক্যান্ডেলে)', 'রাখব, নাকি শুধু জন্ম থেকে দেখাব? <b>আমার সুপারিশ: রাখা</b>। চোখ আগে দেখে; ড্যাশ আর ফাঁপা চিহ্নে অনিশ্চয়তা বোঝায়। বাদ দিলে অনিশ্চয়তা কমে, কিন্তু চিহ্ন ২ ক্যান্ডেল দেরিতে আসে।'],
  ['On / off সেটিং', 'যোগ করব কি? <b>আমার সুপারিশ: দরকার নেই</b>, অন্য স্তরগুলোর মতো। প্যাটার্ন না থাকলে চার্ট হুবহু আজকের মতো।'],
];
const decide = DECIDE.map(([h, t]) => `<li><b class="h">${h}</b><span>${t}</span></li>`).join('');

const PLAN = [
  ['src/ui/pipDraw.js', 8, 0, 'একটি import, দুটি doc লাইন, তিনটি ডাক, একটি model key'],
  ['src/main.js', 6, 1, 'import, feed, pipModel-এ নতুন key doubles'],
  ['sw.js', 4, 1, 'SHELL-এ তিনটি নতুন ফাইল, CACHE v64 থেকে v65 (বিদ্যমান টেস্ট এটাই চায়)'],
  ['src/data/timeframeEngine.js', 3, 0, 'প্রতি ক্যান্ডেলে একবার ইঞ্জিনের ইতিহাস'],
];
const plan = PLAN.map(([f, a, d, why]) => `<li><div class="ct"><code>${f}</code><b>${bn(`+${a} −${d}`)}</b></div><div class="pl"><i style="width:${(a / 8) * 100}%"></i></div><small>${why}</small></li>`).join('');

const PNGS = [
  ['00-before-after.png', 3200, 5798, 'ছয়টি আসল মুহূর্তে আগে ও পরে: পরিষ্কার Double Top, পরিষ্কার Double Bottom, নিশ্চিত হয়ে ব্যর্থ, বাতিল, কোনো প্যাটার্ন নেই (choppy), ভিড়ের মুহূর্ত।'],
  ['01-pattern-life-no-repaint.png', 3200, 2732, 'একটি প্যাটার্নের পুরো জীবন, ক্লোজ ধরে ধরে, রিপেইন্ট-যাচাইসহ।'],
  ['02-running-vs-closed.png', 3200, 3368, 'চলতি ক্যান্ডেল বনাম বন্ধ ক্যান্ডেল: অনিশ্চিত চিহ্ন আলাদা দেখায়।'],
  ['03-shapes-phone-frozen.png', 3200, 3446, 'তিন আকার (16:9, বর্গ, 9:16), ফোনের আসল মাপ (260 px), ঝাপসা অবস্থা।'],
  ['04-legend-colour-vision.png', 3200, 4034, 'চিহ্নের অর্থ, রঙের দূরত্ব, রঙ-অন্ধ চোখের সিমুলেশন।'],
  ['05-alternatives.png', 3200, 798, 'বাদ দেওয়া তিনটি নকশা: জোন বক্স, "DT" লেখা, মাপের বন্ধনী।'],
];
const pictures = PNGS.map(([f, w, h, t]) => `<figure><img src="./mockups/doubles/png/${f}" width="${w / 2}" height="${h / 2}" loading="lazy" alt="${t}"><figcaption>${t}</figcaption></figure>`).join('');

const css = `
  :root { color-scheme: dark; }
  nav.jump { display:flex; gap:6px; flex-wrap:wrap; width:100%; }
  nav.jump a { color:var(--text); text-decoration:none; font-size:13px; padding:5px 11px; border:1px solid #27344a; border-radius:99px; background:#101722; }
  nav.jump a:focus-visible, button:focus-visible, summary:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
  .lead { margin:0; width:100%; font-size:15px; color:#efe8c8; }
  .sum { padding:0 18px 48px; max-width:1240px; }
  @media (max-width:1100px) { .sum { padding:0 10px 40px; } }
  .sum > section { margin-top:30px; scroll-margin-top:12px; }
  .sum h2 { font-size:21px; line-height:1.2; margin:0 0 10px; }
  .sum p, .sum li { font-size:16px; line-height:1.6; }
  .sum p { max-width:70ch; margin:8px 0; }
  ul.ci, ul.plan, ol.dec { list-style:none; margin:12px 0 0; padding:0; display:flex; flex-direction:column; gap:12px; max-width:760px; }
  .ct { display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:14.5px; }
  .ct b { font-variant-numeric:tabular-nums; white-space:nowrap; }
  .ct small { color:var(--muted); font-weight:400; }
  .tr { position:relative; height:16px; margin-top:5px; background:#121925; border-radius:8px; }
  .tr i { position:absolute; top:0; bottom:0; }
  .tr .z { width:2px; margin-left:-1px; background:#e9eef6; opacity:.7; }
  .tr .bar { top:4px; bottom:4px; border-radius:4px; background:rgba(238,221,136,.45); }
  .tr .dot { width:12px; height:12px; top:2px; margin-left:-6px; border-radius:50%; background:var(--gold); }
  li.dev .tr .dot { background:#c9d2e0; } li.dev .tr .bar { background:rgba(201,210,224,.35); }
  .axis { position:relative; display:flex; justify-content:space-between; gap:24px; color:var(--muted); font-size:12.5px; max-width:760px; margin-top:4px; padding-top:16px; }
  .axis b { position:absolute; top:0; transform:translateX(-50%); color:var(--text); font-weight:700; }
  .figs { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%,170px),1fr)); gap:10px; margin-top:12px; }
  .fig { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:12px 14px; }
  .fig b { display:block; font-size:28px; line-height:1.15; color:var(--gold); font-variant-numeric:tabular-nums; }
  .fig span { font-size:14px; color:var(--muted); }
  ol.dec { counter-reset:d; }
  ol.dec li { counter-increment:d; background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:12px 14px 12px 52px; position:relative; }
  ol.dec li::before { content:counter(d); position:absolute; left:14px; top:12px; width:26px; height:26px; border-radius:50%; background:var(--gold); color:#07090d; font-weight:800; text-align:center; line-height:26px; }
  ol.dec .h { display:block; color:var(--text); }
  ol.dec span { color:#d5dbe6; }
  .rule { border:1px solid var(--gold); background:#16140c; color:#efe8c8; border-radius:12px; padding:10px 14px; max-width:760px; margin-top:14px; font-size:15.5px; }
  .pl { height:10px; background:#121925; border-radius:5px; margin-top:4px; }
  .pl i { display:block; height:100%; border-radius:5px; background:var(--gold); }
  ul.plan small { color:var(--muted); font-size:13.5px; }
  .new { columns:2 260px; margin:8px 0 0; padding-left:18px; }
  .new li { font-size:14.5px; }
  figure { margin:16px 0 0; background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:8px; }
  figure img { display:block; width:100%; height:auto; border-radius:8px; background:#05070b; }
  figcaption { font-size:14.5px; color:#d5dbe6; padding:8px 4px 2px; }
  details { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:4px 14px; max-width:900px; }
  summary { cursor:pointer; font-size:16px; font-weight:700; padding:10px 0; min-height:44px; }
  #md { font-size:15px; padding-bottom:12px; overflow-wrap:anywhere; }
  #md h1 { font-size:20px; } #md h2 { font-size:18px; margin-top:22px; } #md h3 { font-size:16px; margin-top:18px; color:var(--gold); }
  #md table { border-collapse:collapse; display:block; overflow-x:auto; font-size:13.5px; }
  #md th, #md td { border:1px solid var(--line); padding:5px 8px; text-align:left; vertical-align:top; }
  #md code { font-size:13px; background:#141b26; padding:0 4px; border-radius:4px; }
  #md blockquote { margin:8px 0; padding:4px 12px; border-left:3px solid var(--gold); background:#16140c; }
  #md pre { white-space:pre-wrap; }
  footer.foot { color:var(--muted); font-size:13px; margin-top:34px; max-width:70ch; }
`;

const nav = `
  <p class="lead">এটি বাজারের গঠন দেখায়, পূর্বাভাস নয়। ওপরে রিপ্লে চালিয়ে দেখুন; নিচে ফল, সংখ্যা আর আপনার চারটি সিদ্ধান্ত।</p>
  <nav class="jump"><a href="#replay">রিপ্লে</a><a href="#result">ফল</a><a href="#numbers">সংখ্যা</a><a href="#decide">সিদ্ধান্ত</a><a href="#plan">ধাপ ২</a><a href="#pictures">ছবি</a><a href="#notes">পুরো নোট</a></nav>`;

const summary = `
<div class="sum">
  <section id="result">
    <h2>ফল: placebo-র চেয়ে ভালো নয়, তাই পূর্বাভাস নয়</h2>
    <p>প্রশ্ন: বন্ধ ক্যান্ডেলে প্যাটার্ন নিশ্চিত হওয়ার পরে ৬০ মিনিটের মধ্যে দাম কি আগে ১ ATR ভাঙার দিকে যায়, উল্টো দিকে ১ ATR যাওয়ার আগে? একই মাপ নেওয়া হয়েছে এলোমেলো placebo জায়গাতেও: neckline সরিয়ে, আর পুরো প্যাটার্ন সময়ে সরিয়ে।</p>
    <p>প্রতিটি সারি: আসল প্যাটার্ন বনাম placebo-র ফারাক (শতাংশ পয়েন্ট)। বিন্দু = ফারাক, বার = ৯৫% CI (পুরো দিন ধরে resample, ২০০০ বার)। বার সাদা দাগ (০) ছুঁলে বা পেরোলে প্রমাণ নেই।</p>
    <ul class="ci">${ciRows}
    </ul>
    <div class="axis"><span>${bn('−7')} pp: placebo-র চেয়ে খারাপ</span><b style="left:${pos(0)}%">০</b><span>placebo-র চেয়ে ভালো: +${bn(13)} pp</span></div>
    <p>Hold-out (২০২৫-০৯ থেকে ২০২৬-০২, ১৮১ দিন, ৯২১টি প্যাটার্ন) নামানোর সময় sha256 দিয়ে সিল করা ছিল। নিয়ম আর পরীক্ষার ফাইল বেঁধে রাখার পরে একবারই চালানো হয়েছে। কোনো বার ০ বাদ দেয়নি। তাই চার্টে কোনো Buy/Sell, entry, SL/TP বা "নির্ভরযোগ্য" দাবি নেই; মাপা দূরত্ব শুধু জ্যামিতি।</p>
    <p>খরচ: M5-এর মাঝামাঝি ATR ১৩ bps, আর একবার কেনা-বেচার খরচ প্রায় ০.৮ থেকে ১.৫ ATR। +১ pp ফারাক থাকলেও খরচেই মুছে যেত।</p>
  </section>

  <section id="numbers">
    <h2>বর্ণনার সংখ্যা (development, ২৯৩ দিন)</h2>
    <div class="figs">${figs}</div>
  </section>

  <section id="change">
    <h2>ফ্রিজের পরে একটি বদল (খোলাখুলি)</h2>
    <p>Hold-out চালানোর পরে রিপ্লেতে দেখা গেল, গঠনরত M মাঝে মাঝে এক ক্যান্ডেলের জন্য মুছে গিয়ে আবার ফিরছে। শুধু গঠনরত চিহ্নের নিয়ম ঠিক করা হয়েছে। ফ্রিজ করা ইঞ্জিন আর এখনকার ইঞ্জিন development-এর ৮৩,৩৮৬টি ক্লোজেই হুবহু একই প্যাটার্ন দেয় (১৪,২৬৫ বার তুলনা, ০টি অমিল), তাই পরীক্ষার ফল বদলায় না। লাভ: জন্মের আগের মিনিটে গঠনরত M চার্টে থাকার হার ৪৩.৩% থেকে ৮৬.৫%।</p>
  </section>

  <section id="decide">
    <h2>আপনার সিদ্ধান্ত দরকার</h2>
    <ol class="dec">${decide}</ol>
    <div class="rule">ধাপ ২ (অ্যাপে যোগ করা, টেস্ট, PR) শুরু হবে শুধু তখনই, যখন আপনি স্পষ্ট লিখবেন যে মকআপ অনুমোদিত আর PR খুলতে বলছেন। প্রশ্ন বা বদলের অনুরোধ এলে মকআপ বদলে আবার দেখাব, তবু PR খুলব না। এখন পর্যন্ত কোনো বিদ্যমান ফাইল বদলায়নি, কিছুই push বা commit হয়নি।</div>
  </section>

  <section id="plan">
    <h2>ধাপ ২-এ অ্যাপে কী যোগ হবে (অনুমতির পরে)</h2>
    <p>বিদ্যমান ফাইলে শুধু ছোট যোগ, মোট +২১ −২। কোনো রিফ্যাক্টর, নাম বদল বা ফরম্যাট বদল নেই। README-তে শুধু একটি নতুন অংশ।</p>
    <ul class="plan">${plan}</ul>
    <p>নতুন ফাইল:</p>
    <ul class="new"><li><code>src/analyzers/doubles.js</code> (ইঞ্জিন)</li><li><code>src/ui/doubleDraw.js</code> (আঁকা)</li><li><code>src/data/doubleFeed.js</code> (প্রায় ৩০ লাইন)</li><li><code>tests/doubles.test.js</code></li><li><code>tests/doublePip.test.js</code></li><li><code>docs/pip-doubles.png</code></li></ul>
  </section>

  <section id="pictures">
    <h2>ছবি (২× ঘনত্বে, অ্যাপের নিজের আঁকার কোডে)</h2>
    ${pictures}
  </section>

  <section id="notes">
    <h2>পুরো নোট</h2>
    <details id="nd"><summary>README খুলুন (বাংলা, সব সিদ্ধান্ত, অ্যালগরিদম, জীবনচক্র, প্যারামিটার, সীমা ও ঝুঁকি)</summary><div id="md">লোড হচ্ছে…</div></details>
  </section>

  <footer class="foot">সব ছবি আসল BTCUSDT M5 ডেটা থেকে (Binance-এর পাবলিক আর্কাইভ; শুধু মকআপ আর পরীক্ষায়, অ্যাপে নয়)। রিপ্লের দিন ২০২৬-১২-০৫ থেকে ২০২৬-১২-১৯ (UTC)। মকআপ, ধাপ ১।</footer>
</div>
<script>
{
  const d = document.getElementById('nd'), box = document.getElementById('md');
  let done = false;
  const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  d.addEventListener('toggle', async () => {
    if (!d.open || done) return;
    done = true;
    let md = '';
    try { md = await (await fetch('./mockups/doubles/README.md')).text(); } catch { box.textContent = 'নোট লোড হয়নি।'; return; }
    try {
      await load('https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js');
      box.innerHTML = window.marked.parse(md);
    } catch {
      const pre = document.createElement('pre'); pre.textContent = md; box.replaceChildren(pre);
    }
  });
}
</script>
`;

let html = fs.readFileSync(replay, 'utf8');
const swap = (from, to) => {
  if (!html.includes(from)) throw new Error(`replay.html changed: "${from.slice(0, 60)}" not found`);
  html = html.split(from).join(to);
};
swap("from '../trendlines/lib/sim.js'", "from './mockups/trendlines/lib/sim.js'");
swap("from './lib/", "from './mockups/doubles/lib/");
swap("from '../../src/", "from './src/");
swap("fetch('./data/", "fetch('./mockups/doubles/data/");
html = html.replace(/<meta name="claude:search" content="[^"]*">/, '<meta name="claude:search" content="A Bengali mockup page for a double top (M) and double bottom (W) pattern layer on a BTCUSDT M5 candlestick chart. It opens with an interactive before and after replay you step candle by candle, then the test result against placebo as confidence bars, key figures, the decisions needed, the planned code changes, six rendered picture sheets and the full notes. A dark trading-chart look with champagne accents.">');
swap('</style>', `${css}</style>`);
swap('</header>', `${nav}\n</header>`);
swap('<main>', '<main id="replay">');
swap('</main>', `</main>\n${summary}`);
fs.writeFileSync(path.join(out, 'index.html'), html);

const size = files.reduce((a, f) => a + fs.statSync(f).size, 0) + Buffer.byteLength(html);
console.log(`${files.length + 1} files, ${(size / 1e6).toFixed(1)} MB in ${out}`);
