import { icon } from './icons.js';
import { masterBias } from '../engine/masterBias.js';
import { timeframe } from '../config.js';
import { SECTIONS } from './cards.js';
import { pct, signed, NA, velocityText, velocityTone, VELOCITY_FLAT } from './format.js';

export { velocityText, VELOCITY_FLAT };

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
 * full: ticks and the score in the hub. No other numbers: the Close Estimate, the points split
 * and the leaning weight now move the small triangle instead of being printed.
 * Both: the needle (weighted consensus, --angle) and the small triangle on the arc
 * (masterBias().pointer: fast sections + lean + Close Estimate, --angle, coloured by its side).
 * The viewBox starts at the top of the arc so the gauge sits right under the title line.
 */
function gaugeSvg(full, T) {
  const zones = [[-100, -T, 'bear'], [-T, T, 'flat'], [T, 100, 'bull']]
    .map(([a, b, k]) => `<path class="mm-zone ${k}" d="${arc(a, b)}"/>`).join('');
  let ticks = '', score = '';
  if (full) {
    for (let v = -100; v <= 100; v += 10) {
      const major = v % 50 === 0;
      const [x1, y1] = at(v, R - 11), [x2, y2] = at(v, R - (major ? 22 : 17));
      ticks += `<line class="mm-tick${major ? ' major' : ''}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`;
    }
    score = `<text class="mm-score" x="100" y="100">${NA}</text>`
      + '<text class="mm-vel" x="116" y="104"></text>';
  }
  const hub = `<circle class="mm-hub" cx="100" cy="100" r="${full ? 13 : 6}"/>`;
  const ghost = '<path class="mm-ghost" d="M100 31L94 13h12z"/>';
  return `<svg viewBox="0 16 200 102" aria-hidden="true">${zones}${ticks}${ghost}<path class="mm-needle" d="M100 30L95.5 100h9z"/>${hub}${score}</svg>`;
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

    const center = el('div', 'mm-center');
    r.gauge = el('div', 'mm-gauge');
    r.gauge.setAttribute('role', 'img');
    r.gauge.dataset.tone = 'na';
    r.gauge.dataset.ready = 'false';
    r.gauge.dataset.pointer = 'na';
    r.gauge.innerHTML = gaugeSvg(true, this.tf.meter.sideEnter); // static markup, built above
    r.needle = r.gauge.querySelector('.mm-needle');
    r.ghost = r.gauge.querySelector('.mm-ghost');
    r.score = r.gauge.querySelector('.mm-score');
    r.vel = r.gauge.querySelector('.mm-vel');
    const readout = el('div', 'mm-readout');
    r.bias = el('b', 'mm-bias', NA);
    readout.append(r.bias);
    r.agree = el('small', 'mm-agree', '');
    r.gauge.append(readout, r.agree);
    center.append(r.gauge);

    const main = el('div', 'mm-main');
    main.append(center);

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
    root.dataset.pointer = 'na';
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

  /** Needle, small triangle and their data attributes; shared by both meters. */
  #gauge(node, needle, ghost, m) {
    needle.style.setProperty('--angle', `${angleOf(m.ready, m.net).toFixed(1)}deg`);
    data(node, 'pointer', m.pointer ? SIDE_TONE[m.pointer.side] ?? 'na' : 'na');
    ghost.style.setProperty('--angle', `${angleOf(Boolean(m.pointer), m.pointer?.net).toFixed(1)}deg`);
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

    // gauge text: only the score in the hub
    set(r.score, sgn(m.net));
    set(r.vel, velocityText(m.velocity));
    data(r.gauge, 'vel', velocityTone(m.velocity));

    data(r.gauge, 'tone', tone);
    data(r.gauge, 'ready', String(m.ready));
    this.#gauge(r.gauge, r.needle, r.ghost, m);
    set(r.bias, m.side ? m.side.toUpperCase() : NA);
    set(r.agree, agreeText(m));
    const speed = m.velocity ? `, ${sgn(Math.round(m.velocity.delta))} in the last ${m.velocity.windowSec} s` : '';
    const label = m.ready ? `Market bias: ${m.side}, score ${sgn(m.net)}${speed}${pointerText(m.pointer)}` : 'Market bias: not available yet';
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

/** ", triangle -63 (fast -3, lean -87, close estimate -98)" for the gauge's label; '' without one. */
export function pointerText(p) {
  if (!p) return '';
  const part = (x) => (finite(x) ? sgn(x) : NA);
  return `, triangle ${sgn(p.net)} (fast ${part(p.parts.fast)}, lean ${part(p.parts.lean)}, close estimate ${part(p.parts.close)})`;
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
