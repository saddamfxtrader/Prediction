/*
 * The whole of SMC Confluence on the page: touch its part of the dashboard's chart (the strip left of the candles, the gap under them, a new signal's plate) and the list opens over the chart.
 *  1. What it says now, with both counts: how many layers are full (8/10) and how many conditions agree (17/28), both sides' %, the two prices of a signal, each timeframe's way.
 *  2. The layers, in their order: full, half, empty or not known, and why. In each its conditions: the way it speaks, its reason, its weight, and whether it is for or against.
 *  3. Every feature of Smart Money Concepts the engine reads, with what it says now and the numbers of the conditions it goes into.
 * All of it is read from the feed's kept answer (src/data/smcFeed.js explain, features); nothing is worked out while the list is closed. It is new when the answer is. The floating window has no list: a phone keeps its touches.
 * Brings its own styles; src/ui/chartBoard.js only tells it where the chart was drawn (place).
 */
const CSS = `
.smc-hit { position: absolute; z-index: 1; min-width: 0; min-height: 0; padding: 0; border: 0; border-radius: 4px; background: transparent; touch-action: manipulation; cursor: pointer; }
.smc-card { position: absolute; inset: 0; z-index: 3; overflow: hidden auto; overscroll-behavior: contain; touch-action: pan-y; padding: 0 12px 14px; background: #05070b; color: #aeb6c6; font-size: 12.5px; line-height: 1.45; container-type: inline-size; }
.smc-top { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 4px 12px; flex-wrap: wrap; margin: 0 -12px; padding: 8px 52px 8px 12px; background: #05070b; border-bottom: 1px solid #242a36; }
.smc-top b { font-size: 17px; line-height: 1.2; color: #eef1f7; }
@container (max-width: 460px) { .smc-top b { font-size: 14.5px; } .smc-top { gap: 4px 9px; } }
.smc-top button { position: absolute; top: 5px; right: 8px; width: 36px; height: 34px; padding: 0; font-size: 16px; line-height: 1; }
.smc-now { padding: 7px 0 2px; }
.smc-cols { columns: 330px; column-gap: 26px; }
.smc-box { break-inside: avoid; padding: 7px 0; border-bottom: 1px solid #161b25; }
.smc-box h3 { display: flex; align-items: baseline; gap: 7px; font-size: 13px; font-weight: 700; color: #eef1f7; }
.smc-box h3 small { margin-left: auto; font-size: 11.5px; font-weight: 400; color: #8a93a6; text-align: right; }
.smc-box h3 span { font-weight: 400; color: #8a93a6; }
.smc-line { display: grid; grid-template-columns: 14px minmax(0, 1fr) auto; gap: 0 7px; padding-left: 4px; }
.smc-line em { font-style: normal; color: #8a93a6; }
.smc-line i { font-style: normal; color: #6d7689; text-align: right; white-space: nowrap; }
.smc-line div { color: #eef1f7; overflow-wrap: anywhere; }
.smc-line div em { margin-left: 5px; }
.smc-line[data-quiet] div { color: #8a93a6; }
.smc-mark { display: inline-block; flex-shrink: 0; width: 11px; height: 11px; border: 1.5px solid #59627a; border-radius: 2px; align-self: center; }
.smc-mark[data-s="PASS"] { background: currentColor; border-color: currentColor; }
.smc-mark[data-s="PART"] { background: linear-gradient(90deg, currentColor 50%, transparent 50%); border-color: currentColor; }
.smc-mark[data-s="UNKNOWN"] { border-style: dotted; border-radius: 50%; }
.smc-up { color: #22c58b !important; } .smc-down { color: #ff5367 !important; }
.smc-title { margin: 14px 0 0; font-size: 14px; font-weight: 700; color: #eef1f7; }
.smc-note { font-size: 11.5px; color: #8a93a6; }
`;
/** What a layer asks for, as in the README. */
export const LAYER_WORDS = Object.freeze({ HTF: 'H4 ও H1 কোন দিকে', STRUCT: 'M15 ও M5-এর কাঠামো', LIQ: 'Liquidity নেওয়া হয়েছে', SHIFT: 'M5 ঘুরেছে, জোরালো চালে', POI: 'বৈধ Zone-এ ফিরেছে', LOC: 'Premium / Discount, OTE', TIME: 'সেশন ও Killzone', M1: 'Zone-এ M1 ঘুরেছে', PROOF: 'বাড়তি প্রমাণ', TARGET: 'লক্ষ্য ও জায়গা' });
const STATE_WORDS = { PASS: 'পূর্ণ', PART: 'আধা', FAIL: 'বাকি', UNKNOWN: 'জানা নেই' }, STAGE_WORDS = { NONE: 'কোনো Setup নেই', WATCH: 'WATCH: Setup শুরু হচ্ছে', ARMED: 'ARMED: Setup তৈরি', NEW: 'নতুন সংকেত', RUNNING: 'সংকেত চলছে', REACHED: 'শেষ সংকেত লক্ষ্যে গেছে', INVALID: 'শেষ সংকেত বাতিল', EXPIRED: 'শেষ সংকেতের সময় শেষ' };

