/* The words and the cut-outs of the pictures (../tools/pictures.mjs). data-m: design, moment, size, and the part of the window: x0 y0 x1 y1. */
const cv = (id, st, a = [0, 0, 1, 1], size = 'wide') => `<canvas data-m="${id} ${st} ${size} ${a.join(' ')}"></canvas>`, END = [0.6, 0.075, 1, 0.575], ROW = [0.37, 0.838, 0.985, 0.927], CHIPS = [0.02, 0.838, 0.985, 0.927];
const pair = (id, part) => `<div class="g"><div>${cv(id, 'up', part)}</div><div>${cv(id, 'quiet', part)}</div></div>`, row = (id) => `<div style="margin-top:8px">${cv(id, 'split', ROW)}</div>`;
export const SHEETS = {
  '1-how': `<h1>প্রতিটি লাইনের নিজের ভরসা</h1><p>সংখ্যাটি বলে: লাইনটি যে দিক দেখাচ্ছে, সেই ট্রেন্ড এখন সত্যিই থাকার সম্ভাবনা কত।</p>
   <div class="c"><h2>চার্টে: সংখ্যা লাইনের ভেতরেই</h2><p class="t">৪ জুন ২০২৬, আসল BTC। লাইন যেমন ছিল তেমনই, শুধু মাথার কাছে সংখ্যা।</p>${cv('R', 'quiet', [0.5, 0.075, 1, 0.575])}</div>
   <div class="c"><h2>কার্ডে: নয়টি লাইনেরই সংখ্যা</h2><p class="t">প্রতি ঘরে বাঁ থেকে Micro, Middle, Main। একই মুহূর্ত।</p>${cv('R', 'quiet', CHIPS)}</div>
   <div class="c"><h2 style="margin-bottom:8px">চার্টে রং দেখে পড়া</h2><div class="k"><b>88%</b><div>সাদা: CONFIRMED, সবচেয়ে ভরসার</div><b style="color:#ff8a87">70%</b><div>লাইনের রং: দিক আছে, ৫০ বা বেশি</div><b style="color:#8b93a8">29%</b><div>ধূসর: ৫০-এর কম। লাইন আঁকা থাকলেও ভরসা করবেন না</div><b style="color:#8b93a8"><span style="font-size:15px">▲</span>48%</b><div>ধূসর তীর: লাইনের দিক নেই, তবে ওপরে ঝুঁকে আছে</div></div></div>`,
  '2-designs': `<h1>পাঁচ নকশা, একই মুহূর্ত</h1><p>চার্টে: বাঁয়ে জোরালো পতন, ডানে দ্বিধার বাজার।</p>
   <div class="c r"><h2><span class="b">A</span>লাইনের ভেতরে</h2><p class="t">কোন সংখ্যা কোন লাইনের, সহজে বোঝা যায়।</p>${pair('A', END)}</div>
   <div class="c"><h2><span class="b">B</span>মাথার পাশে, ডান কিনারে</h2><p class="t">এক সারিতে, তবে অন্য লেখার গায়ে উঠে যায়।</p>${pair('B', END)}</div>
   <div class="c"><h2><span class="b">C</span>ভরাট ট্যাগ</h2><p class="t">সবচেয়ে চোখে পড়ে, কিন্তু চলতি ক্যান্ডেলের লাইন ঢেকে দেয়।</p>${pair('C', END)}</div>
   <div class="c"><h2><span class="b">D</span>কার্ডে, চিহ্নের নিচে</h2><p class="t">নয়টিই আছে, কিন্তু TREND / PULLBACK শব্দ চলে যায়।</p>${row('D')}</div>
   <div class="c r"><h2><span class="b">E</span>কার্ডে, চিহ্নের পাশে</h2><p class="t">নয়টিই আছে, শব্দও থাকে।</p>${row('E')}</div>
   <div class="c r" style="background:#1d1a10"><h2><span class="b">R</span>আমার সুপারিশ = A + E</h2></div>`,
  '3-window': `<h1>পুরো জানালা: এখন আর R</h1><div class="c"><h2>এখন</h2>${cv('0', 'down')}</div><div class="c r"><h2><span class="b">R</span>নকশা R</h2>${cv('R', 'down')}</div><div class="c r"><h2><span class="b">R</span>যখন কার্ড WAIT বলে</h2><p class="t">M5 Main-এর দিক নেই, তবু দেখা যায় ওপরে হওয়ার সম্ভাবনা ৪৮%।</p>${cv('R', 'split')}</div>`,
  '4-sizes': `<h1>সরু জানালা ও ওয়েবসাইটের চার্ট</h1><div class="g" style="margin-top:14px"><div><p class="t">সরু জানালা</p>${cv('R', 'one', [0, 0, 1, 1], 'tall')}</div><div><p class="t">ওয়েবসাইটে, ফোনে</p>${cv('R', 'one', [0, 0, 1, 1], 'board')}</div></div>`,
};
