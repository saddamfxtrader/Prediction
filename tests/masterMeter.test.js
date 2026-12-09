import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * A tiny fake DOM, just enough for MasterMeter to build and paint in Node.
 * It checks that drawing never throws and never prints undefined / NaN / Infinity;
 * the look itself still needs a real browser.
 */
class Node {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.dataset = {}; this.attrs = {};
    this.className = ''; this.textContent = ''; this.title = ''; this.hidden = false; this.href = '';
    this.found = {};
    const props = {};
    this.style = {
      setProperty: (k, v) => { props[k] = v; }, getPropertyValue: (k) => props[k] ?? '', props,
    };
  }
  set innerHTML(v) { this.html = v; }
  append(...kids) { for (const k of kids) this.children.push(k); }
  replaceChildren(...kids) { this.children = kids; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  /** Elements that came from innerHTML: one stable fake node per selector. */
  querySelector(sel) { return (this.found[sel] ??= new Node(sel)); }
  /** Every node below this one (inclusive). */
  all() { return [this, ...Object.values(this.found).flatMap((n) => n.all()), ...this.children.flatMap((c) => (c instanceof Node ? c.all() : []))]; }
}
globalThis.document = { createElement: (tag) => new Node(tag) };

const { MasterMeter, agreeText, velocityText } = await import('../src/ui/masterMeter.js');
const { masterBias } = await import('../src/engine/masterBias.js');
const { CandleSession } = await import('../src/session/candleSession.js');
const { CONFIG } = await import('../src/config.js');

const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const run = (prices, bv) => {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  prices.forEach((c, i) => {
    s.addBar({ t: i * 1000, o, h: Math.max(o, c) + 2, l: Math.min(o, c) - 2, c, v: 0.1, bv, n: 2 });
    o = c;
  });
  return s.snapshot();
};
const wave = Array.from({ length: 900 }, (_, i) => 100_000 + Math.round(30 * Math.sin(i / 20)) + i);
const BAD = /undefined|NaN|Infinity|null/;
const texts = (root) => root.all().flatMap((n) => [n.textContent, n.title, ...Object.values(n.dataset), ...Object.values(n.style.props)]).map(String);

test('meter builds and paints N/A, then real values, without bad text', () => {
  const full = new Node('section');
  const meter = new MasterMeter(full);
  for (const t of texts(full)) assert.doesNotMatch(t, BAD, t);
  const agreeLine = full.all().find((n) => n.className === 'mm-agree');
  // before the meter is ready the agreement line says why
  assert.equal(agreeLine.children[0].textContent, 'Waiting for enough data.');
  assert.equal(agreeLine.children[1].textContent, '');

  const snap = run(wave, 0.06);
  snap.probability = { ok: true, bull: 0.58, bear: 0.27, neutral: 0.15, n: 300, margin: 0.05 };
  meter.render(snap);
  for (const t of texts(full)) assert.doesNotMatch(t, BAD, t);
  const all = full.all();
  assert.ok(all.some((n) => n.className === 'mm-bias' && n.textContent === 'BULLISH'));
  assert.match(agreeLine.children[0].textContent, /^\d+\/\d+ · \d+% agree$/);
  // ten section squares, in dashboard order, each a link to its section
  const dots = all.filter((n) => n.className === 'mm-dot');
  assert.equal(dots.length, 10);
  assert.ok(dots.filter((n) => n.dataset.tone === 'bull').length >= 6);
  const order = Object.keys(CONFIG.meter.weights); // dashboard order
  assert.match(dots[order.indexOf('vwap')].title, new RegExp(`^VWAP & Value Area \\(weight ${CONFIG.meter.weights.vwap}%\\)`));
  assert.equal(dots[order.indexOf('liquidity')].dataset.tone, 'na'); // no live book in this replay
  assert.ok(dots.every((n) => n.tagName === 'a' && n.href.startsWith('#sec-')));
  // the needle angle follows the score
  const g = all.find((n) => n.className === 'mm-gauge');
  const angle = parseFloat(g.querySelector('.mm-needle').style.props['--angle']);
  assert.ok(Math.abs(angle - (snap.consensus.net / 100) * 90) < 0.06);
  assert.equal(meter.side, 'Bullish'); // remembered for the hysteresis
  // the small triangle follows the pointer: the fast sections alone
  const p = meter.model.pointer;
  assert.ok(p && p.net === meter.model.fast.net, 'the triangle is the fast sections');
  assert.ok(Math.abs(parseFloat(g.querySelector('.mm-ghost').style.props['--angle']) - (p.net / 100) * 90) < 0.06);
  assert.equal(g.dataset.pointer, { Bullish: 'bull', Bearish: 'bear', Balanced: 'warn' }[p.side]);
  assert.match(g.getAttribute('aria-label'), /, triangle [+-]?\d+ \(fast sections\)/);
});

