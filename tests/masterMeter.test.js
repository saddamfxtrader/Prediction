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
const { TIMEFRAMES } = await import('../src/config.js');
const { SECTION_ORDER } = await import('../src/engine/sectionBias.js');
const M = TIMEFRAMES.M15.meter; // the default meter

const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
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
  const order = SECTION_ORDER; // dashboard order
  assert.match(dots[order.indexOf('vwap')].title, new RegExp(`^VWAP & Value Area \\(weight ${M.weights.vwap}%\\)`));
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
  meter.render(run(wave.slice(0, 100), 0.06)); // 100 s: past minElapsed (30 s), before earlySec (150 s)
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
    const first = SECTION_ORDER[0];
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

test('nearest resistance under the red end, nearest support under the green end: score, colour key, tooltip', async () => {
  const { nearestLevels } = await import('../src/ui/levelView.js');
  const { strengthOf } = await import('../src/session/levelStrength.js');
  const full = new Node('section');
  const meter = new MasterMeter(full);
  const g = full.all().find((n) => n.className === 'mm-gauge');
  const side = (s) => {
    const node = g.querySelector(`.mm-sr[data-side="${s}"]`);
    return { node, value: node.querySelector('.mm-sr-v'), tip: node.querySelector('title') };
  };
  // the static parts: R on the left (the red end), S on the right (the green end), label and badge
  // together; both "—" before any level is known
  const groups = [...g.html.matchAll(/<g class="mm-sr" data-side="(\w+)" data-key="none"><title><\/title><text class="mm-sr-k" x="([\d.]+)"[^>]*>(\w)<\/text><rect x="([\d.]+)"[^>]*\/><text class="mm-sr-v" x="([\d.]+)"[^>]*>—<\/text><\/g>/g)]
    .map(([, s, kx, k, rx, vx]) => ({ side: s, label: k, labelX: +kx, badgeX: +rx, valueX: +vx }));
  assert.deepEqual(groups.map((x) => [x.side, x.label]), [['resistance', 'R'], ['support', 'S']]);
  const [R, S] = groups;
  assert.ok(R.labelX < R.badgeX && R.valueX < 100, 'R and its badge on the left, the label outside');
  assert.ok(S.badgeX > 100 && S.labelX > S.valueX, 'S and its badge on the right, the label outside');
  assert.equal(R.badgeX + S.badgeX + 20, 200, 'mirror images');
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

test('level triangle: the middle when halfway, toward S (right) nearer the support, toward R (left) nearer the resistance', async () => {
  const { srPosition } = await import('../src/ui/pipModel.js');
  const full = new Node('section');
  const meter = new MasterMeter(full);
  const g = full.all().find((n) => n.className === 'mm-gauge');
  const tri = g.querySelector('.mm-lv').querySelector('.mm-lv-tri');
  const tip = g.querySelector('.mm-lv').querySelector('title');
  const angle = () => parseFloat(tri.style.props['--angle']);
  // in the static markup: on the arc from inside (the white one mirrored), drawn before the white
  // triangle and the needle (under them where they meet)
  assert.match(g.html, /<g class="mm-lv"><title><\/title><path class="mm-lv-tri" d="M100 13L94 31h12z"\/><\/g><path class="mm-ghost"/);
  assert.equal(g.dataset.level, 'na'); // hidden before there is a price and two levels
  const snap = run(wave, 0.06);
  const p = snap.current;
  const lv = (below, above) => ({
    support: below == null ? null : { score: 60, key: 'strong', price: p - below, label: 'S' },
    resistance: above == null ? null : { score: 40, key: 'weak', price: p + above, label: 'R' },
  });
  meter.render(snap, lv(100, 300)); // nearer the support: three quarters of the way to S
  assert.equal(g.dataset.level, 'on');
  assert.ok(Math.abs(angle() - 45) < 0.06, `${angle()}`);
  assert.equal(tip.textContent, 'price $100 above the support, $300 below the resistance: nearer the support');
  assert.match(g.getAttribute('aria-label'), /, price \$100 above the support, \$300 below the resistance: nearer the support/);
  meter.render(snap, lv(300, 100)); // nearer the resistance: toward R
  assert.ok(Math.abs(angle() + 45) < 0.06);
  assert.match(tip.textContent, /nearer the resistance$/);
  meter.render(snap, lv(200, 200)); // halfway: the middle of the arc
  assert.equal(angle(), 0);
  assert.match(tip.textContent, /halfway$/);
  meter.render(snap, lv(0, 250)); // at the support: the S end
  assert.equal(angle(), 90);
  meter.render(snap, lv(250, 0.01)); // at the resistance: the R end
  assert.ok(angle() < -89.9);
  // the nearer, the further toward that end: the angle follows (dR − dS) / (dR + dS)
  for (const [below, above] of [[10, 990], [50, 150], [123, 456], [800, 200]]) {
    meter.render(snap, lv(below, above));
    assert.ok(Math.abs(angle() - ((above - below) / (above + below)) * 90) < 0.06, `${below}/${above}`);
    assert.ok(Math.abs(srPosition(lv(below, above), p).net - ((above - below) / (above + below)) * 100) < 1e-9);
  }
  // no level on one side: no triangle
  for (const one of [lv(100, null), lv(null, 100), null]) {
    meter.render(snap, one);
    assert.equal(g.dataset.level, 'na');
    assert.doesNotMatch(g.getAttribute('aria-label'), /above the support/);
  }
  // the dashboard hands in the place it tracks (held and smoothed: LevelTracker): drawn as given
  meter.render(snap, lv(100, 300), { net: 20, toSupport: 100, toResistance: 300 });
  assert.equal(g.dataset.level, 'on');
  assert.ok(Math.abs(angle() - 18) < 0.06, `${angle()}`);
  assert.match(tip.textContent, /nearer the support$/);
  meter.render(snap, lv(100, 300), null);
  assert.equal(g.dataset.level, 'na');
  for (const t of texts(full)) assert.doesNotMatch(t, BAD, t);
});

test('the level triangle and the R / S badges are shown only: needle, score and model are the same', () => {
  const snap = run(wave, 0.06);
  const plain = new MasterMeter(new Node('section'));
  const levels = new MasterMeter(new Node('section'));
  plain.render(snap);
  const p = snap.current;
  levels.render(snap, { support: { score: 90, key: 'vstrong', price: p - 5, label: 'a' }, resistance: { score: 35, key: 'weak', price: p + 900, label: 'b' } });
  assert.deepEqual(levels.model, plain.model);
  const needle = (m) => m.full.needle.style.props['--angle'];
  assert.equal(needle(levels), needle(plain));
  assert.equal(levels.full.score.textContent, plain.full.score.textContent);
  assert.equal(levels.full.ghost.style.props['--angle'], plain.full.ghost.style.props['--angle']);
});

/** Corners of a path "Mx yLx yhdxz" (the triangles' markup). */
const triangleOf = (d) => {
  const [, x1, y1, x2, y2, dx] = d.match(/^M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)h([\d.]+)z$/).map(Number);
  return [[x1, y1], [x2, y2], [x2 + dx, y2]];
};
/** The outline of a stroked convex polygon: each corner moved out along its bisector by the (mitre) join. */
const outline = (pts, half) => pts.map((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const u = (q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
  const [ux, uy] = u(a), [vx, vy] = u(b);
  const theta = Math.acos(ux * vx + uy * vy); // interior angle
  const bx = -(ux + vx), by = -(uy + vy), bl = Math.hypot(bx, by);
  const m = half / Math.sin(theta / 2);
  return [p[0] + (bx / bl) * m, p[1] + (by / bl) * m];
});
const turn = (pts, deg) => pts.map(([x, y]) => {
  const a = (deg * Math.PI) / 180, dx = x - 100, dy = y - 100;
  return [100 + dx * Math.cos(a) - dy * Math.sin(a), 100 + dx * Math.sin(a) + dy * Math.cos(a)];
});
/** Do two convex polygons overlap (separating axis test)? */
const overlaps = (A, B) => {
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length];
      const nx = y2 - y1, ny = x1 - x2;
      const span = (Q) => Q.map(([x, y]) => x * nx + y * ny);
      const a = span(A), b = span(B);
      if (Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a)) return false;
    }
  }
  return true;
};
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** The gauge's static markup (badges, labels, ticks) and the viewBox. */
async function gaugeParts() {
  const full = new Node('section');
  new MasterMeter(full);
  const html = full.all().find((n) => n.className === 'mm-gauge').html;
  const [, , vw, vh] = html.match(/viewBox="([\d. ]+)"/)[1].split(' ').map(Number);
  const rects = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
  // the S / R letters: a box of about 5 × 5 around their centre (7 px bold capitals)
  const labels = [...html.matchAll(/<text class="mm-sr-k" x="([\d.]+)" y="([\d.]+)">/g)].map(([, x, y]) => box(+x - 2.5, +y - 2.5, 5, 5));
  const ticks = [...html.matchAll(/<line class="mm-tick( major)?" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)].map(([, major, ...p]) => {
    const [x1, y1, x2, y2] = p.map(Number), w = (major ? 2 : 1.2) / 2;
    const l = Math.hypot(x2 - x1, y2 - y1), nx = (-(y2 - y1) / l) * w, ny = ((x2 - x1) / l) * w;
    return [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]];
  });
  return { html, vw, top: 16, bottom: 16 + vh, rects, labels, ticks };
}
const shifted = (pts, dy) => pts.map(([x, y]) => [x, y + dy]);

