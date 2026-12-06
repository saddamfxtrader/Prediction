import { icon } from './icons.js';
import { masterBias } from '../engine/masterBias.js';
import { timeframe } from '../config.js';
import { SECTIONS } from './cards.js';
import { pct, signed, NA } from './format.js';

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

/** Below this change (score points) the speed arrow shows flat. Display choice. */
export const VELOCITY_FLAT = 1;
/** "▲+8", "▼−6" or "►0": the score's change over the last short window; '' without one. */
export function velocityText(v) {
  if (!v || !finite(v.delta)) return '';
  const r = Math.round(v.delta);
  if (Math.abs(v.delta) < VELOCITY_FLAT || r === 0) return '►0';
  return `${r > 0 ? '▲' : '▼'}${sgn(r)}`;
}
const velocityTone = (v) => (!v || !finite(v.delta) ? 'na'
  : Math.abs(v.delta) < VELOCITY_FLAT ? 'flat' : v.delta > 0 ? 'bull' : 'bear');

// ---------- gauge geometry: score -100 (left) … 0 (top) … +100 (right) ----------
const CX = 100, CY = 100, R = 78;
const at = (score, r = R) => {
  const a = ((180 - ((score + 100) / 200) * 180) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};
/**
 * Under each arc end (y = 100): the side's share of the score points (PCT_Y), and below it,
 * smaller, the meter weight leaning that way (W_Y; the "Weight" side card used to show it).
 */
const PCT_Y = 106, W_Y = 114;
const arc = (from, to) => {
  const [x1, y1] = at(from), [x2, y2] = at(to);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/**
 * Static inline SVG (no user data inside). The needle is rotated with the --angle CSS variable.
 * full: ticks, the neutral % on the yellow zone, the score in the hub, and under each arc end
 * the Bear/Bull % of the points with the leaning weight (W) below it.
 * Both: the needle (weighted consensus, --angle) and a short "ghost" mark on the arc for the
 * fast sections alone (--fast), so a turn shows before the needle follows.
 * The viewBox starts at the top of the arc so the gauge sits right under the title line.
 */
function gaugeSvg(full, T) {
  const zones = [[-100, -T, 'bear'], [-T, T, 'flat'], [T, 100, 'bull']]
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
    score = `<text class="mm-score" x="100" y="100">${NA}</text>`
      + '<text class="mm-vel" x="116" y="104"></text>';
    for (const [key, end] of [['bear', -100], ['bull', 100]]) {
      const x = at(end)[0].toFixed(2);
      ends += `<text class="mm-pct ${key}" x="${x}" y="${PCT_Y}">${NA}</text>`
        + `<text class="mm-w ${key}" x="${x}" y="${W_Y}">W ${NA}</text>`;
    }
  }
  const hub = `<circle class="mm-hub" cx="100" cy="100" r="${full ? 13 : 6}"/>`;
  const ghost = '<path class="mm-ghost" d="M100 31L94 13h12z"/>';
  return `<svg viewBox="0 16 200 102" aria-hidden="true">${zones}${ticks}${ghost}<path class="mm-needle" d="M100 30L95.5 100h9z"/>${neutral}${hub}${score}${ends}</svg>`;
}

const TITLE = Object.fromEntries(SECTIONS.map((x) => [x.id, x.title]));
const LEAN_TONE = { bull: 'bull', bear: 'bear', even: 'warn' };
const leanText = { bull: 'Bull', bear: 'Bear', even: 'Even' };

export class MasterMeter {
  /**
   * full / compact: mount nodes from index.html (either may be missing).
   * tf: the timeframe this meter shows (weights and thresholds; default H1).
   * idPrefix: prefix of the section ids its links point to (one per dashboard).
   */
  constructor(full, compact, { tf = null, idPrefix = '' } = {}) {
    this.tf = timeframe(tf);
    this.idPrefix = idPrefix;
    this.key = '';
    this.side = null; // last side shown, for the hysteresis in masterBias()
    this.full = full ? this.#buildFull(full) : null;
    this.compact = compact ? this.#buildCompact(compact) : null;
    this.model = masterBias(null, null, this.tf.id); // last model shown (the phone's floating window reads it)
    this.#paint(this.model); // N/A until the first snapshot
  }

  /** Redraws only when the model changed (same idea as the section briefs). */
  render(snapshot) {
    const model = masterBias(snapshot, this.side, this.tf.id);
    this.side = model.side;
    this.model = model;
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

  /** Ten small squares, one per section in dashboard order (heaviest weight first). */
  #cells(cls, link) {
    const box = el('div', cls);
    const cells = {};
    for (const x of SECTIONS) {
      // links only in the full meter: the compact one sits in the draggable title bar
      const cell = el(link ? 'a' : 'span', 'mm-dot');
      if (link) cell.href = `#${this.idPrefix}sec-${x.id}`;
      cell.dataset.tone = 'na';
      cell.title = `${x.title}: N/A`;
      box.append(cell);
      cells[x.id] = cell;
    }
    return { box, cells };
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
        sections: this.#miniCard('Sections', 'layers', 'leaning this way'),
        close: this.#miniCard('Close Estimate', 'target', key === 'bear' ? 'Red close' : 'Green close'),
      };
      box.append(cards.sections.node, cards.close.node);
      return { box, cards };
    };
    r.bear = side('bear');
    r.bull = side('bull');

    const center = el('div', 'mm-center');
    r.gauge = el('div', 'mm-gauge');
    r.gauge.setAttribute('role', 'img');
    r.gauge.dataset.tone = 'na';
    r.gauge.dataset.ready = 'false';
    r.gauge.dataset.fast = 'na';
    r.gauge.innerHTML = gaugeSvg(true, this.tf.meter.sideEnter); // static markup, built above
    r.needle = r.gauge.querySelector('.mm-needle');
    r.ghost = r.gauge.querySelector('.mm-ghost');
    r.neutral = r.gauge.querySelector('.mm-neutral');
    r.score = r.gauge.querySelector('.mm-score');
    r.vel = r.gauge.querySelector('.mm-vel');
    r.bearPct = r.gauge.querySelector('.mm-pct.bear');
    r.bullPct = r.gauge.querySelector('.mm-pct.bull');
    r.bearW = r.gauge.querySelector('.mm-w.bear');
    r.bullW = r.gauge.querySelector('.mm-w.bull');
    const readout = el('div', 'mm-readout');
    r.bias = el('b', 'mm-bias', NA);
    readout.append(r.bias);
    r.agree = el('small', 'mm-agree', '');
    r.gauge.append(readout, r.agree);
    center.append(r.gauge);

    const main = el('div', 'mm-main');
    main.append(r.bear.box, center, r.bull.box);

    r.caution = el('p', 'note warn');

    // How the score is built: one row per section, in dashboard order
    const build = el('details', 'mm-build');
    const head = el('summary');
    r.coverage = el('span', 'mm-coverage', 'Coverage N/A');
    const dots = this.#cells('mm-dots', true);
    r.dots = dots.cells;
    head.append(el('span', 'mm-build-title', 'Sections'), dots.box, r.coverage);
    const list = el('ol', 'mm-rows');
    r.rows = {};
    for (const x of SECTIONS) {
      const li = el('li');
      li.dataset.tone = 'na';
      const name = el('a', 'mm-row-name', x.title);
      name.href = `#${this.idPrefix}sec-${x.id}`;
      const weight = el('span', 'mm-row-w', `${this.tf.meter.weights[x.id]}%`);
      weight.title = 'share of the meter weight';
      const bar = el('span', 'mm-row-bar');
      const fill = el('i');
      bar.append(fill);
      const bull = el('span', 'mm-row-share', NA);
      const pts = el('b', 'mm-row-pts', NA);
      li.append(name, weight, bar, bull, pts);
      list.append(li);
      r.rows[x.id] = { li, fill, bull, pts };
    }
    build.append(head, list);

    root.append(title, main, r.caution, build);
    return r;
  }

  #buildCompact(root) {
    const gauge = el('div', 'mm-mini-gauge');
    gauge.innerHTML = gaugeSvg(false, this.tf.meter.sideEnter); // static markup
    const text = el('div', 'mm-c-text');
    const top = el('div', 'mm-c-top');
    const bias = el('b', 'mm-c-bias', NA);
    const warn = el('i', 'mm-c-warn', '⚠');
    warn.hidden = true;
    top.append(bias, warn);
    const score = el('span', 'mm-c-score', 'Score N/A');
    const vel = el('i', 'mm-c-vel', '');
    vel.dataset.tone = 'na';
    const line = el('span', 'mm-c-line');
    line.append(score, vel);
    const agree = el('span', 'mm-c-agree', '');
    text.append(top, line, agree);
    const split = el('div', 'mm-c-split');
    const dots = this.#cells('mm-dots', false);
    const labels = el('div', 'mm-c-labels');
    const bearLabel = el('span', 'bear', 'Red N/A');
    const mid = el('span', 'mid', 'Close est.');
    const bullLabel = el('span', 'bull', 'Green N/A');
    labels.append(bearLabel, mid, bullLabel);
    // Close Estimate: red | neutral | green, widths = historical close rates
    const dual = el('span', 'mm-dual');
    dual.title = 'Close estimate: how similar past candles closed (not part of the score)';
    const red = el('i', 'r');
    const yellow = el('i', 'y');
    const green = el('i', 'g');
    dual.append(red, yellow, green);
    split.append(dots.box, labels, dual);
    root.dataset.tone = 'na';
    root.dataset.fast = 'na';
    root.append(gauge, text, split);
    return {
      root, needle: gauge.querySelector('.mm-needle'), ghost: gauge.querySelector('.mm-ghost'),
      bias, warn, score, vel, agree, dots: dots.cells, bearLabel, bullLabel, red, yellow, green,
    };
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

  /** Needle, ghost mark and their data attributes; shared by both meters. */
  #gauge(node, needle, ghost, m) {
    needle.style.setProperty('--angle', `${angleOf(m.ready, m.net).toFixed(1)}deg`);
    data(node, 'fast', m.fast ? SIDE_TONE[m.fast.side] ?? 'na' : 'na');
    ghost.style.setProperty('--angle', `${angleOf(Boolean(m.fast), m.fast?.net).toFixed(1)}deg`);
  }

  #dots(cells, m) {
    for (const r of m.rows) {
      const cell = cells[r.id];
      if (!cell) continue;
      data(cell, 'tone', LEAN_TONE[r.lean] ?? 'na');
      const label = `${TITLE[r.id]} (weight ${r.weight}%): ${finite(r.bull) ? `Bull ${Math.round(r.bull)}% · ${leanText[r.lean]}` : NA}`;
      if (cell.title !== label) cell.title = label;
    }
  }

  #paintFull(m) {
    const r = this.full;
    const tone = SIDE_TONE[m.side] ?? 'na';

    for (const key of ['bear', 'bull']) {
      const side = m[key], box = r[key];
      this.#card(box.cards.sections, m.sectionsTotal ? `${side.sections}/${m.sectionsTotal}` : NA,
        m.sectionsTotal ? side.sections / m.sectionsTotal : null, key);
      this.#card(box.cards.close, finite(side.close) ? pct(side.close * 100, 0) : NA, side.close, key);
    }

    // gauge texts: neutral % on the yellow zone, Bear/Bull % and leaning weight under the arc ends, score in the hub
    set(r.neutral, finite(m.neutral) ? pct(m.neutral * 100, 0) : NA);
    set(r.bearPct, m.share ? `${m.share.bear}%` : NA);
    set(r.bullPct, m.share ? `${m.share.bull}%` : NA);
    set(r.bearW, `W ${finite(m.bear.weight) ? `${m.bear.weight}%` : NA}`);
    set(r.bullW, `W ${finite(m.bull.weight) ? `${m.bull.weight}%` : NA}`);
    set(r.score, sgn(m.net));
    set(r.vel, velocityText(m.velocity));
    data(r.gauge, 'vel', velocityTone(m.velocity));

    data(r.gauge, 'tone', tone);
    data(r.gauge, 'ready', String(m.ready));
    this.#gauge(r.gauge, r.needle, r.ghost, m);
    set(r.bias, m.side ? m.side.toUpperCase() : NA);
    set(r.agree, agreeText(m));
    const speed = m.velocity ? `, ${sgn(Math.round(m.velocity.delta))} in the last ${m.velocity.windowSec} s` : '';
    const label = m.ready ? `Market bias: ${m.side}, score ${sgn(m.net)}${speed}` : 'Market bias: not available yet';
    if (r.gauge.getAttribute('aria-label') !== label) r.gauge.setAttribute('aria-label', label);

    set(r.caution, m.caution);

    this.#dots(r.dots, m);
    set(r.coverage, `Coverage ${m.coverage}%`);
    for (const row of m.rows) {
      const x = r.rows[row.id];
      if (!x) continue;
      data(x.li, 'tone', LEAN_TONE[row.lean] ?? 'na');
      set(x.bull, finite(row.bull) ? `Bull ${Math.round(row.bull)}%` : NA);
      set(x.pts, finite(row.points) ? sgn(row.points, 1) : NA);
      // diverging bar from the centre: right = bull, left = bear
      const d = finite(row.bull) ? (row.bull - 50) / 50 : 0;
      const left = `${(50 + Math.min(0, d) * 50).toFixed(1)}%`, width = `${(Math.abs(d) * 50).toFixed(1)}%`;
      if (x.fill.style.left !== left) x.fill.style.left = left;
      if (x.fill.style.width !== width) x.fill.style.width = width;
    }
  }

  #paintCompact(m) {
    const c = this.compact;
    data(c.root, 'tone', SIDE_TONE[m.side] ?? 'na');
    this.#gauge(c.root, c.needle, c.ghost, m);
    set(c.bias, m.side ? m.side.toUpperCase() : NA);
    set(c.score, `Score ${sgn(m.net)}`);
    set(c.vel, velocityText(m.velocity));
    data(c.vel, 'tone', velocityTone(m.velocity));
    const velTitle = m.velocity ? `change of the score in the last ${m.velocity.windowSec} s` : '';
    if (c.vel.title !== velTitle) c.vel.title = velTitle;
    set(c.agree, agreeText(m));
    const warn = Boolean(m.caution) && m.ready;
    if (c.warn.hidden === warn) c.warn.hidden = !warn;
    if (c.warn.title !== m.caution) c.warn.title = m.caution;
    this.#dots(c.dots, m);

    // Close Estimate: a different question (how similar past candles closed); not in the score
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

/** "7/10 · 72% agree" when a side leads, "Bull 40% · Bear 35%" of the weight when Balanced. */
export function agreeText(m) {
  if (!m.ready || !m.lean) return '';
  if (m.agree) return `${m.agree.n}/${m.agree.total} · ${m.agree.weight}% agree`;
  return `Bull ${m.lean.bull}% · Bear ${m.lean.bear}%`;
}

/** Needle angle in degrees: -90 (score -100) … +90 (score +100); 0 without a score. */
function angleOf(ready, net) {
  return ready && finite(net) ? (Math.max(-100, Math.min(100, net)) / 100) * 90 : 0;
}