test('caution: a short word after the agreement, no separate line under the meter', () => {
  const full = new Node('section');
  const meter = new MasterMeter(full);
  // no caution paragraph between the gauge and the Sections list any more
  assert.ok(!full.children.some((n) => /note/.test(n.className)));
  assert.deepEqual(full.children.map((n) => n.className), ['mm-title', 'mm-main', 'mm-build', 'mm-groups']);
  const agreeLine = full.all().find((n) => n.className === 'mm-agree');
  const flag = agreeLine.children[1];
  assert.equal(flag.className, 'mm-flag');

  // early in the candle: EARLY, with the full sentence as the tooltip and in the gauge's label
  meter.render(run(wave.slice(0, 200), 0.06));
  assert.equal(meter.model.ready, true);
  assert.equal(flag.textContent, 'EARLY');
  assert.match(agreeLine.children[0].textContent, /agree$|^Bull/);
  assert.equal(agreeLine.title, 'Early in the candle: low reliability.');
  assert.match(full.all().find((n) => n.className === 'mm-gauge').getAttribute('aria-label'), /\. Early in the candle: low reliability\.$/);
  // later and calm: no caution word, no tooltip
  meter.render(run(wave, 0.06));
  assert.equal(meter.model.caution, '');
  assert.equal(flag.textContent, '');
  assert.equal(agreeLine.title, '');
});

test('no side cards and no numbers around the gauge: they move the small triangle instead', () => {
  const full = new Node('section');
  new MasterMeter(full);
  const all = full.all();
  // the Sections and Close Estimate cards are gone; "7/10 · 80% agree" stays
  assert.ok(!all.some((n) => /mm-card|mm-side|mm-label/.test(n.className)));
  assert.ok(all.some((n) => n.className === 'mm-agree'));
  const html = all.find((n) => n.className === 'mm-gauge').html;
  // no % on the yellow zone, no Bear/Bull % or W under the arc ends; the score stays in the hub
  assert.doesNotMatch(html, /mm-neutral|mm-pct|mm-w /);
  assert.match(html, /class="mm-score"/);
  // the same small triangle as before, on the rim
  assert.match(html, /<path class="mm-ghost" d="M100 31L94 13h12z"\/>/);
  // hidden until the meter has a reading
  assert.equal(all.find((n) => n.className === 'mm-gauge').dataset.pointer, 'na');
});

test('agreement text: side leads, or the weight split when Balanced', () => {
  assert.equal(agreeText(masterBias(null)), '');
  assert.equal(agreeText({ ready: true, lean: { bull: 40, even: 25, bear: 35 }, agree: null }), 'Bull 40% · Bear 35%');
  assert.equal(agreeText({ ready: true, lean: { bull: 72, even: 10, bear: 18 }, agree: { n: 7, total: 9, weight: 72 } }), '7/9 · 72% agree');
});

test('each timeframe meter shows its own weights, links and verdict', async () => {
  const { TIMEFRAMES, TIMEFRAME_ORDER } = await import('../src/config.js');
  for (const id of TIMEFRAME_ORDER) {
    const full = new Node('section');
    new MasterMeter(full, { tf: id, idPrefix: `${id.toLowerCase()}-` });
    const all = full.all();
    // the first row is the first section in dashboard order, with this timeframe's weight
    const firstRow = all.find((n) => n.className === 'mm-row-w');
    const first = Object.keys(TIMEFRAMES.H1.meter.weights)[0];
    assert.equal(firstRow.textContent, `${TIMEFRAMES[id].meter.weights[first]}%`, id);
    assert.ok(all.filter((n) => n.className === 'mm-dot').every((n) => n.href.startsWith(`#${id.toLowerCase()}-sec-`)), id);
    for (const t of texts(full)) assert.doesNotMatch(t, BAD, t);
    assert.equal(masterBias(null, null, id).verdict.lead, `${TIMEFRAMES[id].label} `);
  }
});

