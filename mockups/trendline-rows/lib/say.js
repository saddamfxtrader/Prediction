/* The rows' values in simple Bangla: the captions under the pictures. */
export const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const STATE = { forming: 'গঠনরত', active: 'সচল', strong: 'শক্ত', retest: 'ভাঙা, retest নিশ্চিত' }, LIVE = { touch: 'এখন ছুঁয়ে আছে', pierce: 'এখন একটু পেরিয়েছে', break: 'এখন ভাঙছে', retest: 'এখন retest হচ্ছে' };
export function line(L) {
  const st = L.st === 'broken' ? (L.sure ? 'পাকা ভাঙা' : 'সদ্য ভাঙা, ব্যর্থ হতে পারে') : STATE[L.st];
  return `<b>${L.d > 0 ? 'support' : 'resistance'}</b> ${st}, ${bn(L.n)} টাচ, ${Math.abs(L.x) < 0.05 ? 'দাম ঠিক লাইনে' : `দাম ${bn(Math.abs(L.x).toFixed(1))} ATR ${L.x > 0 ? 'ওপরে' : 'নিচে'}`}${L.live ? `, <em>${LIVE[L.live]}</em>` : ''}${L.fails ? `, আগে মিথ্যা ভাঙন ${bn(L.fails)} বার` : ''}`;
}
export const row = (id, r) => `<span class="tf">${id}</span> ${!r ? 'ডেটা জানা নেই' : r.lines.length ? r.lines.map(line).join(' · ') : 'কোনো লাইন নেই'}`;
export const both = (rows) => ['M1', 'M15'].map((id) => `<div>${row(id, rows[id])}</div>`).join('');