const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
const way = (d) => el('span', d > 0 ? 'smc-up' : d < 0 ? 'smc-down' : '', d > 0 ? '▲' : d < 0 ? '▼' : '–'), tone = (d) => (d > 0 ? 'smc-up' : d < 0 ? 'smc-down' : '');
const price = (p) => p.toLocaleString('en-US', { maximumFractionDigits: 0 });
/** One line: its sign, its name with the reason, and at the right end what it weighs or where it goes. */
function line(d, name, why, end, quiet) { const n = el('div', 'smc-line', way(d), el('div', '', name, el('em', '', why)), el('i', '', end)); if (quiet) n.dataset.quiet = ''; return n; }

/** How a condition stands to the side the answer is for: the words at the end of its line. */
export function standing(x, side) {
  if (x.state === 'MISSING') return 'জানা নেই'; if (x.state === 'NEUTRAL') return `– · ${x.w}`;
  const for_ = x.d === side ? 'পক্ষে' : 'বিপক্ষে'; return x.state === 'SHARED' ? `${for_}, একই ঘটনা · 0` : `${for_} · ${x.u < 1 ? `${x.w}×½` : x.w}`;
}

/** The list's nodes for an answer (smcConfluence.js smcAt) and its features (featuresOf). */
export function smcList(a, features) {
  const on = a.stage === 'NEW' || a.stage === 'RUNNING', side = a.side, sum = a.conditions.length, sign = el('b', tone(on ? side : 0), `${on ? (side > 0 ? '▲ ' : '▼ ') : ''}SMC ${a.signal}`);
  const top = el('div', 'smc-top', sign, el('span', '', `${a.passed}/${a.layers.length} স্তর`), el('span', '', `${a.matched}/${a.total} শর্ত`), el('span', 'smc-up', a.bull === null ? '▲ --' : `▲ ${a.bull}%`), el('span', 'smc-down', a.bear === null ? '▼ --' : `▼ ${a.bear}%`));
  const now = el('div', 'smc-now', el('div', '', `${STAGE_WORDS[a.stage]}${a.model ? ` · ${a.model}` : ''}${a.full ? ' · সব স্তর পূর্ণ' : ''}${a.end ? ` · ${a.end}` : ''}${a.waits ? ` · ${a.waits}` : ''}${a.veto ? ` · বাধা: ${a.veto}` : ''}`));
  if (on) now.append(el('div', '', `দাম ${price(a.price)} · বাতিল ✕ ${price(a.invalid)} · প্রথম লক্ষ্য ${Number.isFinite(a.t1) ? price(a.t1) : '–'} · লক্ষ্য ◎ ${price(a.target)}`));
  if (a.poi) now.append(el('div', '', 'Zone ', way(a.poi.side), ` ${a.poi.tf} ${a.poi.kind} · ${a.poi.state} · ${price(a.poi.lo)}–${price(a.poi.hi)}${a.poi.tags?.length ? ` · ${a.poi.tags.join(', ')}` : ''}`));
  now.append(el('div', '', ...['M1', 'M5', 'M15', 'H1', 'H4'].flatMap((tf) => [`${tf} `, way(a.tf[tf]), '  '])), el('div', 'smc-note', `% মানে SMC-র শর্ত কতটা মিলেছে, জেতার সম্ভাবনা নয়। ▲ ${a.bullish} · ▼ ${a.bearish} · নিরপেক্ষ ${a.neutral}${sum > a.total ? ` · জানা নেই ${sum - a.total}` : ''}।${on ? ' স্তরগুলো সংকেতের মুহূর্তের, শর্তগুলো শেষ Close-এর।' : ''}`));
  const layers = el('div', 'smc-cols', ...a.layers.map((l) => {
    const mark = el('span', `smc-mark ${tone(side)}`); mark.dataset.s = l.state;
    return el('div', 'smc-box', el('h3', '', mark, `${l.id} ${l.name}`, el('span', '', LAYER_WORDS[l.name] ?? ''), el('small', '', `${STATE_WORDS[l.state]}: ${l.why}`)), ...a.conditions.filter((x) => x.layer === l.name).map((x) => line(x.state === 'NEUTRAL' || x.state === 'MISSING' ? 0 : x.d, `${x.id}. ${x.name}`, x.why || 'এখন নেই', standing(x, side), x.state === 'NEUTRAL' || x.state === 'MISSING')));
  }));
  const groups = [...new Set((features ?? []).map((f) => f.group))], all = el('div', 'smc-cols', ...groups.map((g) => el('div', '', el('h3', 'smc-title', g), ...features.filter((f) => f.group === g).map((f) => line(f.d, f.name, f.why, f.into.length ? `→ ${f.into.join(', ')}` : 'শুধু দেখানো', f.state !== 'SAYS')))));
  return [top, now, layers, el('h2', 'smc-title', 'SMC-র প্রতিটি ফিচার এখন'), el('div', 'smc-note', '→ ফিচারটি কোন কোন শর্তে যায়। AGO: কত ক্যান্ডেল আগে।'), all];
}