test('speed arrow text: up, down, flat, none', () => {
  assert.equal(velocityText(null), '');
  assert.equal(velocityText({ delta: null, windowSec: 30 }), '');
  assert.equal(velocityText({ delta: 8.4, windowSec: 30 }), '▲+8');
  assert.equal(velocityText({ delta: -6.2, windowSec: 30 }), '▼-6');
  assert.equal(velocityText({ delta: 0.6, windowSec: 30 }), '►0');
  assert.equal(velocityText({ delta: -0.4, windowSec: 30 }), '►0');
});

test('nearest support under the red end, nearest resistance under the green end: score, colour key, tooltip', async () => {
  const { nearestLevels } = await import('../src/ui/levelView.js');
  const { strengthOf } = await import('../src/session/levelStrength.js');
  const full = new Node('section');
  const meter = new MasterMeter(full);
  const g = full.all().find((n) => n.className === 'mm-gauge');
  const side = (s) => {
    const node = g.querySelector(`.mm-sr[data-side="${s}"]`);
    return { node, value: node.querySelector('.mm-sr-v'), tip: node.querySelector('title') };
  };
  // the static parts: S on the left, R on the right, both "—" before any level is known
  assert.match(g.html, /<g class="mm-sr" data-side="support" data-key="none">.*>S<\/text>.*>—<\/text><\/g>/);
  assert.match(g.html, /<g class="mm-sr" data-side="resistance" data-key="none">.*>R<\/text>.*>—<\/text><\/g>/);
  assert.equal(side('support').value.textContent, '—');
  assert.match(side('support').tip.textContent, /^Nearest support: none of 30\+/);

  const snap = run(wave, 0.06);
  const zone = (price, score, label) => ({ price, score, label, strength: strengthOf(score) });
  const zones = [zone(100_900, 91, 'Prev H4 High'), zone(100_700, 12, 'Round number'), zone(99_000, 57, 'H1 VWAP')];
  const near = nearestLevels(zones, 100_500);
  meter.render(snap, near);
  assert.equal(side('resistance').value.textContent, '91');
  assert.equal(side('resistance').node.dataset.key, 'vstrong');
  assert.equal(side('support').value.textContent, '57');
  assert.equal(side('support').node.dataset.key, 'medium');
  assert.equal(side('resistance').tip.textContent, 'Nearest resistance: $100,900 · Prev H4 High · strength 91/100');
  assert.match(g.getAttribute('aria-label'), /nearest support strength 57, nearest resistance strength 91/);
  for (const t of texts(full)) assert.doesNotMatch(t, BAD, t);

  // price crosses the resistance: it becomes the support, nothing left above
  meter.render(snap, nearestLevels(zones, 101_000));
  assert.equal(side('support').value.textContent, '91');
  assert.equal(side('resistance').value.textContent, '—');
  assert.equal(side('resistance').node.dataset.key, 'none');
  assert.match(g.getAttribute('aria-label'), /nearest resistance strength none/);
  for (const t of texts(full)) assert.doesNotMatch(t, BAD, t);
});

test('the level badges sit below the arc, the ticks and the small triangle, inside the gauge', () => {
  const full = new Node('section');
  new MasterMeter(full);
  const html = full.all().find((n) => n.className === 'mm-gauge').html;
  const [, , vw, vh] = html.match(/viewBox="([\d. ]+)"/)[1].split(' ').map(Number);
  const top = 16, bottom = top + vh;
  const rects = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
  assert.equal(rects.length, 2);
  // the small triangle at either end of the arc: its lowest point, turned ±90° about the hub
  const tri = [[100, 31], [94, 13], [106, 13]];
  const lowest = Math.max(...[90, -90].flatMap((deg) => tri.map(([x, y]) => {
    const a = (deg * Math.PI) / 180;
    return 100 + (x - 100) * Math.sin(a) + (y - 100) * Math.cos(a);
  })));
  for (const [x, y, w, h] of rects) {
    assert.ok(x >= 0 && x + w <= vw && y >= top && y + h <= bottom, 'inside the viewBox');
    assert.ok(y > 100, 'below the arc ends (y 100) and the ticks');
    assert.ok(y > lowest, `below the small triangle (${lowest.toFixed(1)})`);
  }
  // one badge per side, clear of the hub score in the middle
  assert.ok(rects[0][0] + rects[0][2] < 100 - 13 && rects[1][0] > 100 + 13);
});
