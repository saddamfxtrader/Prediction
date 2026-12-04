import { icon } from './icons.js';
import { masterBias } from '../engine/masterBias.js';
import { SIDE_THRESHOLD } from '../engine/strength.js';
import { num, pct, btc, signed, NA } from './format.js';

/*
 * Market Master Meter: full panel at the top, plus a compact line under the live
 * price that is only visible when the window is minimised (CSS decides).
 * All data comes from masterBias(); this file only draws it.
 */
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const data = (node, key, value) => { if (node.dataset[key] !== value) node.dataset[key] = value; };
const finite = (x) => x != null && Number.isFinite(x);

/** Signed number that never prints "-0.0": rounds first, then checks the sign. */
const sgn = (x, d = 0, suffix = '') => {
  if (!finite(x)) return NA;
  const r = Number(x.toFixed(d));
  return signed(r === 0 ? 0 : r, d, suffix);
};
const toneOf = (x, d = 0) => {
  if (!finite(x)) return 'na';
  const r = Number(x.toFixed(d));
  return r > 0 ? 'bull' : r < 0 ? 'bear' : 'flat';
};
const SIDE_TONE = { Bullish: 'bull', Bearish: 'bear', Balanced: 'warn' };

// ---------- gauge geometry: score -100 (left) … 0 (top) … +100 (right) ----------
const CX = 100, CY = 100, R = 78;
const at = (score, r = R) => {
  const a = ((180 - ((score + 100) / 200) * 180) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};
const arc = (from, to) => {
  const [x1, y1] = at(from), [x2, y2] = at(to);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/**
 * Static inline SVG (no user data inside). The needle is rotated with the --angle CSS variable.
 * full: ticks, the neutral % on the yellow zone, the score in the hub, and Bear/Bull % under the arc ends.
 * The viewBox starts at the top of the arc so the gauge sits right under the title line.
 */
function gaugeSvg(full) {
  const zones = [[-100, -SIDE_THRESHOLD, 'bear'], [-SIDE_THRESHOLD, SIDE_THRESHOLD, 'flat'], [SIDE_THRESHOLD, 100, 'bull']]
    .map(([a, b, k]) => `<path class="mm-zone ${k}" d="${arc(a, b)}"/>`).join('');
  let ticks = '', neutral = '', score = '', ends = '';
  if (full) {
    for (let v = -100; v <= 100; v += 10) {
      const major = v % 50 === 0;
      const [x1, y1] = at(v, R - 11), [x2, y2] = at(v, R - (major ? 22 : 17));
      ticks += `<line class="mm-tick${major ? ' major' : ''}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`;
    }
    const top = at(0)[1].toFixed(2);
    neutral = `<text class="mm-neutral" x="100" y="${top}">${NA}</text>`;
    score = `<text class="mm-score" x="100" y="100">${NA}</text>`;
    ends = `<text class="mm-pct bear" x="${at(-100)[0].toFixed(2)}" y="112">${NA}</text>`
      + `<text class="mm-pct bull" x="${at(100)[0].toFixed(2)}" y="112">${NA}</text>`;
  }
  const hub = `<circle class="mm-hub" cx="100" cy="100" r="${full ? 13 : 6}"/>`;
  return `<svg viewBox="0 16 200 102" aria-hidden="true">${zones}${ticks}<path class="mm-needle" d="M100 30L95.5 100h9z"/>${neutral}${hub}${score}${ends}</svg>`;
}

// strip under the gauge (the score itself is already shown by the gauge)
const CELLS = [
  ['momentum', 'Momentum', 'bolt'],
  ['volume', 'Volume', 'volume'],
];

export class MasterMeter {
  /** full / compact: mount nodes from index.html (either may be missing). */
  constructor(full, compact) {
    this.key = '';
    this.full = full ? this.#buildFull(full) : null;
    this.compact = compact ? this.#buildCompact(compact) : null;
    this.#paint(masterBias(null)); // N/A until the first snapshot
  }

  /** Redraws only when the model changed (same idea as the section briefs). */
  render(snapshot) {
    const model = masterBias(snapshot);
    const key = JSON.stringify(model);
    if (key === this.key) return;
    this.key = key;
    this.#paint(model);
  }

  // ---------- build ----------
  #miniCard(label, iconName, subText) {
    const node = el('div', 'mm-card');
    node.dataset.tone = 'na';
    const mark = el('span', 'mm-ico');
    mark.innerHTML = icon(iconName); // static markup from icons.js
    const value = el('b', null, NA);
    const fill = el('i');
    const bar = el('span', 'mm-bar');
    bar.append(fill);
    node.append(mark, el('span', 'mm-label', label), value, el('small', null, subText), bar);
    return { node, value, fill };
  }

  #buildFull(root) {
    const r = {};
    const title = el('h2', 'mm-title');
    const titleIcon = el('span', 'mm-ico');
    titleIcon.innerHTML = icon('gauge');
    title.append(titleIcon, el('span', null, 'Market Master Meter'));

    const side = (key) => {
      const box = el('div', `mm-side ${key}`);
      const cards = {
        strength: this.#miniCard('Strength', 'shield', 'score 0–100'),
        sections: this.#miniCard('Sections', 'layers', 'leaning this way'),
        close: this.#miniCard('Close Estimate', 'target', key === 'bear' ? 'Red close' : 'Green close'),
      };
      box.append(cards.strength.node, cards.sections.node, cards.close.node);
      return { box, cards };
    };
    r.bear = side('bear');
    r.bull = side('bull');

    const center = el('div', 'mm-center');
    r.gauge = el('div', 'mm-gauge');
    r.gauge.setAttribute('role', 'img');
    r.gauge.dataset.tone = 'na';
    r.gauge.dataset.ready = 'false';
    r.gauge.innerHTML = gaugeSvg(true); // static markup, built above
    r.needle = r.gauge.querySelector('.mm-needle');
    r.neutral = r.gauge.querySelector('.mm-neutral');
    r.score = r.gauge.querySelector('.mm-score');
    r.bearPct = r.gauge.querySelector('.mm-pct.bear');
    r.bullPct = r.gauge.querySelector('.mm-pct.bull');
    const readout = el('div', 'mm-readout');
    r.bias = el('b', 'mm-bias', NA);
    readout.append(r.bias);
    r.gauge.append(readout);
    center.append(r.gauge);

    const main = el('div', 'mm-main');
    main.append(r.bear.box, center, r.bull.box);

    r.caution = el('p', 'note warn');

    const strip = el('div', 'mm-strip');
    r.cells = {};
    for (const [key, label, iconName] of CELLS) {
      const cell = el('div', 'mm-cell');
      cell.dataset.tone = 'na';
      const mark = el('span', 'mm-ico');
      mark.innerHTML = icon(iconName);
      const text = el('div', 'mm-cell-text');
      const value = el('b', null, NA);
      const sub = el('small');
      text.append(el('span', 'label', label), value, sub);
      cell.append(mark, text);
      strip.append(cell);
      r.cells[key] = { cell, value, sub };
    }

    root.append(title, main, r.caution, strip);
    return r;
  }

  #buildCompact(root) {
    const gauge = el('div', 'mm-mini-gauge');
    gauge.innerHTML = gaugeSvg(false); // static markup
    const text = el('div', 'mm-c-text');
    const bias = el('b', 'mm-c-bias', NA);
    const score = el('span', 'mm-c-score', 'Score N/A');
    text.append(bias, score);
    const split = el('div', 'mm-c-split');
    const labels = el('div', 'mm-c-labels');
    
    const bearLabel = el('span', 'bear', 'Red N/A');
    const bullLabel = el('span', 'bull', 'Green N/A');
    labels.append(bearLabel, bullLabel);
    // Close Estimate: red | neutral | green, widths = historical close rates
    const dual = el('span', 'mm-dual');
    dual.title = 'Close estimate: how similar past candles closed';
    const red = el('i', 'r');
    const yellow = el('i', 'y');
    const green = el('i', 'g');
    dual.append(red, yellow, green);
    
    split.append(labels, dual);
    root.dataset.tone = 'na';
    root.append(gauge, text, split);
    return { root, needle: gauge.querySelector('.mm-needle'), bias, score, bearLabel, bullLabel, red, yellow, green };
  }

  // ---------- paint ----------
  #paint(m) {
    if (this.full) this.#paintFull(m);
    if (this.compact) this.#paintCompact(m);
  }

  #card(card, value, ratio, tone) {
    set(card.value, value);
    data(card.node, 'tone', value === NA ? 'na' : tone);
    const width = `${((ratio ?? 0) * 100).toFixed(1)}%`;
    if (card.fill.style.width !== width) card.fill.style.width = width;
  }

  #cell(c, value, sub, tone) {
    set(c.value, value);
    set(c.sub, value === NA ? '' : sub);
    data(c.cell, 'tone', value === NA ? 'na' : tone);
  }

  #paintFull(m) {
    const r = this.full;
    const tone = SIDE_TONE[m.side] ?? 'na';

    for (const key of ['bear', 'bull']) {
      const side = m[key], box = r[key];
      this.#card(box.cards.strength, finite(side.strength) ? num(side.strength, 0) : NA,
        finite(side.strength) ? side.strength / 100 : null, key);
      this.#card(box.cards.sections, m.sectionsTotal ? `${side.sections}/${m.sectionsTotal}` : NA,
        m.sectionsTotal ? side.sections / m.sectionsTotal : null, key);
      this.#card(box.cards.close, finite(side.close) ? pct(side.close * 100, 0) : NA, side.close, key);
    }

    // gauge texts: neutral % on the yellow zone, Bear/Bull % under the arc ends, score in the hub
    set(r.neutral, finite(m.neutral) ? pct(m.neutral * 100, 0) : NA);
    set(r.bearPct, m.share ? `${m.share.bear}%` : NA);
    set(r.bullPct, m.share ? `${m.share.bull}%` : NA);
    set(r.score, sgn(m.net));

    data(r.gauge, 'tone', tone);
    data(r.gauge, 'ready', String(m.ready));
    r.needle.style.setProperty('--angle', `${angleOf(m).toFixed(1)}deg`);
    set(r.bias, m.side ? m.side.toUpperCase() : NA);
    const label = m.ready ? `Market bias: ${m.side}, score ${sgn(m.net)}` : 'Market bias: not available yet';
    if (r.gauge.getAttribute('aria-label') !== label) r.gauge.setAttribute('aria-label', label);

    set(r.caution, m.caution);

    const { momentum, volume } = m.strip;
    const c = r.cells;
    this.#cell(c.momentum, sgn(momentum.m60, 1, 'σ'), finite(momentum.blend) ? `blend ${sgn(momentum.blend, 1, 'σ')}` : '', toneOf(momentum.m60, 1));
    const flow = toneOf(volume.deltaPct, 0);
    const parts = [
      finite(volume.deltaPct) ? `Δ ${sgn(volume.deltaPct, 0, '%')}` : null,
      finite(volume.relative) ? `pace ${num(volume.relative, 1)}×` : null,
    ].filter(Boolean).join(' · ');
    this.#cell(c.volume, btc(volume.total, 1), parts, flow === 'na' ? 'info' : flow);
  }

  #paintCompact(m) {
    const c = this.compact;
    data(c.root, 'tone', SIDE_TONE[m.side] ?? 'na');
    c.needle.style.setProperty('--angle', `${angleOf(m).toFixed(1)}deg`);
    set(c.bias, m.side ? m.side.toUpperCase() : NA);
    set(c.score, `Score ${sgn(m.net)}`);

    
        // Close Estimate instead of the Bear/Bull share (the share only repeats the score)
    const red = m.bear.close, green = m.bull.close, flat = m.neutral;
    const ok = finite(red) && finite(green) && finite(flat);
    set(c.bearLabel, `Red ${ok ? pct(red * 100, 0) : NA}`);
    set(c.bullLabel, `Green ${ok ? pct(green * 100, 0) : NA}`);
    const width = (node, v) => {
      const w = `${(v * 100).toFixed(1)}%`;
      if (node.style.width !== w) node.style.width = w;
    };
    width(c.red, ok ? red : 0);
    width(c.yellow, ok ? flat : 0);
    width(c.green, ok ? green : 0);
 
    
  }
}

/** Needle angle in degrees: -90 (score -100) … +90 (score +100); 0 without a score. */
function angleOf(m) {
  return m.ready && finite(m.net) ? (Math.max(-100, Math.min(100, m.net)) / 100) * 90 : 0;
}
