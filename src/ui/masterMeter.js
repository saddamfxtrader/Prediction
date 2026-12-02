import { icon } from './icons.js';
import { masterBias, LEAN_BAND } from '../engine/masterBias.js';
import { SIDE_THRESHOLD } from '../engine/strength.js';
import { num, usd, pct, btc, signed, NA } from './format.js';

/*
 * Market Master Meter: full panel above the section chips, plus a compact line under
 * the live price that is only visible when the window is minimised (CSS decides).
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
const sUsd = (x) => {
  if (!finite(x)) return NA;
  const r = Number(x.toFixed(2));
  return `${r < 0 ? '-' : r > 0 ? '+' : ''}${usd(Math.abs(r))}`;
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

/** Static inline SVG (no user data inside). The needle is rotated with the --angle CSS variable. */
function gaugeSvg(withTicks) {
  const zones = [[-100, -SIDE_THRESHOLD, 'bear'], [-SIDE_THRESHOLD, SIDE_THRESHOLD, 'flat'], [SIDE_THRESHOLD, 100, 'bull']]
    .map(([a, b, k]) => `<path class="mm-zone ${k}" d="${arc(a, b)}"/>`).join('');
  let ticks = '';
  if (withTicks) {
    for (let v = -100; v <= 100; v += 10) {
      const major = v % 50 === 0;
      const [x1, y1] = at(v, R - 11), [x2, y2] = at(v, R - (major ? 22 : 17));
      ticks += `<line class="mm-tick${major ? ' major' : ''}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`;
    }
  }
  return `<svg viewBox="0 0 200 112" aria-hidden="true">${zones}${ticks}<path class="mm-needle" d="M100 24L95.5 100h9z"/><circle class="mm-hub" cx="100" cy="100" r="6"/></svg>`;
}

const CELLS = [
  ['change', 'Current vs Open', 'swap'],
  ['range', 'Price Range', 'range'],
  ['trend', 'Trend', 'scale'],
  ['momentum', 'Momentum', 'bolt'],
  ['volume', 'Volume', 'volume'],
];

