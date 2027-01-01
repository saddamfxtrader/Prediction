/* The sheet of ../png/1-key-line.png. was, now: the floating window's pictures ({ held, mixed }: data URLs, 1280 wide) with the tiles as they were and from M1 to H4. */
const CSS = `*{box-sizing:border-box;margin:0}body{background:#05080f;color:#eef2f9;font:400 17px/1.5 'Hind Siliguri',sans-serif}.sheet{width:640px;padding:22px 20px;background:#05080f}h1{font-size:27px;line-height:1.25;margin-bottom:4px}p{color:#b3bfd4}
h2{font-size:19px;line-height:1.3;margin-bottom:9px}.c{background:#101725;border:1px solid #223050;border-radius:14px;padding:14px;margin-top:14px}.w{position:relative;margin-top:14px;padding-left:32px}.w>img{display:block;width:100%;border-radius:12px;border:1px solid #223050}
.n{display:inline-block;width:25px;height:25px;border-radius:50%;background:#f5b83d;color:#101725;font:800 15px/25px Inter,sans-serif;text-align:center}.w .n{position:absolute;left:0;transform:translateY(-50%)}.k{display:grid;grid-template-columns:25px 1fr;gap:10px 13px;color:#d5dcea}.k b{color:#fff}
.z{height:0;padding-bottom:27%;border-radius:10px;background-size:274% auto;border:1px solid #223050;margin:6px 0 12px}.z:last-child{margin-bottom:0}.t{display:grid;grid-template-columns:62px 1fr;gap:12px 16px;align-items:center;color:#d5dcea}.t b{color:#fff}
.q{background:#130e22;border:1px solid #4d3f78;border-radius:6px;padding:3px 7px 6px;font:800 13px/17px Inter,sans-serif;text-align:center}.q i{display:block;height:3px;background:#b28cff}.q s{display:block;height:11px}.q u{display:block;height:3px;background:#737c8e}.q em{display:block;width:16px;height:2px;margin:7px auto 5px;background:#5b6478}`;
const n = (i, style = '') => `<span class="n" style="${style}">${i}</span>`, LINE = '<i></i>', wall = (c) => `<s style="background:${c}"></s>`, BLUE = '#7fe3ff', BROKEN = 'repeating-linear-gradient(90deg,#ffb02e 0 7px,transparent 7px 13.6px)';
const crop = (url, y) => `<div class="z" style="background-image:url(${url});background-position:6.5% ${y}%"></div>`;
export const sheet = (was, now) => `<style>${CSS}</style><div class="sheet"><h1>Key লাইন ও তার টাইল</h1><p>মকআপ, অ্যাপে এখনো বসানো হয়নি। ছবিটি ১০ জুলাই ২০২৬, ১৬:২৫ UTC-র আসল বাজারের।</p>
<div class="w"><img src="${now.held}">${n(1, 'left:auto;right:-13px;top:36.7%')}${n(2, 'top:35.2%')}${n(3, 'top:41.8%')}</div>
<div class="c k">${n(1)}<div><b>Key লাইন:</b> বেগুনি কাটা কাটা লাইন, ঠিক আগের মতো। কাছের সবচেয়ে গুরুত্বপূর্ণ সাপোর্ট বা রেজিস্টেন্স।</div>
${n(2)}<div><b>লেবেল:</b> আগের মতো। নাম, গুরুত্বের বিন্দু, অবস্থা, দাম, আর ৩০ মিনিটে ছোঁয়ার %।</div>
${n(3)}<div><b>টাইল:</b> এই লেভেলে কতটা ধাক্কা এসেছে, আর লেভেল টিকেছে না ভেঙেছে। আগে ছিল M1, M5, M15; এখন <b>M1 থেকে H4, আটটি</b>।</div></div>
<div class="c"><h2>একই মুহূর্ত, বড় করে</h2><p>আগে: M1 ও M5-এ কিছু নেই, M15-এ সামান্য</p>${crop(was.held, 38.9)}<p>এখন: M30, H1 ও H4-এ লেভেলটি <b style="color:${BLUE}">শক্তভাবে টিকেছে</b></p>${crop(now.held, 38.9)}</div>
<div class="c"><h2>টাইলের মানে</h2><div class="t">
<div class="q">H4${LINE}${wall(BLUE)}</div><div><b>নীল:</b> অনেক ধাক্কা এসেছে, তবু লেভেল টিকেছে। যত মোটা, তত বেশি ধাক্কা।</div>
<div class="q">H4${LINE}${wall(BROKEN)}</div><div><b>ভাঙা কমলা:</b> দাম লেভেল ভেঙে ওপারে বন্ধ হয়েছে।</div>
<div class="q">H4${LINE}<u></u></div><div><b>সরু ধূসর:</b> ধাক্কা কম, বা এখনো পরিষ্কার নয়।</div>
<div class="q" style="color:#8a96ab">H4<em></em></div><div><b>ছোট দাগ:</b> ওই টাইমফ্রেমে কেউ লেভেলে আসেনি।</div>
<div class="q">H4${LINE}${wall(BLUE)}</div><div><b>বেগুনি দাগ ওপরে:</b> লেভেলটি সাপোর্ট, দাম তার ওপর থেকে এসেছে।</div>
<div class="q">H4${wall(BLUE)}${LINE}</div><div><b>বেগুনি দাগ নিচে:</b> লেভেলটি রেজিস্টেন্স, দাম নিচ থেকে এসেছে।</div></div></div></div>`;