export class SmcCard {
  /** board: the dashboard's chart (src/ui/chartBoard.js: its section `el` and its touch layer `touch`); answer(), features(): the feed's (src/data/smcFeed.js explain, features). */
  constructor(board, { answer = () => null, features = () => null } = {}) {
    Object.assign(this, { board, answer, features, shown: null, open: false, area: null });
    if (!board?.el) return;
    document.head.append(el('style', '', CSS));
    this.strip = el('button', 'smc-hit'); this.strip.type = 'button'; this.strip.title = 'SMC'; this.strip.setAttribute('aria-label', 'SMC Confluence: every layer, condition and feature'); this.strip.setAttribute('aria-expanded', 'false');
    this.gap = el('div', 'smc-hit'); this.gap.setAttribute('aria-hidden', 'true');
    this.panel = el('section', 'smc-card'); this.panel.hidden = true; this.panel.setAttribute('role', 'dialog'); this.panel.setAttribute('aria-label', 'SMC Confluence'); this.panel.tabIndex = -1;
    for (const n of [this.strip, this.gap]) { n.hidden = true; n.addEventListener('click', () => this.toggle(true)); }
    this.panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });
    board.el.append(this.strip, this.gap, this.panel);
    // the plate stands on the candles, whose layer takes the touches there: a tap (short and still) on it opens the list too, a drag moves the chart as ever
    let from = null; board.touch.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    board.touch.addEventListener('click', (e) => { if (from && this.#onPlate(e) && Math.hypot(e.clientX - from.x, e.clientY - from.y) <= 10 && performance.now() - from.t <= 400) this.toggle(true); });
  }

  /** The chart has been drawn: L (pipDraw's layout), view (its view: the candles' box), k: CSS px per picture px, signal: what the picture has of this engine (null: nothing). */
  place(L, view, k, signal) {
    if (!this.strip) return;
    const line = L.line * k, x0 = view.x0 * k, bottom = view.y1 * k, has = Boolean(signal); this.strip.hidden = this.gap.hidden = !has;
    if (has) { // (the strip and the gap are small for a finger: their touch reaches down over the row under them, which has none of its own)
      const put = (n, x, y, w, h) => Object.assign(n.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }), low = 0.2 * line + 16; put(this.strip, 0, bottom - Math.max(44, 1.1 * line), x0, Math.max(44, 1.1 * line) + low); put(this.gap, x0, bottom, L.chart.x * k + L.chart.w * k - x0, low);
    }
    this.area = has ? { x: x0, y: bottom, w: signal.stage === 'NEW' ? 5.4 * line : 20, h: signal.stage === 'NEW' ? 0.6 * line : 30 } : null;
    if (this.open && signal !== this.shown) this.#fill(signal);
  }

  /** Whether a touch on the candles' layer is at the lower left corner, where the plate stands. */
  #onPlate(e) { const A = this.area, r = this.board.el.getBoundingClientRect(); return A && e.clientX - r.left <= A.x + A.w && r.top + A.y - e.clientY <= A.h; }

  toggle(open = !this.open) {
    if (!this.panel || open === this.open) return;
    this.open = open; this.panel.hidden = !open; this.strip.setAttribute('aria-expanded', String(open));
    if (open) { this.#fill(this.board.model?.smcSignal ?? null); this.panel.scrollTop = 0; this.panel.focus({ preventScroll: true }); } else { this.shown = null; this.panel.replaceChildren(); this.strip.focus({ preventScroll: true }); }
  }

  #fill(signal) {
    this.shown = signal; const at = this.panel.scrollTop, a = signal ? this.answer() : null, close = el('button', '', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.addEventListener('click', () => this.toggle(false));
    const nodes = a ? smcList(a, this.features()) : [el('div', 'smc-top', el('b', '', 'SMC')), el('div', 'smc-now', 'এখন জানা নেই: ডেটা LIVE নয়, বা কোনো টাইমফ্রেমের ক্যান্ডেল আসেনি।')];
    nodes[0].append(close); this.panel.replaceChildren(...nodes); this.panel.scrollTop = at;
  }
}