test('cyan level triangle on the arc from inside at every angle: the white one mirrored across the band, the same size and outline', async () => {
  const fs = await import('node:fs');
  const { GHOST, LEVEL_TRI, TRI_HALF_STROKE } = await import('../src/ui/masterMeter.js');
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  // the same outline on both: a dark 1.2 stroke over the fill (no paint-order, so the stroke is on top), mitred
  const rule = (sel) => css.match(new RegExp(`\\.${sel} \\{([^}]*)\\}`))[1];
  for (const sel of ['mm-ghost', 'mm-lv-tri']) {
    assert.match(rule(sel), /stroke: #0e121a;/, sel);
    assert.match(rule(sel), /stroke-width: 1\.2;/, sel);
    assert.doesNotMatch(rule(sel), /paint-order|stroke-linejoin/, `${sel}: outline drawn over the fill, mitred`);
  }
  assert.equal(TRI_HALF_STROKE, 0.6);
  // the same shape and size: 18 long, 12 wide
  const w = triangleOf(GHOST), c = triangleOf(LEVEL_TRI);
  const sides = (t) => t.map((p, i) => Math.hypot(t[(i + 1) % 3][0] - p[0], t[(i + 1) % 3][1] - p[1])).sort((a, b) => a - b);
  assert.deepEqual(sides(c), sides(w));
  // mirrored across the band's middle line (y 22, radius 78): every corner of one has its mirror in the other
  for (const [x, y] of w) assert.ok(c.some(([X, Y]) => Math.abs(X - x) < 1e-9 && Math.abs(Y - (44 - y)) < 1e-9));
  // the band runs from radius 72 to 84 (stroke 12 at 78): at every angle the cyan base sits 3 inside it,
  // its head reaches across it to 3 outside; the white one the other way round
  const css12 = /\.mm-zone \{[^}]*stroke-width: 12;/;
  assert.match(css, css12);
  for (let s = -100; s <= 100; s += 1) {
    const r = (pts) => turn(pts, s * 0.9).map(([x, y]) => Math.hypot(x - 100, y - 100));
    const [tip, b1, b2] = r(c);
    assert.ok(Math.abs(tip - 87) < 1e-9 && Math.min(b1, b2) > 69 - 1e-9 && Math.max(b1, b2) < 72, `${s}: on the arc from inside`);
    const [wtip, w1, w2] = r(w);
    assert.ok(Math.abs(wtip - 69) < 1e-9 && Math.min(w1, w2) > 84, `${s}: the white one from outside`);
  }
  // the cyan triangle lies outside the ticks (radius 67 and in): no tick is under it at any angle
  const { ticks } = await gaugeParts();
  for (let s = -100; s <= 100; s += 1) for (const tick of ticks) assert.ok(!overlaps(outline(turn(c, s * 0.9), 0.6), tick), `${s}`);
});

test('the R / S badges: just under the arc ends, clear of the ticks and texts; a triangle in their corner moves them down exactly that far', async () => {
  const { SR_BADGE, SR_CLEAR, SR_PARTS, badgeShifts, triangleAt } = await import('../src/ui/masterMeter.js');
  const { lowestIn } = await import('../src/ui/triangles.js');
  const { vw, top, bottom, rects, labels, ticks } = await gaugeParts();
  assert.equal(rects.length, 2);
  assert.ok(SR_BADGE.y < 107 && rects.every(([, y]) => y === SR_BADGE.y));
  const things = [...rects.map(([x, y, w, h]) => box(x, y, w, h)), ...labels];
  for (const [x, y, w, h] of rects) {
    assert.ok(x >= 0 && x + w <= vw && y >= top && y + h <= bottom, 'inside the viewBox');
    assert.ok(y > 100, 'below the arc ends (y 100): the zones are all above it');
  }
  for (const t of things) for (const tick of ticks) assert.ok(!overlaps(t, tick), 'clear of every tick');
  // SR_PARTS describes exactly the label and box of each group
  const [rRect, sRect] = rects;
  assert.deepEqual([SR_PARTS.resistance[1].x0, SR_PARTS.resistance[1].x1], [rRect[0], rRect[0] + rRect[2]]);
  assert.deepEqual([SR_PARTS.support[0].x0, SR_PARTS.support[0].x1], [sRect[0], sRect[0] + sRect[2]]);
  // at every pair of angles: never on a triangle, and moved exactly as far as the lowest triangle in the corner reaches
  let moved = 0;
  for (let ws = -100; ws <= 100; ws += 2.5) {
    for (let ls = -100; ls <= 100; ls += 2.5) {
      const shapes = [triangleAt('white', ws * 0.9), triangleAt('level', ls * 0.9)];
      const shift = badgeShifts(shapes);
      for (const [side, parts] of Object.entries(SR_PARTS)) {
        const need = Math.max(0, ...parts.map(({ x0, x1, top: t }) => lowestIn(shapes.map((pts) => ({ pts })), x0, x1) + SR_CLEAR - t));
        assert.ok(Math.abs(shift[side] - need) < 1e-9, `${side} ${ws}/${ls}`);
        if (shift[side] > 0) moved++;
        const group = side === 'resistance' ? [things[0], labels[0]] : [things[1], labels[1]];
        for (const t of group) {
          const at = shifted(t, shift[side]);
          for (const tri of shapes) assert.ok(!overlaps(at, tri), `${side} badge on a triangle at ${ws}/${ls}`);
          assert.ok(Math.max(...at.map(([, y]) => y)) <= bottom, 'still inside the viewBox');
        }
      }
    }
  }
  assert.ok(moved > 0, 'the cyan triangle at an end reaches into a badge corner');
  // nowhere near the ends: no move at all
  assert.deepEqual(badgeShifts([triangleAt('white', 0), triangleAt('level', 60)]), { resistance: 0, support: 0 });
  // one badge per side, clear of the hub, its score and the speed arrow right of it (x 116…136, y 100…108)
  assert.ok(rects[0][0] + rects[0][2] < 100 - 14 && rects[1][0] > 136);
});

test('the meter moves a badge down while a triangle reaches into its corner, over the whole glide, then exactly as far as needed', async () => {
  const { badgeShifts, triangleAt } = await import('../src/ui/masterMeter.js');
  const full = new Node('section');
  const meter = new MasterMeter(full);
  const dy = (side) => {
    const m = /^translate\(0 ([\d.-]+)\)$/.exec(meter.full.sr[side].g.getAttribute('transform'));
    return m ? Number(m[1]) : null;
  };
  const snap = run(wave, 0.06);
  const p = snap.current;
  const lv = { support: { score: 60, key: 'strong', price: p - 100, label: 'S' }, resistance: { score: 40, key: 'weak', price: p + 300, label: 'R' } };
  meter.render(snap, lv, { net: 0, toSupport: 1, toResistance: 1 });
  meter.render(snap, lv, { net: 0, toSupport: 1, toResistance: 1 });
  assert.equal(dy('resistance'), 0);
  // the cyan triangle goes to the R end: while it glides there the R badge is already clear of every place on the way
  meter.render(snap, lv, { net: -100, toSupport: 1, toResistance: 0 });
  const wDeg = meter.model.pointer ? (Math.max(-100, Math.min(100, meter.model.pointer.net)) / 100) * 90 : null;
  const sweep = [];
  for (let d = -90; d <= 0; d += 1) sweep.push(triangleAt('level', d));
  if (wDeg != null) sweep.push(triangleAt('white', Number(wDeg.toFixed(1))));
  assert.ok(dy('resistance') >= badgeShifts(sweep).resistance - 1e-2, 'clear over the glide');
  // at rest there: exactly as far as needed
  meter.render(snap, lv, { net: -100, toSupport: 1, toResistance: 0 });
  meter.render(snap, lv, { net: -100, toSupport: 1, toResistance: 0 });
  const rest = [triangleAt('level', -90)];
  if (wDeg != null) rest.push(triangleAt('white', Number(wDeg.toFixed(1))));
  assert.ok(Math.abs(dy('resistance') - badgeShifts(rest).resistance) < 0.006, `${dy('resistance')}`);
  assert.ok(dy('resistance') > 2, 'moved down');
  assert.equal(dy('support'), badgeShifts(rest).support);
});