const HOW = [
  `Bias and Score are the Candle Strength score (net, -100 to +100). Balanced means the score is within ±${SIDE_THRESHOLD}.`,
  'The needle is that same score. Nothing is added to it, so no evidence is counted twice.',
  'Bearish % and Bullish % in the headers are each side\'s share of the directional evidence in Strength (bear ÷ (bull + bear)).',
  'Strength cards show the 0–100 Bull and Bear scores.',
  `Sections counts how many of the six sections lean that way (Bull share of ${50 + LEAN_BAND}% or more, or ${50 - LEAN_BAND}% or less). Sections without data are skipped.`,
  'Close Estimate is how often similar past H1 candles closed Green or Red. Neutral close is shown above the gauge. It is separate from the score.',
  'Signal grade from the size of the score: Mild 15–35, Moderate 35–60, Strong 60+. A descriptive label only.',
  'Dollars, percentages, σ and counts are never added together. N/A means there is no data yet.',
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

    const side = (key, name) => {
      const box = el('div', `mm-side ${key}`);
      const head = el('div', 'mm-head');
      const share = el('b', null, NA);
      head.append(el('span', null, name), share);
      const cards = {
        strength: this.#miniCard('Strength', 'shield', 'score 0–100'),
        sections: this.#miniCard('Sections', 'layers', 'leaning this way'),
        close: this.#miniCard('Close Estimate', 'target', key === 'bear' ? 'Red close' : 'Green close'),
      };
      box.append(head, cards.strength.node, cards.sections.node, cards.close.node);
      return { box, share, cards };
    };
    r.bear = side('bear', 'Bearish');
    r.bull = side('bull', 'Bullish');

    const center = el('div', 'mm-center');
    const neutral = el('div', 'mm-neutral', 'Neutral close');
    r.neutral = el('b', null, NA);
    neutral.append(r.neutral);
    r.gauge = el('div', 'mm-gauge');
    r.gauge.setAttribute('role', 'img');
    r.gauge.dataset.tone = 'na';
    r.gauge.dataset.ready = 'false';
    r.gauge.innerHTML = gaugeSvg(true); // static markup, built above
    r.needle = r.gauge.querySelector('.mm-needle');
    const readout = el('div', 'mm-readout');
    r.bias = el('b', 'mm-bias', NA);
    r.score = el('span', 'mm-score', 'Score: N/A');
    readout.append(el('small', null, 'Market Bias'), r.bias, r.score);
    r.gauge.append(readout);
    center.append(neutral, r.gauge);

    const main = el('div', 'mm-main');
    main.append(r.bear.box, center, r.bull.box);

    r.verdict = el('div', 'mm-verdict');
    r.verdict.dataset.tone = 'na';
    const vIcon = el('span', 'mm-ico');
    vIcon.innerHTML = icon('target');
    const vText = el('b', 'mm-v-text');
    r.vLead = el('span');
    r.vWord = el('em');
    r.vTail = el('span');
    vText.append(r.vLead, r.vWord, r.vTail);
    r.vDetail = el('small', 'mm-v-sub');
    r.verdict.append(vIcon, vText, r.vDetail);

    r.lead = el('p', 'note');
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
      text.append(el('span', 'label', label), value);
      let marker = null;
      if (key === 'trend') {
        const slider = el('span', 'mm-slider');
        marker = el('i');
        slider.append(marker);
        text.append(slider);
      }
      const sub = el('small');
      text.append(sub);
      cell.append(mark, text);
      strip.append(cell);
      r.cells[key] = { cell, value, sub, marker };
    }

    const how = el('details', 'mm-how');
    how.append(el('summary', null, 'How it is calculated'));
    for (const line of HOW) how.append(el('p', null, line));

    root.append(
      title, main, r.verdict, r.lead, r.caution, strip,
      el('p', 'note mm-disclaimer', 'Describes the candle so far. It is not a probability of Bull or Bear.'),
      how,
    );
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
    const bearLabel = el('span', 'bear', 'Bear N/A');
    const bullLabel = el('span', 'bull', 'Bull N/A');
    labels.append(bearLabel, bullLabel);
    const dual = el('span', 'mm-dual');
    const red = el('i', 'r');
    const green = el('i', 'g');
    dual.append(red, green);
    split.append(labels, dual);
    root.dataset.tone = 'na';
    root.append(gauge, text, split);
    return { root, needle: gauge.querySelector('.mm-needle'), bias, score, bearLabel, bullLabel, red, green };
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
      set(box.share, m.share ? `${m.share[key]}%` : NA);
      this.#card(box.cards.strength, finite(side.strength) ? num(side.strength, 0) : NA,
        finite(side.strength) ? side.strength / 100 : null, key);
      this.#card(box.cards.sections, m.sectionsTotal ? `${side.sections}/${m.sectionsTotal}` : NA,
        m.sectionsTotal ? side.sections / m.sectionsTotal : null, key);
      this.#card(box.cards.close, finite(side.close) ? pct(side.close * 100, 0) : NA, side.close, key);
    }
    set(r.neutral, finite(m.neutral) ? pct(m.neutral * 100, 0) : NA);

    data(r.gauge, 'tone', tone);
    data(r.gauge, 'ready', String(m.ready));
    r.needle.style.setProperty('--angle', `${angleOf(m).toFixed(1)}deg`);
    set(r.bias, m.side ? m.side.toUpperCase() : NA);
    set(r.score, `Score: ${sgn(m.net)}`);
    const label = m.ready ? `Market bias: ${m.side}, score ${sgn(m.net)}` : 'Market bias: not available yet';
    if (r.gauge.getAttribute('aria-label') !== label) r.gauge.setAttribute('aria-label', label);

    data(r.verdict, 'tone', tone);
    set(r.vLead, m.verdict.lead);
    set(r.vWord, m.verdict.word ?? NA);
    set(r.vTail, m.verdict.tail);
    set(r.vDetail, m.detail);
    set(r.lead, m.lead ? `Lead factor: ${m.lead.label} (${sgn(m.lead.points)})` : '');
    set(r.caution, m.caution);

    const { change, range, trend, momentum, volume } = m.strip;
    const c = r.cells;
    this.#cell(c.change, sgn(change.pct, 3, '%'), sUsd(change.diff), toneOf(change.diff, 2));
    this.#cell(c.range, usd(range.value), pct(range.pct, 3), 'info');
    this.#cell(c.trend, trend.side ?? NA, finite(trend.net) ? `score ${sgn(trend.net)}` : '', SIDE_TONE[trend.side] ?? 'na');
    const left = finite(trend.net) ? `${50 + Math.max(-100, Math.min(100, trend.net)) / 2}%` : '50%';
    if (c.trend.marker.style.left !== left) c.trend.marker.style.left = left;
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
    set(c.bearLabel, `Bear ${m.share ? `${m.share.bear}%` : NA}`);
    set(c.bullLabel, `Bull ${m.share ? `${m.share.bull}%` : NA}`);
    const width = (node, v) => {
      const w = `${v}%`;
      if (node.style.width !== w) node.style.width = w;
    };
    width(c.red, m.share ? m.share.bear : 0);
    width(c.green, m.share ? m.share.bull : 0);
  }
}

/** Needle angle in degrees: -90 (score -100) … +90 (score +100); 0 without a score. */
function angleOf(m) {
  return m.ready && finite(m.net) ? (Math.max(-100, Math.min(100, m.net)) / 100) * 90 : 0;
}
